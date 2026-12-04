"use client";

import { useEffect, useState } from "react";

type ReviewSummary = {
  total_reviews: number;
  helpful_count: number;
  avg_clarity: number;
  comments: { id: string; clarity_score: number; comment: string }[];
};

export default function CommunityReviewWidget({
  slug,
  kind,
  language,
}: {
  slug: string;
  kind: string;
  language: string;
}) {
  const [summary, setSummary] = useState<ReviewSummary | null>(null);
  const [helpful, setHelpful] = useState(true);
  const [clarity, setClarity] = useState(5);
  const [comment, setComment] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [completedMsg, setCompletedMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/v1/learn/reviews/${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setSummary(data);
      })
      .catch(() => {});
  }, [slug]);

  async function handleReviewSubmit(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/v1/learn/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slug,
        language,
        helpful,
        clarity_score: clarity,
        comment: comment.trim(),
      }),
    });
    if (res.ok) {
      setSubmitted(true);
      setComment("");
      const updated = await fetch(`/api/v1/learn/reviews/${encodeURIComponent(slug)}`);
      if (updated.ok) setSummary(await updated.json());
    }
  }

  async function markCompleted() {
    const res = await fetch(`/api/v1/learn/progress/${encodeURIComponent(slug)}`, {
      method: "POST",
    });
    if (res.status === 401) {
      setCompletedMsg("Sign in to save lesson progress & earn badges.");
      return;
    }
    if (res.ok) {
      const data = await res.json();
      setCompletedMsg(`Saved! ${data.completed_count} lesson(s) completed.`);
    }
  }

  return (
    <div className="rounded-[3px] border border-slate-300/80 bg-white/95 p-6 shadow-sm dark:border-white/10 dark:bg-[#001d47]/90 space-y-5">
      {kind === "lessons" && (
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-white/10">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            Finished reading this module?
          </span>
          <div className="flex items-center gap-3">
            {completedMsg && (
              <span className="text-xs font-semibold text-[#004197] dark:text-[#7fb8ff]">
                {completedMsg}
              </span>
            )}
            <button
              type="button"
              onClick={markCompleted}
              className="rounded-[3px] bg-[#004197] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#003175]"
            >
              Mark lesson completed
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
          Community Content Review
        </h2>
        {summary && summary.total_reviews > 0 && (
          <span className="text-xs text-slate-600 dark:text-slate-300">
            {summary.helpful_count}/{summary.total_reviews} found helpful · Clarity {summary.avg_clarity}/5
          </span>
        )}
      </div>

      <form onSubmit={handleReviewSubmit} className="space-y-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="font-semibold text-slate-600 dark:text-slate-300">Was this clear?</span>
          <button
            type="button"
            onClick={() => setHelpful(true)}
            className={`rounded-[3px] border px-2.5 py-1 font-semibold ${
              helpful
                ? "border-emerald-400 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
                : "border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300"
            }`}
          >
            Yes, helpful
          </button>
          <button
            type="button"
            onClick={() => setHelpful(false)}
            className={`rounded-[3px] border px-2.5 py-1 font-semibold ${
              !helpful
                ? "border-rose-400 bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
                : "border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300"
            }`}
          >
            Needs work
          </button>
          <select
            value={clarity}
            onChange={(e) => setClarity(Number(e.target.value))}
            className="rounded-[3px] border border-slate-300 bg-slate-50 px-2 py-1 text-xs dark:border-slate-700 dark:bg-[#08224e]"
          >
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                Clarity: {n}/5
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Optional suggestion for community reviewers..."
            className="flex-1 min-w-[200px] rounded-[3px] border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-[#08224e] dark:text-white"
          />
          <button
            type="submit"
            className="rounded-[3px] border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            {submitted ? "Thanks!" : "Submit feedback"}
          </button>
        </div>
      </form>
    </div>
  );
}
