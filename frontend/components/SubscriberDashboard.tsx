"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type MeResponse = {
  id: string;
  role: string;
  mfa_verified: boolean;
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
    load();
  }, []);

  if (loading) {
    return (
      <div className="rounded-[3px] border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm dark:border-slate-800 dark:bg-[#051a3f] dark:text-slate-300">
        Loading your subscriber dashboard...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="rounded-[3px] border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-[#051a3f] space-y-4">
        <p className="text-base font-bold text-slate-900 dark:text-white">
          Sign in to view your subscriber dashboard
        </p>
        <p className="mx-auto max-w-md text-xs text-slate-600 dark:text-slate-300">
          Track all scam reports linked to your account, download evidence PDFs, and access your safety tools in one place.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link
            href="/login"
            className="rounded-[3px] bg-[#004197] px-4 py-2 text-sm font-semibold text-white hover:bg-[#003175]"
          >
            Sign in
          </Link>
          <Link
            href="/track"
            className="rounded-[3px] border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#08224e] dark:text-slate-200"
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
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[3px] border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#051a3f]">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Signed in subscriber · {user.role} {user.mfa_verified ? "· 2FA active" : ""}
          </p>
          <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 dark:text-white">
            Account ID: {user.id}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/report"
            className="rounded-[3px] bg-[#004197] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#003175]"
          >
            + New report
          </Link>
          <Link
            href="/detect"
            className="rounded-[3px] border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#08224e] dark:text-slate-200"
          >
            Scam &amp; Link Checker
          </Link>
          <Link
            href="/breach"
            className="rounded-[3px] border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#08224e] dark:text-slate-200"
          >
            Breach Check
          </Link>
          {user.role === "analyst" && (
            <Link
              href="/analyst"
              className="rounded-[3px] border border-[#004197]/40 bg-[#004197]/10 px-3.5 py-2 text-xs font-semibold text-[#004197] hover:bg-[#004197]/20 dark:border-[#7fb8ff]/40 dark:bg-[#7fb8ff]/10 dark:text-[#7fb8ff]"
            >
              Analyst Queue
            </Link>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-[3px] border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#051a3f]">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Total reports
          </p>
          <p className="mt-1 text-2xl font-extrabold">{cases.length}</p>
        </div>
        <div className="rounded-[3px] border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#051a3f]">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            In review
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#004197] dark:text-[#7fb8ff]">{openCount}</p>
        </div>
        <div className="rounded-[3px] border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#051a3f]">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Resolved / Closed
          </p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {resolvedCount}
          </p>
        </div>
      </div>

      {/* Learning Progress & Badges */}
      <div className="rounded-[3px] border border-slate-200 bg-white p-5 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-[#051a3f] space-y-4">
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
              className={`rounded-[3px] border p-3 ${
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
      <div className="rounded-[3px] border border-slate-200 bg-white p-5 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-[#051a3f]">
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
                className="flex flex-wrap items-center justify-between gap-3 rounded-[3px] border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-[#08224e]"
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
                  className="rounded-[3px] border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-[#051a3f] dark:text-slate-200"
                >
                  Download PDF
                </a>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
