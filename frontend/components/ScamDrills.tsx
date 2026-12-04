"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type DrillItem = {
  id: string;
  category: string;
  channel: string;
  title: string;
  prompt: string;
};

type DrillResult = {
  id: string;
  correct: boolean;
  is_scam: boolean;
  explanation: string;
  key_clue: string;
};

export default function ScamDrills() {
  const [drills, setDrills] = useState<DrillItem[]>([]);
  const [results, setResults] = useState<Record<string, DrillResult>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/v1/learn/drills?lang=en")
      .then((r) => (r.ok ? r.json() : { drills: [] }))
      .then((data) => {
        if (active) setDrills(data.drills || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function submitChoice(drillId: string, selectedScam: boolean) {
    const res = await fetch(`/api/v1/learn/drills/${encodeURIComponent(drillId)}/answer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ selected_scam: selectedScam, lang: "en" }),
    });
    if (res.ok) {
      const graded = (await res.json()) as DrillResult;
      setResults((prev) => ({ ...prev, [drillId]: graded }));
    }
  }

  const answeredCount = Object.keys(results).length;
  const correctCount = Object.values(results).filter((r) => r.correct).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[3px] border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#051a3f]">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
          Drill Score: {correctCount} / {drills.length} ({answeredCount} answered)
        </p>
        <Link href="/learn" className="text-xs font-semibold text-[#004197] hover:underline dark:text-[#7fb8ff]">
          ← Back to Learning Hub
        </Link>
      </div>

      {loading ? (
        <div className="rounded-[3px] border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm dark:border-slate-800 dark:bg-[#051a3f]">
          Loading scam drills...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {drills.map((d) => {
            const res = results[d.id];
            return (
              <div
                key={d.id}
                className="rounded-[3px] border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#051a3f] space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {d.channel} · {d.category.replace(/_/g, " ")}
                  </span>
                  {res && (
                    <span
                      className={`rounded-[3px] px-2 py-0.5 text-[11px] font-bold uppercase ${
                        res.correct
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
                          : "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
                      }`}
                    >
                      {res.correct ? "Correct" : "Try again"}
                    </span>
                  )}
                </div>

                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">{d.title}</h2>
                <p className="rounded-[3px] border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 dark:border-slate-700 dark:bg-[#08224e] dark:text-slate-200">
                  {d.prompt}
                </p>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => submitChoice(d.id, true)}
                    className="rounded-[3px] border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
                  >
                    This is a Scam
                  </button>
                  <button
                    type="button"
                    onClick={() => submitChoice(d.id, false)}
                    className="rounded-[3px] border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                  >
                    Looks Safe
                  </button>
                </div>

                {res && (
                  <div className="rounded-[3px] border border-slate-200 bg-slate-50 p-3 text-xs space-y-1 dark:border-slate-700 dark:bg-[#08224e]">
                    <p className="font-bold text-slate-900 dark:text-white">Key clue: {res.key_clue}</p>
                    <p className="text-slate-600 dark:text-slate-300">{res.explanation}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
