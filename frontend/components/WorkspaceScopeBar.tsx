"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { getJson } from "@/lib/api";

export type ScopeInstitution = {
  id: string;
  name: string;
  domain: string;
  contact_email: string;
  domain_verified: boolean;
  approval_status: string;
};

export type ActiveScope =
  | { kind: "platform" }
  | { kind: "institution"; institution: ScopeInstitution };

const STORAGE_KEY = "bcs_active_scope_id";

export function useWorkspaceScope() {
  const [institutions, setInstitutions] = useState<ScopeInstitution[]>([]);
  const [selectedId, setSelectedId] = useState<string>("platform");

  useEffect(() => {
    let active = true;
    const saved = typeof window !== "undefined" ? window.sessionStorage.getItem(STORAGE_KEY) : null;

    getJson<ScopeInstitution[]>("/institutions/verified")
      .then((rows) => {
        if (!active) return;
        const verified = rows.filter((r) => r.domain_verified && r.approval_status === "approved");
        setInstitutions(verified);
        if (saved && saved !== "platform" && verified.some((v) => v.id === saved)) {
          setSelectedId(saved);
        } else {
          setSelectedId("platform");
          if (saved && saved !== "platform") {
            window.sessionStorage.setItem(STORAGE_KEY, "platform");
          }
        }
      })
      .catch(() => {
        if (active) setInstitutions([]);
      });

    const onSync = () => {
      const next = window.sessionStorage.getItem(STORAGE_KEY) || "platform";
      setSelectedId(next);
    };
    window.addEventListener("bcs-scope-changed", onSync);
    return () => {
      active = false;
      window.removeEventListener("bcs-scope-changed", onSync);
    };
  }, []);

  function selectScope(id: string) {
    setSelectedId(id);
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(STORAGE_KEY, id);
      window.dispatchEvent(new Event("bcs-scope-changed"));
    }
  }

  const activeInst = institutions.find((i) => i.id === selectedId);
  const scope: ActiveScope = activeInst
    ? { kind: "institution", institution: activeInst }
    : { kind: "platform" };

  return { scope, institutions, selectedId, selectScope };
}

export default function WorkspaceScopeBar({
  institutions,
  selectedId,
  onSelect,
  rightAction,
}: {
  institutions: ScopeInstitution[];
  selectedId: string;
  onSelect: (id: string) => void;
  rightAction?: ReactNode;
}) {
  if (institutions.length === 0 && !rightAction) return null;

  return (
    <div
      role="region"
      aria-label="Institution Scope Switcher"
      className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#0052cc]/60 bg-gradient-to-r from-[#00357a] to-[#0066ff] px-4 py-3 text-white shadow-[0_14px_30px_-10px_rgba(0,65,129,0.45)] dark:border-sky-300/35 dark:from-[#002966] dark:to-[#0052cc] dark:shadow-[0_16px_34px_-12px_rgba(0,0,0,0.85),0_0_22px_rgba(0,102,255,0.22)]"
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="inline-flex items-center gap-2 pr-1 text-[12.5px] font-extrabold uppercase tracking-wider text-white">
          <svg
            viewBox="0 0 24 24"
            className="size-4 text-white"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 21h18" />
            <path d="M5 21V7l7-4 7 4v14" />
            <path d="M9 9h1" />
            <path d="M9 13h1" />
            <path d="M14 9h1" />
            <path d="M14 13h1" />
          </svg>
          Institution Switch:
        </span>
        <button
          type="button"
          onClick={() => onSelect("platform")}
          className={`cursor-pointer rounded-[8px] px-3.5 py-1.5 text-[13px] font-bold transition-all ${
            selectedId === "platform"
              ? "bg-white text-[#00357a] shadow-sm"
              : "border border-white/25 bg-white/12 text-white hover:border-white/45 hover:bg-white/22"
          }`}
        >
          BeCyberSmart Platform (All)
        </button>
        {institutions.map((inst) => (
          <button
            key={inst.id}
            type="button"
            onClick={() => onSelect(inst.id)}
            className={`cursor-pointer rounded-[8px] px-3.5 py-1.5 text-[13px] font-bold transition-all ${
              selectedId === inst.id
                ? "bg-white text-[#00357a] shadow-sm"
                : "border border-white/25 bg-white/12 text-white hover:border-white/45 hover:bg-white/22"
            }`}
          >
            {inst.name}{" "}
            <span
              className={`font-mono text-[12px] font-semibold ${
                selectedId === inst.id ? "text-[#00357a]" : "text-white"
              }`}
            >
              ({inst.domain})
            </span>
          </button>
        ))}
      </div>
      <div className="flex items-center">
        {rightAction ?? (
          <Link
            href="/command-center?lab=predeploy"
            className="group inline-flex items-center gap-2.5 rounded-[10px] border border-white/90 bg-white px-3.5 py-1.5 text-[13px] font-extrabold text-[#00357a] shadow-[0_6px_18px_rgba(0,25,65,0.26)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-slate-50 hover:shadow-[0_10px_22px_rgba(0,25,65,0.32)]"
          >
            <span className="flex size-6 items-center justify-center rounded-[7px] bg-gradient-to-br from-[#00357a] to-[#0066ff] text-white shadow-sm transition-transform duration-200 group-hover:scale-105">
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
                <path d="M12 16V4m0 0l-4 4m4-4l4 4M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2" />
              </svg>
            </span>
            <span>Test Pre-Deployed System</span>
            <span className="rounded-full bg-[#0066ff]/12 px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-[#0052cc]">
              8-LEVEL
            </span>
          </Link>
        )}
      </div>
    </div>
  );
}
