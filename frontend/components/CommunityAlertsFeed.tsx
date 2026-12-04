"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type AlertItem = {
  id: string;
  title: string;
  category: string;
  severity: "high" | "medium" | "low";
  language: "en" | "rw" | "fr";
  summary: string;
  indicators: string[];
  created_at: string;
};

const SEVERITIES = ["all", "high", "medium", "low"] as const;

async function requestAlerts(severity: (typeof SEVERITIES)[number]): Promise<AlertItem[]> {
  const qs = severity === "all" ? "" : `?severity=${encodeURIComponent(severity)}`;
  const res = await fetch(`/api/v1/alerts${qs}`);
  if (!res.ok) throw new Error("Could not load community alerts.");
  return (await res.json()) as AlertItem[];
}

export default function CommunityAlertsFeed() {
  const [severity, setSeverity] = useState<(typeof SEVERITIES)[number]>("all");
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAnalyst, setIsAnalyst] = useState(false);

  // Analyst publish form state
  const [title, setTitle] = useState("");
  const [newSeverity, setNewSeverity] = useState<"high" | "medium" | "low">("high");
  const [summary, setSummary] = useState("");
  const [indicatorsText, setIndicatorsText] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [publishMsg, setPublishMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    requestAlerts(severity)
      .then((data) => {
        if (active) setAlerts(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [severity]);

  useEffect(() => {
    fetch("/api/v1/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((me) => {
        if (me?.role === "analyst") setIsAnalyst(true);
      })
      .catch(() => {});
  }, []);

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (title.trim().length < 5 || summary.trim().length < 10) return;
    setPublishing(true);
    setPublishMsg(null);
    try {
      const indicators = indicatorsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch("/api/v1/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          category: "mobile_money_scam",
          severity: newSeverity,
          language: "en",
          summary: summary.trim(),
          indicators,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || "Could not publish alert.");
      }
      setTitle("");
      setSummary("");
      setIndicatorsText("");
      setPublishMsg("Community alert published.");
      setAlerts(await requestAlerts(severity));
    } catch (err) {
      setPublishMsg(err instanceof Error ? err.message : "Could not publish alert.");
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap gap-1.5 rounded-[3px] border border-slate-200 bg-white p-1.5 shadow-sm dark:border-slate-800 dark:bg-[#051a3f]">
          {SEVERITIES.map((sev) => (
            <button
              key={sev}
              type="button"
              onClick={() => setSeverity(sev)}
              className={`rounded-[3px] px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                severity === sev
                  ? "bg-[#004197] text-white"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {sev === "all" ? "All severities" : `${sev} severity`}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-3 text-xs font-semibold">
          <Link href="/detect" className="text-[#004197] hover:underline dark:text-[#7fb8ff]">
            Check a link or message →
          </Link>
          <Link href="/report" className="text-slate-600 hover:underline dark:text-slate-300">
            Report a scam →
          </Link>
        </div>
      </div>

      {isAnalyst && (
        <form
          onSubmit={handlePublish}
          className="rounded-[3px] border border-[#004197]/30 bg-white p-5 shadow-sm dark:border-[#7fb8ff]/30 dark:bg-[#051a3f] space-y-3"
        >
          <p className="text-xs font-bold uppercase tracking-wider text-[#004197] dark:text-[#7fb8ff]">
            Analyst Alert Publisher
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Alert title (e.g. New Fake RRA Tax SMS)"
              className="sm:col-span-3 rounded-[3px] border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#08224e] dark:text-white"
            />
            <select
              value={newSeverity}
              onChange={(e) => setNewSeverity(e.target.value as "high" | "medium" | "low")}
              className="rounded-[3px] border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#08224e] dark:text-white"
            >
              <option value="high">High severity</option>
              <option value="medium">Medium severity</option>
              <option value="low">Low severity</option>
            </select>
          </div>
          <textarea
            rows={2}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Describe the scam pattern and how citizens can stay safe..."
            className="w-full rounded-[3px] border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#08224e] dark:text-white"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="text"
              value={indicatorsText}
              onChange={(e) => setIndicatorsText(e.target.value)}
              placeholder="Comma-separated indicators (e.g. rra-refund.xyz, *182* lure)"
              className="flex-1 min-w-[220px] rounded-[3px] border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-[#08224e] dark:text-white"
            />
            <button
              type="submit"
              disabled={publishing || title.trim().length < 5 || summary.trim().length < 10}
              className="rounded-[3px] bg-[#004197] px-4 py-2 text-xs font-semibold text-white hover:bg-[#003175] disabled:opacity-50"
            >
              {publishing ? "Publishing..." : "Publish alert"}
            </button>
          </div>
          {publishMsg && <p className="text-xs font-semibold text-[#004197] dark:text-[#7fb8ff]">{publishMsg}</p>}
        </form>
      )}

      {loading ? (
        <div className="rounded-[3px] border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm dark:border-slate-800 dark:bg-[#051a3f] dark:text-slate-300">
          Loading community alerts...
        </div>
      ) : alerts.length === 0 ? (
        <div className="rounded-[3px] border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm dark:border-slate-800 dark:bg-[#051a3f] dark:text-slate-300">
          No community alerts for this severity filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {alerts.map((alert) => {
            const sevTone =
              alert.severity === "high"
                ? "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
                : alert.severity === "medium"
                  ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
                  : "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200";
            return (
              <article
                key={alert.id}
                className="flex flex-col justify-between rounded-[3px] border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#051a3f] space-y-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {alert.category.replace(/_/g, " ")}
                    </span>
                    <span className={`rounded-[3px] border px-2 py-0.5 text-[11px] font-bold uppercase ${sevTone}`}>
                      {alert.severity}
                    </span>
                  </div>
                  <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                    {alert.title}
                  </h2>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {alert.summary}
                  </p>
                </div>

                {alert.indicators.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                    {alert.indicators.map((ind) => (
                      <span
                        key={ind}
                        className="rounded-[3px] bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-700 dark:bg-[#08224e] dark:text-slate-200"
                      >
                        {ind}
                      </span>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
