"use client";

import Link from "next/link";
import { useState } from "react";

type CaseStage = {
  id: string;
  label: string;
  state: "completed" | "current" | "upcoming";
};

type CaseStatusResponse = {
  reference_code: string;
  is_anonymous: boolean;
  category: string;
  channel: string;
  status: string;
  status_label: string;
  status_description: string;
  stages: CaseStage[];
  pdf_url: string;
  created_at: string;
  updated_at: string;
};

export default function CaseTracker() {
  const [referenceCode, setReferenceCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [caseData, setCaseData] = useState<CaseStatusResponse | null>(null);

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = referenceCode.trim().toUpperCase();
    if (!cleaned) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/reports/${encodeURIComponent(cleaned)}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || "Case reference not found.");
      }
      setCaseData((await res.json()) as CaseStatusResponse);
    } catch (err) {
      setCaseData(null);
      setError(err instanceof Error ? err.message : "Case reference not found.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <form
        onSubmit={handleLookup}
        className="lg:col-span-5 rounded-[3px] border border-slate-200 bg-white p-5 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-[#051a3f]"
      >
        <p className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
          Reference code lookup
        </p>
        <p className="text-xs text-slate-600 dark:text-slate-300 mb-3">
          Enter the <span className="font-mono font-semibold">BCS-...</span> code you received when submitting your report. No personal data is shown here.
        </p>
        <input
          type="text"
          value={referenceCode}
          onChange={(e) => setReferenceCode(e.target.value)}
          placeholder="BCS-A1B2C3D4"
          className="w-full rounded-[3px] border border-slate-300 bg-slate-50 px-3.5 py-2.5 font-mono text-sm uppercase text-slate-900 placeholder:text-slate-400 focus:border-[#004197] focus:outline-none dark:border-slate-700 dark:bg-[#08224e] dark:text-white dark:placeholder:text-slate-500"
        />
        {error && (
          <p className="mt-3 rounded-[3px] border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
            {error}
          </p>
        )}
        <div className="mt-4 flex items-center justify-between gap-3">
          <Link href="/report" className="text-xs font-semibold text-[#004197] hover:underline dark:text-[#7fb8ff]">
            Submit new report →
          </Link>
          <button
            type="submit"
            disabled={loading || referenceCode.trim().length < 4}
            className="rounded-[3px] bg-[#004197] px-4 py-2 text-sm font-semibold text-white hover:bg-[#003175] disabled:opacity-50"
          >
            {loading ? "Checking..." : "Track case"}
          </button>
        </div>
      </form>

      <div className="lg:col-span-7 rounded-[3px] border border-slate-200 bg-white p-5 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-[#051a3f]">
        {!caseData ? (
          <div className="flex h-full min-h-[220px] flex-col items-center justify-center text-center text-slate-500 dark:text-slate-400">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              No case loaded yet
            </p>
            <p className="mt-1 max-w-sm text-xs">
              Enter your reference code to inspect live progress stages and download your evidence summary PDF.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Case {caseData.reference_code} · {caseData.category.replace(/_/g, " ")} ({caseData.channel})
                </p>
                <p className="mt-1 text-xl font-extrabold text-slate-900 dark:text-white">
                  {caseData.status_label}
                </p>
              </div>
              <span className="rounded-[3px] border border-[#004197]/30 bg-[#004197]/10 px-2.5 py-1 text-xs font-bold uppercase text-[#004197] dark:border-[#7fb8ff]/30 dark:bg-[#7fb8ff]/10 dark:text-[#7fb8ff]">
                {caseData.is_anonymous ? "Anonymous" : "Named"}
              </span>
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-200">{caseData.status_description}</p>

            {/* 4-stage timeline */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {caseData.stages.map((stage, index) => {
                const tone =
                  stage.state === "completed"
                    ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                    : stage.state === "current"
                      ? "border-[#004197] bg-[#004197]/10 text-[#004197] dark:border-[#7fb8ff] dark:bg-[#7fb8ff]/15 dark:text-[#7fb8ff]"
                      : "border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-[#08224e] dark:text-slate-400";
                return (
                  <div key={stage.id} className={`rounded-[3px] border p-2.5 ${tone}`}>
                    <p className="text-[11px] font-mono uppercase">Step {index + 1}</p>
                    <p className="mt-0.5 text-xs font-bold">{stage.label}</p>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
              <span className="text-slate-500 dark:text-slate-400">
                Submitted {new Date(caseData.created_at).toLocaleString()}
              </span>
              <a
                href={caseData.pdf_url}
                className="rounded-[3px] bg-[#004197] px-3 py-1.5 font-semibold text-white hover:bg-[#003175]"
              >
                Download evidence PDF
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
