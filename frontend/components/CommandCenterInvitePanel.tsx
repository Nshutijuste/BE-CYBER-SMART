"use client";

import { type FormEvent, useEffect, useState } from "react";

import KineticCard from "@/components/KineticCard";
import { ApiRequestError, getJson, postJson } from "@/lib/api";

type InviteLink = {
  id: string;
  token: string;
  role_name: string;
  label: string;
  is_active: boolean;
  max_uses: number | null;
  uses_count: number;
  expires_at: string | null;
  created_at: string;
};

const ROLE_OPTIONS = [
  { value: "institution_admin", label: "Institution Admin" },
  { value: "system_admin", label: "System Administrator" },
  { value: "analyst", label: "SOC Analyst" },
  { value: "auditor", label: "Security Auditor" },
  { value: "subscriber", label: "Subscriber" },
  { value: "selectable", label: "Invitee Chooses Role (Multi-Role)" },
] as const;

const ROLE_LABELS: Record<string, string> = Object.fromEntries(
  ROLE_OPTIONS.map((o) => [o.value, o.label]),
);

const inputClass =
  "rounded-[8px] border border-slate-300 bg-white px-3.5 py-2 text-[13.5px] text-slate-900 placeholder-slate-400 focus:border-[#004181] focus:outline-none focus:ring-1 focus:ring-[#004181] dark:border-white/15 dark:bg-[#001433] dark:text-white dark:placeholder-slate-400 dark:focus:border-brand-lime dark:focus:ring-brand-lime";

export default function CommandCenterInvitePanel() {
  const [invites, setInvites] = useState<InviteLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [roleName, setRoleName] = useState<string>("institution_admin");
  const [label, setLabel] = useState("");
  const [maxUses, setMaxUses] = useState<string>("");
  const [creating, setCreating] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getJson<InviteLink[]>("/invites")
      .then((list) => {
        if (active) {
          setInvites(list);
          setError(null);
        }
      })
      .catch((e) => {
        if (active) {
          setError(e instanceof ApiRequestError ? e.message : "Could not load invite links.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = label.trim();
    if (trimmed.length < 2) {
      setError("Please enter a short label for this invite link (e.g., Bank of Kigali Admin).");
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const parsedMax = maxUses.trim() ? Number(maxUses.trim()) : null;
      const created = await postJson<InviteLink>("/invites", {
        role_name: roleName,
        label: trimmed,
        max_uses: parsedMax && Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : null,
      });
      setInvites((prev) => [created, ...prev]);
      setLabel("");
      setMaxUses("");
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : "Could not create invite link.");
    } finally {
      setCreating(false);
    }
  }

  async function handleToggle(invite: InviteLink) {
    setTogglingId(invite.id);
    setError(null);
    try {
      const updated = await postJson<InviteLink>(`/invites/${invite.id}/toggle`, {
        is_active: !invite.is_active,
      });
      setInvites((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : "Could not update invite link.");
    } finally {
      setTogglingId(null);
    }
  }

  async function handleCopy(invite: InviteLink) {
    const url = `${window.location.origin}/register?invite=${encodeURIComponent(invite.token)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(invite.id);
      setTimeout(() => setCopiedId((curr) => (curr === invite.id ? null : curr)), 2000);
    } catch {
      window.prompt("Copy this invitation link:", url);
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="bcs-badge">Role Provisioning · Admin Controlled</span>
          <h2 className="mt-2 text-[22px] font-bold tracking-tight text-slate-950 dark:text-white">
            Role Invitation Links
          </h2>
          <p className="text-[13.5px] text-slate-600 dark:text-slate-300">
            Generate shareable registration links for Institutions, Analysts, Auditors, or Administrators,
            and activate or deactivate any link instantly.
          </p>
        </div>
      </div>

      <KineticCard className="p-5 sm:p-6">
        <form onSubmit={handleCreate} className="relative z-10 grid grid-cols-1 gap-3 md:grid-cols-[1.2fr_1.5fr_0.7fr_auto] items-end">
          <div>
            <label htmlFor="invite-role" className="mb-1 block text-[12px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Assigned Role
            </label>
            <select
              id="invite-role"
              value={roleName}
              onChange={(e) => setRoleName(e.target.value)}
              className={`${inputClass} w-full font-semibold`}
            >
              {ROLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="invite-label" className="mb-1 block text-[12px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Link Label
            </label>
            <input
              id="invite-label"
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Bank of Kigali IT Admin"
              className={`${inputClass} w-full`}
              required
            />
          </div>

          <div>
            <label htmlFor="invite-max" className="mb-1 block text-[12px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Max Uses
            </label>
            <input
              id="invite-max"
              type="number"
              min={1}
              max={500}
              value={maxUses}
              onChange={(e) => setMaxUses(e.target.value)}
              placeholder="Unlimited"
              className={`${inputClass} w-full`}
            />
          </div>

          <button
            type="submit"
            disabled={creating}
            className="bcs-btn-primary bcs-sheen min-h-[40px] px-5 py-2 text-[13.5px] font-bold whitespace-nowrap disabled:opacity-60"
          >
            {creating ? "Creating…" : "Create Invite Link"}
          </button>
        </form>

        {error && (
          <p role="alert" className="relative z-10 mt-3 rounded-[8px] border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-[13px] font-semibold text-rose-700 dark:text-rose-300">
            {error}
          </p>
        )}

        <div className="relative z-10 mt-5 space-y-2.5">
          {loading ? (
            <p className="text-[13.5px] text-slate-500 dark:text-slate-400">Loading invitation links…</p>
          ) : invites.length === 0 ? (
            <p className="rounded-[8px] border border-dashed border-slate-300 p-4 text-[13.5px] text-slate-600 dark:border-white/15 dark:text-slate-400">
              No invitation links created yet. Use the form above to generate a link for an Institution, Analyst, Auditor, or Administrator.
            </p>
          ) : (
            invites.map((invite) => {
              const exhausted = invite.max_uses !== null && invite.uses_count >= invite.max_uses;
              const live = invite.is_active && !exhausted;
              return (
                <div
                  key={invite.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-slate-200/90 bg-slate-50/90 px-4 py-3 dark:border-white/10 dark:bg-[#001433]/85"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[14.5px] text-slate-900 dark:text-white">
                        {invite.label}
                      </span>
                      <span className="rounded-[6px] border border-[#0066ff]/35 bg-[#0066ff]/10 px-2 py-0.5 text-[11px] font-bold text-[#004181] dark:border-sky-400/35 dark:bg-sky-400/15 dark:text-sky-200">
                        {ROLE_LABELS[invite.role_name] ?? invite.role_name}
                      </span>
                      <span
                        className={`rounded-[6px] border px-2 py-0.5 text-[11px] font-bold ${
                          live
                            ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                        }`}
                      >
                        {exhausted ? "Used Up" : invite.is_active ? "Active" : "Deactivated"}
                      </span>
                      <span className="font-mono text-[11.5px] text-slate-500 dark:text-slate-400">
                        Uses: {invite.uses_count} / {invite.max_uses ?? "∞"}
                      </span>
                    </div>
                    <p className="truncate font-mono text-[12px] text-slate-500 dark:text-slate-400">
                      /register?invite={invite.token}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopy(invite)}
                      className="rounded-[8px] border border-slate-300 bg-white px-3 py-1.5 text-[12.5px] font-bold text-slate-800 hover:bg-slate-100 dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-white/15 transition-colors"
                    >
                      {copiedId === invite.id ? "Copied!" : "Copy Link"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggle(invite)}
                      disabled={togglingId === invite.id}
                      className={`rounded-[8px] border px-3 py-1.5 text-[12.5px] font-bold transition-colors disabled:opacity-60 ${
                        invite.is_active
                          ? "border-rose-500/45 bg-rose-500/10 text-rose-700 hover:bg-rose-500/20 dark:text-rose-300"
                          : "border-emerald-500/45 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                      }`}
                    >
                      {togglingId === invite.id
                        ? "Saving…"
                        : invite.is_active
                          ? "Deactivate"
                          : "Activate"}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </KineticCard>
    </section>
  );
}
