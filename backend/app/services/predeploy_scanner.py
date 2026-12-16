"""Pre-Hosting Project & Docker Security Lab Scanner.

Safely inspects uploaded ZIP/TAR.GZ project bundles, Dockerfiles, docker-compose
stacks, SQL dumps/schemas, and dependency manifests across 7 security levels
BEFORE hosting online — with zero arbitrary code execution, strict Zip-Slip
protection, and Zip-Bomb size limits.
"""

from __future__ import annotations

import io
import json
import os
import posixpath
import re
import tarfile
import uuid
import zipfile
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any

from app.services.sbom_correlator import SbomComponent, correlate_sbom_vulnerabilities

MAX_UPLOAD_BYTES = int(os.getenv("PREDEPLOY_MAX_UPLOAD_MB", "250")) * 1024 * 1024  # 250 MB cap
MAX_EXTRACTED_BYTES = 120 * 1024 * 1024  # 120 MB scanned-text cap (never loads huge binaries)
MAX_FILE_READ_BYTES = 512 * 1024  # 512 KB per text file (larger SQL/code files are safely sampled)
MAX_INSPECTED_FILES = 2500
MAX_ZIP_BOMB_RATIO = 100  # reject >100:1 compression ratio on large entries

SKIP_DIRS = frozenset({
    "node_modules",
    ".git",
    ".venv",
    "venv",
    "__pycache__",
    ".next",
    "dist",
    "build",
    "target",
    ".gradle",
    "vendor",
    ".idea",
    ".vscode",
    "coverage",
})

TEXT_EXTENSIONS = frozenset({
    ".py", ".js", ".ts", ".tsx", ".jsx", ".mjs", ".cjs",
    ".php", ".rb", ".go", ".java", ".kt", ".cs", ".rs",
    ".sql", ".prisma", ".graphql",
    ".yml", ".yaml", ".json", ".toml", ".ini", ".cfg", ".conf", ".env",
    ".sh", ".bash", ".dockerfile", ".txt", ".md", ".xml", ".properties", ".tf",
})

LEVEL_DEFS: list[tuple[str, str, str]] = [
    ("secrets", "Secrets & Credentials", "Hardcoded keys, tokens, private PEMs, and committed .env credentials."),
    ("sast", "Code Security (SAST)", "OWASP Top 10 code flaws: SQLi, command injection, eval/XSS, weak crypto."),
    ("database", "Database & SQL Audit", "Schema security, plaintext passwords, superuser grants, exposed DB ports."),
    ("docker", "Docker & Containers", "Root containers, :latest tags, privileged mode, socket mounts, missing healthchecks."),
    ("dependencies", "Dependencies & SBOM", "Known CVEs & CISA KEV advisories in Python/Node packages."),
    ("network", "API, CORS & Transport", "Wildcard CORS, disabled TLS, missing OWASP headers, debug mode."),
    ("readiness", "Hosting Readiness", ".dockerignore, .gitignore hygiene, health checks, and deployment posture."),
    ("standards", "Code Quality & Standards", "Clean architecture, modularity, error handling, tests, linting, and maintainability."),
]

SEVERITY_PENALTY = {"CRITICAL": 22, "HIGH": 12, "MEDIUM": 6, "LOW": 2}


@dataclass
class PreDeployFinding:
    id: str
    level: str
    severity: str  # CRITICAL | HIGH | MEDIUM | LOW
    title: str
    file_path: str
    line: int | None
    plain_english: str
    technical_detail: str
    remediation: str
    standards: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "level": self.level,
            "severity": self.severity,
            "title": self.title,
            "file_path": self.file_path,
            "line": self.line,
            "plain_english": self.plain_english,
            "technical_detail": self.technical_detail,
            "remediation": self.remediation,
            "standards": self.standards,
        }


def _safe_rel_path(raw: str) -> str | None:
    """Reject Zip-Slip traversal (../) and absolute paths."""
    cleaned = raw.replace("\\", "/").lstrip("/")
    norm = posixpath.normpath(cleaned)
    if not norm or norm == "." or norm.startswith("../") or "/../" in norm:
        return None
    parts = norm.split("/")
    if any(p in SKIP_DIRS for p in parts[:-1]):
        return None
    return norm


def _is_inspectable_text(rel_path: str) -> bool:
    base = posixpath.basename(rel_path).lower()
    if base in {
        "dockerfile", "docker-compose.yml", "docker-compose.yaml", "compose.yml", "compose.yaml",
        ".env", ".env.local", ".env.production", ".env.development",
        ".gitignore", ".dockerignore", "makefile", "nginx.conf", "caddyfile",
        "requirements.txt", "package.json", "pyproject.toml",
    }:
        return True
    if base.startswith(("dockerfile.", ".env.")):
        return True
    _, ext = os.path.splitext(base)
    return ext in TEXT_EXTENSIONS


def extract_uploaded_bundle(uploads: list[tuple[str, bytes]]) -> tuple[dict[str, str], dict[str, Any]]:
    """Safely extract text files from uploaded ZIP/TAR.GZ archives or raw files.

    Uses streaming bounded reads (max 512 KB/file), skips vendor/binary blobs before
    counting extracted bytes, samples oversized SQL/code files instead of skipping them,
    and blocks Zip-Slip traversal and >100:1 Zip-Bomb compression ratios.
    """
    files: dict[str, str] = {}
    total_compressed = 0
    total_scanned_bytes = 0
    skipped_binary = 0
    sampled_large_files = 0
    zip_slip_blocked = 0
    archive_types: set[str] = set()

    for filename, raw_bytes in uploads:
        total_compressed += len(raw_bytes)
        if total_compressed > MAX_UPLOAD_BYTES:
            raise ValueError(f"Upload exceeds the {MAX_UPLOAD_BYTES // (1024 * 1024)} MB safety limit.")

        lower = filename.lower()
        if lower.endswith(".zip"):
            archive_types.add("zip")
            try:
                zf = zipfile.ZipFile(io.BytesIO(raw_bytes))
            except zipfile.BadZipFile as exc:
                raise ValueError(f"Invalid or corrupted ZIP archive: {filename}") from exc
            with zf:
                for info in zf.infolist():
                    if info.is_dir():
                        continue
                    rel = _safe_rel_path(info.filename)
                    if rel is None:
                        if ".." in info.filename or info.filename.startswith("/"):
                            zip_slip_blocked += 1
                        continue
                    if len(files) >= MAX_INSPECTED_FILES:
                        break
                    # Skip non-inspectable binaries/media BEFORE counting or reading
                    if not _is_inspectable_text(rel):
                        skipped_binary += 1
                        continue
                    # Zip-Bomb ratio guard on large entries
                    if (
                        info.compress_size > 0
                        and info.file_size > 10 * 1024 * 1024
                        and (info.file_size / info.compress_size) > MAX_ZIP_BOMB_RATIO
                    ):
                        raise ValueError("Archive triggered Zip-Bomb compression ratio protection.")
                    # Stream-read at most MAX_FILE_READ_BYTES (safely samples large SQL/code files)
                    with zf.open(info, "r") as stream:
                        data = stream.read(MAX_FILE_READ_BYTES)
                    if info.file_size > MAX_FILE_READ_BYTES:
                        sampled_large_files += 1
                    total_scanned_bytes += len(data)
                    if total_scanned_bytes > MAX_EXTRACTED_BYTES:
                        raise ValueError("Archive exceeds safe scanned-text size limit (Zip-Bomb protection).")
                    if b"\x00" in data[:1024]:
                        skipped_binary += 1
                        continue
                    files[rel] = data.decode("utf-8", errors="replace")

        elif lower.endswith((".tar.gz", ".tgz", ".tar")):
            archive_types.add("tar")
            mode = "r:gz" if (lower.endswith((".tar.gz", ".tgz"))) else "r:"
            try:
                with tarfile.open(fileobj=io.BytesIO(raw_bytes), mode=mode) as tf:
                    for member in tf.getmembers():
                        if not member.isfile():
                            continue
                        rel = _safe_rel_path(member.name)
                        if rel is None:
                            if ".." in member.name or member.name.startswith("/"):
                                zip_slip_blocked += 1
                            continue
                        if len(files) >= MAX_INSPECTED_FILES:
                            break
                        if not _is_inspectable_text(rel):
                            skipped_binary += 1
                            continue
                        extracted = tf.extractfile(member)
                        if not extracted:
                            continue
                        data = extracted.read(MAX_FILE_READ_BYTES)
                        if member.size > MAX_FILE_READ_BYTES:
                            sampled_large_files += 1
                        total_scanned_bytes += len(data)
                        if total_scanned_bytes > MAX_EXTRACTED_BYTES:
                            raise ValueError("Archive exceeds safe scanned-text size limit.")
                        if b"\x00" in data[:1024]:
                            skipped_binary += 1
                            continue
                        files[rel] = data.decode("utf-8", errors="replace")
            except tarfile.TarError as exc:
                raise ValueError(f"Invalid or corrupted TAR archive: {filename}") from exc
        else:
            archive_types.add("files")
            rel = _safe_rel_path(filename)
            if rel is None or not _is_inspectable_text(rel):
                skipped_binary += 1
                continue
            if len(files) >= MAX_INSPECTED_FILES:
                continue
            data = raw_bytes[:MAX_FILE_READ_BYTES]
            if len(raw_bytes) > MAX_FILE_READ_BYTES:
                sampled_large_files += 1
            total_scanned_bytes += len(data)
            if total_scanned_bytes > MAX_EXTRACTED_BYTES:
                raise ValueError("Uploaded files exceed safe scanned-text size limit.")
            if b"\x00" in data[:1024]:
                skipped_binary += 1
                continue
            files[rel] = data.decode("utf-8", errors="replace")

    meta = {
        "files_inspected": len(files),
        "skipped_binary_or_large": skipped_binary,
        "sampled_large_files": sampled_large_files,
        "zip_slip_entries_blocked": zip_slip_blocked,
        "upload_bytes": total_compressed,
        "bundle_modes": sorted(archive_types),
    }
    return files, meta


def _detect_stack(files: dict[str, str]) -> dict[str, Any]:
    frameworks: set[str] = set()
    databases: set[str] = set()
    containers: set[str] = set()
    languages: set[str] = set()

    for path, content in files.items():
        base = posixpath.basename(path).lower()
        _, ext = os.path.splitext(base)
        if ext == ".py":
            languages.add("Python")
        elif ext in {".ts", ".tsx"}:
            languages.add("TypeScript")
        elif ext in {".js", ".jsx"}:
            languages.add("JavaScript")
        elif ext == ".php":
            languages.add("PHP")
        elif ext == ".go":
            languages.add("Go")
        elif ext == ".java":
            languages.add("Java")
        elif ext == ".rs":
            languages.add("Rust")
        elif ext == ".sql":
            databases.add("SQL Schema/Dump")

        if base == "dockerfile" or base.startswith("dockerfile."):
            containers.add("Docker")
        if "compose" in base and ext in {".yml", ".yaml"}:
            containers.add("Docker Compose")
        if base == "package.json":
            low = content.lower()
            if '"next"' in low:
                frameworks.add("Next.js")
            if '"react"' in low:
                frameworks.add("React")
            if '"express"' in low:
                frameworks.add("Express.js")
            if '"@nestjs/' in low:
                frameworks.add("NestJS")
            if '"prisma"' in low:
                databases.add("Prisma ORM")
            if '"mongoose"' in low or '"mongodb"' in low:
                databases.add("MongoDB")
            if '"pg"' in low:
                databases.add("PostgreSQL")
            if '"mysql' in low:
                databases.add("MySQL")
        if base in {"requirements.txt", "pyproject.toml"}:
            low = content.lower()
            if "fastapi" in low:
                frameworks.add("FastAPI")
            if "django" in low:
                frameworks.add("Django")
            if "flask" in low:
                frameworks.add("Flask")
            if "psycopg" in low or "asyncpg" in low:
                databases.add("PostgreSQL")
            if "pymysql" in low or "mysqlclient" in low:
                databases.add("MySQL")
            if "pymongo" in low:
                databases.add("MongoDB")
            if "redis" in low:
                databases.add("Redis")
        if "compose" in base and ext in {".yml", ".yaml"}:
            low = content.lower()
            if "postgres" in low:
                databases.add("PostgreSQL")
            if "mysql" in low or "mariadb" in low:
                databases.add("MySQL/MariaDB")
            if "mongo" in low:
                databases.add("MongoDB")
            if "redis" in low:
                databases.add("Redis")

    return {
        "languages": sorted(languages),
        "frameworks": sorted(frameworks),
        "databases": sorted(databases),
        "containers": sorted(containers),
    }


def _find_line(content: str, match_start: int) -> int:
    return content.count("\n", 0, match_start) + 1


# Regex rules for each level
SECRET_PATTERNS: list[tuple[str, str, re.Pattern[str], str]] = [
    ("AWS Access Key", "CRITICAL", re.compile(r"\bAKIA[0-9A-Z]{16}\b"), "Rotate the AWS key immediately and load credentials from IAM roles or secret managers."),
    ("Private Key Material", "CRITICAL", re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----"), "Remove private keys from the repository/bundle and mount them via a secrets vault at runtime."),
    ("Stripe Live Secret Key", "CRITICAL", re.compile(r"\bsk_live_[0-9a-zA-Z]{16,}\b"), "Revoke the live Stripe key immediately and inject it via environment secrets."),
    ("GitHub Personal Token", "CRITICAL", re.compile(r"\b(?:ghp|gho|github_pat)_[0-9a-zA-Z_]{20,}\b"), "Revoke the GitHub token and never commit tokens into code or archives."),
    ("Hardcoded DB Password URI", "HIGH", re.compile(r"(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis)://[^/\s:@]+:[^/\s@]{3,}@(?!localhost\b|127\.0\.0\.1\b)[^\s\"']+", re.IGNORECASE), "Move database connection strings to runtime environment secrets and rotate the exposed password."),
    ("Weak / Hardcoded JWT Secret", "HIGH", re.compile(r"(?:JWT_SECRET|SECRET_KEY|APP_SECRET)\s*[:=]\s*[\"']?(?:secret|changeme|dev-secret|test|123456|password|qwerty)[\"']?", re.IGNORECASE), "Generate a 32+ byte cryptographically random secret (e.g. `openssl rand -hex 32`)."),
]

SAST_PATTERNS: list[tuple[str, str, re.Pattern[str], str, str, list[str]]] = [
    (
        "SQL Injection Risk (String Interpolation)",
        "CRITICAL",
        re.compile(r"(?:execute|query)\s*\(\s*(?:f[\"'][^\"']*(?:SELECT|INSERT|UPDATE|DELETE)\b|[\"'][^\"']*(?:SELECT|INSERT|UPDATE|DELETE)\b[^\"']*[\"']\s*(?:%|\+)|`[^`]*(?:SELECT|INSERT|UPDATE|DELETE)\b[^`]*\$\{)", re.IGNORECASE),
        "An attacker could manipulate database queries to read, alter, or delete all stored records.",
        "Use parameterized queries / ORM bind parameters instead of concatenating variables into SQL.",
        ["OWASP A03:2021", "CWE-89"],
    ),
    (
        "OS Command Injection (shell=True / exec)",
        "CRITICAL",
        re.compile(r"(?:subprocess\.(?:run|Popen|call|check_output)\([^)]*shell\s*=\s*True|os\.system\(|child_process\.exec\()"),
        "Untrusted input passed into a system shell allows attackers to take full control of the server.",
        "Pass argument arrays with `shell=False` or `execFile()` and strictly validate inputs.",
        ["OWASP A03:2021", "CWE-78"],
    ),
    (
        "Unsafe Dynamic Code Execution (eval / pickle / unsafe YAML)",
        "HIGH",
        re.compile(r"(?:\beval\s*\(|\bnew\s+Function\s*\(|pickle\.loads\(|yaml\.load\([^)]*(?!Loader=yaml\.SafeLoader))"),
        "Dynamic code execution or unsafe deserialization can let attackers run arbitrary code on your server.",
        "Replace `eval()`/`pickle`/`yaml.load` with `JSON.parse`, `yaml.safe_load()`, or safe parsers.",
        ["OWASP A08:2021", "CWE-95"],
    ),
    (
        "Cross-Site Scripting (XSS) Sink",
        "HIGH",
        re.compile(r"(?:dangerouslySetInnerHTML|\.innerHTML\s*=|document\.write\()"),
        "Rendering unsanitized HTML allows attackers to hijack user sessions or steal tokens in the browser.",
        "Render text via framework escaping (`textContent` / JSX text) or sanitize with DOMPurify.",
        ["OWASP A03:2021", "CWE-79"],
    ),
    (
        "TLS Certificate Verification Disabled",
        "HIGH",
        re.compile(r"(?:verify\s*=\s*False|rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*[\"']?0)"),
        "Disabling HTTPS certificate checks exposes outbound API/payment traffic to Man-in-the-Middle attacks.",
        "Enable TLS certificate verification (`verify=True` / `rejectUnauthorized: true`).",
        ["OWASP A02:2021", "CWE-295"],
    ),
    (
        "Weak Password Hashing (MD5 / SHA1)",
        "HIGH",
        re.compile(r"(?:hashlib\.(?:md5|sha1)\(|createHash\(\s*[\"'](?:md5|sha1)[\"']\s*\))", re.IGNORECASE),
        "Fast legacy hashes like MD5/SHA1 can be cracked in seconds if a database leaks.",
        "Use Argon2id or bcrypt for passwords, and SHA-256/SHA-512 only for non-password integrity digests.",
        ["OWASP A02:2021", "CWE-328"],
    ),
]


def _extract_sbom_from_bundle(files: dict[str, str]) -> list[SbomComponent]:
    comps: list[SbomComponent] = []
    seen: set[tuple[str, str, str]] = set()
    for path, content in files.items():
        base = posixpath.basename(path).lower()
        if base == "requirements.txt":
            for raw in content.splitlines():
                line = raw.strip().split("#", 1)[0].strip()
                if not line or line.startswith("-"):
                    continue
                m = re.match(r"^([A-Za-z0-9_.-]+)(?:\[[^\]]+\])?\s*==\s*([A-Za-z0-9_.+-]+)", line)
                if m:
                    key = ("PyPI", m.group(1).lower(), m.group(2))
                    if key not in seen:
                        seen.add(key)
                        comps.append(SbomComponent(ecosystem="PyPI", name=m.group(1), version=m.group(2)))
        elif base == "package.json":
            try:
                pkg = json.loads(content)
            except json.JSONDecodeError:
                continue
            for section in ("dependencies", "devDependencies"):
                deps = pkg.get(section)
                if not isinstance(deps, dict):
                    continue
                for name, ver in deps.items():
                    if not isinstance(ver, str):
                        continue
                    clean_ver = re.sub(r"^[^0-9]*", "", ver).strip()
                    if clean_ver:
                        key = ("npm", name.lower(), clean_ver)
                        if key not in seen:
                            seen.add(key)
                            comps.append(SbomComponent(ecosystem="npm", name=name, version=clean_ver))
    return comps[:250]


def run_predeploy_project_scan(
    uploads: list[tuple[str, bytes]],
    *,
    project_name: str | None = None,
    offline: bool = False,
) -> dict[str, Any]:
    """Run the complete 7-level pre-hosting security audit on uploaded project/Docker files."""
    files, bundle_meta = extract_uploaded_bundle(uploads)
    if not files:
        raise ValueError("No inspectable code, Docker, SQL, or config files were found in the upload.")

    stack = _detect_stack(files)
    findings: list[PreDeployFinding] = []
    counter = 0

    def add_finding(
        level: str,
        severity: str,
        title: str,
        file_path: str,
        line: int | None,
        plain_english: str,
        technical_detail: str,
        remediation: str,
        standards: list[str] | None = None,
    ) -> None:
        nonlocal counter
        counter += 1
        findings.append(
            PreDeployFinding(
                id=f"PRE-{counter:03d}",
                level=level,
                severity=severity,
                title=title,
                file_path=file_path,
                line=line,
                plain_english=plain_english,
                technical_detail=technical_detail,
                remediation=remediation,
                standards=standards or [],
            )
        )

    if bundle_meta["zip_slip_entries_blocked"] > 0:
        add_finding(
            "readiness",
            "HIGH",
            "Archive Path-Traversal Entries Blocked",
            "archive",
            None,
            "Your archive contained unsafe relative paths (../) which could overwrite host files during extraction.",
            f"Blocked {bundle_meta['zip_slip_entries_blocked']} Zip-Slip entry path(s).",
            "Rebuild the archive from the clean project root without parent-directory traversal.",
            ["CWE-22"],
        )

    has_docker = False
    has_dockerignore = False
    has_gitignore = False
    gitignore_hides_env = False
    has_health_route_or_check = False

    # Level 8 (Code Quality, Architecture & Maintainability Standards) accumulators
    code_exts = {".py", ".js", ".ts", ".tsx", ".jsx", ".php", ".go", ".java", ".rb", ".rs", ".kt", ".cs"}
    code_files: list[str] = []
    root_code_files = 0
    has_tests = False
    has_linter_or_type_config = False
    has_readme = False
    type_escape_count = 0
    debug_print_count = 0
    debt_marker_count = 0
    silent_except_logged = 0
    god_files: list[tuple[str, int]] = []

    for rel_path, content in files.items():
        base = posixpath.basename(rel_path).lower()
        _, ext = os.path.splitext(base)

        if base == ".dockerignore":
            has_dockerignore = True
        if base == ".gitignore":
            has_gitignore = True
            if ".env" in content:
                gitignore_hides_env = True
        if "/health" in content or "healthcheck" in content.lower():
            has_health_route_or_check = True
        if base.startswith("readme"):
            has_readme = True
        if base in {
            "pyproject.toml", "ruff.toml", ".ruff.toml", ".flake8", "setup.cfg",
            "tsconfig.json", ".eslintrc", ".eslintrc.json", ".eslintrc.js", ".eslintrc.cjs",
            "eslint.config.js", "eslint.config.mjs", "biome.json", ".prettierrc",
            ".prettierrc.json", ".golangci.yml", "checkstyle.xml", "phpstan.neon",
        }:
            has_linter_or_type_config = True
        if (
            "/tests/" in f"/{rel_path.lower()}"
            or "/__tests__/" in f"/{rel_path.lower()}"
            or base.startswith("test_")
            or base.endswith(("_test.py", "_test.go", ".test.ts", ".test.tsx", ".test.js", ".spec.ts", ".spec.js"))
        ):
            has_tests = True

        if ext in code_exts and "test" not in rel_path.lower():
            code_files.append(rel_path)
            if "/" not in rel_path:
                root_code_files += 1
            line_count = content.count("\n") + 1
            if line_count > 600:
                god_files.append((rel_path, line_count))
            # Silent exception swallowing hides security & runtime failures
            m_silent = re.search(
                r"(?:except(?:\s+Exception)?\s*:\s*\n\s*pass\b|catch\s*(?:\([^)]*\))?\s*\{\s*\})",
                content,
            )
            if m_silent and silent_except_logged < 3:
                silent_except_logged += 1
                ln = _find_line(content, m_silent.start())
                add_finding(
                    "standards",
                    "HIGH",
                    "Silent Error Swallowing (`except: pass` / empty `catch {}`)",
                    rel_path,
                    ln,
                    "Silently ignoring errors hides security failures, failed permission checks, and production bugs.",
                    f"Empty exception handler detected at {rel_path}:{ln}.",
                    "Log the error with structured context or handle/re-raise explicitly instead of swallowing it.",
                    ["CWE-390", "Clean Code"],
                )
            type_escape_count += len(re.findall(r"(?::\s*any\b|@ts-ignore|@ts-nocheck|#\s*type:\s*ignore)", content))
            debug_print_count += len(re.findall(r"(?:\bconsole\.log\(|\bprint\()", content))
            debt_marker_count += len(re.findall(r"\b(?:FIXME|HACK|XXX)\b", content))

        # --- LEVEL 1: SECRETS & COMMITTED .ENV ---
        if base in {".env", ".env.production", ".env.local"}:
            non_empty_secrets = [
                ln for ln in content.splitlines()
                if "=" in ln and not ln.strip().startswith("#")
                and re.search(r"(SECRET|PASSWORD|API_KEY|TOKEN|PRIVATE)", ln.split("=", 1)[0], re.IGNORECASE)
                and len(ln.split("=", 1)[1].strip().strip("\"'")) >= 6
                and not re.search(r"(example|changeme|your_|placeholder|<)", ln.split("=", 1)[1], re.IGNORECASE)
            ]
            if non_empty_secrets:
                add_finding(
                    "secrets",
                    "CRITICAL",
                    "Live .env File Included in Deployment Bundle",
                    rel_path,
                    1,
                    "A real .env file containing passwords or API keys was packaged inside your project.",
                    f"Detected {len(non_empty_secrets)} populated secret variable(s) in {rel_path}.",
                    "Exclude .env from archives/Git/Docker images and inject secrets via your hosting platform's secret manager.",
                    ["OWASP A02:2021", "CWE-798"],
                )

        if not base.endswith(".example") and "test" not in rel_path.lower():
            for name, sev, pattern, fix in SECRET_PATTERNS:
                m = pattern.search(content)
                if m:
                    add_finding(
                        "secrets",
                        sev,
                        f"Exposed {name}",
                        rel_path,
                        _find_line(content, m.start()),
                        f"A hardcoded {name.lower()} was found in your files. Anyone who reads this file can take over the service.",
                        f"Matched {name} pattern at line {_find_line(content, m.start())}.",
                        fix,
                        ["OWASP A02:2021", "CWE-798"],
                    )

        # --- LEVEL 2: SAST (CODE SECURITY) ---
        if ext in {".py", ".js", ".ts", ".tsx", ".jsx", ".php", ".go", ".java", ".rb"} and "test" not in rel_path.lower():
            for title, sev, pattern, plain, fix, stds in SAST_PATTERNS:
                m = pattern.search(content)
                if m:
                    line_no = _find_line(content, m.start())
                    add_finding(
                        "sast",
                        sev,
                        title,
                        rel_path,
                        line_no,
                        plain,
                        f"Static code rule matched at {rel_path}:{line_no}.",
                        fix,
                        stds,
                    )

        # --- LEVEL 3: DATABASE & SQL AUDIT ---
        if ext == ".sql":
            if re.search(r"GRANT\s+ALL\s+PRIVILEGES", content, re.IGNORECASE):
                add_finding(
                    "database",
                    "HIGH",
                    "Over-Privileged SQL GRANT ALL PRIVILEGES",
                    rel_path,
                    1,
                    "Your database script grants full administrator rights instead of least-privilege access.",
                    "Found `GRANT ALL PRIVILEGES` in SQL script.",
                    "Grant only SELECT/INSERT/UPDATE/DELETE on application tables to a dedicated non-superuser DB role.",
                    ["NIST AC-6", "CIS DB"],
                )
            if re.search(r"INSERT\s+INTO\s+\w*users?\w*[^;]*(?:password|passwd)[^;]*VALUES\s*\([^;]*['\"](?!\$2[aby]\$|\$argon2|pbkdf2)[^'\"]{4,32}['\"]", content, re.IGNORECASE):
                add_finding(
                    "database",
                    "CRITICAL",
                    "Plaintext Password Inserted in SQL Dump/Seed",
                    rel_path,
                    1,
                    "Your database dump/seed inserts readable plaintext passwords instead of Argon2id/bcrypt hashes.",
                    "Detected non-hashed password value inside INSERT INTO users statement.",
                    "Hash all passwords with Argon2id or bcrypt and scrub production credentials from SQL dumps.",
                    ["OWASP A02:2021", "CWE-256"],
                )
        if re.search(r"sslmode\s*=\s*disable", content, re.IGNORECASE) and "localhost" not in content.lower():
            add_finding(
                "database",
                "MEDIUM",
                "Database TLS Encryption Disabled (sslmode=disable)",
                rel_path,
                None,
                "Database traffic is configured without encryption, exposing queries and user records on the network.",
                "Found `sslmode=disable` in database connection configuration.",
                "Use `sslmode=require` or `sslmode=verify-full` for hosted database connections.",
                ["OWASP A02:2021"],
            )

        # --- LEVEL 4: DOCKER & CONTAINER HARDENING ---
        if base == "dockerfile" or base.startswith("dockerfile."):
            has_docker = True
            if not re.search(r"^\s*USER\s+(?!root\b|0\b)\S+", content, re.MULTILINE | re.IGNORECASE):
                add_finding(
                    "docker",
                    "HIGH",
                    "Container Runs as Root User",
                    rel_path,
                    None,
                    "Your Docker container runs with full root privileges. If an attacker compromises the app, they have root inside the container.",
                    "No non-root `USER` instruction found in Dockerfile.",
                    "Create a dedicated unprivileged user (`RUN adduser -D appuser && USER appuser`).",
                    ["CIS Docker 4.1"],
                )
            m_latest = re.search(r"^\s*FROM\s+\S+:latest\b", content, re.MULTILINE | re.IGNORECASE)
            if m_latest:
                add_finding(
                    "docker",
                    "MEDIUM",
                    "Mutable `:latest` Base Image Tag",
                    rel_path,
                    _find_line(content, m_latest.start()),
                    "Using `:latest` can silently pull breaking or vulnerable updates during deployment.",
                    f"Line {_find_line(content, m_latest.start())}: `{m_latest.group(0).strip()}`.",
                    "Pin a specific version tag or immutable SHA-256 digest (e.g. `python:3.12-slim`).",
                    ["CIS Docker 4.2"],
                )
            if not re.search(r"^\s*HEALTHCHECK\b", content, re.MULTILINE | re.IGNORECASE):
                add_finding(
                    "docker",
                    "LOW",
                    "Missing Container HEALTHCHECK",
                    rel_path,
                    None,
                    "Your container does not report its health to Docker/orchestrators for automatic recovery.",
                    "No `HEALTHCHECK` directive found in Dockerfile.",
                    "Add `HEALTHCHECK --interval=30s CMD curl -f http://localhost:8000/health || exit 1`.",
                    ["CIS Docker 4.6"],
                )
            m_pipe = re.search(r"(?:curl|wget)[^\n|]+\|\s*(?:sh|bash)\b", content, re.IGNORECASE)
            if m_pipe:
                add_finding(
                    "docker",
                    "HIGH",
                    "Remote Script Piped Directly to Shell (`curl | bash`)",
                    rel_path,
                    _find_line(content, m_pipe.start()),
                    "Downloading and executing remote scripts without checksum verification is a supply-chain risk.",
                    f"Matched pipe-to-shell at line {_find_line(content, m_pipe.start())}.",
                    "Install signed OS packages via `apt-get`/`apk` or verify SHA-256 checksums before execution.",
                    ["OWASP A08:2021"],
                )

        if "compose" in base and ext in {".yml", ".yaml"}:
            has_docker = True
            if re.search(r"privileged\s*:\s*true", content, re.IGNORECASE):
                add_finding(
                    "docker",
                    "CRITICAL",
                    "Privileged Container Mode Enabled",
                    rel_path,
                    None,
                    "A container has full host kernel privileges — a container breakout gives complete host takeover.",
                    "Detected `privileged: true` in Compose stack.",
                    "Remove `privileged: true` and use minimal Linux capabilities (`cap_drop: [ALL]`).",
                    ["CIS Docker 5.4"],
                )
            if "/var/run/docker.sock" in content:
                add_finding(
                    "docker",
                    "CRITICAL",
                    "Docker Socket Mounted Inside Container",
                    rel_path,
                    None,
                    "Mounting `/var/run/docker.sock` gives the container root-equivalent control over the entire host server.",
                    "Detected `/var/run/docker.sock` volume mount in Compose stack.",
                    "Remove the Docker socket mount or isolate behind a read-only socket proxy.",
                    ["CIS Docker 5.31"],
                )
            m_db_port = re.search(r"[\"']?(?:0\.0\.0\.0:)?\d+:(5432|3306|27017|6379)[\"']?", content)
            if m_db_port and "127.0.0.1:" not in m_db_port.group(0):
                add_finding(
                    "database",
                    "HIGH",
                    f"Database Port ({m_db_port.group(1)}) Exposed on All Network Interfaces",
                    rel_path,
                    _find_line(content, m_db_port.start()),
                    "Your database port is exposed publicly instead of being kept private inside the Docker network.",
                    f"Published DB port mapping `{m_db_port.group(0)}` without `127.0.0.1:` bind.",
                    "Remove `ports:` from the database service (use internal Compose networking) or bind strictly to `127.0.0.1:PORT:PORT`.",
                    ["CIS Docker 5.13", "OWASP A05:2021"],
                )

        # --- LEVEL 6: API, CORS & TRANSPORT ---
        if re.search(r"(?:allow_origins\s*=\s*\[\s*[\"']\*[\"']\s*\]|origin\s*:\s*[\"']\*[\"']|Access-Control-Allow-Origin[\"']?\s*[:=]\s*[\"']\*)", content):
            add_finding(
                "network",
                "HIGH",
                "Wildcard CORS Policy (`*`)",
                rel_path,
                None,
                "Allowing any website on the internet to call your API can expose authenticated user data.",
                "Detected wildcard `*` CORS origin policy.",
                "Restrict CORS `allow_origins` strictly to your verified frontend production domain(s).",
                ["OWASP A05:2021", "CWE-942"],
            )
        if re.search(r"^\s*DEBUG\s*=\s*True\b", content, re.MULTILINE) and "test" not in rel_path.lower():
            add_finding(
                "network",
                "MEDIUM",
                "Production Debug Mode Enabled (`DEBUG = True`)",
                rel_path,
                None,
                "Leaving debug mode enabled leaks full stack traces, internal paths, and secrets to attackers.",
                "Found hardcoded `DEBUG = True`.",
                "Load `DEBUG` from environment variables and default strictly to `False` in production.",
                ["OWASP A05:2021"],
            )

    # --- LEVEL 5: DEPENDENCY & SBOM CORRELATION ---
    sbom_components = _extract_sbom_from_bundle(files)
    sbom_report = (
        correlate_sbom_vulnerabilities(sbom_components, offline=offline)
        if sbom_components
        else {"total_vulnerabilities": 0, "kev_24h_alert_count": 0, "findings": [], "sbom_summary": {"total_packages": 0, "by_ecosystem": {}}}
    )
    for vuln in sbom_report.get("findings", [])[:25]:
        sev = str(vuln.get("severity", "HIGH")).upper()
        if sev not in SEVERITY_PENALTY:
            sev = "HIGH"
        add_finding(
            "dependencies",
            sev,
            f"Vulnerable Package: {vuln['package']}=={vuln['version']} ({vuln['advisory_id']})",
            "dependencies",
            None,
            f"Your project uses a version of `{vuln['package']}` with a known public security flaw.",
            f"Ecosystem: {vuln['ecosystem']} · CISA KEV: {'YES' if vuln.get('in_cisa_kev') else 'No'} · SLA: {vuln.get('sla_hours', 72)}h.",
            str(vuln.get("action_required") or f"Upgrade `{vuln['package']}` to the latest patched version."),
            ["OWASP A06:2021", str(vuln["advisory_id"])],
        )

    # --- LEVEL 7: HOSTING READINESS ---
    if has_docker and not has_dockerignore:
        add_finding(
            "readiness",
            "MEDIUM",
            "Missing `.dockerignore` File",
            "Dockerfile",
            None,
            "Without `.dockerignore`, Docker can accidentally copy `.env`, `.git`, and local secrets into your production container image.",
            "Docker configuration detected without a `.dockerignore` file.",
            "Add a `.dockerignore` excluding `.git`, `.env*`, `node_modules`, `.venv`, and `*.sql`.",
            ["CIS Docker 4.9"],
        )
    if has_gitignore and not gitignore_hides_env:
        add_finding(
            "readiness",
            "MEDIUM",
            "`.gitignore` Does Not Exclude `.env` Files",
            ".gitignore",
            None,
            "Your `.gitignore` file does not block `.env`, increasing the risk of leaking production secrets.",
            "`.env` pattern not found in `.gitignore`.",
            "Add `.env` and `.env.*` to `.gitignore`.",
            ["OWASP A02:2021"],
        )
    if not has_health_route_or_check:
        add_finding(
            "readiness",
            "LOW",
            "No Health-Check Endpoint Detected",
            "project",
            None,
            "Hosting platforms use a `/health` endpoint to verify uptime and zero-downtime restarts.",
            "No `/health` route or `HEALTHCHECK` detected across inspected files.",
            "Expose a lightweight `GET /health` endpoint returning `{\"status\": \"ok\"}`.",
            ["NIST CP-10"],
        )

    # --- LEVEL 8: CODE QUALITY, ARCHITECTURE & MAINTAINABILITY STANDARDS ---
    for gf_path, gf_lines in god_files[:3]:
        add_finding(
            "standards",
            "MEDIUM",
            f"Oversized Module / God File ({gf_lines} lines)",
            gf_path,
            None,
            "Very large files mix too many responsibilities, making security reviews slow and future changes error-prone.",
            f"{gf_path} has {gf_lines} lines (recommended threshold: <= 600 lines).",
            "Split into cohesive modules (routes/controllers, services, schemas, repositories) with clear boundaries.",
            ["ISO/IEC 25010", "Clean Architecture"],
        )
    if len(code_files) >= 3 and not has_tests:
        add_finding(
            "standards",
            "MEDIUM",
            "No Automated Test Suite Found",
            "project",
            None,
            "Without automated tests, security fixes and feature updates can silently break authentication or business logic.",
            f"Inspected {len(code_files)} source file(s) with 0 test files (`tests/`, `test_*.py`, `*.test.ts`).",
            "Add unit & integration tests covering auth, RBAC permissions, input validation, and core flows.",
            ["NIST SA-11", "ISO/IEC 25010"],
        )
    if len(code_files) >= 3 and not has_linter_or_type_config:
        add_finding(
            "standards",
            "MEDIUM",
            "Missing Linter / Formatter / Type-Check Configuration",
            "project",
            None,
            "No automated coding-standard rules (Ruff, ESLint, TypeScript config) were found to prevent risky patterns.",
            "None of `pyproject.toml`, `ruff.toml`, `eslint.config.*`, or `tsconfig.json` were found.",
            "Add strict linting and type-checking (`ruff`, `eslint`, `tsconfig.json` with `strict: true`) in CI.",
            ["OWASP SAMM", "Clean Code"],
        )
    if len(code_files) >= 8 and root_code_files >= 8:
        add_finding(
            "standards",
            "MEDIUM",
            "Flat Unstructured Root Directory (Poor Separation of Concerns)",
            "project",
            None,
            "Dumping many source files in one flat folder makes it hard to enforce security boundaries or onboard developers.",
            f"{root_code_files} source files located directly at the project root.",
            "Organize code into layered directories (`src/` or `app/` with `api/`, `services/`, `models/`, `tests/`).",
            ["Clean Architecture"],
        )
    if type_escape_count >= 5:
        add_finding(
            "standards",
            "MEDIUM",
            f"Excessive Type-Safety Bypasses ({type_escape_count} occurrences)",
            "project",
            None,
            "Overusing `any`, `@ts-ignore`, or `# type: ignore` disables compiler safety checks that catch bugs early.",
            f"Detected {type_escape_count} type-escape annotations across source files.",
            "Replace `any` / ignore directives with explicit interfaces, Pydantic schemas, or validated types.",
            ["ISO/IEC 25010"],
        )
    if debt_marker_count >= 3:
        add_finding(
            "standards",
            "LOW",
            f"Unresolved `FIXME` / `HACK` Technical Debt ({debt_marker_count} markers)",
            "project",
            None,
            "Temporary hacks and unresolved FIXMEs often hide incomplete validation or fragile workarounds.",
            f"Found {debt_marker_count} `FIXME`/`HACK`/`XXX` comments in non-test source files.",
            "Review and resolve security-sensitive FIXME/HACK items before public deployment.",
            ["Clean Code"],
        )
    if debug_print_count >= 12:
        add_finding(
            "standards",
            "LOW",
            f"Excessive Debug `console.log` / `print()` Statements ({debug_print_count})",
            "project",
            None,
            "Raw print/console statements clutter logs and can accidentally leak tokens or personal data in production.",
            f"Detected {debug_print_count} raw `console.log`/`print` calls.",
            "Replace raw debug prints with a structured logger that redacts sensitive fields.",
            ["OWASP A09:2021"],
        )
    if len(files) >= 3 and not has_readme:
        add_finding(
            "standards",
            "LOW",
            "Missing `README.md` Project Documentation",
            "project",
            None,
            "Missing setup and architecture documentation slows incident response and makes the project hard to maintain.",
            "No `README.md` found in the uploaded project bundle.",
            "Add a concise `README.md` explaining architecture, environment variables, testing, and deployment steps.",
            ["ISO/IEC 25010"],
        )

    # Score per level & overall
    levels_summary: list[dict[str, Any]] = []
    for level_id, label, desc in LEVEL_DEFS:
        lvl_findings = [f for f in findings if f.level == level_id]
        lvl_penalty = sum(SEVERITY_PENALTY.get(f.severity, 4) for f in lvl_findings)
        lvl_score = max(0, 100 - lvl_penalty)
        lvl_status = (
            "CRITICAL" if any(f.severity == "CRITICAL" for f in lvl_findings)
            else "WARN" if lvl_findings
            else "PASS"
        )
        levels_summary.append({
            "id": level_id,
            "label": label,
            "description": desc,
            "score": lvl_score,
            "status": lvl_status,
            "findings_count": len(lvl_findings),
        })

    overall_score = round(sum(l["score"] for l in levels_summary) / len(levels_summary))
    critical_count = sum(1 for f in findings if f.severity == "CRITICAL")
    high_count = sum(1 for f in findings if f.severity == "HIGH")
    medium_count = sum(1 for f in findings if f.severity == "MEDIUM")
    low_count = sum(1 for f in findings if f.severity == "LOW")

    if critical_count > 0 or overall_score < 55:
        verdict = "BLOCKED — CRITICAL RISKS"
        grade = "F" if overall_score < 45 else "D"
        executive_note = (
            f"Do NOT host this project online yet. BeCyberSmart detected {critical_count} critical and "
            f"{high_count} high-severity security flaws across your code, database, or Docker configuration "
            "that attackers could exploit immediately after launch."
        )
    elif high_count > 0 or overall_score < 80:
        verdict = "FIX BEFORE HOSTING"
        grade = "C" if overall_score < 75 else "B"
        executive_note = (
            f"Your project is functional but has {high_count} high-priority hardening gaps before public hosting. "
            "Resolve the flagged items below and re-upload to achieve Grade A readiness."
        )
    else:
        verdict = "READY TO HOST"
        grade = "A" if overall_score >= 90 else "B"
        executive_note = (
            "All 7 pre-hosting security layers passed with strong hygiene. No critical secrets, code injection flaws, "
            "or dangerous container configurations were detected."
        )

    inferred_name = (
        project_name.strip()
        if project_name and project_name.strip()
        else (uploads[0][0].rsplit(".", 1)[0] if uploads else "Uploaded Project")
    )

    return {
        "scan_id": str(uuid.uuid4()),
        "project_name": inferred_name,
        "scanned_at": datetime.now(UTC).isoformat(),
        "overall_score": overall_score,
        "grade": grade,
        "verdict": verdict,
        "executive_summary": executive_note,
        "detected_stack": stack,
        "bundle_stats": {
            **bundle_meta,
            "sbom_packages_count": len(sbom_components),
            "sbom_vulnerabilities_count": sbom_report.get("total_vulnerabilities", 0),
        },
        "counts": {
            "total": len(findings),
            "critical": critical_count,
            "high": high_count,
            "medium": medium_count,
            "low": low_count,
        },
        "levels": levels_summary,
        "findings": [f.to_dict() for f in findings],
    }
