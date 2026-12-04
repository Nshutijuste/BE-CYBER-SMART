"use client";

import Link from "next/link";
import { useState } from "react";

type SignalItem = {
  id: string;
  label: string;
  weight: number;
  matched_excerpt: string;
  explanation: string;
};

type NumberCheckResponse = {
  normalized_number: string;
  number_type: string;
  carrier_or_region: string;
  risk_score: number;
  risk_level: "low" | "medium" | "high";
  language: "en" | "rw" | "fr";
  summary: string;
  signals: SignalItem[];
  score_breakdown?: string[];
  guidance: string[];
  redacted_secrets: string[];
  privacy_warning?: string | null;
};

const SAMPLES = [
  { label: "RIB 166", number: "166", context: "" },
  {
    label: "Foreign prize call",
    number: "+2348012345678",
    context: "Said I won a MoMo prize and asked for my PIN",
  },
  {
    label: "USSD MoMo prompt",
    number: "*182*8*1*0788123456*50000#",
    context: "Stranger told me to dial this to receive a refund",
  },
];

export default function NumberChecker() {
  const [number, setNumber] = useState("");
  const [context, setContext] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<NumberCheckResponse | null>(null);

  async function handleCheck(e: React.FormEvent) {
    e.preventDefault();
    if (number.trim().length < 3) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/detect/number", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          number: number.trim(),
          context: context.trim(),
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || "Could not check that number.");
      }
      setResult((await res.json()) as NumberCheckResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check that number.");
    } finally {
      setLoading(false);
    }
  }

  const badgeTone =
    result?.risk_level === "high"
      ? "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
      : result?.risk_level === "medium"
        ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200"
        : "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200";

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <form
        onSubmit={handleCheck}
        className="lg:col-span-6 rounded-[3px] border border-slate-200 bg-white p-5 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-[#051a3f]"
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            <span>Phone, shortcode & USSD checker</span>
          </div>
          {(number || context) && (
            <button
              type="button"
              onClick={() => {
                setNumber("");
                setContext("");
                setResult(null);
                setError(null);
              }}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
            >
              Clear
            </button>
          )}
        </div>

        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
          Phone number, shortcode (e.g. 166, 100), or USSD code (*182*...#)
        </label>
        <input
          type="text"
          value={number}
          onChange={(e) => setNumber(e.target.value)}
          placeholder="+250788000000 or *182*..."
          className="w-full rounded-[3px] border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#004197] focus:outline-none dark:border-slate-700 dark:bg-[#08224e] dark:text-white dark:placeholder:text-slate-500"
        />

        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mt-4 mb-1.5">
          Optional context (what did the caller or SMS ask for?)
        </label>
        <textarea
          rows={3}
          value={context}
          onChange={(e) => setContext(e.target.value)}
          placeholder="e.g. Claimed to be MTN support and asked me to confirm a refund..."
          className="w-full rounded-[3px] border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#004197] focus:outline-none dark:border-slate-700 dark:bg-[#08224e] dark:text-white dark:placeholder:text-slate-500"
        />

        <div className="mt-3 flex flex-wrap gap-2">
          {SAMPLES.map((sample) => (
            <button
              key={sample.label}
              type="button"
              onClick={() => {
                setNumber(sample.number);
                setContext(sample.context);
              }}
              className="rounded-[3px] border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {sample.label}
            </button>
          ))}
        </div>

        {error && (
          <p className="mt-3 rounded-[3px] border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
            {error}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Verifies Rwanda carriers, shortcodes, and USSD risks
          </span>
          <button
            type="submit"
            disabled={loading || number.trim().length < 3}
            className="inline-flex items-center gap-2 rounded-[3px] bg-[#004197] px-4 py-2 text-sm font-semibold text-white hover:bg-[#003175] disabled:opacity-50"
          >
            {loading ? "Checking..." : "Check number"}
          </button>
        </div>
      </form>

      <div className="lg:col-span-6 rounded-[3px] border border-slate-200 bg-white p-5 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-[#051a3f]">
        {!result ? (
          <div className="flex h-full min-h-[240px] flex-col items-center justify-center text-center text-slate-500 dark:text-slate-400">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              No number checked yet
            </p>
            <p className="mt-1 max-w-sm text-xs">
              Enter a phone number, shortcode, or USSD string to check carrier info, scam signals, and safety steps.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {result.privacy_warning && (
              <div className="rounded-[3px] border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                {result.privacy_warning}
              </div>
            )}

            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {result.carrier_or_region}
                </p>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-3xl font-extrabold">{result.risk_score}</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">/ 100</span>
                </div>
              </div>
              <span className={`inline-flex items-center gap-1.5 rounded-[3px] border px-2.5 py-1 text-xs font-bold uppercase ${badgeTone}`}>
                {result.risk_level} risk
              </span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-[3px] bg-slate-200 dark:bg-slate-800">
              <div
                className={`h-full transition-all duration-300 ${
                  result.risk_level === "high"
                    ? "bg-rose-600"
                    : result.risk_level === "medium"
                      ? "bg-amber-500"
                      : "bg-emerald-600"
                }`}
                style={{ width: `${Math.max(4, result.risk_score)}%` }}
              />
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-200">{result.summary}</p>

            {result.score_breakdown && result.score_breakdown.length > 0 && (
              <div className="rounded-[3px] border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-[#08224e]">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                  How this score was calculated
                </p>
                <ul className="space-y-1 text-xs font-mono text-slate-700 dark:text-slate-200 list-disc pl-4">
                  {result.score_breakdown.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
            )}

            {result.signals.length > 0 && (
              <div className="space-y-2.5 pt-1">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Detected signals ({result.signals.length})
                </p>
                {result.signals.map((sig) => (
                  <div
                    key={sig.id}
                    className="rounded-[3px] border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-[#08224e]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {sig.label}
                      </span>
                      <span className="rounded-[3px] bg-slate-200 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                        +{sig.weight}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{sig.explanation}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-[3px] border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-[#08224e]">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                Recommended verification steps
              </p>
              <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200 list-disc pl-4">
                {result.guidance.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap gap-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs font-semibold">
              <Link href="/report" className="text-[#004197] hover:underline dark:text-[#7fb8ff]">
                Report this number →
              </Link>
              <Link href="/triage" className="text-slate-600 hover:underline dark:text-slate-300">
                Get urgent steps on /triage →
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
