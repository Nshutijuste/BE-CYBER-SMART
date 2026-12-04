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

type VirusTotalResult = {
  status: string;
  gui_url: string;
  malicious: number;
  suspicious: number;
  harmless: number;
  undetected: number;
  note?: string | null;
};

type LinkCheckResponse = {
  normalized_url: string;
  hostname: string;
  ssrf_blocked: boolean;
  blocked_reason?: string | null;
  risk_score: number;
  risk_level: "low" | "medium" | "high";
  language: "en" | "rw" | "fr";
  summary: string;
  signals: SignalItem[];
  score_breakdown?: string[];
  virustotal: VirusTotalResult;
};

const SAMPLES = [
  { label: "Phishing lookalike", url: "http://mtn-momo-verify.xyz/login" },
  { label: "Official Irembo", url: "https://irembo.gov.rw" },
  { label: "SSRF local target", url: "http://127.0.0.1:8001/health" },
];

export default function LinkChecker() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<LinkCheckResponse | null>(null);

  async function handleCheck(e: React.FormEvent) {
    e.preventDefault();
    if (url.trim().length < 4) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/detect/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim() }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || "Could not check that link.");
      }
      setResult((await res.json()) as LinkCheckResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check that link.");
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
            <span>Link / URL checker (SSRF-safe + VirusTotal)</span>
          </div>
          {url && (
            <button
              type="button"
              onClick={() => {
                setUrl("");
                setResult(null);
                setError(null);
              }}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
            >
              Clear
            </button>
          )}
        </div>

        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-2">
          Paste a suspicious URL. Our backend never fetches arbitrary user URLs directly and blocks private/internal targets.
        </label>
        <input
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://example.com/verify"
          className="w-full rounded-[3px] border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#004197] focus:outline-none dark:border-slate-700 dark:bg-[#08224e] dark:text-white dark:placeholder:text-slate-500"
        />

        <div className="mt-3 flex flex-wrap gap-2">
          {SAMPLES.map((sample) => (
            <button
              key={sample.label}
              type="button"
              onClick={() => setUrl(sample.url)}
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
            Checks lookalikes, shorteners, Punycode, and VirusTotal
          </span>
          <button
            type="submit"
            disabled={loading || url.trim().length < 4}
            className="inline-flex items-center gap-2 rounded-[3px] bg-[#004197] px-4 py-2 text-sm font-semibold text-white hover:bg-[#003175] disabled:opacity-50"
          >
            {loading ? "Checking..." : "Check link"}
          </button>
        </div>
      </form>

      <div className="lg:col-span-6 rounded-[3px] border border-slate-200 bg-white p-5 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-[#051a3f]">
        {!result ? (
          <div className="flex h-full min-h-[240px] flex-col items-center justify-center text-center text-slate-500 dark:text-slate-400">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              No link checked yet
            </p>
            <p className="mt-1 max-w-sm text-xs">
              Paste a URL on the left to inspect SSRF safety, brand lookalikes, and VirusTotal reputation.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {result.ssrf_blocked && (
              <div className="rounded-[3px] border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
                <strong>SSRF protection triggered:</strong> {result.blocked_reason}
              </div>
            )}

            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Link risk assessment · {result.hostname || "target"}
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

            {/* VirusTotal Card */}
            <div className="rounded-[3px] border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-[#08224e]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  VirusTotal URL Reputation ({result.virustotal.status})
                </span>
                <a
                  href={result.virustotal.gui_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#004197] hover:underline dark:text-[#7fb8ff]"
                >
                  Open on VirusTotal →
                </a>
              </div>
              {result.virustotal.status === "live" ? (
                <p className="mt-1.5 text-xs text-slate-700 dark:text-slate-200">
                  Malicious: <strong>{result.virustotal.malicious}</strong> · Suspicious:{" "}
                  <strong>{result.virustotal.suspicious}</strong> · Harmless:{" "}
                  <strong>{result.virustotal.harmless}</strong> · Undetected:{" "}
                  <strong>{result.virustotal.undetected}</strong>
                </p>
              ) : (
                result.virustotal.note && (
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    {result.virustotal.note}
                  </p>
                )
              )}
            </div>

            {result.signals.length > 0 && (
              <div className="space-y-2.5 pt-1">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Evidence & signals ({result.signals.length})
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

            <div className="flex flex-wrap gap-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs font-semibold">
              <Link href="/report" className="text-[#004197] hover:underline dark:text-[#7fb8ff]">
                Report this link →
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
