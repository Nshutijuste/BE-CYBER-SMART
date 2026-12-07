"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import CommandCenterInvitePanel from "@/components/CommandCenterInvitePanel";
import type en from "@/i18n/dictionaries/en.json";
import { ApiRequestError, getJson, postJson } from "@/lib/api";

type AccountText = typeof en.account;
type Me = {
  id: string;
  role: string;
  permissions: string[];
  mfa_verified: boolean;
  email?: string | null;
  phone?: string | null;
  display_name?: string | null;
};

type MfaSetup = {
  secret: string;
  otpauth_uri: string;
  qr_svg_data_uri?: string;
};

function formatSecret(secret: string): string {
  return secret.replace(/(.{4})/g, "$1 ").trim();
}

export default function AccountPanel({ text }: { text: AccountText }) {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [mfaSetup, setMfaSetup] = useState<MfaSetup | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [mfaBusy, setMfaBusy] = useState(false);
  const [mfaError, setMfaError] = useState<string | null>(null);
  const [mfaSuccess, setMfaSuccess] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  useEffect(() => {
    getJson<Me>("/me")
      .then(setMe)
      .catch(() => router.replace("/login"));
  }, [router]);

  async function startMfaSetup() {
    setMfaBusy(true);
    setMfaError(null);
    setMfaSuccess(null);
    try {
      const setup = await postJson<MfaSetup>("/auth/mfa/setup");
      setMfaSetup(setup);
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === "mfa_already_enabled") {
        setMfaError(
          "2-Step MFA is already enabled on this account. Log out and sign back in with your 6-digit authenticator code to verify this session.",
        );
      } else {
        setMfaError(err instanceof ApiRequestError ? err.message : "Could not start 2-step setup.");
      }
    } finally {
      setMfaBusy(false);
    }
  }

  async function confirmMfa(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = mfaCode.replace(/\s+/g, "");
    if (!/^\d{6}$/.test(cleaned)) {
      setMfaError("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setMfaBusy(true);
    setMfaError(null);
    try {
      await postJson("/auth/mfa/confirm", { code: cleaned });
      const updated = await getJson<Me>("/me");
      setMe(updated);
      setMfaSetup(null);
      setMfaCode("");
      setMfaSuccess("2-Step Verification is now active! Your session is MFA verified.");
      window.dispatchEvent(new Event("bcs-auth-changed"));
    } catch (err) {
      setMfaError(
        err instanceof ApiRequestError
          ? "Invalid 6-digit code. Check your authenticator app and try again."
          : "Could not verify code.",
      );
    } finally {
      setMfaBusy(false);
    }
  }

  async function copySecret() {
    if (!mfaSetup) return;
    try {
      await navigator.clipboard.writeText(mfaSetup.secret);
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 2000);
    } catch {
      window.prompt("Copy your authenticator setup key:", mfaSetup.secret);
    }
  }

  async function logOut() {
    await postJson("/auth/logout").catch(() => undefined);
    window.dispatchEvent(new Event("bcs-auth-changed"));
    router.replace("/login");
  }

  if (!me) {
    return (
      <p role="status" className="mt-6 text-[19px] text-slate-600 dark:text-slate-300">
        {text.loading}
      </p>
    );
  }

  const canManageInvites = me.permissions.includes("manage_users") && me.mfa_verified;

  return (
    <div className="space-y-8">
      <div className="rounded-[8px] border border-slate-300/90 bg-white p-6 sm:p-8 shadow-[0_14px_34px_-12px_rgba(0,41,102,0.22),0_4px_12px_-4px_rgba(15,23,42,0.12)] dark:border-sky-400/22 dark:bg-[#051a3f] dark:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.85),0_0_0_1px_rgba(56,189,248,0.12)] space-y-5 text-[16px] sm:text-[17px] text-slate-800 dark:text-slate-200">
      {(me.display_name || me.email || me.phone) && (
        <p>
          <span className="font-semibold text-slate-900 dark:text-white">Signed in as:</span>{" "}
          {me.display_name ? `${me.display_name} (${me.email ?? me.phone})` : (me.email ?? me.phone)}
        </p>
      )}
      <p>
        <span className="font-semibold text-slate-900 dark:text-white">{text.role}:</span> {me.role}
      </p>
      <p className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-slate-900 dark:text-white">{text.secondStep}:</span>
        <span
          className={`rounded-[6px] border px-2.5 py-0.5 text-[13px] font-bold ${
            me.mfa_verified
              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
              : "border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-300"
          }`}
        >
          {me.mfa_verified ? `${text.on} (Verified)` : text.off}
        </span>
      </p>

      {mfaSuccess && (
        <p
          role="status"
          className="rounded-[8px] border border-emerald-500/40 bg-emerald-50 p-3 text-[14px] font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
        >
          {mfaSuccess}
        </p>
      )}

      {!me.mfa_verified && (
        <div className="rounded-[8px] border border-[#0066ff]/30 bg-slate-50/90 p-4 space-y-3 dark:border-sky-400/25 dark:bg-[#001433]/85">
          <div className="space-y-1">
            <p className="text-[14px] font-bold text-slate-900 dark:text-white">
              Two-Step Verification (Authenticator App)
            </p>
            <p className="text-[13px] text-slate-600 dark:text-slate-300">
              Add BeCyberSmart to Google Authenticator, Authy, Microsoft Authenticator, or 1Password to unlock full operator access.
            </p>
          </div>

          {!mfaSetup ? (
            <button
              type="button"
              onClick={startMfaSetup}
              disabled={mfaBusy}
              className="bcs-btn-primary bcs-sheen inline-flex min-h-10 items-center px-4 text-[14px] font-bold disabled:opacity-60"
            >
              {mfaBusy ? "Generating key…" : "Set Up 2-Step Verification"}
            </button>
          ) : (
            <form onSubmit={confirmMfa} className="space-y-4">
              {mfaSetup.qr_svg_data_uri && (
                <div className="space-y-2">
                  <p className="text-[12px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    1. Scan this QR Code with your Authenticator App
                  </p>
                  <div className="inline-block rounded-[8px] border border-slate-300 bg-white p-2.5 shadow-xs">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={mfaSetup.qr_svg_data_uri}
                      alt="2-Step Verification QR Code"
                      width={184}
                      height={184}
                      className="block rounded-[4px]"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <p className="text-[12px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Or enter this Setup Key manually (Time-based / TOTP)
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <code className="rounded-[8px] border border-slate-300 bg-white px-3 py-2 font-mono text-[14px] font-bold tracking-wider text-slate-900 dark:border-white/15 dark:bg-[#030B1C] dark:text-sky-200">
                    {formatSecret(mfaSetup.secret)}
                  </code>
                  <button
                    type="button"
                    onClick={() => void copySecret()}
                    className="rounded-[8px] border border-slate-300 bg-white px-3 py-2 text-[12.5px] font-bold text-slate-800 hover:bg-slate-100 dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-white/20 transition-colors"
                  >
                    {copiedSecret ? "Copied!" : "Copy Key"}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="mfa-confirm-code"
                  className="block text-[12px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  2. Enter the 6-digit code from your app
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    id="mfa-confirm-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    placeholder="000000"
                    className="w-36 rounded-[8px] border border-slate-300 bg-white px-3 py-2 text-center font-mono text-[16px] tracking-widest text-slate-900 focus:border-[#004181] focus:outline-none focus:ring-1 focus:ring-[#004181] dark:border-white/15 dark:bg-[#030B1C] dark:text-white dark:focus:border-brand-lime dark:focus:ring-brand-lime"
                    required
                  />
                  <button
                    type="submit"
                    disabled={mfaBusy}
                    className="bcs-btn-primary bcs-sheen inline-flex min-h-10 items-center px-4 text-[14px] font-bold disabled:opacity-60"
                  >
                    {mfaBusy ? "Verifying…" : "Verify & Activate"}
                  </button>
                </div>
              </div>
            </form>
          )}

          {mfaError && (
            <p
              role="alert"
              className="rounded-[8px] border border-rose-400/50 bg-rose-50 p-2.5 text-[13px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-200"
            >
              {mfaError}
            </p>
          )}
        </div>
      )}

      <div>
        <p className="font-semibold text-slate-900 dark:text-white">{text.permissions}:</p>
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {me.permissions.map((permission) => (
            <li
              key={permission}
              className="rounded-[6px] border border-slate-200 bg-slate-100/80 px-2.5 py-1 font-mono text-[12px] font-semibold text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
            >
              {permission}
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-2">
        {me.permissions.includes("read_assets") && me.mfa_verified && (
          <Link
            href="/command-center"
            className="bcs-btn-primary bcs-sheen inline-flex min-h-11 items-center px-5 text-[15px] dark:ring-1 dark:ring-sky-300/35"
          >
            Open Security Command Center →
          </Link>
        )}
        <button
          type="button"
          onClick={logOut}
          className="cursor-pointer inline-flex min-h-11 items-center rounded-[8px] border border-slate-300 bg-white hover:bg-slate-100 text-slate-900 dark:border-white/20 dark:bg-white/5 dark:text-white dark:hover:bg-white/10 px-5 text-[15px] font-bold shadow-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#004181]"
        >
          {text.logOut}
        </button>
      </div>
      </div>

      {canManageInvites && <CommandCenterInvitePanel />}
    </div>
  );
}
