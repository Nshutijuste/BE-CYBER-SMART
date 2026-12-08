# BeCyberSmart — Bank & Government Sovereign Data-Center Deployment Runbook (Wave 7)

## 1. Compliance & Regulatory Alignment
- **Rwanda Law No. 058/2021** (Protection of Personal Data and Privacy):
  - All sensitive user fields encrypted at rest with **AES-256-GCM** (`FieldCipher`, owner-bound AAD).
  - Extension, Desktop Guard, and Mobile App telemetry is **strictly Zero-PII** (SHA-256 hashes only).
  - Sovereign local AI inference via **Ollama** (`OLLAMA_URL=http://127.0.0.1:11434`) keeps all triage data inside the institutional perimeter.
- **BNR ICT & Cyber Security Guidelines / OWASP ASVS Level 2**:
  - Argon2id password hashing + mandatory TOTP MFA (`2FA`) for administrative & analyst actions.
  - Append-only PostgreSQL `audit_entries` table protected by `audit_entries_block_changes()` trigger + SHA-256 hash chaining.

## 2. Pre-Flight Key Generation (256-bit Minimum)
Generate three distinct 64-hex-character secrets in `.env` (never reuse across keys):
```bash
python3 -c 'import secrets; [print(f"{k}={secrets.token_hex(32)}") for k in ("JWT_SIGNING_KEY","HMAC_SECRET","FIELD_ENCRYPTION_KEY")]'
```
Set `APP_ENV=production` so `Secure` cookies and `Strict-Transport-Security` (HSTS preload) activate automatically.

## 3. Hardened Deployment (Air-Gap / On-Premises)
```bash
docker compose -f infra/hardening/docker-compose.prod.yml up -d --build
```
- PostgreSQL runs on an `internal: true` Docker network with **zero host port exposure**.
- Backend runs as non-root `bcs` (UID `10001`) with `read_only: true`, `cap_drop: [ALL]`, and `no-new-privileges: true`.

## 4. SIEM Integration (Splunk / QRadar / Wazuh / Sentinel)
Authenticate as an MFA-verified `system_admin` or `VIEW_AUDIT_LOG` service account and poll:
- `GET /api/v1/hardening/siem-export?fmt=cef&limit=200` (ArcSight CEF)
- `GET /api/v1/hardening/posture` (Live compliance posture score & audit-chain verification)
- `GET /api/v1/hardening/release-manifest` (Signed Wave 1–7 platform inventory)

## 5. PostgreSQL Encrypted Backup & Restore
```bash
docker exec bcs-db-prod pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB" > bcs_backup_$(date +%F).dump
```
Store dumps on offline encrypted institutional storage and test quarterly restore drills.
