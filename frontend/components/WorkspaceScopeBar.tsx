"use client";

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
}: {
  institutions: ScopeInstitution[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  if (institutions.length === 0) return null;

  return (
    <div
      role="region"
      aria-label="Institution Scope Switcher"
      className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-slate-700/80 border-l-4 border-l-slate-400 bg-slate-900 px-4 py-3 text-slate-100 shadow-[0_14px_30px_-10px_rgba(15,23,42,0.45)] dark:border-slate-600/70 dark:border-l-slate-300 dark:bg-[#0d192b] dark:shadow-[0_16px_34px_-12px_rgba(0,0,0,0.85)]"
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="inline-flex items-center gap-2 pr-1 text-[12px] font-extrabold uppercase tracking-wider text-slate-300">
          <svg
            viewBox="0 0 24 24"
            className="size-4 text-slate-300"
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
              ? "bg-white text-slate-950 shadow-sm"
              : "border border-slate-600/80 bg-slate-800/80 text-slate-200 hover:border-slate-400 hover:bg-slate-700 hover:text-white"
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
                ? "bg-white text-slate-950 shadow-sm"
                : "border border-slate-600/80 bg-slate-800/80 text-slate-200 hover:border-slate-400 hover:bg-slate-700 hover:text-white"
            }`}
          >
            {inst.name} <span className="font-mono text-[11.5px] opacity-75">({inst.domain})</span>
          </button>
        ))}
      </div>
    </div>
  );
}
