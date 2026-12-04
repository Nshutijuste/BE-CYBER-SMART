"use client";

import Link from "next/link";
import { useState } from "react";

type BreachKind = "password" | "email";

type BreachResponse = {
  kind: BreachKind;
  breached: boolean;
  exposure_count: number;
  risk_level: "low" | "medium" | "high";
  source: string;
  data_stored: boolean;
  masked_target: string;
  k_anonymity_prefix?: string | null;
  summary: string;
  recommendations: string[];
  hibp_url: string;
};

export default function BreachChecker() {
  const [kind, setKind] = useState<BreachKind>("password");
  const [value, setValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BreachResponse | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (value.trim().length < 4) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/detect/breach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, value }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || "Could not complete breach check.");
      }
      setResult((await res.json()) as BreachResponse);
      setValue("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete breach check.");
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
    <div className="space-y-6">
      <div className="rounded-[3px] border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200">
        <strong>Privacy guarantee (Zero data stored):</strong> Passwords are checked using 5-character SHA-1
        k-anonymity against Have I Been Pwned. Nothing you type here is saved to our database or logs.
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-6 rounded-[3px] border border-slate-200 bg-white p-5 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-[#051a3f]"
        >
          <div className="inline-flex gap-2 rounded-[3px] border border-slate-200 bg-slate-50 p-1 mb-4 dark:border-slate-700 dark:bg-[#08224e]">
            {(["password", "email"] as BreachKind[]).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setKind(tab);
                  setValue("");
                  setResult(null);
                  setError(null);
                }}
                className={`rounded-[3px] px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                  kind === tab
                    ? "bg-[#004197] text-white"
                    : "text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-700"
                }`}
              >
                {tab} check
              </button>
            ))}
          </div>

          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-2">
            {kind === "password"
              ? "Enter a password to test (cleared from the input box immediately after checking)"
              : "Enter an email address to get zero-storage breach hygiene steps + HIBP link"}
          </label>
          <input
            type={kind === "password" ? "password" : "email"}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            autoComplete="off"
            placeholder={kind === "password" ? "Enter password to check..." : "you@example.com"}
            className="w-full rounded-[3px] border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#004197] focus:outline-none dark:border-slate-700 dark:bg-[#08224e] dark:text-white dark:placeholder:text-slate-500"
          />

          {error && (
            <p className="mt-3 rounded-[3px] border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
              {error}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {kind === "password" ? "Uses HIBP k-anonymity range API" : "Zero-storage email hygiene check"}
            </span>
            <button
              type="submit"
              disabled={loading || value.trim().length < 4}
              className="rounded-[3px] bg-[#004197] px-4 py-2 text-sm font-semibold text-white hover:bg-[#003175] disabled:opacity-50"
            >
              {loading ? "Checking..." : "Check now"}
            </button>
          </div>
        </form>

        <div className="lg:col-span-6 rounded-[3px] border border-slate-200 bg-white p-5 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-[#051a3f]">
          {!result ? (
            <div className="flex h-full min-h-[220px] flex-col items-center justify-center text-center text-slate-500 dark:text-slate-400">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                No breach check run yet
              </p>
              <p className="mt-1 max-w-sm text-xs">
                Check whether a password has appeared in known data leaks without ever storing or logging your input.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {result.kind} · {result.source} · stored: {result.data_stored ? "yes" : "no"}
                  </p>
                  <p className="mt-1 text-lg font-extrabold text-slate-900 dark:text-white">
                    {result.breached
                      ? `Exposed (${result.exposure_count.toLocaleString()} matches)`
                      : "No exposure found"}
                  </p>
                </div>
                <span className={`rounded-[3px] border px-2.5 py-1 text-xs font-bold uppercase ${badgeTone}`}>
                  {result.risk_level} risk
                </span>
              </div>

              {result.k_anonymity_prefix && (
                <p className="text-xs font-mono text-slate-600 dark:text-slate-300">
                  SHA-1 k-anonymity prefix sent: <strong>{result.k_anonymity_prefix}</strong> (remaining 35 chars matched locally)
                </p>
              )}

              <p className="text-sm text-slate-700 dark:text-slate-200">{result.summary}</p>

              <div className="rounded-[3px] border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-[#08224e]">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                  Recommended actions
                </p>
                <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200 list-disc pl-4">
                  {result.recommendations.map((rec) => (
                    <li key={rec}>{rec}</li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs font-semibold">
                <a
                  href={result.hibp_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#004197] hover:underline dark:text-[#7fb8ff]"
                >
                  Open Have I Been Pwned →
                </a>
                <Link href="/detect" className="text-slate-600 hover:underline dark:text-slate-300">
                  Back to Scam &amp; Link Checker →
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
