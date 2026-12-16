"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import KineticCard from "@/components/KineticCard";
import { ApiRequestError, deleteJson, getJson, postFormData } from "@/lib/api";

type LevelSummary = {
  id: string;
  label: string;
  description: string;
  score: number;
  status: "PASS" | "WARN" | "CRITICAL";
  findings_count: number;
};

type PreDeployFinding = {
  id: string;
  level: string;
  severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  title: string;
  file_path: string;
  line: number | null;
  plain_english: string;
  technical_detail: string;
  remediation: string;
  standards: string[];
};

type PreDeployReport = {
  scan_id: string;
  project_name: string;
  scanned_at: string;
  overall_score: number;
  grade: string;
  verdict: string;
  executive_summary: string;
  detected_stack: {
    languages: string[];
    frameworks: string[];
    databases: string[];
    containers: string[];
  };
  bundle_stats: {
    files_inspected: number;
    skipped_binary_or_large: number;
    zip_slip_entries_blocked: number;
    upload_bytes: number;
    bundle_modes: string[];
    sbom_packages_count: number;
    sbom_vulnerabilities_count: number;
  };
  counts: {
    total: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
  levels: LevelSummary[];
  findings: PreDeployFinding[];
};

const SEV_STYLE: Record<string, string> = {
  CRITICAL: "border-rose-500/45 bg-rose-500/15 text-rose-700 dark:text-rose-300",
  HIGH: "border-orange-500/45 bg-orange-500/15 text-orange-800 dark:text-orange-300",
  MEDIUM: "border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-300",
  LOW: "border-sky-500/45 bg-sky-500/15 text-sky-700 dark:text-sky-300",
};

const LEVEL_STATUS_STYLE: Record<string, string> = {
  PASS: "border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  WARN: "border-amber-500/45 bg-amber-500/12 text-amber-800 dark:text-amber-300",
  CRITICAL: "border-rose-500/50 bg-rose-500/15 text-rose-700 dark:text-rose-300",
};

const CLIENT_SKIP_DIRS = new Set([
  "node_modules", ".git", ".venv", "venv", "__pycache__", ".next",
  "dist", "build", "target", ".gradle", "vendor", ".idea", ".vscode", "coverage",
]);

const CLIENT_ALLOWED_EXTS = new Set([
  ".zip", ".tar", ".gz", ".tgz",
  ".py", ".js", ".ts", ".tsx", ".jsx", ".mjs", ".cjs",
  ".php", ".rb", ".go", ".java", ".kt", ".cs", ".rs",
  ".sql", ".prisma", ".graphql",
  ".yml", ".yaml", ".json", ".toml", ".ini", ".cfg", ".conf", ".env",
  ".sh", ".bash", ".dockerfile", ".txt", ".md", ".xml", ".properties", ".tf",
]);

function isInspectableClientFile(file: File): boolean {
  const rel = ((file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name).replace(/\\/g, "/");
  const parts = rel.split("/");
  if (parts.slice(0, -1).some((p) => CLIENT_SKIP_DIRS.has(p))) return false;
  const base = (parts[parts.length - 1] || "").toLowerCase();
  if (
    base === "dockerfile" ||
    base.startsWith("dockerfile.") ||
    base === ".env" ||
    base.startsWith(".env.") ||
    base === ".gitignore" ||
    base === ".dockerignore" ||
    base === "makefile" ||
    base === "caddyfile"
  ) {
    return true;
  }
  const dot = base.lastIndexOf(".");
  if (dot < 0) return false;
  return CLIENT_ALLOWED_EXTS.has(base.slice(dot));
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function PreDeployProjectLab() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [skippedLocalCount, setSkippedLocalCount] = useState(0);
  const [projectName, setProjectName] = useState("");
  const [offlineSbom, setOfflineSbom] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [report, setReport] = useState<PreDeployReport | null>(null);
  const [recentScans, setRecentScans] = useState<PreDeployReport[]>([]);
  const [activeLevel, setActiveLevel] = useState<string>("all");

  useEffect(() => {
    void getJson<{ items: PreDeployReport[] }>("/command-center/predeploy-scans")
      .then((res) => {
        if (res.items?.length) {
          setRecentScans(res.items);
          setReport((prev) => prev ?? res.items[0]);
        }
      })
      .catch(() => {
        // ignore initial history load error
      });
  }, []);

  const addFiles = useCallback((incoming: FileList | File[], isFolder = false) => {
    const arr = Array.from(incoming);
    if (!arr.length) return;
    setErrorMsg(null);
    let skipped = 0;
    const filtered = isFolder
      ? arr.filter((f) => {
          const ok = isInspectableClientFile(f);
          if (!ok) skipped += 1;
          return ok;
        })
      : arr;
    if (isFolder) {
      setSkippedLocalCount(skipped);
      const firstRel = (arr[0] as File & { webkitRelativePath?: string }).webkitRelativePath || "";
      const rootFolder = firstRel.split("/")[0];
      if (rootFolder && !projectName) setProjectName(rootFolder);
    }
    setSelectedFiles((prev) => {
      const map = new Map(
        prev.map((f) => [
          `${(f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name}:${f.size}`,
          f,
        ]),
      );
      for (const f of filtered) {
        const key = `${(f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name}:${f.size}`;
        map.set(key, f);
      }
      return Array.from(map.values()).slice(0, 2500);
    });
  }, [projectName]);

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setDragActive(false);
      if (e.dataTransfer.files?.length) {
        addFiles(e.dataTransfer.files);
      }
    },
    [addFiles],
  );

  async function handleRunScan() {
    if (!selectedFiles.length) {
      setErrorMsg("Drop or select a zipped project folder (.zip / .tar.gz) or Docker/SQL files first.");
      return;
    }
    setScanning(true);
    setErrorMsg(null);
    setActiveLevel("all");
    try {
      const fd = new FormData();
      for (const f of selectedFiles) {
        const relName = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
        fd.append("files", f, relName);
      }
      if (projectName.trim()) {
        fd.append("project_name", projectName.trim());
      }
      fd.append("offline", offlineSbom ? "true" : "false");

      const result = await postFormData<PreDeployReport>("/command-center/predeploy-scan", fd);
      setReport(result);
      setRecentScans((prev) => [result, ...prev.filter((r) => r.scan_id !== result.scan_id)].slice(0, 10));
      setSelectedFiles([]);
      setSkippedLocalCount(0);
      setProjectName("");
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setErrorMsg(err.code || `Upload scan failed (HTTP ${err.status})`);
      } else {
        setErrorMsg("Failed to scan uploaded project bundle. Check file size (<50 MB) and try again.");
      }
    } finally {
      setScanning(false);
    }
  }

  async function handleRemoveScan(scanId: string) {
    const remaining = recentScans.filter((s) => s.scan_id !== scanId);
    setRecentScans(remaining);
    if (report?.scan_id === scanId) {
      setReport(remaining[0] ?? null);
      setActiveLevel("all");
    }
    try {
      await deleteJson(`/command-center/predeploy-scans/${encodeURIComponent(scanId)}`);
    } catch {
      // UI already cleaned up
    }
  }

  async function handleClearAllScans() {
    setRecentScans([]);
    setReport(null);
    setActiveLevel("all");
    try {
      await deleteJson("/command-center/predeploy-scans");
    } catch {
      // UI already cleaned up
    }
  }

  function handleExportJson() {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `BeCyberSmart-PreDeploy-${report.project_name.replace(/[^a-zA-Z0-9_-]/g, "_")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const filteredFindings = report
    ? activeLevel === "all"
      ? report.findings
      : report.findings.filter((f) => f.level === activeLevel)
    : [];

  const verdictStyle =
    report?.verdict === "READY TO HOST"
      ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
      : report?.verdict === "FIX BEFORE HOSTING"
        ? "border-amber-500/50 bg-amber-500/15 text-amber-800 dark:text-amber-300"
        : "border-rose-500/55 bg-rose-500/15 text-rose-700 dark:text-rose-300";

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#0066FF] dark:text-[#60a5fa]">
            Pre-Hosting Security &amp; Engineering Standards Sandbox · All 8 Levels
          </p>
          <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Pre-Deployment Project &amp; Docker Audit Lab
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-300">
            Upload or drag-and-drop a zipped project (code + database SQL + configs) or standalone
            Docker / Compose files to test Secrets, Code SAST, Database, Docker Hardening, SBOM
            Dependencies, API/CORS, Hosting Readiness, and Code Quality / Maintainability Standards
            before going live.
          </p>
        </div>

        {recentScans.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Recent Scans:
            </span>
            {recentScans.slice(0, 6).map((s) => {
              const active = report?.scan_id === s.scan_id;
              return (
                <span
                  key={s.scan_id}
                  className={`inline-flex items-center gap-1 rounded-lg border pl-2.5 pr-1.5 py-1 text-xs font-bold transition ${
                    active
                      ? "border-[#0066FF] bg-[#0066FF] text-white"
                      : "border-slate-300 bg-white text-slate-700 hover:border-[#0066FF] dark:border-white/15 dark:bg-[#051638] dark:text-slate-200"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setReport(s);
                      setActiveLevel("all");
                    }}
                    className="cursor-pointer"
                  >
                    {s.project_name} ({s.grade})
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRemoveScan(s.scan_id)}
                    aria-label={`Remove ${s.project_name}`}
                    title="Remove this scan tab"
                    className={`ml-1 cursor-pointer rounded px-1 py-0.5 text-[11px] leading-none transition ${
                      active
                        ? "text-white/80 hover:bg-white/20 hover:text-white"
                        : "text-slate-400 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-300"
                    }`}
                  >
                    ✕
                  </button>
                </span>
              );
            })}
            <button
              type="button"
              onClick={() => void handleClearAllScans()}
              className="cursor-pointer rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1 text-xs font-bold text-rose-700 transition hover:bg-rose-500/20 dark:text-rose-300"
            >
              Clear All
            </button>
          </div>
        )}
      </div>

      {/* DRAG & DROP UPLOAD CARD */}
      <KineticCard className="p-0">
        <div className="p-6 space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              setDragActive(false);
            }}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") fileInputRef.current?.click();
            }}
            className={`cursor-pointer rounded-xl border-2 border-dashed p-8 text-center transition ${
              dragActive
                ? "border-[#0066FF] bg-[#0066FF]/10"
                : "border-slate-300 bg-slate-50/80 hover:border-[#0066FF]/70 hover:bg-blue-50/40 dark:border-sky-400/25 dark:bg-[#001433]/60 dark:hover:border-[#0066FF]"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".zip,.tar,.gz,.tgz,.yml,.yaml,.sql,.env,.json,.txt,.py,.ts,.js,Dockerfile"
              onChange={(e) => {
                if (e.target.files) addFiles(e.target.files, false);
                e.target.value = "";
              }}
              className="hidden"
            />
            <input
              ref={folderInputRef}
              type="file"
              multiple
              {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
              onChange={(e) => {
                if (e.target.files) addFiles(e.target.files, true);
                e.target.value = "";
              }}
              className="hidden"
            />
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-[#00357A] to-[#0066FF] text-white shadow-md">
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 16V4m0 0l-4 4m4-4l4 4M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2" />
              </svg>
            </div>
            <p className="text-base font-bold text-slate-900 dark:text-white">
              Drag &amp; drop your zipped project, database dump, or Docker files here
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              Supports <span className="font-mono font-semibold">.zip</span>,{" "}
              <span className="font-mono font-semibold">.tar.gz</span>,{" "}
              <span className="font-mono font-semibold">Dockerfile</span>,{" "}
              <span className="font-mono font-semibold">docker-compose.yml</span>,{" "}
              <span className="font-mono font-semibold">*.sql</span>, or full unzipped project folders
              (up to 250 MB · Zip-Bomb &amp; Zip-Slip protected · large SQL dumps auto-sampled)
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
                className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-800 shadow-sm hover:border-[#0066FF] dark:border-white/15 dark:bg-[#051638] dark:text-white"
              >
                Choose ZIP / Docker / SQL Files
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  folderInputRef.current?.click();
                }}
                className="cursor-pointer rounded-lg border border-[#0066FF]/40 bg-[#0066FF]/10 px-3.5 py-1.5 text-xs font-bold text-[#0052cc] hover:bg-[#0066FF]/20 dark:text-sky-300"
              >
                Select Full Project Folder (Auto-Skips node_modules / .git)
              </button>
            </div>
          </div>

          {selectedFiles.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-200">
                  {selectedFiles.length} file{selectedFiles.length === 1 ? "" : "s"} ready (
                  {formatBytes(selectedFiles.reduce((acc, f) => acc + f.size, 0))})
                  {skippedLocalCount > 0
                    ? ` · skipped ${skippedLocalCount.toLocaleString()} vendor/media files locally`
                    : ""}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFiles([]);
                    setSkippedLocalCount(0);
                  }}
                  className="cursor-pointer font-bold text-rose-600 hover:underline dark:text-rose-300"
                >
                  Clear Selection
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {selectedFiles.slice(0, 12).map((f) => (
                  <span
                    key={`${(f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name}:${f.size}`}
                    className="inline-flex items-center gap-2 rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-semibold text-blue-900 dark:text-blue-200"
                  >
                    <span className="font-mono">{f.name}</span>
                    <span className="opacity-70">({formatBytes(f.size)})</span>
                  </span>
                ))}
                {selectedFiles.length > 12 && (
                  <span className="inline-flex items-center rounded-lg border border-slate-300 bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600 dark:border-white/15 dark:bg-white/10 dark:text-slate-300">
                    +{selectedFiles.length - 12} more files
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="Optional project name (e.g. Kigali Hospital Portal v2)"
              className="min-w-[240px] flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0066FF] focus:outline-none dark:border-white/15 dark:bg-[#001433] dark:text-white"
            />
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={offlineSbom}
                onChange={(e) => setOfflineSbom(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-[#0066FF]"
              />
              Air-Gapped Offline SBOM
            </label>
            <button
              type="button"
              disabled={scanning || selectedFiles.length === 0}
              onClick={() => void handleRunScan()}
              className="rounded-lg bg-gradient-to-r from-[#00357A] to-[#0066FF] px-5 py-2.5 text-sm font-bold text-white shadow-md transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {scanning ? "Auditing All 8 Levels…" : "Run 8-Level Pre-Hosting Audit →"}
            </button>
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}
        </div>
      </KineticCard>

      {/* AUDIT RESULTS DASHBOARD */}
      {report && (
        <div className="space-y-5">
          {/* EXECUTIVE VERDICT + DETECTED STACK */}
          <KineticCard className="p-0">
            <div className="p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
                      {report.project_name}
                    </h3>
                    <span className={`rounded-full border px-3 py-0.5 text-xs font-extrabold ${verdictStyle}`}>
                      {report.verdict}
                    </span>
                    <span className="rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-bold text-slate-700 dark:border-white/15 dark:bg-white/10 dark:text-slate-200">
                      Grade {report.grade} · {report.overall_score}/100
                    </span>
                  </div>
                  <p className="max-w-3xl text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                    {report.executive_summary}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:border-[#0066FF] dark:border-white/15 dark:bg-[#051638] dark:text-white"
                  >
                    Export JSON Report
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReport(null);
                      setActiveLevel("all");
                    }}
                    className="cursor-pointer rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 hover:border-slate-400 hover:bg-slate-200 dark:border-white/15 dark:bg-white/10 dark:text-slate-200"
                  >
                    Close Report
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRemoveScan(report.scan_id)}
                    className="cursor-pointer rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-500/20 dark:text-rose-300"
                  >
                    Remove Scan
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-slate-500 dark:text-slate-400">
                  Inspected: {report.bundle_stats.files_inspected} files · {report.bundle_stats.sbom_packages_count} packages
                </span>
                {[
                  ...report.detected_stack.frameworks,
                  ...report.detected_stack.databases,
                  ...report.detected_stack.containers,
                  ...report.detected_stack.languages,
                ].map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 font-semibold text-blue-800 dark:text-blue-200"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </KineticCard>

          {/* 8-LEVEL CLICKABLE SECURITY & CODING STANDARDS MATRIX */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {report.levels.map((lvl) => {
              const selected = activeLevel === lvl.id;
              return (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => setActiveLevel(selected ? "all" : lvl.id)}
                  className={`rounded-xl border p-3.5 text-left transition ${
                    selected
                      ? "border-[#0066FF] bg-[#0066FF]/10 ring-2 ring-[#0066FF]/40"
                      : "border-slate-200 bg-white hover:border-[#0066FF]/60 dark:border-white/10 dark:bg-[#03112B]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold border ${LEVEL_STATUS_STYLE[lvl.status]}`}>
                      {lvl.status}
                    </span>
                    <span className="font-mono text-xs font-extrabold text-slate-900 dark:text-white">
                      {lvl.score}/100
                    </span>
                  </div>
                  <div className="mt-2 text-xs font-bold text-slate-900 dark:text-white">
                    {lvl.label}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {lvl.findings_count} issue{lvl.findings_count === 1 ? "" : "s"}
                  </div>
                </button>
              );
            })}
          </div>

          {/* FINDINGS LIST */}
          <KineticCard className="p-0">
            <div className="p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  {activeLevel === "all"
                    ? `All Pre-Hosting Findings (${filteredFindings.length})`
                    : `${report.levels.find((l) => l.id === activeLevel)?.label} Findings (${filteredFindings.length})`}
                </h4>
                {activeLevel !== "all" && (
                  <button
                    type="button"
                    onClick={() => setActiveLevel("all")}
                    className="text-xs font-bold text-[#0066FF] hover:underline"
                  >
                    Show All 8 Levels
                  </button>
                )}
              </div>

              {filteredFindings.length === 0 ? (
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-sm font-semibold text-emerald-800 dark:text-emerald-200">
                  ✓ Zero security flaws found in this layer — ready for production hardening.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredFindings.map((f) => (
                    <div
                      key={f.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-white/10 dark:bg-[#001433]/80"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded border px-2 py-0.5 text-[10px] font-extrabold ${SEV_STYLE[f.severity]}`}>
                          {f.severity}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {f.file_path}
                          {f.line ? `:${f.line}` : ""}
                        </span>
                        {f.standards.map((std) => (
                          <span
                            key={std}
                            className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:border-white/15 dark:bg-white/5 dark:text-slate-300"
                          >
                            {std}
                          </span>
                        ))}
                      </div>
                      <h5 className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white">
                        {f.title}
                      </h5>
                      <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                        <strong className="text-slate-900 dark:text-white">Plain-English Impact:</strong>{" "}
                        {f.plain_english}
                      </p>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        <strong className="text-slate-800 dark:text-slate-100">Technical Evidence:</strong>{" "}
                        {f.technical_detail}
                      </p>
                      <p className="mt-1.5 rounded-lg border border-blue-500/25 bg-blue-500/10 px-3 py-1.5 text-xs font-semibold text-blue-900 dark:text-blue-200">
                        Fix Before Hosting: {f.remediation}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </KineticCard>
        </div>
      )}
    </section>
  );
}
