"use client";

import Link from "next/link";
import { useState } from "react";

interface Signal {
  id: string;
  label: string;
  weight: number;
  matched_excerpt: string;
  explanation: string;
}

interface DetectTextResult {
  risk_score: number;
  risk_level: "low" | "medium" | "high";
  language: "en" | "rw" | "fr";
  summary: string;
  signals: Signal[];
  ai_risk_score?: number;
  ai_risk_level?: "low" | "medium" | "high";
  ai_indicators?: Signal[];
  ai_disclaimer?: string;
  anomaly_score?: number | null;
  score_breakdown?: string[];
  redacted_secrets: string[];
  privacy_warning: string | null;
}

const SAMPLES = [
  "URGENT from MTN support: your account is suspended. Click http://mtn-verify.xyz and enter your PIN immediately.",
  "Umuntu yanyoherereje SMS avuga ko yibeshye kuri MoMo none ari kunsaba kuyasubiza byihuse.",
  "Good morning, remember to bring your notebook to the community workshop tomorrow.",
];

const LEVEL_STYLES: Record<DetectTextResult["risk_level"], { badge: string; bar: string }> = {
  high: {
    badge: "border-rose-500/40 bg-rose-50 text-rose-900 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-200",
    bar: "bg-rose-600 dark:bg-rose-500",
  },
  medium: {
    badge: "border-amber-500/40 bg-amber-50 text-amber-900 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-200",
    bar: "bg-amber-500",
  },
  low: {
    badge: "border-[#4db814]/50 bg-[#4db814]/10 text-[#078a0f] dark:text-[#4db814]",
    bar: "bg-[#078a0f] dark:bg-[#4db814]",
  },
};

export default function ScamTextAnalyzer() {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DetectTextResult | null>(null);

  const analyze = async (input: string) => {
    const trimmed = input.trim();
    if (trimmed.length < 5) {
      setError("Please paste at least 5 characters to analyze.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/detect/text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: trimmed }),
      });
      if (!res.ok) {
        throw new Error(`Analysis failed (HTTP ${res.status}).`);
      }
      setResult(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not analyze text.");
    } finally {
      setLoading(false);
    }
  };

  const styles = result ? LEVEL_STYLES[result.risk_level] : null;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void analyze(text);
        }}
        className="rounded-[3px] border border-slate-300/80 bg-white/95 p-6 sm:p-8 shadow-sm dark:border-white/10 dark:bg-[#001d47]/90 space-y-5"
      >
        <label
          htmlFor="detect-text-input"
          className="block font-display text-lg font-bold text-slate-900 dark:text-white"
        >
          Paste an SMS, WhatsApp message, or email to score scam signals
        </label>
        <textarea
          id="detect-text-input"
          rows={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Paste the message here (real PINs, OTPs, and passwords are automatically redacted)..."
          className="w-full rounded-[3px] border border-slate-300 bg-white px-4 py-3 text-[15px] text-slate-900 placeholder:text-slate-400 focus:border-[#004181] focus:outline-none dark:border-white/15 dark:bg-[#001433] dark:text-white"
        />

        <div className="flex flex-wrap gap-2">
          {SAMPLES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setText(s);
                void analyze(s);
              }}
              className="rounded-[3px] border border-slate-300/80 bg-slate-50 px-3 py-1.5 text-left text-[12px] font-medium text-slate-700 hover:border-[#004181]/40 hover:bg-white dark:border-white/15 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10 transition-colors"
            >
              {s}
            </button>
          ))}
        </div>

        {error && (
          <p className="rounded-[3px] border border-rose-400/50 bg-rose-50 px-3.5 py-2 text-[14px] text-rose-800 dark:border-rose-400/30 dark:bg-rose-500/10 dark:text-rose-200">
            {error}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading}
            className="rounded-[3px] bg-[#004181] px-6 py-2.5 text-[15px] font-bold text-white shadow-sm hover:bg-[#003466] disabled:opacity-60 dark:bg-[#b2cde3] dark:text-[#001433]"
          >
            {loading ? "Analyzing..." : "Analyze text"}
          </button>
        </div>
      </form>

      {result && styles && (
        <div className="motion-safe:animate-rise rounded-[3px] border border-slate-300/80 bg-white/95 p-6 sm:p-8 shadow-sm dark:border-white/10 dark:bg-[#001d47]/90 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className={`rounded-[3px] border px-3 py-1 text-[13px] font-bold uppercase ${styles.badge}`}>
              {result.risk_level} risk · {result.risk_score}/100
            </span>
            <span className="font-mono text-[12px] font-semibold text-slate-600 dark:text-slate-300">
              Language: {result.language.toUpperCase()}
            </span>
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-[3px] bg-slate-200 dark:bg-white/10">
            <div
              className={`h-full transition-all duration-500 ease-out ${styles.bar}`}
              style={{ width: `${result.risk_score}%` }}
            />
          </div>

          {result.privacy_warning && (
            <div className="rounded-[3px] border border-rose-400/50 bg-rose-50 px-4 py-2.5 text-[13px] font-semibold text-rose-900 dark:border-rose-400/30 dark:bg-rose-500/10 dark:text-rose-200">
              {result.privacy_warning}
            </div>
          )}

          <p className="text-[16px] font-medium leading-relaxed text-slate-900 dark:text-white">
            {result.summary}
          </p>

          {result.score_breakdown && result.score_breakdown.length > 0 && (
            <div className="rounded-[3px] border border-slate-200 bg-slate-50/80 p-3 dark:border-white/10 dark:bg-white/[0.03]">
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
            <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-white/10">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Evidence &amp; Risk Signals ({result.signals.length})
              </h3>
              <div className="space-y-2">
                {result.signals.map((sig) => (
                  <div
                    key={sig.id}
                    className="rounded-[3px] border border-slate-200 bg-slate-50/80 p-3.5 dark:border-white/10 dark:bg-white/[0.03] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[14px] text-slate-900 dark:text-white">
                        {sig.label}
                      </span>
                      <span className="font-mono text-[12px] font-bold text-[#004181] dark:text-[#b2cde3]">
                        +{sig.weight}
                      </span>
                    </div>
                    <p className="text-[12px] font-mono text-rose-700 dark:text-rose-300">
                      Matched: &ldquo;{sig.matched_excerpt}&rdquo;
                    </p>
                    <p className="text-[13px] text-slate-600 dark:text-slate-300">
                      {sig.explanation}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-[3px] border border-slate-200 bg-slate-50/80 p-3.5 dark:border-white/10 dark:bg-white/[0.03] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                AI-Scam Risk Indicators · {result.ai_risk_score ?? 0}/100 ({result.ai_risk_level ?? "low"})
              </span>
              <span className="rounded-[3px] bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                Risk signal · Never proof
              </span>
            </div>
            {result.ai_disclaimer && (
              <p className="text-[12px] text-slate-600 dark:text-slate-300">{result.ai_disclaimer}</p>
            )}
            {result.ai_indicators && result.ai_indicators.length > 0 && (
              <div className="space-y-1.5 pt-1">
                {result.ai_indicators.map((ind) => (
                  <div
                    key={ind.id}
                    className="rounded-[3px] border border-slate-200 bg-white px-3 py-2 text-xs dark:border-white/10 dark:bg-[#051a3f]"
                  >
                    <div className="flex items-center justify-between gap-2 font-bold text-slate-900 dark:text-white">
                      <span>{ind.label}</span>
                      <span className="font-mono text-[#004181] dark:text-[#b2cde3]">+{ind.weight}</span>
                    </div>
                    <p className="mt-0.5 text-slate-600 dark:text-slate-300">{ind.explanation}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-4 pt-2 border-t border-slate-200 dark:border-white/10 text-[14px] font-bold">
            <Link href="/triage" className="text-[#004181] hover:underline dark:text-[#b2cde3]">
              Get guided recovery steps →
            </Link>
            <Link href="/report" className="text-[#004181] hover:underline dark:text-[#b2cde3]">
              Report this scam →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
