"use client";

import Link from "next/link";
import { useState } from "react";

type TriageCategory =
  | "mobile_money_scam"
  | "account_hijack"
  | "phishing_link"
  | "extortion_or_impersonation"
  | "safe_or_general";

interface TriageResponse {
  category: TriageCategory;
  confidence: number;
  needs_clarification: boolean;
  threshold_used: number;
  language: "en" | "rw" | "fr";
  matched_signals: string[];
  fallback_message: string | null;
  clarifying_questions: string[];
  redacted_secrets?: string[];
  privacy_warning?: string | null;
}

const CLIENT_SECRET_HINT =
  /(?:\b(?:\d[ -]*?){13,19}\b|\b(?:pin|otp|password|passcode)\s*(?:is|ni|est|:|=)?\s*\S{4,})/i;

interface FlowStep {
  id: string;
  title: string;
  instruction: string;
  warning: string;
}

interface GuidedFlow {
  category: string;
  language: string;
  urgency: string;
  title: string;
  summary: string;
  steps: FlowStep[];
  learn_links: string[];
}

interface KbMatch {
  source_kind: string;
  source_slug: string;
  language: string;
  title: string;
  snippet: string;
  score: number;
  href: string;
}

interface EmergencyContact {
  id: string;
  name: string;
  phone: string;
  tel_href: string;
  official_url: string;
  role: string;
  when_to_call: string;
}

const CATEGORY_META: Record<
  TriageCategory,
  { label: string; tone: string; nextHref: string; nextLabel: string; advice: string }
> = {
  mobile_money_scam: {
    label: "Mobile Money Scam",
    tone: "border-rose-500/40 bg-rose-50 text-rose-900 dark:border-rose-400/35 dark:bg-rose-500/10 dark:text-rose-200",
    nextHref: "/learn/checklists/before-you-pay-or-share-checklist",
    nextLabel: "Open payment safety checklist →",
    advice: "Do not enter your PIN, do not pay any fee, and verify your real balance via official USSD.",
  },
  account_hijack: {
    label: "Account Hijack / SIM Swap",
    tone: "border-amber-500/40 bg-amber-50 text-amber-900 dark:border-amber-400/35 dark:bg-amber-500/10 dark:text-amber-200",
    nextHref: "/learn/scams/sim-swap-sudden-no-service",
    nextLabel: "Read SIM swap & hijack guide →",
    advice: "Contact your telco or bank immediately from another phone and change your passwords.",
  },
  phishing_link: {
    label: "Phishing / Fake Link",
    tone: "border-orange-500/40 bg-orange-50 text-orange-900 dark:border-orange-400/35 dark:bg-orange-500/10 dark:text-orange-200",
    nextHref: "/learn/scams/account-suspended-urgent-link",
    nextLabel: "Read phishing link guide →",
    advice: "Do not tap the link or enter your card, ID, or password. Delete the message.",
  },
  extortion_or_impersonation: {
    label: "Extortion or Impersonation",
    tone: "border-purple-500/40 bg-purple-50 text-purple-900 dark:border-purple-400/35 dark:bg-purple-500/10 dark:text-purple-200",
    nextHref: "/learn/scams/impersonating-relative-new-number",
    nextLabel: "Read impersonation guide →",
    advice: "Stop replying, do not pay blackmail or urgent requests, and verify via a known phone number.",
  },
  safe_or_general: {
    label: "General Safety Question",
    tone: "border-[#004181]/30 bg-[#004181]/5 text-[#004181] dark:border-[#b2cde3]/30 dark:bg-[#b2cde3]/10 dark:text-[#b2cde3]",
    nextHref: "/learn/checklists/daily-digital-identity-checklist",
    nextLabel: "Open daily digital identity checklist →",
    advice: "Explore the Learn Hub checklists and lessons to strengthen your daily security habits.",
  },
};

const SAMPLES = [
  "Someone sent me 50,000 RWF by mistake on MoMo and asked me to refund it.",
  "WhatsApp yanjye yasohotsemo nyuma yo gutanga kode y'imibare 6.",
  "Got an SMS saying my bank account is suspended, verify my card on a link.",
];

export default function TriageChecker() {
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TriageResponse | null>(null);
  const [flow, setFlow] = useState<GuidedFlow | null>(null);
  const [kbMatches, setKbMatches] = useState<KbMatch[]>([]);
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [streamedText, setStreamedText] = useState("");
  const [doneSteps, setDoneSteps] = useState<string[]>([]);

  const toggleStep = (id: string) => {
    setDoneSteps((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const runCheck = async (input: string) => {
    const trimmed = input.trim();
    if (trimmed.length < 3) {
      setError("Please describe what happened (at least 3 characters).");
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    setFlow(null);
    setKbMatches([]);
    setContacts([]);
    setStreamedText("");
    setDoneSteps([]);
    try {
      const res = await fetch("/api/v1/triage/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed }),
      });
      if (!res.ok || !res.body) {
        throw new Error(`Request failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const blocks = buffer.split("\n\n");
        buffer = blocks.pop() ?? "";

        for (const block of blocks) {
          if (!block.trim()) continue;
          let eventName = "message";
          let dataRaw = "{}";
          for (const line of block.split("\n")) {
            if (line.startsWith("event: ")) {
              eventName = line.slice(7).trim();
            } else if (line.startsWith("data: ")) {
              dataRaw = line.slice(6).trim();
            }
          }
          const payload = JSON.parse(dataRaw);
          if (eventName === "meta") {
            setResult({
              category: payload.category,
              confidence: payload.confidence,
              needs_clarification: payload.needs_clarification,
              threshold_used: payload.threshold_used,
              language: payload.language,
              matched_signals: payload.matched_signals ?? [],
              fallback_message: payload.fallback_message ?? null,
              clarifying_questions: payload.clarifying_questions ?? [],
              redacted_secrets: payload.redacted_secrets ?? [],
              privacy_warning: payload.privacy_warning ?? null,
            });
            setFlow(payload.flow ?? null);
            setKbMatches(Array.isArray(payload.kb_matches) ? payload.kb_matches : []);
            setContacts(
              Array.isArray(payload.emergency_contacts) ? payload.emergency_contacts : [],
            );
          } else if (eventName === "token" && typeof payload.text === "string") {
            setStreamedText((prev) => prev + payload.text);
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not classify message.");
    } finally {
      setLoading(false);
    }
  };

  const meta = result ? CATEGORY_META[result.category] : null;

  return (
    <div className="w-full space-y-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runCheck(message);
        }}
        className="rounded-[8px] border border-slate-300/80 bg-white/95 p-6 sm:p-8 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-[#001d47]/85 space-y-5"
      >
        <label
          htmlFor="triage-message"
          className="block font-display text-lg font-bold text-slate-900 dark:text-white"
        >
          Describe the message, call, or alert you received
        </label>
        <textarea
          id="triage-message"
          rows={4}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Example: Someone called saying they work for MTN and asked for my 6-digit code..."
          className="w-full rounded-[8px] border border-slate-300 bg-white px-4 py-3 text-[15px] text-slate-900 placeholder:text-slate-400 focus:border-[#004181] focus:outline-none dark:border-white/15 dark:bg-[#001433] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#b2cde3]"
        />

        <div className="flex flex-wrap gap-2">
          {SAMPLES.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => {
                setMessage(sample);
                void runCheck(sample);
              }}
              className="rounded-[8px] border border-slate-300/80 bg-slate-50 px-3 py-1.5 text-left text-[12px] font-medium text-slate-700 hover:border-[#004181]/40 hover:bg-white dark:border-white/15 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10 transition-colors"
            >
              {sample}
            </button>
          ))}
        </div>

        {CLIENT_SECRET_HINT.test(message) && (
          <p className="rounded-[8px] border border-amber-400/60 bg-amber-50 px-3.5 py-2 text-[13px] font-semibold text-amber-900 dark:border-amber-400/35 dark:bg-amber-400/10 dark:text-amber-200">
            Reminder: do not enter your real PIN, OTP code, password, or bank card number. We will redact it automatically if submitted.
          </p>
        )}

        {error && (
          <p className="rounded-[8px] border border-rose-400/50 bg-rose-50 px-3.5 py-2 text-[14px] text-rose-800 dark:border-rose-400/30 dark:bg-rose-500/10 dark:text-rose-200">
            {error}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading}
            className="rounded-[8px] bg-[#004181] px-6 py-2.5 text-[15px] font-bold text-white shadow-sm hover:bg-[#003466] disabled:opacity-60 dark:bg-[#b2cde3] dark:text-[#001433] dark:hover:bg-white transition-colors"
          >
            {loading ? "Checking..." : "Check incident"}
          </button>
        </div>
      </form>

      {result && meta && (
        <div className="motion-safe:animate-rise rounded-[8px] border border-slate-300/80 bg-white/95 p-6 sm:p-8 shadow-sm dark:border-white/10 dark:bg-[#001d47]/85 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className={`rounded-[8px] border px-3 py-1 text-[13px] font-bold ${meta.tone}`}>
              {meta.label}
            </span>
            <span className="font-mono text-[13px] font-semibold text-slate-600 dark:text-slate-300">
              Confidence: {Math.round(result.confidence * 100)}% · {result.language.toUpperCase()}
            </span>
          </div>

          {result.privacy_warning && (
            <div className="rounded-[8px] border border-rose-400/50 bg-rose-50 px-4 py-2.5 text-[14px] font-semibold text-rose-900 dark:border-rose-400/30 dark:bg-rose-500/10 dark:text-rose-200">
              {result.privacy_warning}
            </div>
          )}

          <p className="text-[16px] leading-relaxed text-slate-800 dark:text-slate-100">
            {streamedText || meta.advice}
          </p>

          {result.needs_clarification && (
            <div className="rounded-[8px] border border-amber-400/50 bg-amber-50 p-4 text-[14px] text-amber-950 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-100 space-y-3">
              <p className="font-semibold">
                {result.fallback_message ??
                  "I'm not sure yet — add a few more details so I don't guess wrong."}
              </p>
              {result.clarifying_questions.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {result.clarifying_questions.map((question) => (
                    <button
                      key={question}
                      type="button"
                      onClick={() => {
                        const refined = `${message.trim()} (${question})`;
                        setMessage(refined);
                        void runCheck(refined);
                      }}
                      className="rounded-[8px] border border-amber-500/40 bg-white/90 px-3 py-1.5 text-left text-[12px] font-semibold text-amber-950 hover:bg-amber-100 dark:border-amber-400/30 dark:bg-[#001433]/70 dark:text-amber-100 dark:hover:bg-amber-400/20 transition-colors"
                    >
                      + {question}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {result.matched_signals.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {result.matched_signals.map((sig) => (
                <span
                  key={sig}
                  className="rounded-[8px] bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300"
                >
                  {sig}
                </span>
              ))}
            </div>
          )}

          {flow && (
            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-white/10">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {flow.title}
                </h3>
                <p className="text-[14px] text-slate-600 dark:text-slate-300">{flow.summary}</p>
              </div>
              <div className="space-y-2.5">
                {flow.steps.map((step, idx) => {
                  const checked = doneSteps.includes(step.id);
                  return (
                    <button
                      key={step.id}
                      type="button"
                      onClick={() => toggleStep(step.id)}
                      className={`w-full rounded-[8px] border p-3.5 text-left transition-all ${
                        checked
                          ? "border-[#004181]/30 bg-[#004181]/5 dark:border-brand-lime/35 dark:bg-brand-lime/10"
                          : "border-slate-200 bg-slate-50/70 hover:border-[#004181]/40 dark:border-white/10 dark:bg-white/[0.03]"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <span className="font-mono text-[12px] font-bold text-[#004181] dark:text-[#b2cde3] mt-0.5">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <div className="space-y-1">
                          <p
                            className={`font-bold text-[15px] ${
                              checked
                                ? "line-through text-slate-500 dark:text-slate-400"
                                : "text-slate-900 dark:text-white"
                            }`}
                          >
                            {step.title}
                          </p>
                          <p className="text-[14px] text-slate-700 dark:text-slate-200">
                            {step.instruction}
                          </p>
                          <p className="text-[12px] font-medium text-amber-800 dark:text-amber-300">
                            ⚠ {step.warning}
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {kbMatches.length > 0 && (
            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-white/10">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Related Knowledge Base Guidance
              </h3>
              <div className="grid gap-3 sm:grid-cols-3">
                {kbMatches.map((match) => (
                  <Link
                    key={`${match.source_kind}-${match.source_slug}`}
                    href={match.href}
                    className="group rounded-[8px] border border-slate-200 bg-slate-50/80 p-3.5 hover:border-[#004181]/50 hover:bg-white dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.08] dark:hover:border-[#b2cde3]/40 transition-colors space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#004181] dark:text-[#b2cde3]">
                        {match.source_kind}
                      </span>
                      <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        {Math.round(match.score * 100)}%
                      </span>
                    </div>
                    <p className="font-bold text-[14px] text-slate-900 group-hover:text-[#004181] dark:text-white dark:group-hover:text-[#b2cde3]">
                      {match.title}
                    </p>
                    <p className="text-[12px] text-slate-600 dark:text-slate-300 line-clamp-2">
                      {match.snippet}
                    </p>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {contacts.length > 0 && (
            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-white/10">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Verified Emergency &amp; Support Contacts
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {contacts.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-[8px] border border-slate-200 bg-slate-50/80 p-3.5 dark:border-white/10 dark:bg-white/[0.03] space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[14px] text-slate-900 dark:text-white">
                        {c.name}
                      </span>
                      <a
                        href={c.tel_href}
                        className="rounded-[8px] bg-[#004181] px-2.5 py-0.5 font-mono text-[12px] font-bold text-white hover:bg-[#003466] dark:bg-[#b2cde3] dark:text-[#001433]"
                      >
                        {c.phone}
                      </a>
                    </div>
                    <p className="text-[12px] font-semibold text-[#004181] dark:text-[#b2cde3]">
                      {c.role}
                    </p>
                    <p className="text-[12px] text-slate-600 dark:text-slate-300">
                      {c.when_to_call}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-slate-200 dark:border-white/10">
            <Link
              href={meta.nextHref}
              className="inline-flex items-center font-bold text-[#004181] hover:underline dark:text-[#b2cde3]"
            >
              {meta.nextLabel}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
