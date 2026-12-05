"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import KineticCard from "@/components/KineticCard";
import LinkChecker from "@/components/LinkChecker";
import NumberChecker from "@/components/NumberChecker";
import ScamTextAnalyzer from "@/components/ScamTextAnalyzer";

type TabId = "text" | "link" | "number";

const TABS: { id: TabId; num: string; label: string }[] = [
  { id: "text", num: "01", label: "Message text" },
  { id: "link", num: "02", label: "Link / URL" },
  { id: "number", num: "03", label: "Phone / MoMo number" },
];

type EvalEntry = {
  model_name: string;
  precision: number;
  recall: number;
  false_positive_rate: number;
  lookalike_recall: number;
};

export default function DetectWorkspace() {
  const [activeTab, setActiveTab] = useState<TabId>("text");
  const [evalModels, setEvalModels] = useState<EvalEntry[]>([]);

  useEffect(() => {
    fetch("/api/v1/detect/models/eval")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.models) setEvalModels(data.models);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-8">
      {/* Unified Command Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/90 pb-5 dark:border-sky-400/15">
        <div
          role="tablist"
          aria-label="Detection tools"
          className="inline-flex flex-wrap gap-1.5 rounded-[2px] border border-slate-200/90 bg-white/85 p-1.5 shadow-sm backdrop-blur-xl dark:border-sky-400/20 dark:bg-[#081736]/85"
        >
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-[2px] px-4 py-2 text-[13px] font-bold transition-all duration-200 ${
                  isActive
                    ? "bg-gradient-to-r from-[#00357a] to-[#0066ff] text-white shadow-sm shadow-[#0066ff]/30 dark:ring-1 dark:ring-sky-300/35"
                    : "text-slate-600 hover:bg-[#0066ff]/8 hover:text-[#004181] dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                }`}
              >
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    isActive ? "text-sky-200" : "text-slate-400 dark:text-slate-500"
                  }`}
                >
                  {tab.num}
                </span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <Link
          href="/breach"
          className="bcs-btn-secondary inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-bold"
        >
          <span className="bcs-pulse-dot size-2 rounded-full bg-[#0066ff] text-[#0066ff] dark:bg-sky-400 dark:text-sky-400" />
          <span>Zero-storage Breach Check</span>
          <span aria-hidden="true">→</span>
        </Link>
      </div>

      {/* Main Analyzer Stage */}
      <div className="w-full">
        {activeTab === "text" && <ScamTextAnalyzer />}
        {activeTab === "link" && <LinkChecker />}
        {activeTab === "number" && <NumberChecker />}
      </div>

      {/* Detection Transparency Metrics */}
      {evalModels.length > 0 && (
        <KineticCard className="p-6 sm:p-7">
          <div className="relative z-10">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
              <div className="flex items-center gap-2.5">
                <span className="bcs-pulse-dot size-2 rounded-full bg-[#0066ff] text-[#0066ff] dark:bg-sky-400 dark:text-sky-400" />
                <h2 className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#004181] dark:text-sky-300">
                  Detection Transparency · Recorded Evaluation Metrics
                </h2>
              </div>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Held-out synthetic + lookalike test split (60 samples)
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {evalModels.map((m) => (
                <div
                  key={m.model_name}
                  className="rounded-[2px] border border-slate-200/90 bg-white/80 p-4 shadow-2xs transition-colors hover:border-[#0066ff]/30 dark:border-sky-400/18 dark:bg-[#071838]/85 dark:hover:border-sky-400/35"
                >
                  <p className="font-mono text-xs font-bold text-slate-950 dark:text-white">
                    {m.model_name}
                  </p>
                  <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-200/70 pt-3 dark:border-white/10">
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Precision
                      </span>
                      <span className="font-display text-base font-extrabold tabular-nums text-[#004181] dark:text-sky-300">
                        {(m.precision * 100).toFixed(0)}%
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Recall
                      </span>
                      <span className="font-display text-base font-extrabold tabular-nums text-[#004181] dark:text-sky-300">
                        {(m.recall * 100).toFixed(0)}%
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        FPR
                      </span>
                      <span className="font-display text-base font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">
                        {(m.false_positive_rate * 100).toFixed(0)}%
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </KineticCard>
      )}
    </div>
  );
}
