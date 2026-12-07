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
    <div className="bcs-card p-6 sm:p-8 space-y-6">
      {kind === "lessons" && (
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-white/10">
          <span className="text-[16px] font-bold text-slate-800 dark:text-slate-100">
            Finished reading this module?
          </span>
          <div className="flex flex-wrap items-center gap-3">
            {completedMsg && (
              <span className="text-[14px] font-semibold text-[#004197] dark:text-sky-300">
                {completedMsg}
              </span>
            )}
            <button
              type="button"
              onClick={markCompleted}
              className="bcs-btn-primary bcs-sheen px-5 py-2.5 text-[14px] font-bold"
            >
              Mark lesson completed
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-[15px] font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-100">
          Community Content Review
        </h2>
        {summary && summary.total_reviews > 0 && (
          <span className="text-[14px] font-medium text-slate-600 dark:text-slate-300">
            {summary.helpful_count}/{summary.total_reviews} found helpful · Clarity {summary.avg_clarity}/5
          </span>
        )}
      </div>

      <form onSubmit={handleReviewSubmit} className="space-y-4">
        <div className="flex flex-wrap items-center gap-3 text-[14px]">
          <span className="font-semibold text-slate-700 dark:text-slate-200">Was this clear?</span>
          <button
            type="button"
            onClick={() => setHelpful(true)}
            className={`rounded-[8px] border px-4 py-2 text-[14px] font-semibold transition-colors ${
              helpful
                ? "border-emerald-500 bg-emerald-50 text-emerald-800 dark:border-emerald-400 dark:bg-emerald-950/50 dark:text-emerald-200"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/20 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/15"
            }`}
          >
            Yes, helpful
          </button>
          <button
            type="button"
            onClick={() => setHelpful(false)}
            className={`rounded-[8px] border px-4 py-2 text-[14px] font-semibold transition-colors ${
              !helpful
                ? "border-rose-500 bg-rose-50 text-rose-800 dark:border-rose-400 dark:bg-rose-950/50 dark:text-rose-200"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/20 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/15"
            }`}
          >
            Needs work
          </button>
          <select
            value={clarity}
            onChange={(e) => setClarity(Number(e.target.value))}
            className="rounded-[8px] border border-slate-300 bg-white px-3.5 py-2 text-[14px] font-semibold text-slate-800 dark:border-white/20 dark:bg-[#08224e] dark:text-white"
          >
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                Clarity: {n}/5
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-3">
          <input
            type="text"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Optional suggestion for community reviewers..."
            className="flex-1 min-w-[240px] rounded-[8px] border border-slate-300 bg-white px-4 py-3 text-[15px] text-slate-900 placeholder-slate-400 focus:border-[#004181] focus:outline-none focus:ring-1 focus:ring-[#004181] dark:border-white/20 dark:bg-white/[0.05] dark:text-white dark:placeholder-slate-400 dark:focus:border-brand-lime dark:focus:ring-brand-lime"
          />
          <button
            type="submit"
            className="bcs-btn-secondary px-5 py-3 text-[14px] font-bold"
          >
            {submitted ? "Thanks!" : "Submit feedback"}
          </button>
        </div>
      </form>
    </div>
  );
}
