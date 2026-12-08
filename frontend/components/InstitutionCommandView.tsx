"use client";

import { useEffect, useState } from "react";
import InstitutionAssetsDrawer from "@/components/InstitutionAssetsDrawer";
import KineticCard from "@/components/KineticCard";
import type { ScopeInstitution } from "@/components/WorkspaceScopeBar";
import { ApiRequestError, postJson } from "@/lib/api";

type ScanResponse = {
  institution_id: string;
  domain: string;
  score: number;
  grade: string;
  checks: {
    id: string;
    label: string;
    passed: boolean;
    detail: string;
    recommendation: string;
  }[];
  proof_of_impact: {
    generated_at: string;
    organization_profile?: {
      detected_sector: string;
      system_purpose_note: string;
      executive_plain_summary: string;
      plain_english_findings: string[];
    };
    blast_radius_summary: string;
    dns_evidence: {
      resolved_ips?: string[];
      mx_records?: string[];
      root_txt_records: string[];
      dmarc_txt_records: string[];
      spf_present: boolean;
      dmarc_present: boolean;
      email_spoofing_verdict: string;
    };
    http_evidence: {
      url: string;
      reachable: boolean;
      http_status?: number | null;
      page_title?: string;
      missing_security_headers: string[];
    };
    remediation_steps: string[];
    recommended_verifiers?: {
      name: string;
      purpose: string;
      url: string;
      recommended_now: boolean;
    }[];
  } | null;
};

function scoreBarTone(score: number): string {
  if (score >= 90) return "bg-gradient-to-r from-[#15803d] via-[#16A34A] to-[#4ade80]";
  if (score >= 80) return "bg-gradient-to-r from-[#1D64EC] via-[#2563EB] to-[#60a5fa]";
  if (score >= 65) return "bg-gradient-to-r from-[#c26105] via-[#F5820D] to-[#ffb454]";
  return "bg-gradient-to-r from-[#b91c1c] via-[#E53935] to-[#f87171]";
}

export default function InstitutionCommandView({
  institution,
}: {
  institution: ScopeInstitution;
}) {
  const [scan, setScan] = useState<ScanResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function runScan(instId: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await postJson<ScanResponse>(`/institutions/${instId}/security-scan`);
      setScan(res);
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : "Could not load institution security scan.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    postJson<ScanResponse>(`/institutions/${institution.id}/security-scan`)
      .then((res) => {
        if (active) {
          setScan(res);
          setError(null);
        }
      })
      .catch((e) => {
        if (active) {
          setError(e instanceof ApiRequestError ? e.message : "Could not load institution scan.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [institution.id]);

  const proof = scan?.proof_of_impact ?? null;

  return (
    <div className="space-y-6">
      <KineticCard className="p-6">
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="bcs-badge">Institution Command Scope · {institution.domain}</span>
            <h2 className="mt-2 font-display text-2xl font-extrabold text-slate-950 dark:text-white">
              {institution.name}
            </h2>
            <p className="text-[13.5px] text-slate-600 dark:text-slate-300">
              Verified Domain: <span className="font-mono font-bold">{institution.domain}</span> · Contact:{" "}
              {institution.contact_email}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <a
              href={`/api/v1/institutions/${institution.id}/proof-of-impact/pdf`}
              className="inline-flex items-center rounded-[8px] border border-slate-300 bg-white px-4 py-2 text-[13.5px] font-bold text-slate-800 shadow-xs hover:bg-slate-100 dark:border-sky-400/35 dark:bg-[#0a2a5e] dark:text-white dark:hover:bg-[#113d82] transition-colors"
            >
              Download Proof PDF
            </a>
            <button
              type="button"
              onClick={() => void runScan(institution.id)}
              disabled={loading}
              className="bcs-btn-primary bcs-sheen cursor-pointer px-4 py-2 text-[13.5px] font-bold disabled:opacity-60"
            >
              {loading ? "Scanning…" : "Run Live Rescan"}
            </button>
          </div>
        </div>
      </KineticCard>

      {error && (
        <p role="alert" className="rounded-[8px] border border-rose-500/40 bg-rose-50 p-4 text-[14px] font-semibold text-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
          {error}
        </p>
      )}

      {loading && !scan ? (
        <div className="rounded-[8px] border border-slate-300 bg-white p-8 text-center text-[14px] text-slate-600 dark:border-sky-400/20 dark:bg-[#051a3f] dark:text-slate-300">
          Running live DNS &amp; HTTPS posture scan for {institution.domain}…
        </div>
      ) : scan ? (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <KineticCard className="p-5">
              <div className="relative z-10 space-y-2">
                <p className="text-[12px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  External Posture Score
                </p>
                <p className="font-display text-3xl font-extrabold text-slate-950 dark:text-white">
                  {scan.score}% · Grade {scan.grade}
                </p>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                  <div
                    style={{ width: `${scan.score}%` }}
                    className={`h-full rounded-full ${scoreBarTone(scan.score)}`}
                  />
                </div>
              </div>
            </KineticCard>

            <KineticCard className="p-5">
              <div className="relative z-10 space-y-1.5">
                <p className="text-[12px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Detected Organization Sector
                </p>
                <p className="font-display text-lg font-extrabold text-slate-950 dark:text-white">
                  {proof?.organization_profile?.detected_sector ?? "Verified Domain"}
                </p>
                <p className="font-mono text-[12px] text-slate-500 dark:text-slate-300">
                  IP(s): {proof?.dns_evidence.resolved_ips?.join(", ") || "none"}
                </p>
              </div>
            </KineticCard>

            <KineticCard className="p-5">
              <div className="relative z-10 space-y-1.5">
                <p className="text-[12px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Controls Passed
                </p>
                <p className="font-display text-3xl font-extrabold text-slate-950 dark:text-white">
                  {scan.checks.filter((c) => c.passed).length} / {scan.checks.length}
                </p>
                <p className="text-[12.5px] text-slate-500 dark:text-slate-300">
                  HTTP {proof?.http_evidence.http_status ?? "Unreachable"} ·{" "}
                  {proof?.http_evidence.page_title || scan.domain}
                </p>
              </div>
            </KineticCard>
          </div>

          {proof?.organization_profile && (
            <div className="rounded-[8px] border border-[#1D64EC]/35 bg-white p-5 shadow-sm dark:border-sky-400/25 dark:bg-[#051a3f] space-y-2.5">
              <p className="text-[13px] font-extrabold uppercase tracking-wider text-[#1D64EC] dark:text-sky-300">
                Formal Executive Briefing
              </p>
              <p className="text-[14.5px] text-slate-900 dark:text-white">
                {proof.organization_profile.system_purpose_note}
              </p>
              <ul className="list-disc space-y-1 pl-5 text-[13.5px] text-slate-700 dark:text-slate-200">
                {proof.organization_profile.plain_english_findings.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {scan.checks.map((chk) => (
              <div
                key={chk.id}
                className="rounded-[8px] border border-slate-300/90 bg-white p-5 shadow-sm dark:border-sky-400/20 dark:bg-[#051a3f] space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[15px] font-extrabold text-slate-950 dark:text-white">
                    {chk.label}
                  </p>
                  <span
                    className={`rounded-[6px] px-2.5 py-0.5 text-[11.5px] font-extrabold uppercase ${
                      chk.passed
                        ? "bg-[#16A34A]/15 text-[#15803d] dark:text-[#4ade80]"
                        : "bg-[#E53935]/15 text-[#c62828] dark:text-[#fca5a5]"
                    }`}
                  >
                    {chk.passed ? "PASS" : "FAIL"}
                  </span>
                </div>
                <p className="text-[13.5px] text-slate-600 dark:text-slate-300">{chk.detail}</p>
                {!chk.passed && (
                  <p className="text-[13px] font-semibold text-[#c26105] dark:text-[#ffb454]">
                    Fix: {chk.recommendation}
                  </p>
                )}
              </div>
            ))}
          </div>
          {proof?.recommended_verifiers && proof.recommended_verifiers.length > 0 && (
            <div className="rounded-[8px] border border-slate-300/90 bg-white p-5 shadow-sm dark:border-sky-400/20 dark:bg-[#051a3f] space-y-3">
              <p className="text-[13px] font-extrabold uppercase tracking-wider text-slate-800 dark:text-sky-200">
                Recommended External Defensive Verifiers ({institution.domain})
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {proof.recommended_verifiers.map((v) => (
                  <a
                    key={v.name}
                    href={v.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group rounded-[8px] border border-slate-200 bg-slate-50 p-3.5 transition-all hover:border-[#0066ff]/50 hover:bg-white dark:border-sky-400/20 dark:bg-[#08224e] dark:hover:bg-[#0f3470]"
                  >
                    <p className="text-[13.5px] font-extrabold text-slate-950 dark:text-white">
                      {v.name} ↗
                    </p>
                    <p className="mt-1 text-[12px] text-slate-600 dark:text-slate-300">{v.purpose}</p>
                  </a>
                ))}
              </div>
            </div>
          )}
        </>
      ) : null}

      <InstitutionAssetsDrawer
        institutionId={institution.id}
        institutionName={institution.name}
        domain={institution.domain}
      />
    </div>
  );
}
