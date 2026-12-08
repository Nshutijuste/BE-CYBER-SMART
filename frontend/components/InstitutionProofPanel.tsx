"use client";

import { useEffect, useState } from "react";
import InstitutionAssetsDrawer from "@/components/InstitutionAssetsDrawer";
import { ApiRequestError, getJson, postJson } from "@/lib/api";

type InstitutionRow = {
  id: string;
  name: string;
  domain: string;
  contact_email: string;
  domain_verified: boolean;
  approval_status: string;
  created_at: string;
};

type CheckItem = {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
  recommendation: string;
};

type ProofOfImpact = {
  generated_at: string;
  consent_verified: boolean;
  organization_profile?: {
    detected_sector: string;
    system_purpose_note: string;
    executive_plain_summary: string;
    plain_english_findings: string[];
  };
  blast_radius_summary: string;
  dns_evidence: {
    domain: string;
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
    meta_description?: string;
    captured_headers: Record<string, string>;
    missing_security_headers: string[];
  };
  tables_summary: {
    table_name: string;
    row_count: number;
    contents_summary: string;
  }[];
  exposed_users: {
    id: string;
    email: string | null;
    phone: string | null;
    role: string;
    is_active: boolean;
    mfa_enabled: boolean;
    password_status: string;
    created_at: string;
  }[];
  remediation_steps: string[];
  recommended_verifiers?: {
    name: string;
    purpose: string;
    url: string;
    recommended_now: boolean;
  }[];
};

type ScanResult = {
  institution_id: string;
  domain: string;
  score: number;
  grade: string;
  checks: CheckItem[];
  proof_of_impact: ProofOfImpact | null;
};

function scoreBarTone(score: number): string {
  if (score >= 90) return "bg-gradient-to-r from-[#15803d] via-[#16A34A] to-[#4ade80]";
  if (score >= 80) return "bg-gradient-to-r from-[#1D64EC] via-[#2563EB] to-[#60a5fa]";
  if (score >= 65) return "bg-gradient-to-r from-[#c26105] via-[#F5820D] to-[#ffb454]";
  return "bg-gradient-to-r from-[#b91c1c] via-[#E53935] to-[#f87171]";
}

function csrfToken(): string | undefined {
  return document.cookie
    .split("; ")
    .find((c) => c.startsWith("csrf_token="))
    ?.split("=")[1];
}

export default function InstitutionProofPanel() {
  const [authorized, setAuthorized] = useState(false);
  const [canApprove, setCanApprove] = useState(false);
  const [institutions, setInstitutions] = useState<InstitutionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanningId, setScanningId] = useState<string | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [managingId, setManagingId] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getJson<{ permissions: string[]; mfa_verified: boolean }>("/me")
      .then((me) => {
        if (!active) return;
        const perms = me.permissions || [];
        if (perms.includes("manage_institution") && me.mfa_verified) {
          setAuthorized(true);
          setCanApprove(perms.includes("manage_users"));
          getJson<InstitutionRow[]>("/institutions/verified")
            .then((rows) => {
              if (active) setInstitutions(rows);
            })
            .catch(() => {})
            .finally(() => {
              if (active) setLoading(false);
            });
        } else {
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleApprove(instId: string) {
    setApprovingId(instId);
    setError(null);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      const csrf = csrfToken();
      if (csrf) headers["X-CSRF-Token"] = csrf;
      const res = await fetch(`/api/v1/institutions/${instId}/approval`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ approval_status: "approved", confirm_consent: true }),
      });
      if (!res.ok) throw new Error("Could not approve institution.");
      const updated = (await res.json()) as InstitutionRow;
      setInstitutions((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Approval failed.");
    } finally {
      setApprovingId(null);
    }
  }

  async function handleAdminVerifyDns(instId: string) {
    setVerifyingId(instId);
    setError(null);
    try {
      const updated = await postJson<InstitutionRow>(`/institutions/${instId}/admin-verify-domain`);
      setInstitutions((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : "Could not confirm DNS verification.");
    } finally {
      setVerifyingId(null);
    }
  }

  async function handleDelete(inst: InstitutionRow) {
    if (!window.confirm(`Remove institution "${inst.name}" (${inst.domain})? This cannot be undone.`)) {
      return;
    }
    setDeletingId(inst.id);
    setError(null);
    try {
      await postJson(`/institutions/${inst.id}/delete`);
      setInstitutions((prev) => prev.filter((row) => row.id !== inst.id));
      if (scanResult?.institution_id === inst.id) {
        setScanResult(null);
      }
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : "Could not remove institution.");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleScan(inst: InstitutionRow) {
    setScanningId(inst.id);
    setError(null);
    try {
      const res = await postJson<ScanResult>(`/institutions/${inst.id}/security-scan`);
      setScanResult(res);
    } catch (e) {
      setError(
        e instanceof ApiRequestError
          ? e.message
          : "Security scan is restricted to domain-verified, approved institutions.",
      );
    } finally {
      setScanningId(null);
    }
  }

  if (!authorized) return null;

  const proof = scanResult?.proof_of_impact ?? null;

  return (
    <section className="lg:col-span-12 space-y-6 pt-2">
      <div className="rounded-[8px] border border-slate-300/90 bg-white p-6 sm:p-7 shadow-[0_14px_34px_-12px_rgba(0,41,102,0.22),0_4px_12px_-4px_rgba(15,23,42,0.12)] dark:border-sky-400/22 dark:bg-[#051a3f] dark:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.85),0_0_0_1px_rgba(56,189,248,0.12)] space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="bcs-badge">Authorized Scope · Consent-Gated</span>
            <h2 className="mt-2 font-display text-xl sm:text-2xl font-extrabold text-slate-950 dark:text-white">
              Verified Institutions Security Scan &amp; Proof of Impact
            </h2>
            <p className="mt-1 text-[14px] text-slate-600 dark:text-slate-300">
              Run live DNS, HTTPS, and password-safe database exposure proofs for domain-verified, approved institutions.
            </p>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-[8px] border border-rose-500/40 bg-rose-50 px-4 py-3 text-[14px] font-semibold text-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
          >
            {error}
          </p>
        )}

        {loading ? (
          <p className="text-[14px] text-slate-500 dark:text-slate-400">Loading institutions…</p>
        ) : institutions.length === 0 ? (
          <p className="rounded-[8px] border border-dashed border-slate-300 p-5 text-[14px] text-slate-600 dark:border-white/15 dark:text-slate-400">
            No institutions registered yet. Register an institution above, complete DNS TXT proof, and approve it to run a live Proof-of-Impact scan.
          </p>
        ) : (
          <div className="space-y-3">
            {institutions.map((row) => {
              const ready = row.domain_verified && row.approval_status === "approved";
              const isManaging = managingId === row.id;
              return (
                <div
                  key={row.id}
                  className="rounded-[8px] border border-slate-200 bg-slate-50 p-4 dark:border-sky-400/18 dark:bg-[#08224e]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[15px] font-extrabold text-slate-950 dark:text-white">
                        {row.name}
                      </span>
                      <span className="font-mono text-[13px] font-semibold text-[#004197] dark:text-sky-300">
                        {row.domain}
                      </span>
                      <span
                        className={`rounded-[6px] border px-2 py-0.5 text-[11.5px] font-bold uppercase ${
                          row.domain_verified
                            ? "border-[#16A34A]/50 bg-[#16A34A]/15 text-[#15803d] dark:text-[#4ade80]"
                            : "border-[#F5820D]/50 bg-[#F5820D]/15 text-[#c26105] dark:text-[#ffb454]"
                        }`}
                      >
                        {row.domain_verified ? "DNS Verified" : "DNS Pending"}
                      </span>
                      <span
                        className={`rounded-[6px] border px-2 py-0.5 text-[11.5px] font-bold uppercase ${
                          row.approval_status === "approved"
                            ? "border-[#1D64EC]/50 bg-[#1D64EC]/15 text-[#1D64EC] dark:text-[#60a5fa]"
                            : "border-slate-400/40 bg-slate-500/10 text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        {row.approval_status}
                      </span>
                    </div>
                    <p className="text-[13px] text-slate-600 dark:text-slate-300">
                      Contact: {row.contact_email}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {canApprove && !row.domain_verified && (
                      <button
                        type="button"
                        onClick={() => void handleAdminVerifyDns(row.id)}
                        disabled={verifyingId === row.id}
                        className="cursor-pointer rounded-[8px] border border-[#F5820D]/55 bg-[#F5820D]/12 px-4 py-2 text-[13.5px] font-bold text-[#c26105] hover:bg-[#F5820D]/22 dark:text-[#ffb454] disabled:opacity-50"
                      >
                        {verifyingId === row.id ? "Confirming…" : "Confirm DNS (Admin)"}
                      </button>
                    )}
                    {canApprove && row.approval_status !== "approved" && (
                      <button
                        type="button"
                        onClick={() => void handleApprove(row.id)}
                        disabled={approvingId === row.id}
                        className="cursor-pointer rounded-[8px] border border-[#16A34A]/50 bg-[#16A34A]/12 px-4 py-2 text-[13.5px] font-bold text-[#15803d] hover:bg-[#16A34A]/22 dark:text-[#4ade80] disabled:opacity-50"
                      >
                        {approvingId === row.id ? "Approving…" : "Approve (Consent Confirmed)"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleScan(row)}
                      disabled={!ready || scanningId === row.id}
                      className="bcs-btn-primary bcs-sheen cursor-pointer px-4 py-2 text-[13.5px] font-bold disabled:cursor-not-allowed disabled:opacity-45"
                      title={ready ? "Run live security scan & proof of impact" : "Requires DNS Verified + Approved"}
                    >
                      {scanningId === row.id ? "Scanning & Gathering Proof…" : "Run Scan & Proof of Impact"}
                    </button>
                    {ready && (
                      <>
                        <button
                          type="button"
                          onClick={() => setManagingId(isManaging ? null : row.id)}
                          className="cursor-pointer rounded-[8px] border border-[#1D64EC]/45 bg-[#1D64EC]/10 px-4 py-2 text-[13.5px] font-bold text-[#1D64EC] hover:bg-[#1D64EC]/20 dark:border-sky-400/35 dark:bg-sky-400/12 dark:text-sky-200 dark:hover:bg-sky-400/22 transition-colors"
                        >
                          {isManaging ? "Hide Senders & Alerts" : "Senders & Alerts"}
                        </button>
                        <a
                          href={`/api/v1/institutions/${row.id}/proof-of-impact/pdf`}
                          className="inline-flex items-center rounded-[8px] border border-slate-300 bg-white px-4 py-2 text-[13.5px] font-bold text-slate-800 shadow-xs hover:bg-slate-100 dark:border-sky-400/35 dark:bg-[#0a2a5e] dark:text-white dark:hover:bg-[#113d82] transition-colors"
                        >
                          Download Proof PDF
                        </a>
                      </>
                    )}
                    {canApprove && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(row)}
                        disabled={deletingId === row.id}
                        className="cursor-pointer rounded-[8px] border border-[#E53935]/50 bg-[#E53935]/10 px-3.5 py-2 text-[13px] font-bold text-[#c62828] hover:bg-[#E53935]/20 dark:text-[#fca5a5] disabled:opacity-50 transition-colors"
                      >
                        {deletingId === row.id ? "Removing…" : "Remove"}
                      </button>
                    )}
                  </div>
                  </div>
                  {ready && isManaging && (
                    <InstitutionAssetsDrawer
                      institutionId={row.id}
                      institutionName={row.name}
                      domain={row.domain}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {scanResult && proof && (
        <div className="rounded-[8px] border border-slate-300/90 bg-white p-6 sm:p-8 shadow-[0_18px_40px_-14px_rgba(0,41,102,0.28)] dark:border-sky-400/25 dark:bg-[#051a3f] dark:shadow-[0_22px_48px_-14px_rgba(0,0,0,0.9)] space-y-6">
          {/* Score Header */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-sky-400/15">
            <div>
              <span className="text-[12px] font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-300">
                Live Proof-of-Impact Report · Passwords Strictly Hidden
              </span>
              <h3 className="mt-1 font-display text-2xl font-extrabold text-slate-950 dark:text-white">
                {scanResult.domain} — {scanResult.score}% (Grade {scanResult.grade})
              </h3>
              <p className="text-[13px] text-slate-500 dark:text-slate-400">
                Captured {new Date(proof.generated_at).toLocaleString()}
              </p>
            </div>
            <div className="w-full sm:w-64 space-y-2">
              <div className="flex justify-between text-[12.5px] font-bold text-slate-700 dark:text-slate-200">
                <span>External Posture Score</span>
                <span>{scanResult.score}%</span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                <div
                  style={{ width: `${scanResult.score}%` }}
                  className={`h-full rounded-full ${scoreBarTone(scanResult.score)}`}
                />
              </div>
              <a
                href={`/api/v1/institutions/${scanResult.institution_id}/proof-of-impact/pdf`}
                className="inline-flex w-full items-center justify-center rounded-[8px] border border-slate-300 bg-slate-50 px-4 py-2 text-[13px] font-bold text-slate-900 shadow-xs hover:bg-slate-100 dark:border-sky-400/35 dark:bg-[#0a2a5e] dark:text-white dark:hover:bg-[#113d82] transition-colors"
              >
                Download Executive Proof PDF →
              </a>
            </div>
          </div>

          {/* Part I: Formal Executive Briefing (Non-Technical) */}
          {proof.organization_profile && (
            <div className="rounded-[8px] border border-[#1D64EC]/35 bg-[#1D64EC]/6 p-5 space-y-3 dark:border-sky-400/25 dark:bg-[#08224e]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[13px] font-extrabold uppercase tracking-wider text-[#1D64EC] dark:text-sky-300">
                  Part I · Formal Executive Briefing (Plain Language)
                </p>
                <span className="rounded-[6px] border border-[#1D64EC]/40 bg-white px-2.5 py-0.5 text-[12px] font-bold text-[#00357a] dark:border-sky-400/35 dark:bg-[#030B1C] dark:text-sky-200">
                  {proof.organization_profile.detected_sector}
                </span>
              </div>
              <p className="text-[14.5px] leading-relaxed text-slate-900 dark:text-white">
                {proof.organization_profile.system_purpose_note}
              </p>
              <p className="text-[14px] font-semibold leading-relaxed text-slate-700 dark:text-slate-200">
                {proof.organization_profile.executive_plain_summary}
              </p>
              {proof.organization_profile.plain_english_findings.length > 0 && (
                <ul className="list-disc space-y-1.5 pl-5 text-[13.5px] text-slate-800 dark:text-slate-200">
                  {proof.organization_profile.plain_english_findings.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* 1. Executive Blast Radius */}
          <div className="rounded-[8px] border border-[#E53935]/45 bg-[#E53935]/10 p-4 sm:p-5 space-y-1.5">
            <p className="text-[13px] font-extrabold uppercase tracking-wider text-[#c62828] dark:text-[#fca5a5]">
              Part II · Technical Verification &amp; Attacker Blast Radius
            </p>
            <p className="text-[14.5px] font-semibold leading-relaxed text-slate-900 dark:text-white">
              {proof.blast_radius_summary}
            </p>
          </div>

          {/* 2. Live DNS & HTTPS Evidence */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-[8px] border border-slate-200 bg-slate-50 p-4 dark:border-sky-400/18 dark:bg-[#08224e] space-y-2.5">
              <p className="text-[13px] font-extrabold uppercase tracking-wider text-slate-800 dark:text-sky-200">
                2A. Live DNS &amp; Network Verification Proof
              </p>
              <p className="text-[13.5px] font-bold text-slate-900 dark:text-white">
                {proof.dns_evidence.email_spoofing_verdict}
              </p>
              <div className="font-mono text-[12px] text-slate-600 dark:text-slate-300 space-y-1">
                <p>
                  Resolved IP(s):{" "}
                  {proof.dns_evidence.resolved_ips && proof.dns_evidence.resolved_ips.length > 0
                    ? proof.dns_evidence.resolved_ips.join(", ")
                    : "(no public A/AAAA record returned)"}
                </p>
                <p>
                  Mail Servers (MX):{" "}
                  {proof.dns_evidence.mx_records && proof.dns_evidence.mx_records.length > 0
                    ? proof.dns_evidence.mx_records.join(" | ")
                    : "(no MX record returned)"}
                </p>
                <p>
                  SPF ({proof.dns_evidence.spf_present ? "Present" : "MISSING"}):{" "}
                  {proof.dns_evidence.root_txt_records.length > 0
                    ? proof.dns_evidence.root_txt_records.join(" | ")
                    : "(no TXT records returned)"}
                </p>
                <p>
                  DMARC ({proof.dns_evidence.dmarc_present ? "Present" : "MISSING"}):{" "}
                  {proof.dns_evidence.dmarc_txt_records.length > 0
                    ? proof.dns_evidence.dmarc_txt_records.join(" | ")
                    : "(no _dmarc TXT record returned)"}
                </p>
              </div>
            </div>

            <div className="rounded-[8px] border border-slate-200 bg-slate-50 p-4 dark:border-sky-400/18 dark:bg-[#08224e] space-y-2.5">
              <p className="text-[13px] font-extrabold uppercase tracking-wider text-slate-800 dark:text-sky-200">
                2B. Live HTTPS &amp; Site Fingerprint ({proof.http_evidence.url})
              </p>
              <p className="text-[13.5px] font-semibold text-slate-800 dark:text-slate-200">
                Status:{" "}
                {proof.http_evidence.reachable
                  ? `Reachable (HTTP ${proof.http_evidence.http_status ?? "OK"})`
                  : "Unreachable during passive probe"}
              </p>
              {proof.http_evidence.page_title && (
                <p className="text-[12.5px] text-slate-700 dark:text-sky-100">
                  Live Page Title: <strong>{proof.http_evidence.page_title}</strong>
                </p>
              )}
              {proof.http_evidence.missing_security_headers.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {proof.http_evidence.missing_security_headers.map((h) => (
                    <span
                      key={h}
                      className="rounded-[6px] border border-[#E53935]/45 bg-[#E53935]/12 px-2 py-0.5 font-mono text-[11.5px] font-bold text-[#c62828] dark:text-[#fca5a5]"
                    >
                      MISSING: {h}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 3. Institution-Scoped Records & Internal DB Boundary */}
          <div className="space-y-4">
            <div>
              <p className="text-[13px] font-extrabold uppercase tracking-wider text-slate-800 dark:text-sky-200">
                3. Institution-Scoped Telemetry ({scanResult.domain})
              </p>
              <p className="mt-0.5 text-[13.5px] text-slate-600 dark:text-slate-300">
                Strictly scoped to {scanResult.domain}. External passive scans never fabricate or mix another system&apos;s private database records.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {proof.tables_summary.map((tbl) => (
                <div
                  key={tbl.table_name}
                  className="rounded-[8px] border border-slate-200 bg-slate-50 p-4 dark:border-sky-400/18 dark:bg-[#08224e]"
                >
                  <p className="font-mono text-[12.5px] font-bold text-[#004197] dark:text-sky-300">
                    {tbl.table_name}
                  </p>
                  <p className="mt-1 text-2xl font-extrabold text-slate-950 dark:text-white">
                    {tbl.row_count}
                  </p>
                  <p className="mt-0.5 text-[12.5px] text-slate-500 dark:text-slate-400">
                    {tbl.contents_summary}
                  </p>
                </div>
              ))}
            </div>

            {proof.exposed_users.length === 0 ? (
              <div className="rounded-[8px] border border-slate-200 bg-slate-50 p-4 text-[13.5px] text-slate-700 dark:border-sky-400/18 dark:bg-[#08224e] dark:text-slate-300">
                <strong>Internal Private Database Audit:</strong> Not connected. BeCyberSmart cannot read {scanResult.domain}&apos;s private internal database over the public internet. To audit internal tables and user accounts for {scanResult.domain}, deploy the authorized Read-Only Sensor inside their infrastructure (or inspect your own BeCyberSmart database via <strong>Command Center → Download Proof Report (PDF)</strong>).
              </div>
            ) : (
              <div className="overflow-x-auto rounded-[8px] border border-slate-200 dark:border-sky-400/18">
                <table className="min-w-full divide-y divide-slate-200 text-left text-[13px] dark:divide-sky-400/15">
                  <thead className="bg-slate-100 text-[11.5px] font-extrabold uppercase tracking-wider text-slate-700 dark:bg-[#030B1C] dark:text-sky-200">
                    <tr>
                      <th className="px-4 py-3">User / Email</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">2FA / MFA</th>
                      <th className="px-4 py-3">Password Field</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white dark:divide-sky-400/12 dark:bg-[#08224e]">
                    {proof.exposed_users.map((u) => (
                      <tr key={u.id}>
                        <td className="px-4 py-3 font-mono text-[12.5px] font-semibold text-slate-900 dark:text-white">
                          {u.email || u.phone || u.id}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-800 dark:text-sky-200">
                          {u.role}
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-[6px] bg-[#16A34A]/15 px-2 py-0.5 text-[11px] font-bold text-[#15803d] dark:text-[#4ade80]">
                            Active
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-[6px] px-2 py-0.5 text-[11px] font-bold ${
                              u.mfa_enabled
                                ? "bg-[#16A34A]/15 text-[#15803d] dark:text-[#4ade80]"
                                : "bg-[#E53935]/15 text-[#c62828] dark:text-[#fca5a5]"
                            }`}
                          >
                            {u.mfa_enabled ? "2FA Enabled" : "No 2FA"}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11.5px] text-slate-500 dark:text-slate-400">
                          {u.password_status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 4. Remediation Steps */}
          <div className="rounded-[8px] border border-[#16A34A]/40 bg-[#16A34A]/8 p-4 sm:p-5 space-y-2">
            <p className="text-[13px] font-extrabold uppercase tracking-wider text-[#15803d] dark:text-[#4ade80]">
              4. Prioritized Remediation Plan
            </p>
            <ul className="list-disc space-y-1.5 pl-5 text-[14px] text-slate-800 dark:text-slate-100">
              {proof.remediation_steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ul>
          </div>

          {/* 5. Recommended External Defensive Verification Tools */}
          {proof.recommended_verifiers && proof.recommended_verifiers.length > 0 && (
            <div className="space-y-3">
              <div>
                <p className="text-[13px] font-extrabold uppercase tracking-wider text-slate-800 dark:text-sky-200">
                  5. Recommended External Verification Tools (Pre-Filled for {scanResult.domain})
                </p>
                <p className="text-[13.5px] text-slate-600 dark:text-slate-300">
                  Need deeper TLS, DNS, header, or reputation details beyond our passive check? Open any trusted verifier below pre-filled for {scanResult.domain}.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                {proof.recommended_verifiers.map((v) => (
                  <a
                    key={v.name}
                    href={v.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex flex-col justify-between rounded-[8px] border border-slate-200 bg-slate-50 p-4 shadow-xs transition-all hover:-translate-y-0.5 hover:border-[#0066ff]/50 hover:bg-white dark:border-sky-400/20 dark:bg-[#08224e] dark:hover:border-sky-300/50 dark:hover:bg-[#0f3470]"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[14px] font-extrabold text-slate-950 dark:text-white">
                          {v.name}
                        </span>
                        {v.recommended_now && (
                          <span className="rounded-[6px] bg-[#F5820D]/15 px-2 py-0.5 text-[10.5px] font-extrabold uppercase text-[#c26105] dark:text-[#ffb454]">
                            Recommended
                          </span>
                        )}
                      </div>
                      <p className="text-[12.5px] text-slate-600 dark:text-slate-300">{v.purpose}</p>
                    </div>
                    <span className="mt-3 inline-flex items-center text-[12.5px] font-bold text-[#004197] group-hover:underline dark:text-sky-300">
                      Open Verifier ↗
                    </span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
