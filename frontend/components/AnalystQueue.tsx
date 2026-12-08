"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import WorkspaceScopeBar, { useWorkspaceScope } from "@/components/WorkspaceScopeBar";

type AnalystCase = {
  reference_code: string;
  is_anonymous: boolean;
  category: string;
  channel: string;
  status: string;
  amount_lost_rwf?: number | null;
  suspect_identifier?: string | null;
  summary: string;
  pdf_url: string;
  created_at: string;
};

const STATUSES = ["all", "submitted", "triaged", "investigating", "resolved", "closed"] as const;

const STATUS_BADGE_STYLE: Record<string, string> = {
  submitted: "border-[#1D64EC]/45 bg-[#1D64EC]/12 text-[#1D64EC] dark:text-[#60a5fa]",
  triaged: "border-[#F5820D]/50 bg-[#F5820D]/14 text-[#c26105] dark:text-[#ffb454]",
  investigating: "border-[#1D64EC]/50 bg-[#1D64EC]/14 text-[#1D64EC] dark:text-[#60a5fa]",
  resolved: "border-[#16A34A]/50 bg-[#16A34A]/14 text-[#15803d] dark:text-[#4ade80]",
  closed: "border-[#E53935]/50 bg-[#E53935]/14 text-[#c62828] dark:text-[#f87171]",
};

const STATUS_BUTTON_ACTIVE: Record<string, string> = {
  triaged: "border-[#F5820D] bg-[#F5820D] text-white shadow-[0_8px_18px_-4px_rgba(245,130,13,0.55)]",
  investigating: "border-[#1D64EC] bg-[#1D64EC] text-white shadow-[0_8px_18px_-4px_rgba(29,100,236,0.55)]",
  resolved: "border-[#16A34A] bg-[#16A34A] text-white shadow-[0_8px_18px_-4px_rgba(22,163,74,0.55)]",
  closed: "border-[#E53935] bg-[#E53935] text-white shadow-[0_8px_18px_-4px_rgba(229,57,53,0.55)]",
};

const NEUTRAL_BUTTON_IDLE =
  "border-slate-300 bg-white text-slate-800 shadow-[0_3px_10px_-3px_rgba(15,23,42,0.18),0_1px_2px_rgba(15,23,42,0.08)] hover:-translate-y-0.5 hover:border-slate-400 hover:bg-slate-50 hover:shadow-[0_6px_14px_-4px_rgba(15,23,42,0.22)] active:translate-y-0 dark:border-sky-400/30 dark:bg-[#0a2a5e] dark:text-slate-100 dark:shadow-[0_4px_12px_-3px_rgba(0,0,0,0.65)] dark:hover:border-sky-300/55 dark:hover:bg-[#113d82] dark:hover:text-white";

async function requestQueue(statusFilter: (typeof STATUSES)[number]): Promise<{
  cases: AnalystCase[];
  error: string | null;
}> {
  const qs = statusFilter === "all" ? "" : `?status=${encodeURIComponent(statusFilter)}`;
  const res = await fetch(`/api/v1/reports/queue${qs}`);
  if (res.status === 401 || res.status === 403) {
    return {
      cases: [],
      error: "Analyst access with verified 2FA is required to view the case queue.",
    };
  }
  if (!res.ok) {
    throw new Error("Could not load analyst case queue.");
  }
  return { cases: (await res.json()) as AnalystCase[], error: null };
}

export default function AnalystQueue() {
  const { scope, institutions, selectedId, selectScope } = useWorkspaceScope();
  const [filter, setFilter] = useState<(typeof STATUSES)[number]>("all");
  const [cases, setCases] = useState<AnalystCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingRef, setUpdatingRef] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    requestQueue(filter)
      .then((data) => {
        if (!active) return;
        setCases(data.cases);
        setError(data.error);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load analyst case queue.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filter]);

  async function transitionStatus(ref: string, newStatus: string) {
    setUpdatingRef(ref);
    try {
      const res = await fetch(`/api/v1/reports/${encodeURIComponent(ref)}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        const data = await requestQueue(filter);
        setCases(data.cases);
        setError(data.error);
      }
    } finally {
      setUpdatingRef(null);
    }
  }

  const visibleCases =
    scope.kind === "institution"
      ? cases.filter((c) => {
          const hay = `${c.summary} ${c.suspect_identifier ?? ""} ${c.category}`.toLowerCase();
          return (
            hay.includes(scope.institution.name.toLowerCase()) ||
            hay.includes(scope.institution.domain.toLowerCase())
          );
        })
      : cases;

  return (
    <div className="space-y-6">
      <WorkspaceScopeBar
        institutions={institutions}
        selectedId={selectedId}
        onSelect={selectScope}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap gap-2 rounded-[8px] border border-slate-300/90 bg-white p-2 shadow-sm dark:border-sky-400/20 dark:bg-[#051a3f]">
          {STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilter(st)}
              className={`cursor-pointer rounded-[8px] px-4 py-2 text-[13.5px] font-bold capitalize transition-all ${
                filter === st
                  ? "bg-gradient-to-r from-[#00357a] to-[#0066ff] text-white shadow-sm"
                  : "border border-transparent text-slate-700 hover:border-slate-300 hover:bg-slate-100 dark:text-slate-200 dark:hover:border-sky-400/30 dark:hover:bg-[#0c2d64] dark:hover:text-white"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
        <Link
          href="/dashboard"
          className="rounded-[8px] border border-slate-300 bg-white px-4 py-2 text-[13.5px] font-bold text-[#004197] shadow-xs hover:bg-slate-100 dark:border-sky-400/25 dark:bg-[#08224e] dark:text-sky-200 dark:hover:bg-[#0f3470] dark:hover:text-white transition-colors"
        >
          ← Back to Dashboard
        </Link>
      </div>

      {error ? (
        <div className="rounded-[8px] border border-amber-300 bg-amber-50 p-6 text-center text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 space-y-3">
          <p className="font-semibold">{error}</p>
          <Link
            href="/login"
            className="inline-block rounded-[8px] bg-[#004197] px-4 py-2 text-xs font-semibold text-white hover:bg-[#003175]"
          >
            Sign in as Analyst
          </Link>
        </div>
      ) : loading ? (
        <div className="rounded-[8px] border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm dark:border-slate-800 dark:bg-[#051a3f] dark:text-slate-300">
          Loading case queue...
        </div>
      ) : visibleCases.length === 0 ? (
        <div className="rounded-[8px] border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm dark:border-slate-800 dark:bg-[#051a3f] dark:text-slate-300">
          {scope.kind === "institution"
            ? `No reports referencing ${scope.institution.name} (${scope.institution.domain}) in "${filter}" status.`
            : `No reports in "${filter}" status.`}
        </div>
      ) : (
        <div className="space-y-5">
          {visibleCases.map((c) => (
            <div
              key={c.reference_code}
              className="rounded-[8px] border border-slate-300/90 bg-white p-6 shadow-[0_14px_34px_-12px_rgba(0,41,102,0.22),0_4px_12px_-4px_rgba(15,23,42,0.12)] dark:border-sky-400/22 dark:bg-[#051a3f] dark:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.85),0_0_0_1px_rgba(56,189,248,0.12)] space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono text-[15px] font-extrabold text-[#004197] dark:text-sky-300">
                      {c.reference_code}
                    </span>
                    <span
                      className={`rounded-[6px] border px-2.5 py-0.5 text-[12px] font-extrabold uppercase tracking-wider ${
                        STATUS_BADGE_STYLE[c.status] ?? STATUS_BADGE_STYLE.submitted
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>
                  <p className="text-[14px] text-slate-600 dark:text-slate-300">
                    {c.category.replace(/_/g, " ")} ({c.channel}) ·{" "}
                    {c.is_anonymous ? "Anonymous" : "Named"} ·{" "}
                    {new Date(c.created_at).toLocaleString()}
                  </p>
                </div>
                <a
                  href={c.pdf_url}
                  className="inline-flex items-center gap-1.5 rounded-[8px] border border-slate-300 bg-slate-50 px-4 py-2 text-[13.5px] font-bold text-slate-800 shadow-sm hover:bg-slate-100 dark:border-sky-400/35 dark:bg-[#0a2a5e] dark:text-white dark:hover:bg-[#113d82] transition-colors"
                >
                  Evidence PDF
                </a>
              </div>

              <p className="text-[15.5px] leading-relaxed text-slate-900 dark:text-slate-100">{c.summary}</p>

              <div className="flex flex-wrap gap-5 text-[14px] text-slate-600 dark:text-slate-300">
                {c.suspect_identifier && (
                  <span>
                    Suspect indicator: <strong className="font-mono text-slate-900 dark:text-white">{c.suspect_identifier}</strong>
                  </span>
                )}
                {typeof c.amount_lost_rwf === "number" && (
                  <span>
                    Reported loss: <strong className="text-slate-900 dark:text-white">{c.amount_lost_rwf.toLocaleString()} RWF</strong>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-2.5 pt-3 border-t border-slate-200 dark:border-sky-400/15">
                {(["triaged", "investigating", "resolved", "closed"] as const).map((next) => {
                  const isCurrent = c.status === next;
                  return (
                    <button
                      key={next}
                      type="button"
                      disabled={updatingRef === c.reference_code || isCurrent}
                      onClick={() => transitionStatus(c.reference_code, next)}
                      className={`rounded-[8px] border px-4 py-2 text-[13.5px] font-bold capitalize transition-all duration-150 ${
                        isCurrent
                          ? `${STATUS_BUTTON_ACTIVE[next]} cursor-default`
                          : `${NEUTRAL_BUTTON_IDLE} cursor-pointer disabled:opacity-50`
                      }`}
                    >
                      {isCurrent ? `✓ ${next}` : `Mark ${next}`}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
