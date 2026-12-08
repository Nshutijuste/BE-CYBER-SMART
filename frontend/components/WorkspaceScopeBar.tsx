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
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-slate-300/90 bg-white px-4 py-3 shadow-[0_10px_24px_-10px_rgba(0,41,102,0.18)] dark:border-sky-400/22 dark:bg-[#051a3f] dark:shadow-[0_14px_32px_-12px_rgba(0,0,0,0.8)]">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[12px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-sky-200">
          Inspecting Scope:
        </span>
        <button
          type="button"
          onClick={() => onSelect("platform")}
          className={`cursor-pointer rounded-[8px] px-3.5 py-1.5 text-[13px] font-bold transition-all ${
            selectedId === "platform"
              ? "bg-gradient-to-r from-[#00357a] to-[#0066ff] text-white shadow-sm"
              : "border border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-sky-400/25 dark:bg-[#0a2a5e] dark:text-slate-100 dark:hover:bg-[#113d82]"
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
                ? "bg-gradient-to-r from-[#00357a] to-[#0066ff] text-white shadow-sm"
                : "border border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-sky-400/25 dark:bg-[#0a2a5e] dark:text-slate-100 dark:hover:bg-[#113d82]"
            }`}
          >
            {inst.name} <span className="font-mono text-[11.5px] opacity-80">({inst.domain})</span>
          </button>
        ))}
      </div>
    </div>
  );
}
