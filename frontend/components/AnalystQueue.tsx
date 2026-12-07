"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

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
  submitted: "border-sky-400/50 bg-sky-500/15 text-sky-800 dark:text-sky-200",
  triaged: "border-amber-400/60 bg-amber-500/15 text-amber-900 dark:text-amber-200",
  investigating: "border-violet-400/60 bg-violet-500/15 text-violet-900 dark:text-violet-200",
  resolved: "border-emerald-400/60 bg-emerald-500/15 text-emerald-900 dark:text-emerald-200",
  closed: "border-slate-400/50 bg-slate-500/15 text-slate-800 dark:text-slate-300",
};

const STATUS_BUTTON_ACTIVE: Record<string, string> = {
  triaged: "border-amber-500 bg-amber-500 text-slate-950 shadow-[0_6px_16px_-4px_rgba(245,158,11,0.55)]",
  investigating: "border-violet-500 bg-violet-600 text-white shadow-[0_6px_16px_-4px_rgba(124,58,237,0.55)]",
  resolved: "border-emerald-500 bg-emerald-600 text-white shadow-[0_6px_16px_-4px_rgba(16,185,129,0.55)]",
  closed: "border-slate-500 bg-slate-600 text-white shadow-[0_6px_16px_-4px_rgba(100,116,139,0.5)]",
};

const STATUS_BUTTON_IDLE: Record<string, string> = {
  triaged:
    "border-amber-400/45 bg-amber-50/70 text-amber-900 hover:bg-amber-100 dark:border-amber-400/40 dark:bg-amber-500/12 dark:text-amber-200 dark:hover:bg-amber-500/25",
  investigating:
    "border-violet-400/45 bg-violet-50/70 text-violet-900 hover:bg-violet-100 dark:border-violet-400/40 dark:bg-violet-500/12 dark:text-violet-200 dark:hover:bg-violet-500/25",
  resolved:
    "border-emerald-400/45 bg-emerald-50/70 text-emerald-900 hover:bg-emerald-100 dark:border-emerald-400/40 dark:bg-emerald-500/12 dark:text-emerald-200 dark:hover:bg-emerald-500/25",
  closed:
    "border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-500/45 dark:bg-slate-500/12 dark:text-slate-200 dark:hover:bg-slate-500/25",
};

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

  return (
    <div className="space-y-6">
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
      ) : cases.length === 0 ? (
        <div className="rounded-[8px] border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm dark:border-slate-800 dark:bg-[#051a3f] dark:text-slate-300">
          No reports in &ldquo;{filter}&rdquo; status.
        </div>
      ) : (
        <div className="space-y-5">
          {cases.map((c) => (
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
                      className={`rounded-[8px] border px-4 py-2 text-[13.5px] font-bold capitalize transition-all ${
                        isCurrent
                          ? `${STATUS_BUTTON_ACTIVE[next]} cursor-default`
                          : `${STATUS_BUTTON_IDLE[next]} cursor-pointer shadow-xs disabled:opacity-50`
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
