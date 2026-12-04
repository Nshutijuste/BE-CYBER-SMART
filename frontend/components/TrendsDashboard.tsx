"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type TrendsData = {
  anonymised: boolean;
  contains_pii: boolean;
  data_source: string;
  total_reports: number;
  by_category: Record<string, number>;
  by_channel: Record<string, number>;
  privacy_note: string;
};

export default function TrendsDashboard() {
  const [trends, setTrends] = useState<TrendsData | null>(null);

  useEffect(() => {
    fetch("/api/v1/institutions/insights/trends")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setTrends(data);
      })
      .catch(() => {});
  }, []);

  if (!trends) {
    return (
      <div className="rounded-[3px] border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm dark:border-slate-800 dark:bg-[#051a3f]">
        Loading anonymised trends...
      </div>
    );
  }

  const maxCat = Math.max(1, ...Object.values(trends.by_category));
  const maxChan = Math.max(1, ...Object.values(trends.by_channel));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[3px] border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200">
        <span>
          <strong>Privacy guarantee:</strong> {trends.privacy_note}
        </span>
        <Link href="/institutions" className="font-semibold underline">
          ← Institution Portal
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="rounded-[3px] border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#051a3f] space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Scam Categories ({trends.total_reports} total)
          </p>
          {Object.entries(trends.by_category).map(([cat, count]) => (
            <div key={cat} className="space-y-1">
              <div className="flex justify-between text-xs font-semibold">
                <span className="capitalize">{cat.replace(/_/g, " ")}</span>
                <span>{count}</span>
              </div>
              <div className="h-2 w-full rounded-[3px] bg-slate-200 dark:bg-slate-800">
                <div
                  className="h-full rounded-[3px] bg-[#004197] dark:bg-[#7fb8ff]"
                  style={{ width: `${Math.round((count / maxCat) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-[3px] border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#051a3f] space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Delivery Channels
          </p>
          {Object.entries(trends.by_channel).map(([chan, count]) => (
            <div key={chan} className="space-y-1">
              <div className="flex justify-between text-xs font-semibold">
                <span className="uppercase">{chan}</span>
                <span>{count}</span>
              </div>
              <div className="h-2 w-full rounded-[3px] bg-slate-200 dark:bg-slate-800">
                <div
                  className="h-full rounded-[3px] bg-emerald-600 dark:bg-emerald-400"
                  style={{ width: `${Math.round((count / maxChan) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
