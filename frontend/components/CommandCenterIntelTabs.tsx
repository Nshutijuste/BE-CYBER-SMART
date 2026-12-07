"use client";

import { useEffect, useState } from "react";

import KineticCard from "@/components/KineticCard";
import { getJson } from "@/lib/api";

type TabId = "loopholes" | "threats" | "sbom";

type LoopholeReport = {
  total_checks: number;
  open_loopholes: number;
  mitigated_checks: number;
  findings: {
    code: string;
    title: string;
    severity: string;
    status: string;
    paradox_explanation: string;
    evidence: string;
    bank_grade_fix: string | null;
    standards: string[];
  }[];
};

type ThreatReport = {
  threats_analyzed: number;
  active_exposure_alerts: number;
  critical_exposure_alerts: number;
  advisories: {
    threat_id: string;
    title: string;
    family: string;
    severity: string;
    exposure_status: string;
    exposed_asset_count: number;
    summary: string;
    matched_assets: {
      asset_key: string;
      exposure: string;
      protection_score: number;
    }[];
    strengthening_plan: string[];
  }[];
};

type SbomReport = {
  sbom_summary: {
    total_packages: number;
    by_ecosystem: Record<string, number>;
  };
  kev_24h_alert_count: number;
  total_vulnerabilities: number;
  sources: {
    osv_live: boolean;
    cisa_kev_live: boolean;
    air_gapped_fallback: boolean;
  };
  findings: {
    advisory_id: string;
    package: string;
    version: string;
    ecosystem: string;
    severity: string;
    in_cisa_kev: boolean;
    sla_hours: number;
    action_required: string;
  }[];
};

const SEV_STYLE: Record<string, string> = {
  CRITICAL: "border-rose-500/45 bg-rose-500/15 text-rose-700 dark:text-rose-300",
  HIGH: "border-orange-500/45 bg-orange-500/15 text-orange-800 dark:text-orange-300",
  MEDIUM: "border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-300",
  LOW: "border-sky-500/45 bg-sky-500/15 text-sky-700 dark:text-sky-300",
};

export default function CommandCenterIntelTabs() {
  const [tab, setTab] = useState<TabId>("loopholes");
  const [loopholes, setLoopholes] = useState<LoopholeReport | null>(null);
  const [threats, setThreats] = useState<ThreatReport | null>(null);
  const [sbom, setSbom] = useState<SbomReport | null>(null);
  const [sbomLoading, setSbomLoading] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      getJson<LoopholeReport>("/command-center/loopholes").catch(() => null),
      getJson<ThreatReport>("/command-center/threat-learner").catch(() => null),
      getJson<SbomReport>("/command-center/sbom-scan?offline=true").catch(() => null),
    ]).then(([l, t, s]) => {
      if (!active) return;
      if (l) setLoopholes(l);
      if (t) setThreats(t);
      if (s) setSbom(s);
    });
    return () => {
      active = false;
    };
  }, []);

  async function runLiveSbomScan() {
    setSbomLoading(true);
    try {
      const live = await getJson<SbomReport>("/command-center/sbom-scan?offline=false");
      setSbom(live);
    } catch {
      // Keep previous report on transient network errors
    } finally {
      setSbomLoading(false);
    }
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="bcs-pill-badge">Self-Scanner · Global Threat Learner · CISA KEV</span>
          <h2 className="mt-2 font-display text-2xl font-extrabold text-slate-950 dark:text-white">
            Loopholes, Global Threats &amp; SBOM Intelligence
          </h2>
        </div>

        <div
          role="tablist"
          aria-label="Threat intelligence modules"
          className="inline-flex flex-wrap gap-1.5 rounded-[8px] border border-slate-300/90 bg-white/95 p-1.5 shadow-xs dark:border-sky-400/20 dark:bg-[#081736]/90"
        >
          {[
            {
              id: "loopholes" as const,
              label: `01 · Loopholes (${loopholes?.open_loopholes ?? "…"})`,
            },
            {
              id: "threats" as const,
              label: `02 · Threat Learner (${threats?.active_exposure_alerts ?? "…"})`,
            },
            {
              id: "sbom" as const,
              label: `03 · KEV / OSV SBOM (${sbom?.sbom_summary.total_packages ?? "…"})`,
            },
          ].map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`rounded-[8px] px-3.5 py-2 text-[13px] font-bold transition-all ${
                  active
                    ? "bg-gradient-to-r from-[#00357a] to-[#0066ff] text-white shadow-sm"
                    : "text-slate-700 hover:bg-[#0066ff]/10 dark:text-slate-200 dark:hover:bg-white/10"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: Security-Paradox Loopholes */}
      {tab === "loopholes" && loopholes && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {loopholes.findings.map((f) => (
            <KineticCard key={f.code} className="p-5">
              <div className="relative z-10 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] font-bold text-[#004181] dark:text-sky-300">
                      {f.code}
                    </span>
                    <span
                      className={`rounded-[8px] border px-2 py-0.5 text-[10.5px] font-bold ${
                        SEV_STYLE[f.severity] ?? ""
                      }`}
                    >
                      {f.severity}
                    </span>
                  </div>
                  <span
                    className={`rounded-[8px] border px-2.5 py-0.5 text-[10.5px] font-bold uppercase ${
                      f.status === "OPEN"
                        ? "border-rose-500/40 bg-rose-500/12 text-rose-700 dark:text-rose-300"
                        : "border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                    }`}
                  >
                    {f.status}
                  </span>
                </div>
                <h3 className="font-display text-[16px] font-bold text-slate-950 dark:text-white">
                  {f.title}
                </h3>
                <p className="text-[13px] text-slate-600 dark:text-slate-300">
                  {f.paradox_explanation}
                </p>
                <p className="rounded-[8px] border border-slate-200/90 bg-slate-50/90 px-3 py-2 font-mono text-[11.5px] text-slate-700 dark:border-white/10 dark:bg-[#001433]/85 dark:text-slate-200">
                  {f.evidence}
                </p>
                {f.bank_grade_fix && (
                  <p className="text-[12.5px] font-semibold text-[#004181] dark:text-sky-300">
                    Bank-Grade Fix: {f.bank_grade_fix}
                  </p>
                )}
              </div>
            </KineticCard>
          ))}
        </div>
      )}

      {/* TAB 2: Global Threat-News Learner */}
      {tab === "threats" && threats && (
        <div className="space-y-4">
          {threats.advisories.map((adv) => (
            <KineticCard key={adv.threat_id} className="p-5 sm:p-6">
              <div className="relative z-10 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-[8px] border px-2.5 py-0.5 text-[10.5px] font-bold ${
                        SEV_STYLE[adv.severity] ?? ""
                      }`}
                    >
                      {adv.severity}
                    </span>
                    <span className="text-[11.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {adv.family}
                    </span>
                  </div>
                  <span
                    className={`rounded-[8px] border px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                      adv.exposure_status === "EXPOSED"
                        ? "border-rose-500/45 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                        : "border-emerald-500/45 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    }`}
                  >
                    {adv.exposure_status} · {adv.exposed_asset_count} exposed
                  </span>
                </div>

                <h3 className="font-display text-[17px] font-extrabold text-slate-950 dark:text-white">
                  {adv.title}
                </h3>
                <p className="text-[13.5px] text-slate-600 dark:text-slate-300">{adv.summary}</p>

                {adv.matched_assets.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {adv.matched_assets.slice(0, 6).map((m) => (
                      <span
                        key={m.asset_key}
                        className={`rounded-[8px] border px-2.5 py-1 font-mono text-[11px] font-semibold ${
                          m.exposure === "EXPOSED"
                            ? "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                            : "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        }`}
                      >
                        {m.asset_key} ({m.protection_score}%)
                      </span>
                    ))}
                  </div>
                )}

                <ul className="space-y-1 border-t border-slate-200/80 pt-3 text-[12.5px] text-slate-700 dark:border-white/10 dark:text-slate-200">
                  {adv.strengthening_plan.map((step) => (
                    <li key={step}>▸ {step}</li>
                  ))}
                </ul>
              </div>
            </KineticCard>
          ))}
        </div>
      )}

      {/* TAB 3: CISA KEV + OSV.dev SBOM */}
      {tab === "sbom" && sbom && (
        <KineticCard className="p-6 space-y-4">
          <div className="relative z-10 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-[17px] font-extrabold text-slate-950 dark:text-white">
                  SBOM Correlator ({sbom.sbom_summary.total_packages} Packages Tracked)
                </h3>
                <p className="text-[13px] text-slate-600 dark:text-slate-300">
                  PyPI: {sbom.sbom_summary.by_ecosystem.PyPI ?? 0} · npm:{" "}
                  {sbom.sbom_summary.by_ecosystem.npm ?? 0} · 24h CISA KEV Alerts:{" "}
                  <strong>{sbom.kev_24h_alert_count}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={runLiveSbomScan}
                disabled={sbomLoading}
                className="bcs-btn-primary bcs-sheen px-4 py-2 text-[13px] dark:ring-1 dark:ring-sky-300/35 disabled:opacity-70"
              >
                {sbomLoading ? "Querying OSV & CISA…" : "Run Live OSV + KEV Check"}
              </button>
            </div>

            {sbom.findings.length === 0 ? (
              <p className="rounded-[8px] border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-[13.5px] font-semibold text-emerald-800 dark:text-emerald-200">
                {sbom.sources.osv_live
                  ? "Zero known OSV.dev or CISA KEV vulnerabilities detected in the current SBOM."
                  : "Air-gapped baseline loaded. Click 'Run Live OSV + KEV Check' to query live OSV.dev & CISA KEV feeds."}
              </p>
            ) : (
              <ul className="space-y-2.5">
                {sbom.findings.map((v) => (
                  <li
                    key={`${v.advisory_id}-${v.package}`}
                    className="rounded-[8px] border border-slate-200/90 bg-slate-50/90 p-3.5 text-[13px] dark:border-white/10 dark:bg-[#001433]/85"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-bold text-slate-950 dark:text-white">
                        {v.ecosystem}:{v.package}@{v.version} ({v.advisory_id})
                      </span>
                      <span
                        className={`rounded-[8px] border px-2 py-0.5 text-[11px] font-bold ${
                          SEV_STYLE[v.severity] ?? ""
                        }`}
                      >
                        {v.in_cisa_kev ? "CISA KEV · 24h SLA" : `${v.severity} · ${v.sla_hours}h SLA`}
                      </span>
                    </div>
                    <p className="mt-1 text-[12.5px] text-slate-600 dark:text-slate-300">
                      {v.action_required}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </KineticCard>
      )}
    </section>
  );
}
