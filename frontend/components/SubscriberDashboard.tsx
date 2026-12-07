"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import BreachChecker from "@/components/BreachChecker";
import DetectWorkspace from "@/components/DetectWorkspace";
import ReportScamForm from "@/components/ReportScamForm";
import { roleLabel } from "@/lib/roleNav";

type DashboardTab = "overview" | "report" | "detect" | "breach";

type MeResponse = {
  id: string;
  role: string;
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
  status_label: string;
  status_description: string;
  pdf_url: string;
  created_at: string;
};

type BadgeItem = {
  id: string;
  name: string;
  description: string;
  earned: boolean;
};

export default function SubscriberDashboard() {
  const [user, setUser] = useState<MeResponse | null>(null);
  const [cases, setCases] = useState<MyCase[]>([]);
  const [badges, setBadges] = useState<BadgeItem[]>([]);
  const [completedCount, setCompletedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<DashboardTab>("overview");

  const refreshCases = useCallback(async () => {
    const casesRes = await fetch("/api/v1/reports/mine");
    if (casesRes.ok) {
      setCases((await casesRes.json()) as MyCase[]);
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

        const [casesRes, progRes] = await Promise.all([
          fetch("/api/v1/reports/mine"),
          fetch("/api/v1/learn/progress"),
        ]);
        if (casesRes.ok) {
          setCases((await casesRes.json()) as MyCase[]);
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
      void refreshCases();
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

  const openCount = cases.filter((c) => !["resolved", "closed"].includes(c.status)).length;
  const resolvedCount = cases.length - openCount;

  return (
    <div className="space-y-6">
      {/* Account Summary */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[8px] border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#051a3f]">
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

      {activeTab === "report" && <ReportScamForm />}
      {activeTab === "detect" && <DetectWorkspace />}
      {activeTab === "breach" && <BreachChecker />}

      {activeTab === "overview" && (
        <>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-[8px] border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#051a3f]">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Total reports
          </p>
          <p className="mt-1 text-2xl font-extrabold">{cases.length}</p>
        </div>
        <div className="rounded-[8px] border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#051a3f]">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            In review
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#004197] dark:text-[#7fb8ff]">{openCount}</p>
        </div>
        <div className="rounded-[8px] border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#051a3f]">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Resolved / Closed
          </p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {resolvedCount}
          </p>
        </div>
      </div>

      {/* Learning Progress & Badges */}
      <div className="rounded-[8px] border border-slate-200 bg-white p-5 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-[#051a3f] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            Learning Progress &amp; Badges ({completedCount} lessons completed)
          </h2>
          <div className="flex gap-3 text-xs font-semibold">
            <Link href="/learn" className="text-[#004197] hover:underline dark:text-[#7fb8ff]">
              Browse lessons →
            </Link>
            <Link href="/drills" className="text-slate-600 hover:underline dark:text-slate-300">
              Practice drills →
            </Link>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {badges.map((b) => (
            <div
              key={b.id}
              className={`rounded-[8px] border p-3 ${
                b.earned
                  ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                  : "border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-[#08224e] dark:text-slate-400"
              }`}
            >
              <p className="text-xs font-bold">
                {b.name} · {b.earned ? "Earned" : "Locked"}
              </p>
              <p className="mt-1 text-[11px]">{b.description}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Submitted Cases */}
      <div className="rounded-[8px] border border-slate-200 bg-white p-5 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-[#051a3f]">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            My submitted cases
          </h2>
          <Link href="/track" className="text-xs font-semibold text-[#004197] hover:underline dark:text-[#7fb8ff]">
            Look up any reference code →
          </Link>
        </div>

        {cases.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No reports linked to your account yet. Reports submitted while signed in appear here automatically.
          </p>
        ) : (
          <div className="space-y-3">
            {cases.map((c) => (
              <div
                key={c.reference_code}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-[#08224e]"
              >
                <div>
                  <p className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                    {c.reference_code} ·{" "}
                    <span className="font-sans font-semibold text-[#004197] dark:text-[#7fb8ff]">
                      {c.status_label}
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                    {c.category.replace(/_/g, " ")} ({c.channel}) · {new Date(c.created_at).toLocaleDateString()}
                  </p>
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
