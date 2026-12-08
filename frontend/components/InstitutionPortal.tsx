"use client";

import Link from "next/link";
import { useState } from "react";
import InstitutionProofPanel from "@/components/InstitutionProofPanel";
import PrelaunchGatePanel from "@/components/PrelaunchGatePanel";

type SenderMatch = {
  id: string;
  institution_name: string;
  kind: string;
  value: string;
  label: string;
};

type LookupResult = {
  query: string;
  verified: boolean;
  matches: SenderMatch[];
  message: string;
};

type InstitutionRecord = {
  id: string;
  name: string;
  domain: string;
  verification_token: string;
  dns_record_host: string;
  domain_verified: boolean;
  approval_status: string;
};

export default function InstitutionPortal() {
  // Public sender lookup
  const [query, setQuery] = useState("");
  const [lookupResult, setLookupResult] = useState<LookupResult | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);

  // Institution signup
  const [name, setName] = useState("");
  const [domain, setDomain] = useState("");
  const [email, setEmail] = useState("");
  const [signupError, setSignupError] = useState<string | null>(null);
  const [inst, setInst] = useState<InstitutionRecord | null>(null);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    if (query.trim().length < 2) return;
    setLookupLoading(true);
    try {
      const res = await fetch(`/api/v1/institutions/lookup/sender?q=${encodeURIComponent(query.trim())}`);
      if (res.ok) setLookupResult((await res.json()) as LookupResult);
    } finally {
      setLookupLoading(false);
    }
  }

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setSignupError(null);
    setVerifyMsg(null);
    const res = await fetch("/api/v1/institutions/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim(), domain: domain.trim(), contact_email: email.trim() }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setSignupError(body.detail || "Could not register institution.");
      return;
    }
    setInst((await res.json()) as InstitutionRecord);
  }

  async function handleVerifyDomain() {
    if (!inst) return;
    const res = await fetch(`/api/v1/institutions/${encodeURIComponent(inst.id)}/verify-domain`, {
      method: "POST",
    });
    if (res.ok) {
      const data = await res.json();
      setVerifyMsg(data.message);
      setInst((prev) => (prev ? { ...prev, domain_verified: data.domain_verified } : prev));
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Public Sender Lookup */}
      <div className="lg:col-span-6 rounded-[8px] border border-slate-300/90 bg-white p-6 sm:p-7 shadow-[0_14px_34px_-12px_rgba(0,41,102,0.22),0_4px_12px_-4px_rgba(15,23,42,0.12)] dark:border-sky-400/22 dark:bg-[#051a3f] dark:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.85),0_0_0_1px_rgba(56,189,248,0.12)] space-y-4">
        <p className="text-[14px] font-extrabold uppercase tracking-wider text-slate-800 dark:text-sky-200">
          Public Official Sender Lookup
        </p>
        <p className="text-[14.5px] leading-relaxed text-slate-600 dark:text-slate-300">
          Check if an SMS sender ID, domain, phone number, or USSD code belongs to a verified, approved institution.
        </p>
        <form onSubmit={handleLookup} className="flex flex-wrap sm:flex-nowrap gap-2.5">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. MTN MoMo, bk.rw, *182#"
            className="flex-1 min-w-[200px] rounded-[8px] border border-slate-300 bg-slate-50 px-4 py-3 text-[15px] text-slate-900 focus:border-[#004181] focus:outline-none focus:ring-1 focus:ring-[#004181] dark:border-white/15 dark:bg-[#001433] dark:text-white dark:focus:border-brand-lime dark:focus:ring-brand-lime"
          />
          <button
            type="submit"
            disabled={lookupLoading || query.trim().length < 2}
            className="bcs-btn-primary bcs-sheen cursor-pointer px-5 py-3 text-[14.5px] font-bold disabled:opacity-50"
          >
            {lookupLoading ? "Checking..." : "Lookup"}
          </button>
        </form>

        {lookupResult && (
          <div
            className={`rounded-[8px] border p-4 text-[14px] space-y-2 ${
              lookupResult.verified
                ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                : "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
            }`}
          >
            <p className="font-bold">{lookupResult.message}</p>
            {lookupResult.matches.map((m) => (
              <div key={m.id} className="rounded-[8px] bg-white/80 p-2.5 dark:bg-[#051a3f]">
                <strong>{m.institution_name}</strong> · {m.kind} · <span className="font-mono">{m.value}</span>
                {m.label ? ` (${m.label})` : ""}
              </div>
            ))}
          </div>
        )}

        <div className="pt-3 border-t border-slate-200 dark:border-sky-400/15 text-[14px] font-bold">
          <Link href="/learn/guides" className="text-[#004197] hover:underline dark:text-sky-300">
            View institution incident plan templates →
          </Link>
        </div>
      </div>

      {/* Institution Signup + Domain Proof */}
      <div className="lg:col-span-6 rounded-[8px] border border-slate-300/90 bg-white p-6 sm:p-7 shadow-[0_14px_34px_-12px_rgba(0,41,102,0.22),0_4px_12px_-4px_rgba(15,23,42,0.12)] dark:border-sky-400/22 dark:bg-[#051a3f] dark:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.85),0_0_0_1px_rgba(56,189,248,0.12)] space-y-4">
        <p className="text-[14px] font-extrabold uppercase tracking-wider text-slate-800 dark:text-sky-200">
          Institution Sign-up &amp; Domain Proof
        </p>
        <form onSubmit={handleSignup} className="space-y-3.5">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Institution name (e.g. Bank of Kigali)"
            className="w-full rounded-[8px] border border-slate-300 bg-slate-50 px-4 py-3 text-[15px] text-slate-900 focus:border-[#004181] focus:outline-none focus:ring-1 focus:ring-[#004181] dark:border-white/15 dark:bg-[#001433] dark:text-white dark:focus:border-brand-lime dark:focus:ring-brand-lime"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              placeholder="Official domain (e.g. bk.rw)"
              className="rounded-[8px] border border-slate-300 bg-slate-50 px-4 py-3 text-[15px] text-slate-900 focus:border-[#004181] focus:outline-none focus:ring-1 focus:ring-[#004181] dark:border-white/15 dark:bg-[#001433] dark:text-white dark:focus:border-brand-lime dark:focus:ring-brand-lime"
            />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="security@institution.rw"
              className="rounded-[8px] border border-slate-300 bg-slate-50 px-4 py-3 text-[15px] text-slate-900 focus:border-[#004181] focus:outline-none focus:ring-1 focus:ring-[#004181] dark:border-white/15 dark:bg-[#001433] dark:text-white dark:focus:border-brand-lime dark:focus:ring-brand-lime"
            />
          </div>
          {signupError && <p className="text-[14px] font-semibold text-rose-600 dark:text-rose-300">{signupError}</p>}
          <button
            type="submit"
            disabled={name.trim().length < 2 || domain.trim().length < 3 || email.trim().length < 5}
            className="bcs-btn-primary bcs-sheen cursor-pointer px-5 py-3 text-[14.5px] font-bold disabled:opacity-50"
          >
            Register institution
          </button>
        </form>

        {inst && (
          <div className="rounded-[8px] border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-2 dark:border-slate-700 dark:bg-[#08224e]">
            <p className="font-bold text-slate-900 dark:text-white">
              {inst.name} ({inst.domain}) · Approval: {inst.approval_status} · Domain:{" "}
              {inst.domain_verified ? "Verified" : "Pending"}
            </p>
            <p className="font-mono text-[11px] break-all">
              Add DNS TXT record on <strong>{inst.dns_record_host}</strong>:{" "}
              <strong>{inst.verification_token}</strong>
            </p>
            <button
              type="button"
              onClick={handleVerifyDomain}
              className="cursor-pointer rounded-[8px] border border-slate-300 bg-white px-4 py-2 text-[13.5px] font-bold text-slate-800 shadow-xs hover:bg-slate-100 dark:border-sky-400/35 dark:bg-[#0a2a5e] dark:text-white dark:hover:bg-[#113d82] transition-colors"
            >
              Verify DNS TXT proof
            </button>
            {verifyMsg && <p className="text-[#004197] dark:text-[#7fb8ff]">{verifyMsg}</p>}
          </div>
        )}
      </div>

      {/* Consent-Gated Verified Institution Security Scan & Proof of Impact */}
      <InstitutionProofPanel />

      {/* Defensive Pre-Launch / Pre-DNS Security Gate */}
      <PrelaunchGatePanel />
    </div>
  );
}
