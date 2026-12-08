"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import WorkspaceScopeBar, { useWorkspaceScope } from "@/components/WorkspaceScopeBar";
import { ApiRequestError, getJson, postJson } from "@/lib/api";

type AlertItem = {
  id: string;
  title: string;
  category: string;
  severity: "high" | "medium" | "low";
  language: "en" | "rw" | "fr";
  summary: string;
  indicators: string[];
  created_at: string;
};

type OperationalAlert = {
  id: string;
  source: "client" | "institution" | "system" | "security";
  severity: "critical" | "high" | "medium" | "low";
  title: string;
  summary: string;
  action_href: string;
  action_label: string;
  created_at: string;
};

const SEVERITIES = ["all", "high", "medium", "low"] as const;
const OPS_SOURCES = ["all", "client", "institution", "system", "security"] as const;

const SOURCE_BADGE: Record<OperationalAlert["source"], string> = {
  client: "border-sky-400/40 bg-sky-500/10 text-sky-800 dark:text-sky-200",
  institution: "border-purple-400/40 bg-purple-500/10 text-purple-800 dark:text-purple-200",
  system: "border-amber-400/45 bg-amber-500/10 text-amber-900 dark:text-amber-200",
  security: "border-rose-500/45 bg-rose-500/15 text-rose-800 dark:text-rose-200",
};

const SOURCE_LABEL: Record<OperationalAlert["source"], string> = {
  client: "Client Incident",
  institution: "Institution Brand",
  system: "System Posture",
  security: "Security Event",
};

async function requestAlerts(severity: (typeof SEVERITIES)[number]): Promise<AlertItem[]> {
  const qs = severity === "all" ? "" : `?severity=${encodeURIComponent(severity)}`;
  const res = await fetch(`/api/v1/alerts${qs}`);
  if (!res.ok) throw new Error("Could not load community alerts.");
  return (await res.json()) as AlertItem[];
}

export default function CommunityAlertsFeed() {
  const { scope, institutions, selectedId, selectScope } = useWorkspaceScope();
  const [view, setView] = useState<"community" | "operations">("community");
  const [severity, setSeverity] = useState<(typeof SEVERITIES)[number]>("all");
  const [opsSource, setOpsSource] = useState<(typeof OPS_SOURCES)[number]>("all");
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [opsAlerts, setOpsAlerts] = useState<OperationalAlert[]>([]);
  const [opsMfaRequired, setOpsMfaRequired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [opsLoading, setOpsLoading] = useState(false);
  const [canPublish, setCanPublish] = useState(false);
  const [canViewOps, setCanViewOps] = useState(false);

  // Alert publisher form state
  const [title, setTitle] = useState("");
  const [newSeverity, setNewSeverity] = useState<"high" | "medium" | "low">("high");
  const [summary, setSummary] = useState("");
  const [indicatorsText, setIndicatorsText] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [publishMsg, setPublishMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    requestAlerts(severity)
      .then((data) => {
        if (active) setAlerts(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [severity]);

  useEffect(() => {
    let active = true;
    getJson<{ role: string; permissions: string[]; mfa_verified: boolean }>("/me")
      .then((me) => {
        if (!active) return;
        const perms = me.permissions || [];
        setCanPublish(perms.includes("publish_alerts"));
        if (perms.includes("read_assets")) {
          setCanViewOps(true);
          setView("operations");
          setOpsLoading(true);
          getJson<OperationalAlert[]>("/alerts/operations")
            .then((ops) => {
              if (active) {
                setOpsAlerts(ops);
                setOpsMfaRequired(false);
              }
            })
            .catch((err) => {
              if (active && err instanceof ApiRequestError && err.code === "mfa_required") {
                setOpsMfaRequired(true);
              }
            })
            .finally(() => {
              if (active) setOpsLoading(false);
            });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (title.trim().length < 5 || summary.trim().length < 10) return;
    setPublishing(true);
    setPublishMsg(null);
    try {
      const indicators = indicatorsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      await postJson("/alerts", {
        title: title.trim(),
        category: "mobile_money_scam",
        severity: newSeverity,
        language: "en",
        summary: summary.trim(),
        indicators,
      });
      setTitle("");
      setSummary("");
      setIndicatorsText("");
      setPublishMsg("Community alert published.");
      setAlerts(await requestAlerts(severity));
    } catch (err) {
      setPublishMsg(err instanceof ApiRequestError ? err.message : "Could not publish alert.");
    } finally {
      setPublishing(false);
    }
  }

  const scopedOps =
    scope.kind === "institution"
      ? opsAlerts.filter((a) => {
          const hay = `${a.title} ${a.summary}`.toLowerCase();
          return (
            hay.includes(scope.institution.name.toLowerCase()) ||
            hay.includes(scope.institution.domain.toLowerCase())
          );
        })
      : opsAlerts;

  const filteredOps =
    opsSource === "all" ? scopedOps : scopedOps.filter((a) => a.source === opsSource);

  return (
    <div className="space-y-6">
      {canViewOps && (
        <WorkspaceScopeBar
          institutions={institutions}
          selectedId={selectedId}
          onSelect={selectScope}
        />
      )}
      {canViewOps && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap gap-2 rounded-[8px] border border-slate-300/90 bg-white p-2 shadow-sm dark:border-sky-400/20 dark:bg-[#051a3f]">
            <button
              type="button"
              onClick={() => setView("operations")}
              className={`cursor-pointer rounded-[8px] px-4 py-2 text-[13.5px] font-bold transition-all ${
                view === "operations"
                  ? "bg-gradient-to-r from-[#00357a] to-[#0066ff] text-white shadow-sm"
                  : "border border-transparent text-slate-700 hover:border-slate-300 hover:bg-slate-100 dark:text-slate-200 dark:hover:border-sky-400/30 dark:hover:bg-[#0c2d64] dark:hover:text-white"
              }`}
            >
              Client &amp; System Alerts ({opsAlerts.length})
            </button>
            <button
              type="button"
              onClick={() => setView("community")}
              className={`cursor-pointer rounded-[8px] px-4 py-2 text-[13.5px] font-bold transition-all ${
                view === "community"
                  ? "bg-gradient-to-r from-[#00357a] to-[#0066ff] text-white shadow-sm"
                  : "border border-transparent text-slate-700 hover:border-slate-300 hover:bg-slate-100 dark:text-slate-200 dark:hover:border-sky-400/30 dark:hover:bg-[#0c2d64] dark:hover:text-white"
              }`}
            >
              Public Community Advisories ({alerts.length})
            </button>
          </div>
        </div>
      )}

      {view === "operations" && canViewOps ? (
        <div className="space-y-4">
          {opsMfaRequired ? (
            <div className="rounded-[8px] border border-amber-400/50 bg-white p-8 text-center shadow-sm dark:border-amber-400/30 dark:bg-[#051a3f] space-y-3">
              <p className="text-base font-extrabold text-slate-900 dark:text-white">
                Enable 2-Step MFA to view live Client &amp; System Alerts
              </p>
              <p className="mx-auto max-w-lg text-xs text-slate-600 dark:text-slate-300">
                Operational alerts contain live client incident queues, institution brand impersonation detections, and internal system security findings.
              </p>
              <Link
                href="/account"
                className="bcs-btn-primary inline-flex px-5 py-2.5 text-xs font-bold"
              >
                Set Up 2-Step MFA Now →
              </Link>
            </div>
          ) : (
            <>
              <div className="inline-flex flex-wrap gap-2 rounded-[8px] border border-slate-300/90 bg-white p-2 shadow-sm dark:border-sky-400/20 dark:bg-[#051a3f]">
                {OPS_SOURCES.map((src) => (
                  <button
                    key={src}
                    type="button"
                    onClick={() => setOpsSource(src)}
                    className={`cursor-pointer rounded-[8px] px-4 py-2 text-[13.5px] font-bold capitalize transition-all ${
                      opsSource === src
                        ? "bg-gradient-to-r from-[#00357a] to-[#0066ff] text-white shadow-sm"
                        : "border border-transparent text-slate-700 hover:border-slate-300 hover:bg-slate-100 dark:text-slate-200 dark:hover:border-sky-400/30 dark:hover:bg-[#0c2d64] dark:hover:text-white"
                    }`}
                  >
                    {src === "all" ? "All live alerts" : SOURCE_LABEL[src]}
                  </button>
                ))}
              </div>

              {opsLoading ? (
                <div className="rounded-[8px] border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm dark:border-slate-800 dark:bg-[#051a3f] dark:text-slate-300">
                  Scanning live client, institution, and system alerts...
                </div>
              ) : filteredOps.length === 0 ? (
                <div className="rounded-[8px] border border-emerald-300 bg-emerald-50/70 p-8 text-center text-sm font-semibold text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                  All clear — no open alerts in this category right now.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {filteredOps.map((item) => {
                    const sevTone =
                      item.severity === "critical" || item.severity === "high"
                        ? "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
                        : item.severity === "medium"
                          ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
                          : "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200";
                    return (
                      <article
                        key={item.id}
                        className="flex flex-col justify-between rounded-[8px] border border-slate-300/90 bg-white p-6 shadow-[0_14px_34px_-12px_rgba(0,41,102,0.22),0_4px_12px_-4px_rgba(15,23,42,0.12)] dark:border-sky-400/22 dark:bg-[#051a3f] dark:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.85),0_0_0_1px_rgba(56,189,248,0.12)] space-y-3.5"
                      >
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span
                              className={`rounded-[6px] border px-2 py-0.5 text-[11px] font-bold uppercase ${SOURCE_BADGE[item.source]}`}
                            >
                              {SOURCE_LABEL[item.source]}
                            </span>
                            <span
                              className={`rounded-[6px] border px-2 py-0.5 text-[11px] font-bold uppercase ${sevTone}`}
                            >
                              {item.severity}
                            </span>
                          </div>
                          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                            {item.title}
                          </h2>
                          <p className="text-[14px] leading-relaxed text-slate-600 dark:text-slate-300">
                            {item.summary}
                          </p>
                        </div>
                        <div className="flex items-center justify-between border-t border-slate-200 pt-3 dark:border-slate-800">
                          <span className="font-mono text-[12px] text-slate-400">
                            {new Date(item.created_at).toLocaleString()}
                          </span>
                          <Link
                            href={item.action_href}
                            className="rounded-[8px] border border-slate-300 bg-slate-50 px-3.5 py-1.5 text-[13px] font-bold text-[#004197] hover:bg-slate-100 dark:border-sky-400/35 dark:bg-[#0a2a5e] dark:text-sky-200 dark:hover:bg-[#113d82] dark:hover:text-white transition-colors"
                          >
                            {item.action_label} →
                          </Link>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap gap-2 rounded-[8px] border border-slate-300/90 bg-white p-2 shadow-sm dark:border-sky-400/20 dark:bg-[#051a3f]">
              {SEVERITIES.map((sev) => (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setSeverity(sev)}
                  className={`cursor-pointer rounded-[8px] px-4 py-2 text-[13.5px] font-bold capitalize transition-all ${
                    severity === sev
                      ? "bg-gradient-to-r from-[#00357a] to-[#0066ff] text-white shadow-sm"
                      : "border border-transparent text-slate-700 hover:border-slate-300 hover:bg-slate-100 dark:text-slate-200 dark:hover:border-sky-400/30 dark:hover:bg-[#0c2d64] dark:hover:text-white"
                  }`}
                >
                  {sev === "all" ? "All severities" : `${sev} severity`}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2.5 text-[13.5px] font-bold">
              <Link
                href="/detect"
                className="rounded-[8px] border border-slate-300 bg-white px-4 py-2 text-[#004197] shadow-xs hover:bg-slate-100 dark:border-sky-400/30 dark:bg-[#0a2a5e] dark:text-sky-200 dark:hover:bg-[#113d82] dark:hover:text-white transition-colors"
              >
                Check a link or message →
              </Link>
              <Link
                href="/report"
                className="rounded-[8px] border border-slate-300 bg-white px-4 py-2 text-slate-800 shadow-xs hover:bg-slate-100 dark:border-sky-400/30 dark:bg-[#0a2a5e] dark:text-white dark:hover:bg-[#113d82] transition-colors"
              >
                Report a scam →
              </Link>
            </div>
          </div>

          {canPublish && (
            <form
              onSubmit={handlePublish}
              className="rounded-[8px] border border-[#004197]/30 bg-white p-5 shadow-sm dark:border-[#7fb8ff]/30 dark:bg-[#051a3f] space-y-3"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-[#004197] dark:text-[#7fb8ff]">
                Publish Public Community Advisory
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Alert title (e.g. New Fake RRA Tax SMS)"
                  className="sm:col-span-3 rounded-[8px] border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#08224e] dark:text-white"
                />
                <select
                  value={newSeverity}
                  onChange={(e) => setNewSeverity(e.target.value as "high" | "medium" | "low")}
                  className="rounded-[8px] border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#08224e] dark:text-white"
                >
                  <option value="high">High severity</option>
                  <option value="medium">Medium severity</option>
                  <option value="low">Low severity</option>
                </select>
              </div>
              <textarea
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Describe the scam pattern and how citizens can stay safe..."
                className="w-full rounded-[8px] border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#08224e] dark:text-white"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <input
                  type="text"
                  value={indicatorsText}
                  onChange={(e) => setIndicatorsText(e.target.value)}
                  placeholder="Comma-separated indicators (e.g. rra-refund.xyz, *182* lure)"
                  className="flex-1 min-w-[220px] rounded-[8px] border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-[#08224e] dark:text-white"
                />
                <button
                  type="submit"
                  disabled={publishing || title.trim().length < 5 || summary.trim().length < 10}
                  className="bcs-btn-primary bcs-sheen cursor-pointer px-5 py-2.5 text-[14px] font-bold disabled:opacity-50"
                >
                  {publishing ? "Publishing..." : "Publish alert"}
                </button>
              </div>
              {publishMsg && <p className="text-xs font-semibold text-[#004197] dark:text-[#7fb8ff]">{publishMsg}</p>}
            </form>
          )}

          {loading ? (
            <div className="rounded-[8px] border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm dark:border-slate-800 dark:bg-[#051a3f] dark:text-slate-300">
              Loading community alerts...
            </div>
          ) : alerts.length === 0 ? (
            <div className="rounded-[8px] border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm dark:border-slate-800 dark:bg-[#051a3f] dark:text-slate-300">
              No community alerts for this severity filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {alerts.map((alert) => {
                const sevTone =
                  alert.severity === "high"
                    ? "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
                    : alert.severity === "medium"
                      ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
                      : "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200";
                return (
                  <article
                    key={alert.id}
                    className="flex flex-col justify-between rounded-[8px] border border-slate-300/90 bg-white p-6 shadow-[0_14px_34px_-12px_rgba(0,41,102,0.22),0_4px_12px_-4px_rgba(15,23,42,0.12)] dark:border-sky-400/22 dark:bg-[#051a3f] dark:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.85),0_0_0_1px_rgba(56,189,248,0.12)] space-y-3.5"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {alert.category.replace(/_/g, " ")}
                        </span>
                        <span className={`rounded-[8px] border px-2 py-0.5 text-[11px] font-bold uppercase ${sevTone}`}>
                          {alert.severity}
                        </span>
                      </div>
                      <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                        {alert.title}
                      </h2>
                      <p className="text-[14px] leading-relaxed text-slate-600 dark:text-slate-300">
                        {alert.summary}
                      </p>
                    </div>

                    {alert.indicators.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                        {alert.indicators.map((ind) => (
                          <span
                            key={ind}
                            className="rounded-[8px] bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-700 dark:bg-[#08224e] dark:text-slate-200"
                          >
                            {ind}
                          </span>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
