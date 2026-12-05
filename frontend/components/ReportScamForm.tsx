"use client";

import Link from "next/link";
import { useState } from "react";

interface ReportReceipt {
  reference_code: string;
  is_anonymous: boolean;
  category: string;
  channel: string;
  status: string;
  redacted_secrets: string[];
  privacy_warning: string | null;
  created_at: string;
}

const CATEGORIES = [
  { value: "mobile_money_scam", label: "Mobile Money / MoMo Scam" },
  { value: "account_hijack", label: "Account Hijack / SIM Swap" },
  { value: "phishing_link", label: "Phishing / Fake Link" },
  { value: "extortion_or_impersonation", label: "Extortion or Impersonation" },
  { value: "other", label: "Other Cyber Incident" },
];

const CHANNELS = [
  { value: "whatsapp", label: "WhatsApp" },
  { value: "sms", label: "SMS" },
  { value: "call", label: "Phone Call" },
  { value: "website", label: "Website / Link" },
  { value: "app", label: "Mobile App" },
  { value: "other", label: "Other" },
];

export default function ReportScamForm() {
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [reporterName, setReporterName] = useState("");
  const [reporterContact, setReporterContact] = useState("");
  const [category, setCategory] = useState("mobile_money_scam");
  const [channel, setChannel] = useState("whatsapp");
  const [suspectIdentifier, setSuspectIdentifier] = useState("");
  const [amountLost, setAmountLost] = useState("");
  const [summary, setSummary] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ReportReceipt | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (summary.trim().length < 10) {
      setError("Please describe what happened (at least 10 characters).");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const parsedAmount = amountLost.trim() ? Number(amountLost.trim()) : null;
      const res = await fetch("/api/v1/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          is_anonymous: isAnonymous,
          reporter_name: isAnonymous ? null : reporterName.trim() || null,
          reporter_contact: isAnonymous ? null : reporterContact.trim() || null,
          category,
          channel,
          suspect_identifier: suspectIdentifier.trim() || null,
          amount_lost_rwf: parsedAmount !== null && !Number.isNaN(parsedAmount) ? parsedAmount : null,
          summary: summary.trim(),
        }),
      });
      if (!res.ok) {
        throw new Error(`Could not submit report (HTTP ${res.status}).`);
      }
      setReceipt(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit report.");
    } finally {
      setSubmitting(false);
    }
  };

  if (receipt) {
    return (
      <div className="w-full bcs-card motion-safe:animate-rise p-6 sm:p-8 lg:p-10 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <span className="rounded-[8px] bg-[#4db814]/15 px-3 py-1 text-[12px] font-bold uppercase tracking-wider text-[#078a0f] dark:text-[#4db814]">
            Report {receipt.status}
          </span>
          <span className="text-[13px] font-semibold text-slate-600 dark:text-slate-300">
            {receipt.is_anonymous ? "Anonymous" : "Named report"}
          </span>
        </div>

        <div className="space-y-1">
          <p className="text-[13px] font-semibold text-slate-600 dark:text-slate-300">
            Your tracking reference code
          </p>
          <p className="font-mono text-2xl sm:text-3xl font-extrabold text-[#004181] dark:text-[#b2cde3]">
            {receipt.reference_code}
          </p>
        </div>

        {receipt.privacy_warning && (
          <div className="rounded-[8px] border border-amber-400/50 bg-amber-50 p-3 text-[13px] font-medium text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
            {receipt.privacy_warning}
          </div>
        )}

        <p className="text-[15px] leading-relaxed text-slate-700 dark:text-slate-200">
          Save this reference code to check your case status. If money was taken or your SIM was swapped, call{" "}
          <a href="tel:166" className="font-bold text-[#004181] underline dark:text-[#b2cde3]">
            RIB 166
          </a>{" "}
          or your mobile network (<a href="tel:100" className="font-bold text-[#004181] underline dark:text-[#b2cde3]">100</a>) right away.
        </p>

        <div className="flex flex-wrap gap-3 pt-2">
          <a
            href={`/api/v1/reports/${receipt.reference_code}/pdf`}
            download
            className="rounded-[8px] bg-[#004181] px-5 py-2.5 text-[14px] font-bold text-white hover:bg-[#003466] dark:bg-[#4db814] dark:text-[#001433]"
          >
            Download Evidence PDF
          </a>
          <button
            type="button"
            onClick={() => {
              setReceipt(null);
              setSummary("");
              setSuspectIdentifier("");
              setAmountLost("");
            }}
            className="rounded-[8px] border border-slate-300 px-5 py-2.5 text-[14px] font-bold text-slate-800 hover:bg-slate-50 dark:border-white/20 dark:text-white dark:hover:bg-white/10"
          >
            Submit another report
          </button>
          <Link
            href="/triage"
            className="rounded-[8px] border border-slate-300 px-5 py-2.5 text-[14px] font-bold text-slate-800 hover:bg-slate-50 dark:border-white/20 dark:text-white dark:hover:bg-white/10"
          >
            Check incident steps →
          </Link>
          <Link
            href="/learn/checklists/scam-evidence-checklist"
            className="rounded-[8px] border border-[#004181]/30 px-5 py-2.5 text-[14px] font-bold text-[#004181] hover:bg-sky-50 dark:border-[#b2cde3]/30 dark:text-[#b2cde3] dark:hover:bg-white/10"
          >
            Evidence checklist →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="w-full bcs-card bcs-spotlight-card p-6 sm:p-8 lg:p-10 space-y-6"
    >
      {/* Anonymous vs Named selector */}
      <div className="space-y-2">
        <span className="block text-[14px] font-bold text-slate-900 dark:text-white">
          How would you like to report?
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <button
            type="button"
            aria-pressed={isAnonymous}
            onClick={() => setIsAnonymous(true)}
            className={`group flex cursor-pointer items-center justify-between gap-3 rounded-[8px] border px-4 py-3.5 text-left transition-all duration-200 ${
              isAnonymous
                ? "border-[#0066ff] bg-gradient-to-r from-[#00357a] to-[#0066ff] text-white shadow-md shadow-[#0066ff]/25 dark:border-sky-400/60 dark:ring-1 dark:ring-sky-300/35"
                : "border-slate-300 bg-white text-slate-800 shadow-2xs hover:-translate-y-0.5 hover:border-[#0066ff]/60 hover:bg-[#edf4ff] hover:shadow-md dark:border-white/20 dark:bg-[#001433]/90 dark:text-slate-100 dark:hover:border-sky-400/60 dark:hover:bg-[#0b2756]"
            }`}
          >
            <div>
              <span className="block font-bold text-[15px]">Anonymous</span>
              <span
                className={`block text-[12.5px] mt-0.5 ${
                  isAnonymous ? "text-sky-100" : "text-slate-500 dark:text-slate-400"
                }`}
              >
                No name or contact stored
              </span>
            </div>
            <span
              aria-hidden="true"
              className={`grid size-5 shrink-0 place-items-center rounded-full border-2 transition-colors ${
                isAnonymous
                  ? "border-white bg-white text-[#004181]"
                  : "border-slate-400 group-hover:border-[#0066ff] dark:border-slate-500 dark:group-hover:border-sky-400"
              }`}
            >
              {isAnonymous && <span className="size-2 rounded-full bg-[#0066ff]" />}
            </span>
          </button>

          <button
            type="button"
            aria-pressed={!isAnonymous}
            onClick={() => setIsAnonymous(false)}
            className={`group flex cursor-pointer items-center justify-between gap-3 rounded-[8px] border px-4 py-3.5 text-left transition-all duration-200 ${
              !isAnonymous
                ? "border-[#0066ff] bg-gradient-to-r from-[#00357a] to-[#0066ff] text-white shadow-md shadow-[#0066ff]/25 dark:border-sky-400/60 dark:ring-1 dark:ring-sky-300/35"
                : "border-slate-300 bg-white text-slate-800 shadow-2xs hover:-translate-y-0.5 hover:border-[#0066ff]/60 hover:bg-[#edf4ff] hover:shadow-md dark:border-white/20 dark:bg-[#001433]/90 dark:text-slate-100 dark:hover:border-sky-400/60 dark:hover:bg-[#0b2756]"
            }`}
          >
            <div>
              <span className="block font-bold text-[15px]">Named</span>
              <span
                className={`block text-[12.5px] mt-0.5 ${
                  !isAnonymous ? "text-sky-100" : "text-slate-500 dark:text-slate-400"
                }`}
              >
                Include contact for follow-up
              </span>
            </div>
            <span
              aria-hidden="true"
              className={`grid size-5 shrink-0 place-items-center rounded-full border-2 transition-colors ${
                !isAnonymous
                  ? "border-white bg-white text-[#004181]"
                  : "border-slate-400 group-hover:border-[#0066ff] dark:border-slate-500 dark:group-hover:border-sky-400"
              }`}
            >
              {!isAnonymous && <span className="size-2 rounded-full bg-[#0066ff]" />}
            </span>
          </button>
        </div>
      </div>

      {!isAnonymous && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="rep-name" className="block text-[13px] font-bold text-slate-800 dark:text-slate-200">
              Your name
            </label>
            <input
              id="rep-name"
              type="text"
              value={reporterName}
              onChange={(e) => setReporterName(e.target.value)}
              placeholder="Optional name"
              className="w-full rounded-[8px] border border-slate-300 bg-white px-3.5 py-2.5 text-[14px] text-slate-900 dark:border-white/15 dark:bg-[#001433] dark:text-white"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="rep-contact" className="block text-[13px] font-bold text-slate-800 dark:text-slate-200">
              Phone or email
            </label>
            <input
              id="rep-contact"
              type="text"
              value={reporterContact}
              onChange={(e) => setReporterContact(e.target.value)}
              placeholder="+250... or email"
              className="w-full rounded-[8px] border border-slate-300 bg-white px-3.5 py-2.5 text-[14px] text-slate-900 dark:border-white/15 dark:bg-[#001433] dark:text-white"
            />
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="rep-cat" className="block text-[13px] font-bold text-slate-800 dark:text-slate-200">
            Scam / incident type
          </label>
          <select
            id="rep-cat"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full rounded-[8px] border border-slate-300 bg-white px-3.5 py-2.5 text-[14px] text-slate-900 dark:border-white/15 dark:bg-[#001433] dark:text-white"
          >
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="rep-chan" className="block text-[13px] font-bold text-slate-800 dark:text-slate-200">
            Where it happened
          </label>
          <select
            id="rep-chan"
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
            className="w-full rounded-[8px] border border-slate-300 bg-white px-3.5 py-2.5 text-[14px] text-slate-900 dark:border-white/15 dark:bg-[#001433] dark:text-white"
          >
            {CHANNELS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="rep-suspect" className="block text-[13px] font-bold text-slate-800 dark:text-slate-200">
            Scammer phone, handle, or link (optional)
          </label>
          <input
            id="rep-suspect"
            type="text"
            value={suspectIdentifier}
            onChange={(e) => setSuspectIdentifier(e.target.value)}
            placeholder="e.g. +25078... or fake link"
            className="w-full rounded-[8px] border border-slate-300 bg-white px-3.5 py-2.5 text-[14px] text-slate-900 dark:border-white/15 dark:bg-[#001433] dark:text-white"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="rep-amount" className="block text-[13px] font-bold text-slate-800 dark:text-slate-200">
            Amount lost in RWF (optional)
          </label>
          <input
            id="rep-amount"
            type="number"
            min={0}
            value={amountLost}
            onChange={(e) => setAmountLost(e.target.value)}
            placeholder="0"
            className="w-full rounded-[8px] border border-slate-300 bg-white px-3.5 py-2.5 text-[14px] text-slate-900 dark:border-white/15 dark:bg-[#001433] dark:text-white"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="rep-summary" className="block text-[13px] font-bold text-slate-800 dark:text-slate-200">
          What happened? (Do not include your real PIN, OTP, or password)
        </label>
        <textarea
          id="rep-summary"
          rows={4}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="Describe what the scammer sent or asked you to do..."
          className="w-full rounded-[8px] border border-slate-300 bg-white px-3.5 py-2.5 text-[14px] text-slate-900 dark:border-white/15 dark:bg-[#001433] dark:text-white"
        />
      </div>

      {error && (
        <p className="rounded-[8px] border border-rose-400/50 bg-rose-50 px-3.5 py-2 text-[14px] text-rose-800 dark:border-rose-400/30 dark:bg-rose-500/10 dark:text-rose-200">
          {error}
        </p>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={submitting}
          className="bcs-btn-primary bcs-sheen px-6 py-2.5 text-[15px] dark:ring-1 dark:ring-sky-300/35 disabled:opacity-70"
        >
          {submitting ? "Submitting..." : "Submit report"}
        </button>
      </div>
    </form>
  );
}
