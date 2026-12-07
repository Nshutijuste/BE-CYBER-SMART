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
        <div className="inline-flex flex-wrap gap-1.5 rounded-[8px] border border-slate-200 bg-white p-1.5 shadow-sm dark:border-slate-800 dark:bg-[#051a3f]">
          {STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilter(st)}
              className={`rounded-[8px] px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                filter === st
                  ? "bg-[#004197] text-white"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
        <Link
          href="/dashboard"
          className="text-xs font-semibold text-[#004197] hover:underline dark:text-[#7fb8ff]"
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
        <div className="space-y-4">
          {cases.map((c) => (
            <div
              key={c.reference_code}
              className="rounded-[8px] border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#051a3f] space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs font-bold text-[#004197] dark:text-[#7fb8ff]">
                    {c.reference_code} · {c.status.toUpperCase()}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                    {c.category.replace(/_/g, " ")} ({c.channel}) ·{" "}
                    {c.is_anonymous ? "Anonymous" : "Named"} ·{" "}
                    {new Date(c.created_at).toLocaleString()}
                  </p>
                </div>
                <a
                  href={c.pdf_url}
                  className="rounded-[8px] border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#08224e] dark:text-slate-200 dark:hover:bg-[#0f3470] dark:hover:text-white transition-colors"
                >
                  Evidence PDF
                </a>
              </div>

              <p className="text-sm text-slate-800 dark:text-slate-100">{c.summary}</p>

              <div className="flex flex-wrap gap-4 text-xs text-slate-600 dark:text-slate-300">
                {c.suspect_identifier && (
                  <span>
                    Suspect indicator: <strong className="font-mono">{c.suspect_identifier}</strong>
                  </span>
                )}
                {typeof c.amount_lost_rwf === "number" && (
                  <span>
                    Reported loss: <strong>{c.amount_lost_rwf.toLocaleString()} RWF</strong>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                {(["triaged", "investigating", "resolved", "closed"] as const).map((next) => (
                  <button
                    key={next}
                    type="button"
                    disabled={updatingRef === c.reference_code || c.status === next}
                    onClick={() => transitionStatus(c.reference_code, next)}
                    className="rounded-[8px] border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold capitalize text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-[#08224e] dark:text-slate-200 dark:hover:bg-[#0f3470] dark:hover:text-white transition-colors"
                  >
                    Mark {next}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
