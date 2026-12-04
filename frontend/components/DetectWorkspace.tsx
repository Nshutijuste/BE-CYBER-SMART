"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import LinkChecker from "@/components/LinkChecker";
import NumberChecker from "@/components/NumberChecker";
import ScamTextAnalyzer from "@/components/ScamTextAnalyzer";

type TabId = "text" | "link" | "number";

const TABS: { id: TabId; label: string }[] = [
  { id: "text", label: "Message text" },
  { id: "link", label: "Link / URL" },
  { id: "number", label: "Phone / MoMo number" },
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Detection tools"
          className="inline-flex flex-wrap gap-2 rounded-[3px] border border-slate-200 bg-white p-1.5 shadow-sm dark:border-slate-800 dark:bg-[#051a3f]"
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
                className={`inline-flex items-center gap-2 rounded-[3px] px-3.5 py-2 text-xs font-semibold transition-colors ${
                  isActive
                    ? "bg-[#004197] text-white"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <Link
          href="/breach"
          className="rounded-[3px] border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#004197] shadow-sm hover:bg-slate-50 dark:border-slate-800 dark:bg-[#051a3f] dark:text-[#7fb8ff]"
        >
          Zero-storage Breach Check →
        </Link>
      </div>

      {activeTab === "text" && <ScamTextAnalyzer />}
      {activeTab === "link" && <LinkChecker />}
      {activeTab === "number" && <NumberChecker />}

      {evalModels.length > 0 && (
        <section className="rounded-[3px] border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#051a3f]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Detection Transparency · Recorded Evaluation Metrics
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Held-out synthetic + lookalike test split (60 samples)
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {evalModels.map((m) => (
              <div
                key={m.model_name}
                className="rounded-[3px] border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-[#08224e]"
              >
                <p className="text-xs font-bold text-slate-900 dark:text-white">{m.model_name}</p>
                <p className="mt-1 text-xs font-mono text-slate-600 dark:text-slate-300">
                  Precision: {(m.precision * 100).toFixed(0)}% · Recall: {(m.recall * 100).toFixed(0)}% · FPR:{" "}
                  {(m.false_positive_rate * 100).toFixed(0)}%
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
