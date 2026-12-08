"use client";

import { type FormEvent, useEffect, useState } from "react";
import { ApiRequestError, getJson, postJson } from "@/lib/api";

type PrelaunchCheck = {
  id: string;
  severity: string;
  passed: boolean;
  title: string;
  detail: string;
  fix: string;
};

type PrelaunchResult = {
  project_name: string;
  planned_domain: string;
  detected_architecture: string[];
  score: number;
  grade: string;
  verdict: "READY_TO_PUBLISH" | "BLOCKED_FIX_BEFORE_LAUNCH";
  checks: PrelaunchCheck[];
  dns_launch_blueprint: string[];
};

const inputClass =
  "w-full rounded-[8px] border border-slate-300 bg-slate-50 px-4 py-3 text-[14.5px] text-slate-900 placeholder-slate-400 focus:border-[#004181] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#004181] dark:border-white/15 dark:bg-[#001433] dark:text-white dark:placeholder-slate-400 dark:focus:border-brand-lime dark:focus:ring-brand-lime";

function scoreBarTone(score: number): string {
  if (score >= 90) return "bg-gradient-to-r from-[#15803d] via-[#16A34A] to-[#4ade80]";
  if (score >= 80) return "bg-gradient-to-r from-[#1D64EC] via-[#2563EB] to-[#60a5fa]";
  if (score >= 65) return "bg-gradient-to-r from-[#c26105] via-[#F5820D] to-[#ffb454]";
  return "bg-gradient-to-r from-[#b91c1c] via-[#E53935] to-[#f87171]";
}

export default function PrelaunchGatePanel() {
  const [authorized, setAuthorized] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [plannedDomain, setPlannedDomain] = useState("");
  const [stagingUrl, setStagingUrl] = useState("");
  const [configOrHtml, setConfigOrHtml] = useState("");
  const [dependenciesText, setDependenciesText] = useState("");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<PrelaunchResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getJson<{ permissions: string[]; mfa_verified: boolean }>("/me")
      .then((me) => {
        if (active && me.permissions?.includes("manage_institution") && me.mfa_verified) {
          setAuthorized(true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (projectName.trim().length < 2) return;
    setRunning(true);
    setError(null);
    try {
      const res = await postJson<PrelaunchResult>("/institutions/prelaunch-check", {
        project_name: projectName.trim(),
        planned_domain: plannedDomain.trim() || null,
        staging_url: stagingUrl.trim() || null,
        config_or_html: configOrHtml,
        dependencies_text: dependenciesText,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not complete pre-launch check.");
    } finally {
      setRunning(false);
    }
  }

  if (!authorized) return null;

  return (
    <section className="lg:col-span-12 space-y-6">
      <div className="rounded-[8px] border border-slate-300/90 bg-white p-6 sm:p-7 shadow-[0_14px_34px_-12px_rgba(0,41,102,0.22),0_4px_12px_-4px_rgba(15,23,42,0.12)] dark:border-sky-400/22 dark:bg-[#051a3f] dark:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.85),0_0_0_1px_rgba(56,189,248,0.12)] space-y-5">
        <div>
          <span className="bcs-badge">DevSecOps · Pre-DNS &amp; Unpublished Site Gate</span>
          <h2 className="mt-2 font-display text-xl sm:text-2xl font-extrabold text-slate-950 dark:text-white">
            Pre-Launch Security Gate (Before Publishing)
          </h2>
          <p className="mt-1 text-[14px] text-slate-600 dark:text-slate-300">
            Audit a staging/preview URL, config/HTML snippet, or dependency manifest (package.json / requirements.txt) before buying DNS or going live. Passively detects your stack and generates a Go / No-Go verdict plus launch-day DNS records.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
            <input
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="Project / App Name (e.g. Kigali Clinic Portal)"
              className={inputClass}
              required
            />
            <input
              type="text"
              value={plannedDomain}
              onChange={(e) => setPlannedDomain(e.target.value)}
              placeholder="Planned Domain (optional, e.g. kigaliclinic.rw)"
              className={inputClass}
            />
            <input
              type="url"
              value={stagingUrl}
              onChange={(e) => setStagingUrl(e.target.value)}
              placeholder="Staging Preview URL (optional, https://...)"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            <textarea
              rows={4}
              value={configOrHtml}
              onChange={(e) => setConfigOrHtml(e.target.value)}
              placeholder="Optional: Paste nginx.conf, next.config, .env.example, or HTML source to scan for leaked secrets, DEBUG=true, or wildcard CORS..."
              className={`${inputClass} font-mono text-[13px]`}
            />
            <textarea
              rows={4}
              value={dependenciesText}
              onChange={(e) => setDependenciesText(e.target.value)}
              placeholder="Optional: Paste package.json or requirements.txt to check dependency pinning before launch..."
              className={`${inputClass} font-mono text-[13px]`}
            />
          </div>

          {error && (
            <p role="alert" className="rounded-[8px] border border-rose-500/40 bg-rose-50 px-4 py-2.5 text-[13.5px] font-semibold text-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={running || projectName.trim().length < 2}
            className="bcs-btn-primary bcs-sheen cursor-pointer px-6 py-3 text-[14.5px] font-bold disabled:opacity-50"
          >
            {running ? "Running Pre-Launch Gate…" : "Run Pre-Launch Security Check"}
          </button>
        </form>

        {result && (
          <div className="mt-4 space-y-5 border-t border-slate-200 pt-5 dark:border-sky-400/15">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="font-display text-xl font-extrabold text-slate-950 dark:text-white">
                    {result.project_name} — {result.score}% (Grade {result.grade})
                  </h3>
                  <span
                    className={`rounded-[6px] px-3 py-1 text-[12px] font-extrabold uppercase ${
                      result.verdict === "READY_TO_PUBLISH"
                        ? "bg-[#16A34A] text-white"
                        : "bg-[#E53935] text-white"
                    }`}
                  >
                    {result.verdict === "READY_TO_PUBLISH"
                      ? "READY TO PUBLISH"
                      : "BLOCKED — FIX BEFORE LAUNCH"}
                  </span>
                </div>
                <p className="mt-1 text-[13.5px] text-slate-600 dark:text-slate-300">
                  Detected Architecture:{" "}
                  <strong className="text-slate-900 dark:text-sky-200">
                    {result.detected_architecture.join(", ")}
                  </strong>
                </p>
              </div>
              <div className="w-full sm:w-56">
                <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                  <div
                    style={{ width: `${result.score}%` }}
                    className={`h-full rounded-full ${scoreBarTone(result.score)}`}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {result.checks.map((chk) => (
                <div
                  key={chk.id}
                  className="rounded-[8px] border border-slate-200 bg-slate-50 p-4 dark:border-sky-400/18 dark:bg-[#08224e] space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[14.5px] font-extrabold text-slate-950 dark:text-white">
                      {chk.title}
                    </span>
                    <span
                      className={`rounded-[6px] px-2 py-0.5 text-[11px] font-extrabold uppercase ${
                        chk.passed
                          ? "bg-[#16A34A]/15 text-[#15803d] dark:text-[#4ade80]"
                          : "bg-[#E53935]/15 text-[#c62828] dark:text-[#fca5a5]"
                      }`}
                    >
                      {chk.passed ? "PASS" : chk.severity}
                    </span>
                  </div>
                  <p className="text-[13.5px] text-slate-600 dark:text-slate-300">{chk.detail}</p>
                  {!chk.passed && chk.fix && (
                    <p className="text-[13px] font-semibold text-[#c26105] dark:text-[#ffb454]">
                      Fix: {chk.fix}
                    </p>
                  )}
                </div>
              ))}
            </div>

            <div className="rounded-[8px] border border-[#1D64EC]/35 bg-[#1D64EC]/8 p-4 space-y-2 dark:border-sky-400/25 dark:bg-[#08224e]">
              <p className="text-[13px] font-extrabold uppercase tracking-wider text-[#1D64EC] dark:text-sky-300">
                Launch-Day DNS Blueprint for {result.planned_domain}
              </p>
              <pre className="overflow-x-auto rounded-[6px] bg-slate-900 p-3 font-mono text-[12px] text-sky-200">
                {result.dns_launch_blueprint.join("\n")}
              </pre>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
