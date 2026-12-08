"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import BreachChecker from "@/components/BreachChecker";
import DetectWorkspace from "@/components/DetectWorkspace";
import ReportScamForm from "@/components/ReportScamForm";
import WorkspaceScopeBar, { useWorkspaceScope } from "@/components/WorkspaceScopeBar";
import { roleLabel } from "@/lib/roleNav";

type DashboardTab = "overview" | "report" | "detect" | "breach";

type MeResponse = {
  id: string;
  role: string;
  permissions?: string[];
  mfa_verified: boolean;
  email?: string | null;
  phone?: string | null;
  display_name?: string | null;
};

type MyCase = {
  reference_code: string;
  is_anonymous: boolean;
  category: string;
  channel: string;
  status: string;
  status_label?: string;
  status_description?: string;
  summary?: string;
  pdf_url: string;
  created_at: string;
};

const CASE_STATUS_PILL: Record<string, string> = {
  submitted: "border-[#1D64EC]/45 bg-[#1D64EC]/12 text-[#1D64EC] dark:text-[#60a5fa]",
  triaged: "border-[#F5820D]/50 bg-[#F5820D]/14 text-[#c26105] dark:text-[#ffb454]",
  investigating: "border-[#1D64EC]/50 bg-[#1D64EC]/14 text-[#1D64EC] dark:text-[#60a5fa]",
  resolved: "border-[#16A34A]/50 bg-[#16A34A]/14 text-[#15803d] dark:text-[#4ade80]",
  closed: "border-[#E53935]/50 bg-[#E53935]/14 text-[#c62828] dark:text-[#f87171]",
};

type BadgeItem = {
  id: string;
  name: string;
  description: string;
  earned: boolean;
};

export default function SubscriberDashboard() {
  const { scope, institutions, selectedId, selectScope } = useWorkspaceScope();
  const [user, setUser] = useState<MeResponse | null>(null);
  const [myCases, setMyCases] = useState<MyCase[]>([]);
  const [allCases, setAllCases] = useState<MyCase[]>([]);
  const [canReviewAll, setCanReviewAll] = useState(false);
  const [caseScope, setCaseScope] = useState<"all" | "mine">("mine");
  const [badges, setBadges] = useState<BadgeItem[]>([]);
  const [completedCount, setCompletedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<DashboardTab>("overview");

  const refreshCases = useCallback(async (reviewAll?: boolean) => {
    const [mineRes, queueRes] = await Promise.all([
      fetch("/api/v1/reports/mine"),
      reviewAll ? fetch("/api/v1/reports/queue") : Promise.resolve(null),
    ]);
    if (mineRes.ok) {
      setMyCases((await mineRes.json()) as MyCase[]);
    }
    if (queueRes && queueRes.ok) {
      setAllCases((await queueRes.json()) as MyCase[]);
    }
  }, []);

  useEffect(() => {
    async function load() {
      try {
        const meRes = await fetch("/api/v1/me");
        if (!meRes.ok) {
          setUser(null);
          return;
        }
        const meData = (await meRes.json()) as MeResponse;
        setUser(meData);
        const reviewer = Boolean(meData.permissions?.includes("review_cases") && meData.mfa_verified);
        setCanReviewAll(reviewer);
        if (reviewer) setCaseScope("all");

        const [casesRes, queueRes, progRes] = await Promise.all([
          fetch("/api/v1/reports/mine"),
          reviewer ? fetch("/api/v1/reports/queue") : Promise.resolve(null),
          fetch("/api/v1/learn/progress"),
        ]);
        if (casesRes.ok) {
          setMyCases((await casesRes.json()) as MyCase[]);
        }
        if (queueRes && queueRes.ok) {
          setAllCases((await queueRes.json()) as MyCase[]);
        }
        if (progRes.ok) {
          const prog = await progRes.json();
          setBadges(prog.badges || []);
          setCompletedCount(prog.completed_count || 0);
        }
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  function selectTab(next: DashboardTab) {
    setActiveTab(next);
    if (next === "overview") {
      void refreshCases(canReviewAll);
    }
  }

  if (loading) {
    return (
      <div className="rounded-[8px] border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm dark:border-slate-800 dark:bg-[#051a3f] dark:text-slate-300">
        Loading your subscriber dashboard...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="rounded-[8px] border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-[#051a3f] space-y-4">
        <p className="text-base font-bold text-slate-900 dark:text-white">
          Sign in to view your subscriber dashboard
        </p>
        <p className="mx-auto max-w-md text-xs text-slate-600 dark:text-slate-300">
          Track all scam reports linked to your account, download evidence PDFs, and access your safety tools in one place.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link
            href="/login"
            className="rounded-[8px] bg-[#004197] px-4 py-2 text-sm font-semibold text-white hover:bg-[#003175]"
          >
            Sign in
          </Link>
          <Link
            href="/track"
            className="rounded-[8px] border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#08224e] dark:text-slate-200 dark:hover:bg-[#0f3470] dark:hover:text-white transition-colors"
          >
            Track anonymous report by code
          </Link>
        </div>
      </div>
    );
  }

  const baseCases = canReviewAll && caseScope === "all" ? allCases : myCases;
  const cases =
    canReviewAll && scope.kind === "institution"
      ? baseCases.filter((c) => {
          const hay = `${c.summary ?? ""} ${c.category} ${c.reference_code}`.toLowerCase();
          return (
            hay.includes(scope.institution.name.toLowerCase()) ||
            hay.includes(scope.institution.domain.toLowerCase())
          );
        })
      : baseCases;
  const openCount = cases.filter((c) => !["resolved", "closed"].includes(c.status)).length;
  const resolvedCount = cases.length - openCount;

  return (
    <div className="space-y-6">
      {canReviewAll && (
        <WorkspaceScopeBar
          institutions={institutions}
          selectedId={selectedId}
          onSelect={selectScope}
        />
      )}
      {/* Account Summary */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[8px] border border-slate-300/90 bg-white p-6 shadow-[0_14px_34px_-12px_rgba(0,41,102,0.22),0_4px_12px_-4px_rgba(15,23,42,0.12)] dark:border-sky-400/22 dark:bg-[#051a3f] dark:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.85),0_0_0_1px_rgba(56,189,248,0.12)]">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Signed in as {roleLabel(user.role, user.role)} {user.mfa_verified ? "· 2FA active" : ""}
          </p>
          <p className="mt-0.5 text-base font-extrabold text-slate-900 dark:text-white">
            {user.display_name || user.email || user.phone || "Active Account"}
            {user.email && user.display_name ? (
              <span className="ml-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                ({user.email})
              </span>
            ) : null}
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-slate-400 dark:text-slate-500">
            ID: {user.id}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => selectTab("overview")}
            className={`cursor-pointer rounded-[8px] px-4 py-2.5 text-[13.5px] font-bold transition-all ${
              activeTab === "overview"
                ? "bg-gradient-to-r from-[#00357a] to-[#0066ff] text-white shadow-sm"
                : "border border-slate-300 bg-slate-50 text-slate-800 shadow-xs hover:bg-slate-100 dark:border-sky-400/35 dark:bg-[#0a2a5e] dark:text-white dark:hover:bg-[#113d82]"
            }`}
          >
            Overview
          </button>
          <button
            type="button"
            onClick={() => selectTab("report")}
            className={`cursor-pointer rounded-[8px] px-4 py-2.5 text-[13.5px] font-bold transition-all ${
              activeTab === "report"
                ? "bg-gradient-to-r from-[#00357a] to-[#0066ff] text-white shadow-sm"
                : "border border-slate-300 bg-slate-50 text-slate-800 shadow-xs hover:bg-slate-100 dark:border-sky-400/35 dark:bg-[#0a2a5e] dark:text-white dark:hover:bg-[#113d82]"
            }`}
          >
            + New report
          </button>
          <button
            type="button"
            onClick={() => selectTab("detect")}
            className={`cursor-pointer rounded-[8px] px-4 py-2.5 text-[13.5px] font-bold transition-all ${
              activeTab === "detect"
                ? "bg-gradient-to-r from-[#00357a] to-[#0066ff] text-white shadow-sm"
                : "border border-slate-300 bg-slate-50 text-slate-800 shadow-xs hover:bg-slate-100 dark:border-sky-400/35 dark:bg-[#0a2a5e] dark:text-white dark:hover:bg-[#113d82]"
            }`}
          >
            Scam &amp; Link Checker
          </button>
          <button
            type="button"
            onClick={() => selectTab("breach")}
            className={`cursor-pointer rounded-[8px] px-4 py-2.5 text-[13.5px] font-bold transition-all ${
              activeTab === "breach"
                ? "bg-gradient-to-r from-[#00357a] to-[#0066ff] text-white shadow-sm"
                : "border border-slate-300 bg-slate-50 text-slate-800 shadow-xs hover:bg-slate-100 dark:border-sky-400/35 dark:bg-[#0a2a5e] dark:text-white dark:hover:bg-[#113d82]"
            }`}
          >
            Breach Check
          </button>
          {user.role === "analyst" && (
            <Link
              href="/analyst"
              className="rounded-[8px] border border-[#004197]/40 bg-[#004197]/10 px-4 py-2.5 text-[13.5px] font-bold text-[#004197] hover:bg-[#004197]/20 dark:border-sky-400/40 dark:bg-sky-400/15 dark:text-sky-200 dark:hover:bg-sky-400/25"
            >
              Analyst Queue
            </Link>
          )}
        </div>
      </div>

      {activeTab === "report" && (
        <ReportScamForm
          defaultAnonymous={false}
          onSubmitted={() => void refreshCases(canReviewAll)}
        />
      )}
      {activeTab === "detect" && <DetectWorkspace />}
      {activeTab === "breach" && <BreachChecker />}

      {activeTab === "overview" && (
        <>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-[8px] border border-slate-300/90 bg-white p-5 shadow-[0_14px_34px_-12px_rgba(0,41,102,0.2),0_4px_12px_-4px_rgba(15,23,42,0.1)] dark:border-sky-400/22 dark:bg-[#051a3f] dark:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.85),0_0_0_1px_rgba(56,189,248,0.12)]">
          <p className="text-[13px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-300">
            Total reports
          </p>
          <p className="mt-1.5 text-3xl font-extrabold">{cases.length}</p>
        </div>
        <div className="rounded-[8px] border border-slate-300/90 bg-white p-5 shadow-[0_14px_34px_-12px_rgba(0,41,102,0.2),0_4px_12px_-4px_rgba(15,23,42,0.1)] dark:border-sky-400/22 dark:bg-[#051a3f] dark:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.85),0_0_0_1px_rgba(56,189,248,0.12)]">
          <p className="text-[13px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-300">
            In review
          </p>
          <p className="mt-1.5 text-3xl font-extrabold text-[#004197] dark:text-sky-300">{openCount}</p>
        </div>
        <div className="rounded-[8px] border border-slate-300/90 bg-white p-5 shadow-[0_14px_34px_-12px_rgba(0,41,102,0.2),0_4px_12px_-4px_rgba(15,23,42,0.1)] dark:border-sky-400/22 dark:bg-[#051a3f] dark:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.85),0_0_0_1px_rgba(56,189,248,0.12)]">
          <p className="text-[13px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-300">
            Resolved / Closed
          </p>
          <p className="mt-1.5 text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {resolvedCount}
          </p>
        </div>
      </div>

      {/* Learning Progress & Badges */}
      <div className="rounded-[8px] border border-slate-300/90 bg-white p-6 shadow-[0_14px_34px_-12px_rgba(0,41,102,0.2),0_4px_12px_-4px_rgba(15,23,42,0.1)] dark:border-sky-400/22 dark:bg-[#051a3f] dark:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.85),0_0_0_1px_rgba(56,189,248,0.12)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[14.5px] font-extrabold uppercase tracking-wider text-slate-800 dark:text-sky-200">
            Learning Progress &amp; Badges ({completedCount} lessons completed)
          </h2>
          <div className="flex flex-wrap gap-2.5 text-[13.5px] font-bold">
            <Link
              href="/learn"
              className="rounded-[8px] border border-slate-300 bg-slate-50 px-3.5 py-1.5 text-[#004197] hover:bg-slate-100 dark:border-sky-400/30 dark:bg-[#0a2a5e] dark:text-sky-200 dark:hover:bg-[#113d82] dark:hover:text-white transition-colors"
            >
              Browse lessons →
            </Link>
            <Link
              href="/drills"
              className="rounded-[8px] border border-slate-300 bg-slate-50 px-3.5 py-1.5 text-slate-800 hover:bg-slate-100 dark:border-sky-400/30 dark:bg-[#0a2a5e] dark:text-white dark:hover:bg-[#113d82] transition-colors"
            >
              Practice drills →
            </Link>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {badges.map((b) => (
            <div
              key={b.id}
              className={`rounded-[8px] border p-4 shadow-xs ${
                b.earned
                  ? "border-emerald-400/60 bg-emerald-50 text-emerald-950 dark:border-emerald-500/45 dark:bg-emerald-950/50 dark:text-emerald-200"
                  : "border-slate-200 bg-slate-50 text-slate-700 dark:border-sky-400/18 dark:bg-[#08224e] dark:text-slate-300"
              }`}
            >
              <p className="text-[14px] font-bold text-slate-900 dark:text-white">
                {b.name} · <span className={b.earned ? "text-emerald-600 dark:text-emerald-300" : "text-slate-500 dark:text-slate-400"}>{b.earned ? "Earned" : "Locked"}</span>
              </p>
              <p className="mt-1.5 text-[13px] leading-relaxed">{b.description}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Submitted Cases */}
      <div className="rounded-[8px] border border-slate-300/90 bg-white p-6 shadow-[0_14px_34px_-12px_rgba(0,41,102,0.2),0_4px_12px_-4px_rgba(15,23,42,0.1)] dark:border-sky-400/22 dark:bg-[#051a3f] dark:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.85),0_0_0_1px_rgba(56,189,248,0.12)]">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-[14.5px] font-extrabold uppercase tracking-wider text-slate-800 dark:text-sky-200">
              {canReviewAll && caseScope === "all" ? "Platform Scam Reports" : "My Submitted Cases"}
            </h2>
            {canReviewAll && (
              <div className="inline-flex rounded-[8px] border border-slate-300 bg-slate-50 p-1 dark:border-sky-400/25 dark:bg-[#08224e]">
                <button
                  type="button"
                  onClick={() => setCaseScope("all")}
                  className={`cursor-pointer rounded-[6px] px-3 py-1 text-[12.5px] font-bold transition-colors ${
                    caseScope === "all"
                      ? "bg-[#004197] text-white"
                      : "text-slate-700 hover:bg-slate-200 dark:text-slate-200 dark:hover:bg-white/10"
                  }`}
                >
                  All Platform ({allCases.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCaseScope("mine")}
                  className={`cursor-pointer rounded-[6px] px-3 py-1 text-[12.5px] font-bold transition-colors ${
                    caseScope === "mine"
                      ? "bg-[#004197] text-white"
                      : "text-slate-700 hover:bg-slate-200 dark:text-slate-200 dark:hover:bg-white/10"
                  }`}
                >
                  Mine ({myCases.length})
                </button>
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {canReviewAll && (
              <Link
                href="/analyst"
                className="rounded-[8px] border border-slate-300 bg-slate-50 px-3.5 py-1.5 text-[13.5px] font-bold text-slate-800 hover:bg-slate-100 dark:border-sky-400/30 dark:bg-[#0a2a5e] dark:text-white dark:hover:bg-[#113d82] transition-colors"
              >
                Triage in Analyst Queue →
              </Link>
            )}
            <Link
              href="/track"
              className="rounded-[8px] border border-slate-300 bg-slate-50 px-3.5 py-1.5 text-[13.5px] font-bold text-[#004197] hover:bg-slate-100 dark:border-sky-400/30 dark:bg-[#0a2a5e] dark:text-sky-200 dark:hover:bg-[#113d82] dark:hover:text-white transition-colors"
            >
              Look up any reference code →
            </Link>
          </div>
        </div>

        {cases.length === 0 ? (
          <p className="text-[14px] text-slate-600 dark:text-slate-300">
            No reports linked to your account yet. Use &ldquo;+ New report&rdquo; above (with anonymous unchecked) to submit a report linked to your dashboard.
          </p>
        ) : (
          <div className="space-y-3">
            {cases.map((c) => (
              <div
                key={c.reference_code}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-slate-200 bg-slate-50 p-4 shadow-xs dark:border-sky-400/18 dark:bg-[#08224e]"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[14px] font-extrabold text-slate-900 dark:text-white">
                      {c.reference_code}
                    </span>
                    <span
                      className={`rounded-[6px] border px-2 py-0.5 text-[11.5px] font-extrabold uppercase ${
                        CASE_STATUS_PILL[c.status] ?? CASE_STATUS_PILL.submitted
                      }`}
                    >
                      {c.status_label ?? c.status}
                    </span>
                  </div>
                  <p className="text-[13.5px] text-slate-600 dark:text-slate-300">
                    {c.category.replace(/_/g, " ")} ({c.channel}) · {c.is_anonymous ? "Anonymous" : "Named"} ·{" "}
                    {new Date(c.created_at).toLocaleDateString()}
                  </p>
                  {c.summary && (
                    <p className="line-clamp-1 text-[13.5px] text-slate-800 dark:text-slate-100">
                      {c.summary}
                    </p>
                  )}
                </div>
                <a
                  href={c.pdf_url}
                  className="rounded-[8px] border border-slate-300 bg-white px-4 py-2 text-[13.5px] font-bold text-slate-800 shadow-xs hover:bg-slate-100 dark:border-sky-400/35 dark:bg-[#0a2a5e] dark:text-white dark:hover:bg-[#113d82] transition-colors"
                >
                  Download PDF
                </a>
              </div>
            ))}
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
}
