"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import CommandCenterIntelTabs from "@/components/CommandCenterIntelTabs";
import InstitutionCommandView from "@/components/InstitutionCommandView";
import KineticCard from "@/components/KineticCard";
import PreDeployProjectLab from "@/components/PreDeployProjectLab";
import WorkspaceScopeBar, { useWorkspaceScope } from "@/components/WorkspaceScopeBar";
import { ApiRequestError, getJson, postJson } from "@/lib/api";

type ControlCheck = {
  id: string;
  label: string;
  passed: boolean;
  weight: number;
  remediation: string | null;
};

type AssetItem = {
  id: string;
  asset_key: string;
  name: string;
  category: string;
  data_classification: string;
  criticality_tier: string;
  owner: string;
  source: string;
  metadata: Record<string, unknown>;
  protection: {
    score: number;
    grade: string;
    tier_label: string;
    controls_passed: number;
    controls_total: number;
    controls: ControlCheck[];
    gaps: { control_id: string; label: string; weight: number; remediation: string | null }[];
  };
};

type OverviewPayload = {
  generated_at: string;
  operator: {
    id: string;
    role: string;
    mfa_verified: boolean;
    can_manage: boolean;
    step_up_ready: boolean;
  };
  client_parity: {
    platforms: string[];
    api_version: string;
    features: string[];
  };
  summary: {
    total: number;
    crown_jewels: number;
    by_category: Record<string, number>;
    by_classification: Record<string, number>;
    by_tier: Record<string, number>;
  };
  posture: {
    overall_score: number;
    overall_grade: string;
    crown_jewel_score: number;
    crown_jewel_grade: string;
    total_assets: number;
    by_grade: Record<string, number>;
    by_category_avg: Record<string, number>;
    priority_gaps: {
      asset_key: string;
      asset_name: string;
      category: string;
      criticality_tier: string;
      control_id: string;
      label: string;
      impact_weight: number;
      remediation: string | null;
    }[];
  };
  maturity?: {
    current_level: string;
    next_target_level: string | null;
    overall_bank_readiness_percent: number;
    frameworks: string[];
    stages: {
      code: string;
      name: string;
      subtitle: string;
      passed_count: number;
      total_count: number;
      readiness_percent: number;
      achieved: boolean;
      requirements: {
        id: string;
        title: string;
        standards: string[];
        passed: boolean;
        evidence: string;
        upgrade_action: string | null;
      }[];
    }[];
  };
  count: number;
  assets: AssetItem[];
};

const CATEGORIES = [
  { id: "all", label: "All" },
  { id: "database", label: "Databases" },
  { id: "users", label: "Users" },
  { id: "role", label: "Roles" },
  { id: "crypto_key", label: "Crypto Keys" },
  { id: "api", label: "APIs" },
  { id: "backup", label: "Backups" },
  { id: "endpoint", label: "Endpoints" },
];

const GRADE_STYLE: Record<string, string> = {
  A: "border-[#16A34A]/50 bg-[#16A34A]/15 text-[#15803d] dark:text-[#4ade80]",
  B: "border-[#1D64EC]/50 bg-[#1D64EC]/15 text-[#1D64EC] dark:text-[#60a5fa]",
  C: "border-[#F5820D]/55 bg-[#F5820D]/15 text-[#c26105] dark:text-[#ffb454]",
  D: "border-[#E53935]/55 bg-[#E53935]/15 text-[#c62828] dark:text-[#f87171]",
  F: "border-[#E53935]/65 bg-[#E53935]/20 text-[#b91c1c] dark:text-[#fca5a5]",
};

function scoreBarTone(score: number): string {
  if (score >= 90) return "bg-gradient-to-r from-[#15803d] via-[#16A34A] to-[#4ade80]";
  if (score >= 80) return "bg-gradient-to-r from-[#1D64EC] via-[#2563EB] to-[#60a5fa]";
  if (score >= 65) return "bg-gradient-to-r from-[#c26105] via-[#F5820D] to-[#ffb454]";
  return "bg-gradient-to-r from-[#b91c1c] via-[#E53935] to-[#f87171]";
}

const CLASS_STYLE: Record<string, string> = {
  RESTRICTED: "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  CONFIDENTIAL: "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  INTERNAL: "border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  PUBLIC: "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
};

export default function CommandCenterWorkspace() {
  const { scope, institutions, selectedId, selectScope } = useWorkspaceScope();
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [authState, setAuthState] = useState<"ok" | "unauth" | "mfa_required" | "forbidden">("ok");
  const [category, setCategory] = useState("all");
  const [grade, setGrade] = useState("");
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [showPreDeployLab, setShowPreDeployLab] = useState(() => {
    if (typeof window === "undefined") return false;
    return new URLSearchParams(window.location.search).get("lab") === "predeploy";
  });
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const fetchOverview = useCallback(async () => {
    const params = new URLSearchParams();
    if (category !== "all") params.set("category", category);
    if (grade) params.set("grade", grade);
    if (query.trim()) params.set("q", query.trim());
    const qs = params.toString() ? `?${params.toString()}` : "";
    return getJson<OverviewPayload>(`/command-center/overview${qs}`);
  }, [category, grade, query]);

  useEffect(() => {
    let active = true;
    fetchOverview()
      .then((payload) => {
        if (!active) return;
        setData(payload);
        setAuthState("ok");
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiRequestError) {
          if (err.status === 401) setAuthState("unauth");
          else if (err.code === "mfa_required") setAuthState("mfa_required");
          else if (err.status === 403) setAuthState("forbidden");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchOverview]);

  async function reloadNow() {
    setLoading(true);
    try {
      const payload = await fetchOverview();
      setData(payload);
      setAuthState("ok");
    } catch (err) {
      if (err instanceof ApiRequestError) {
        if (err.status === 401) setAuthState("unauth");
        else if (err.code === "mfa_required") setAuthState("mfa_required");
        else if (err.status === 403) setAuthState("forbidden");
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleRescan() {
    setBusyAction("rescan");
    setStatusMsg(null);
    try {
      await postJson("/command-center/actions/rescan");
      setStatusMsg("Live discovery & protection rescan completed.");
      await reloadNow();
    } catch (err) {
      setStatusMsg(
        err instanceof ApiRequestError && err.status === 403
          ? "Step-up MFA verification is required to run a live rescan."
          : "Could not complete rescan.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleLockdown(assetId: string, action: "isolate_network" | "lock_sensors") {
    setBusyAction(`${assetId}:${action}`);
    setStatusMsg(null);
    try {
      await postJson("/command-center/actions/lockdown", {
        asset_id: assetId,
        action,
        reason: "Admin Command Center emergency containment",
        client_platform: "web",
      });
      setStatusMsg(`Containment action (${action.replace("_", " ")}) applied.`);
      await reloadNow();
    } catch (err) {
      setStatusMsg(
        err instanceof ApiRequestError && err.status === 403
          ? "Step-up MFA verification is required for emergency containment."
          : "Could not apply containment action.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  if (authState === "unauth" || authState === "mfa_required" || authState === "forbidden") {
    return (
      <KineticCard className="p-8 sm:p-10 text-center space-y-4">
        <span className="bcs-pill-badge mx-auto">RBAC + Step-Up MFA Protected</span>
        <h2 className="font-display text-2xl font-extrabold text-slate-950 dark:text-white">
          {authState === "unauth"
            ? "Sign in with an Admin or Analyst account"
            : authState === "mfa_required"
              ? "Two-Step Verification (MFA) Required"
              : "Insufficient permissions for Security Command Center"}
        </h2>
        <p className="mx-auto max-w-xl text-[15px] text-slate-600 dark:text-slate-300">
          {authState === "unauth"
            ? "The Unified Security Command Center requires an authenticated security operator session with READ_ASSETS permission (and verified MFA for live containment)."
            : authState === "mfa_required"
              ? "You are signed in with an authorized operator role, but Step-Up 2FA must be enabled and verified before entering the Security Command Center."
              : "Your current role does not hold READ_ASSETS. Switch to a system_admin, analyst, auditor, or institution_admin account."}
        </p>
        <div className="pt-2 flex flex-wrap justify-center gap-3">
          {authState === "mfa_required" ? (
            <Link href="/account" className="bcs-btn-primary bcs-sheen px-6 py-2.5 text-[15px]">
              Set Up 2-Step MFA Now →
            </Link>
          ) : (
            <>
              <Link href="/login" className="bcs-btn-primary bcs-sheen px-6 py-2.5 text-[15px]">
                Go to Sign In →
              </Link>
              <Link href="/account" className="bcs-btn-secondary px-5 py-2.5 text-[15px]">
                View Account Role
              </Link>
            </>
          )}
        </div>
      </KineticCard>
    );
  }

  if (loading && !data) {
    return (
      <div className="bcs-card p-10 text-center text-[15px] font-semibold text-slate-600 dark:text-slate-300">
        Loading live Crown-Jewel Asset Inventory &amp; Posture…
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-8">
      <WorkspaceScopeBar
        institutions={institutions}
        selectedId={selectedId}
        onSelect={(id) => {
          setShowPreDeployLab(false);
          selectScope(id);
        }}
        rightAction={
          <button
            type="button"
            onClick={() => setShowPreDeployLab((prev) => !prev)}
            className={`group inline-flex cursor-pointer items-center gap-2.5 rounded-[10px] px-3.5 py-1.5 text-[13px] font-extrabold transition-all duration-200 ${
              showPreDeployLab
                ? "border border-white/35 bg-[#001d4a] text-white shadow-[0_6px_18px_rgba(0,15,45,0.35)] hover:bg-[#002863]"
                : "border border-white/90 bg-white text-[#00357a] shadow-[0_6px_18px_rgba(0,25,65,0.26)] hover:-translate-y-0.5 hover:bg-slate-50 hover:shadow-[0_10px_22px_rgba(0,25,65,0.32)]"
            }`}
          >
            <span
              className={`flex size-6 items-center justify-center rounded-[7px] transition-transform duration-200 group-hover:scale-105 ${
                showPreDeployLab
                  ? "bg-emerald-400/20 text-emerald-300"
                  : "bg-gradient-to-br from-[#00357a] to-[#0066ff] text-white shadow-sm"
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                className="size-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                {showPreDeployLab ? (
                  <path d="M18 6L6 18M6 6l12 12" />
                ) : (
                  <path d="M12 16V4m0 0l-4 4m4-4l4 4M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2" />
                )}
              </svg>
            </span>
            <span>{showPreDeployLab ? "Close Pre-Deploy Lab" : "Test Pre-Deployed System"}</span>
            {!showPreDeployLab && (
              <span className="rounded-full bg-[#0066ff]/12 px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-[#0052cc]">
                8-LEVEL
              </span>
            )}
          </button>
        }
      />

      {showPreDeployLab ? (
        <PreDeployProjectLab />
      ) : scope.kind === "institution" ? (
        <InstitutionCommandView institution={scope.institution} />
      ) : (
        <>
      {/* Executive KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KineticCard className="p-5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Overall Posture (Tier-Weighted)
          </span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-display text-3xl font-extrabold tabular-nums text-slate-950 dark:text-white">
              {data.posture.overall_score}
              <span className="text-base font-semibold text-slate-400">/100</span>
            </span>
            <span
              className={`rounded-[8px] border px-2.5 py-0.5 font-display text-sm font-black ${
                GRADE_STYLE[data.posture.overall_grade] ?? ""
              }`}
            >
              Grade {data.posture.overall_grade}
            </span>
          </div>
        </KineticCard>

        <KineticCard className="p-5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Crown-Jewel Score (Tier 0)
          </span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-display text-3xl font-extrabold tabular-nums text-slate-950 dark:text-white">
              {data.posture.crown_jewel_score}
              <span className="text-base font-semibold text-slate-400">/100</span>
            </span>
            <span
              className={`rounded-[8px] border px-2.5 py-0.5 font-display text-sm font-black ${
                GRADE_STYLE[data.posture.crown_jewel_grade] ?? ""
              }`}
            >
              Grade {data.posture.crown_jewel_grade}
            </span>
          </div>
        </KineticCard>

        <KineticCard className="p-5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Live Assets Tracked
          </span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-display text-3xl font-extrabold tabular-nums text-slate-950 dark:text-white">
              {data.summary.total}
            </span>
            <span className="text-xs font-bold text-[#004181] dark:text-sky-300">
              {data.summary.crown_jewels} Crown Jewels
            </span>
          </div>
        </KineticCard>

        <KineticCard className="p-5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Admin Parity &amp; Step-Up MFA
          </span>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
              Web · PC · Mobile
            </span>
            <span
              className={`rounded-[8px] border px-2 py-0.5 text-[11px] font-bold ${
                data.operator.step_up_ready
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300"
              }`}
            >
              {data.operator.step_up_ready ? "MFA Verified" : `Role: ${data.operator.role}`}
            </span>
          </div>
        </KineticCard>
      </div>

      {/* Filter & Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 rounded-[8px] border border-slate-300/90 bg-white/95 p-1.5 shadow-xs dark:border-sky-400/20 dark:bg-[#081736]/90">
          {CATEGORIES.map((c) => {
            const active = category === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className={`rounded-[8px] px-3 py-1.5 text-[12.5px] font-bold transition-all ${
                  active
                    ? "bg-gradient-to-r from-[#00357a] to-[#0066ff] text-white shadow-sm"
                    : "text-slate-700 hover:bg-[#0066ff]/10 dark:text-slate-200 dark:hover:bg-white/10"
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter assets..."
            className="w-44 sm:w-56 rounded-[8px] border border-slate-300 bg-white px-3.5 py-2 text-[13.5px] text-slate-900 dark:border-white/15 dark:bg-[#001433] dark:text-white"
          />
          <select
            aria-label="Filter by grade"
            value={grade}
            onChange={(e) => setGrade(e.target.value)}
            className="rounded-[8px] border border-slate-300 bg-white px-3 py-2 text-[13.5px] font-semibold text-slate-800 dark:border-white/15 dark:bg-[#001433] dark:text-white"
          >
            <option value="">All Grades</option>
            {["A", "B", "C", "D", "F"].map((g) => (
              <option key={g} value={g}>
                Grade {g}
              </option>
            ))}
          </select>
          <a
            href="/api/v1/command-center/report/pdf"
            className="inline-flex items-center rounded-[8px] border border-slate-300 bg-white px-4 py-2 text-[13.5px] font-bold text-slate-800 shadow-xs hover:bg-slate-100 dark:border-sky-400/35 dark:bg-[#0a2a5e] dark:text-white dark:hover:bg-[#113d82] transition-colors"
          >
            Download Proof Report (PDF)
          </a>
          {data.operator.can_manage && (
            <button
              type="button"
              onClick={handleRescan}
              disabled={busyAction === "rescan"}
              className="bcs-btn-primary bcs-sheen px-4 py-2 text-[13.5px] dark:ring-1 dark:ring-sky-300/35 disabled:opacity-70"
            >
              {busyAction === "rescan" ? "Scanning…" : "Run Live Rescan"}
            </button>
          )}
        </div>
      </div>

      {statusMsg && (
        <div
          role="status"
          className="rounded-[8px] border border-[#0066ff]/35 bg-[#0066ff]/10 px-4 py-3 text-[14px] font-semibold text-[#00357a] dark:border-sky-400/35 dark:bg-sky-400/12 dark:text-sky-200"
        >
          {statusMsg}
        </div>
      )}

      {/* Main Grid: Scored Assets + Priority Tier-0 Gaps */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.65fr_1fr] items-start">
        <div className="space-y-4">
          {data.assets.map((asset) => {
            const isOpen = expandedId === asset.id;
            return (
              <KineticCard key={asset.id} className="p-5">
                <div className="relative z-10 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-[8px] border px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wider ${
                            CLASS_STYLE[asset.data_classification] ?? ""
                          }`}
                        >
                          {asset.data_classification}
                        </span>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {asset.protection.tier_label}
                        </span>
                      </div>
                      <h3 className="mt-1.5 font-display text-[17px] font-bold text-slate-950 dark:text-white">
                        {asset.name}
                      </h3>
                      <p className="font-mono text-[12px] text-slate-500 dark:text-slate-400">
                        {asset.asset_key} · owner: {asset.owner}
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span className="font-display text-lg font-extrabold tabular-nums text-slate-900 dark:text-white">
                        {asset.protection.score}%
                      </span>
                      <span
                        className={`rounded-[8px] border px-2.5 py-0.5 font-display text-sm font-black ${
                          GRADE_STYLE[asset.protection.grade] ?? ""
                        }`}
                      >
                        {asset.protection.grade}
                      </span>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                    <div
                      style={{ width: `${asset.protection.score}%` }}
                      className={`h-full rounded-full transition-all duration-500 ${scoreBarTone(asset.protection.score)}`}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : asset.id)}
                      className="text-[12.5px] font-bold text-[#004181] hover:underline dark:text-sky-300"
                    >
                      {isOpen
                        ? "Hide control breakdown ↑"
                        : `Inspect ${asset.protection.controls_passed}/${asset.protection.controls_total} security controls ↓`}
                    </button>

                    {asset.category === "endpoint" && data.operator.can_manage && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleLockdown(asset.id, "isolate_network")}
                          disabled={busyAction === `${asset.id}:isolate_network`}
                          className="rounded-[8px] border border-rose-500/40 bg-rose-500/10 px-3 py-1 text-[11.5px] font-bold text-rose-700 hover:bg-rose-500/20 dark:text-rose-300"
                        >
                          Isolate Network
                        </button>
                        <button
                          type="button"
                          onClick={() => handleLockdown(asset.id, "lock_sensors")}
                          disabled={busyAction === `${asset.id}:lock_sensors`}
                          className="rounded-[8px] border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-[11.5px] font-bold text-amber-800 hover:bg-amber-500/20 dark:text-amber-300"
                        >
                          Lock Mic/Cam
                        </button>
                      </div>
                    )}
                  </div>

                  {isOpen && (
                    <ul className="mt-3 space-y-2 border-t border-slate-200/80 pt-3 dark:border-white/10">
                      {asset.protection.controls.map((ctrl) => (
                        <li
                          key={ctrl.id}
                          className="rounded-[8px] border border-slate-200/80 bg-slate-50/80 p-3 text-[13px] dark:border-white/10 dark:bg-[#001433]/80"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {ctrl.passed ? "✓" : "✗"} {ctrl.label}
                            </span>
                            <span className="font-mono text-[11px] font-bold text-slate-500 dark:text-slate-400">
                              +{ctrl.weight} pts
                            </span>
                          </div>
                          {!ctrl.passed && ctrl.remediation && (
                            <p className="mt-1 text-[12px] text-rose-700 dark:text-rose-300">
                              Fix: {ctrl.remediation}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </KineticCard>
            );
          })}
        </div>

        {/* Right Column: Top Tier-0 Priority Gaps */}
        <KineticCard className="p-6 space-y-4">
          <div className="relative z-10 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[16px] font-extrabold text-slate-950 dark:text-white">
                Top Tier-0 Remediation Priorities
              </h2>
              <span className="rounded-[8px] border border-rose-500/35 bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 dark:text-rose-300">
                {data.posture.priority_gaps.length} open
              </span>
            </div>

            {data.posture.priority_gaps.length === 0 ? (
              <p className="text-[14px] text-emerald-700 dark:text-emerald-300 font-semibold">
                All tracked Crown-Jewel controls are currently passing.
              </p>
            ) : (
              <ol className="space-y-3">
                {data.posture.priority_gaps.slice(0, 8).map((gap, idx) => (
                  <li
                    key={`${gap.asset_key}-${gap.control_id}-${idx}`}
                    className="rounded-[8px] border border-slate-200/90 bg-slate-50/90 p-3.5 dark:border-sky-400/18 dark:bg-[#001433]/85"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-[#004181] dark:text-sky-300">
                        {gap.asset_key}
                      </span>
                      <span className="text-[11px] font-bold text-rose-600 dark:text-rose-300">
                        -{gap.impact_weight} pts
                      </span>
                    </div>
                    <p className="mt-1 text-[13px] font-bold text-slate-900 dark:text-white">
                      {gap.label}
                    </p>
                    {gap.remediation && (
                      <p className="mt-1 text-[12px] text-slate-600 dark:text-slate-300">
                        {gap.remediation}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </KineticCard>
      </div>

      {/* International Bank Maturity Ladder (w12-4) */}
      {data.maturity && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="bcs-pill-badge">
                PCI-DSS 4.0 · SWIFT CSP · NIST 800-53
              </span>
              <h2 className="mt-2 font-display text-2xl font-extrabold text-slate-950 dark:text-white">
                International Bank Maturity Ladder
              </h2>
            </div>
            <div className="rounded-[8px] border border-[#0066ff]/30 bg-white/95 px-4 py-2 text-right shadow-xs dark:border-sky-400/25 dark:bg-[#081736]/90">
              <span className="block text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Overall Bank Readiness
              </span>
              <span className="font-display text-xl font-extrabold tabular-nums text-[#004181] dark:text-sky-300">
                {data.maturity.overall_bank_readiness_percent}% · {data.maturity.current_level}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            {data.maturity.stages.map((stage) => (
              <KineticCard key={stage.code} className="p-6">
                <div className="relative z-10 flex h-full flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-[8px] border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                          stage.achieved
                            ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "border-sky-500/35 bg-sky-500/10 text-[#004181] dark:text-sky-300"
                        }`}
                      >
                        {stage.achieved ? "Achieved" : `${stage.passed_count}/${stage.total_count} Met`}
                      </span>
                      <span className="font-display text-lg font-extrabold tabular-nums text-slate-900 dark:text-white">
                        {stage.readiness_percent}%
                      </span>
                    </div>

                    <h3 className="font-display text-[17px] font-extrabold text-slate-950 dark:text-white">
                      {stage.name}
                    </h3>
                    <p className="text-[12.5px] text-slate-600 dark:text-slate-300">
                      {stage.subtitle}
                    </p>

                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                      <div
                        style={{ width: `${stage.readiness_percent}%` }}
                        className={`h-full rounded-full transition-all duration-500 ${scoreBarTone(stage.readiness_percent)}`}
                      />
                    </div>

                    <ul className="space-y-2.5 pt-2">
                      {stage.requirements.map((req) => (
                        <li
                          key={req.id}
                          className="rounded-[8px] border border-slate-200/90 bg-slate-50/90 p-3 text-[12.5px] dark:border-white/10 dark:bg-[#001433]/85"
                        >
                          <div className="font-bold text-slate-900 dark:text-white">
                            {req.passed ? "✓" : "✗"} {req.title}
                          </div>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {req.standards.map((std) => (
                              <span
                                key={std}
                                className="rounded-[6px] border border-slate-300/80 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:border-sky-400/20 dark:bg-white/5 dark:text-sky-200"
                              >
                                {std}
                              </span>
                            ))}
                          </div>
                          {!req.passed && req.upgrade_action && (
                            <p className="mt-1.5 text-[11.5px] text-rose-700 dark:text-rose-300">
                              Upgrade: {req.upgrade_action}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </KineticCard>
            ))}
          </div>
        </section>
      )}

      {/* Pre-Hosting Project & Docker 7-Level Security Lab */}
      <PreDeployProjectLab />

      {/* Loophole Detector, Global Threat Learner & CISA KEV / OSV SBOM Tabs (w13-1..4) */}
      <CommandCenterIntelTabs />
        </>
      )}
    </div>
  );
}
