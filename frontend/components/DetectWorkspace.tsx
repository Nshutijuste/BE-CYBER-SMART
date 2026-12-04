"use client";

import { useState } from "react";

import LinkChecker from "@/components/LinkChecker";
import NumberChecker from "@/components/NumberChecker";
import ScamTextAnalyzer from "@/components/ScamTextAnalyzer";

type TabId = "text" | "link" | "number";

const TABS: { id: TabId; label: string }[] = [
  { id: "text", label: "Message text" },
  { id: "link", label: "Link / URL" },
  { id: "number", label: "Phone / MoMo number" },
];

export default function DetectWorkspace() {
  const [activeTab, setActiveTab] = useState<TabId>("text");

  return (
    <div className="space-y-6">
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

      {activeTab === "text" && <ScamTextAnalyzer />}
      {activeTab === "link" && <LinkChecker />}
      {activeTab === "number" && <NumberChecker />}
    </div>
  );
}
