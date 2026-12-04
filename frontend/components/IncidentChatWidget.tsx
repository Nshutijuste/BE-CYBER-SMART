"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

interface KbLink {
  source_kind: string;
  source_slug: string;
  title: string;
  href: string;
}

interface ContactPill {
  id: string;
  name: string;
  phone: string;
  tel_href: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  category?: string;
  privacyWarning?: string | null;
  clarifyingQuestions?: string[];
  kbLinks?: KbLink[];
  contacts?: ContactPill[];
}

const CHAT_TOPICS = [
  {
    icon: "💸",
    label: "Mobile Money / MoMo Scam",
    prompt: "Someone sent me MoMo by mistake and wants a refund",
  },
  {
    icon: "📱",
    label: "WhatsApp / SIM Hijack",
    prompt: "WhatsApp yanjye yasohotsemo nyuma yo gutanga kode",
  },
  {
    icon: "🔗",
    label: "Suspicious Link or Phishing",
    prompt: "I got a suspicious bank link asking for my card",
  },
  {
    icon: "🛡️",
    label: "General Safety Question",
    prompt: "How do I turn on two-step verification on WhatsApp?",
  },
];

const KB_SHORTCUTS = [
  { label: "Safety Lessons", href: "/learn/lessons" },
  { label: "Scam Library", href: "/learn/scams" },
  { label: "Daily Checklists", href: "/learn/checklists" },
];

const SECRET_HINT =
  /(?:\b(?:\d[ -]*?){13,19}\b|\b(?:pin|otp|password|passcode)\s*(?:is|ni|est|:|=)?\s*\S{4,})/i;

export default function IncidentChatWidget() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"home" | "chat">("home");
  const [wide, setWide] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const nextIdRef = useRef(1);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading, open, view]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  if (pathname === "/triage") {
    return null;
  }

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (trimmed.length < 3 || loading) return;

    setView("chat");
    const seq = nextIdRef.current++;
    const userMsg: ChatMessage = {
      id: `u-${seq}`,
      role: "user",
      content: trimmed,
    };
    const assistantId = `a-${seq}`;
    const historyPayload = messages.slice(-6).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setMessages((prev) => [...prev, userMsg, { id: assistantId, role: "assistant", content: "" }]);
    setInput("");
    setError(null);
    setLastFailedPrompt(null);
    setLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/v1/triage/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed, history: historyPayload }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        throw new Error(`Could not reach safety assistant (HTTP ${res.status}).`);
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
            if (line.startsWith("event: ")) eventName = line.slice(7).trim();
            else if (line.startsWith("data: ")) dataRaw = line.slice(6).trim();
          }

          const payload = JSON.parse(dataRaw);
          if (eventName === "meta") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      category: payload.category,
                      privacyWarning: payload.privacy_warning ?? null,
                      clarifyingQuestions: Array.isArray(payload.clarifying_questions)
                        ? payload.clarifying_questions
                        : [],
                      kbLinks: Array.isArray(payload.kb_matches)
                        ? payload.kb_matches.slice(0, 2)
                        : [],
                      contacts: Array.isArray(payload.emergency_contacts)
                        ? payload.emergency_contacts.slice(0, 2)
                        : [],
                    }
                  : m,
              ),
            );
          } else if (eventName === "token" && typeof payload.text === "string") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, content: m.content + payload.text } : m,
              ),
            );
          }
        }
      }
    } catch (err) {
      const aborted = err instanceof DOMException && err.name === "AbortError";
      setError(
        aborted
          ? "Response stopped. You can retry or ask another question."
          : err instanceof Error
            ? err.message
            : "Connection error. Please try again.",
      );
      setLastFailedPrompt(trimmed);
      setMessages((prev) => prev.filter((m) => !(m.id === assistantId && !m.content)));
    } finally {
      abortRef.current = null;
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-12 right-5 sm:right-7 z-50 flex flex-col items-end gap-3">
      {open && (
        <section
          aria-label="Incident helper chat"
          className={`motion-safe:animate-rise flex flex-col overflow-hidden rounded-2xl border border-slate-300/90 bg-white shadow-[0_24px_64px_-12px_rgba(0,20,51,0.5)] transition-[width,height] duration-300 ease-out dark:border-white/15 dark:bg-[#001638] ${
            wide
              ? "h-[630px] max-h-[82vh] w-[calc(100vw-2.5rem)] sm:w-[680px]"
              : "h-[560px] max-h-[80vh] w-[calc(100vw-2.5rem)] sm:w-[400px]"
          }`}
        >
          {view === "home" ? (
            /* ---------- HOME VIEW ---------- */
            <div className="flex flex-1 flex-col overflow-y-auto bg-[#0b2559] text-white">
              <div className="px-5 pt-5 pb-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-[#4db814]">
                    <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden="true">
                      <path d="M12 2 4 5.5v6.2c0 5 3.4 9.6 8 10.8 4.6-1.2 8-5.8 8-10.8V5.5L12 2zm-1 13.4-3.2-3.2 1.4-1.4 1.8 1.8 4.1-4.1 1.4 1.4-5.5 5.5z" />
                    </svg>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={wide ? "Compact chat view" : "Widen chat view"}
                      title={wide ? "Compact view" : "Wider view"}
                      onClick={() => setWide((w) => !w)}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-[14px] text-white hover:bg-white/25 transition-colors"
                    >
                      {wide ? "⤡" : "⤢"}
                    </button>
                    <button
                      type="button"
                      aria-label="Close chat"
                      onClick={() => setOpen(false)}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-[14px] text-white hover:bg-white/25 transition-colors"
                    >
                      ✕
                    </button>
                  </div>
                </div>
                <div>
                  <h2 className="font-display text-2xl font-extrabold text-white">
                    Hello! Need any help?
                  </h2>
                  <p className="mt-1 text-[13px] text-sky-100">
                    Check a suspicious message, explore guides, or reach emergency support.
                  </p>
                </div>
              </div>

              <div className="flex-1 space-y-3 px-4 pb-5">
                {/* Chat with us card */}
                <div className="overflow-hidden rounded-xl bg-white text-slate-900 shadow-md">
                  <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                    <p className="font-display text-[14px] font-extrabold text-slate-900">
                      Chat with Safety Helper
                    </p>
                    <button
                      type="button"
                      onClick={() => setView("chat")}
                      className="text-[12px] font-bold text-[#0052cc] hover:underline"
                    >
                      Open chat →
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {CHAT_TOPICS.map((topic) => (
                      <button
                        key={topic.label}
                        type="button"
                        onClick={() => void sendMessage(topic.prompt)}
                        className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[13px] font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
                      >
                        <span className="text-base">{topic.icon}</span>
                        <span className="flex-1">{topic.label}</span>
                        <span className="text-slate-400">›</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Knowledge base card */}
                <div className="overflow-hidden rounded-xl bg-white text-slate-900 shadow-md">
                  <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5">
                    <p className="font-display text-[14px] font-extrabold text-slate-900">
                      Knowledge base
                    </p>
                    <Link
                      href="/learn"
                      onClick={() => setOpen(false)}
                      className="text-[12px] font-bold text-[#0052cc] hover:underline"
                    >
                      View all →
                    </Link>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {KB_SHORTCUTS.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setOpen(false)}
                        className="flex items-center justify-between px-4 py-2.5 text-[13px] font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
                      >
                        <span>{item.label}</span>
                        <span className="text-slate-400">↗</span>
                      </Link>
                    ))}
                  </div>
                </div>

                {/* Emergency contact quick card */}
                <Link
                  href="/triage"
                  onClick={() => setOpen(false)}
                  className="flex items-center justify-between rounded-xl bg-white px-4 py-3 text-[13px] font-extrabold text-[#0b2559] shadow-md hover:bg-sky-50 transition-colors"
                >
                  <span>Emergency Contacts (RIB 166 · RNP 112)</span>
                  <span>→</span>
                </Link>
              </div>
            </div>
          ) : (
            /* ---------- CONVERSATION VIEW ---------- */
            <>
              <div className="flex items-center justify-between bg-[#0b2559] px-4 py-3.5 text-white">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    aria-label="Back to helper home"
                    onClick={() => setView("home")}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-[15px] text-white hover:bg-white/25 transition-colors"
                  >
                    ←
                  </button>
                  <div>
                    <p className="font-display text-[15px] font-extrabold leading-tight text-white">
                      Safety Helper
                    </p>
                    <p className="text-[11px] font-medium text-sky-100">
                      EN · RW · FR · Typically replies instantly
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={wide ? "Compact chat view" : "Widen chat view"}
                    title={wide ? "Compact view" : "Wider view"}
                    onClick={() => setWide((w) => !w)}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-[14px] text-white hover:bg-white/25 transition-colors"
                  >
                    {wide ? "⤡" : "⤢"}
                  </button>
                  <button
                    type="button"
                    aria-label="Close chat"
                    onClick={() => setOpen(false)}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-[14px] text-white hover:bg-white/25 transition-colors"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Privacy notice */}
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-[11px] font-medium text-slate-600 dark:border-white/10 dark:bg-[#001d47] dark:text-slate-300">
                Never share real PINs, OTP codes, passwords, or card numbers.{" "}
                <Link
                  href="/triage"
                  onClick={() => setOpen(false)}
                  className="font-bold text-[#0052cc] hover:underline dark:text-sky-300"
                >
                  Open full view
                </Link>
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-white dark:bg-[#00122e]">
                {messages.length === 0 && (
                  <div className="flex items-start gap-2.5">
                    <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0b2559] text-[#4db814]">
                      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                        <path d="M12 2 4 5.5v6.2c0 5 3.4 9.6 8 10.8 4.6-1.2 8-5.8 8-10.8V5.5L12 2z" />
                      </svg>
                    </span>
                    <div className="space-y-2">
                      <p className="rounded-2xl rounded-tl-sm bg-slate-100 px-3.5 py-2.5 text-[14px] font-medium text-slate-900 dark:bg-[#002255] dark:text-white">
                        Hello! Paste a suspicious SMS, WhatsApp message, or link below and I will help you check it.
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {CHAT_TOPICS.slice(0, 3).map((t) => (
                          <button
                            key={t.label}
                            type="button"
                            onClick={() => void sendMessage(t.prompt)}
                            className="rounded-full border border-[#0052cc]/40 bg-white px-3 py-1 text-[12px] font-semibold text-[#004181] hover:bg-sky-50 dark:border-sky-300/30 dark:bg-[#001d47] dark:text-sky-100 dark:hover:bg-[#002966]"
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
                  >
                    <span className="mb-1 text-[11px] font-bold text-slate-500 dark:text-slate-300">
                      {msg.role === "user" ? "You" : "Be Cyber Smart"}
                    </span>
                    <div
                      className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-[14px] leading-relaxed space-y-2.5 ${
                        msg.role === "user"
                          ? "rounded-br-sm bg-[#0b2559] text-white font-medium dark:bg-[#0066ff]"
                          : "rounded-tl-sm bg-slate-100 text-slate-900 dark:bg-[#002255] dark:text-white"
                      }`}
                    >
                      {msg.privacyWarning && (
                        <p className="rounded-lg border border-rose-400/50 bg-rose-50 px-2.5 py-1.5 text-[12px] font-semibold text-rose-900 dark:bg-rose-500/20 dark:text-rose-100">
                          {msg.privacyWarning}
                        </p>
                      )}

                      {msg.content ? (
                        <p className="whitespace-pre-wrap">{msg.content}</p>
                      ) : (
                        <div className="flex items-center gap-1.5 py-1 text-slate-700 dark:text-sky-100">
                          <span className="h-2 w-2 animate-bounce rounded-full bg-current [animation-delay:-0.2s]" />
                          <span className="h-2 w-2 animate-bounce rounded-full bg-current [animation-delay:-0.1s]" />
                          <span className="h-2 w-2 animate-bounce rounded-full bg-current" />
                          <span className="ml-1.5 text-[13px] font-semibold">
                            Checking safety guides...
                          </span>
                        </div>
                      )}

                      {msg.clarifyingQuestions && msg.clarifyingQuestions.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {msg.clarifyingQuestions.slice(0, 2).map((q) => (
                            <button
                              key={q}
                              type="button"
                              onClick={() => void sendMessage(q)}
                              className="rounded-full border border-amber-500/60 bg-amber-50 px-3 py-1 text-left text-[12px] font-semibold text-amber-950 hover:bg-amber-100 dark:border-amber-400/40 dark:bg-amber-400/15 dark:text-amber-100"
                            >
                              + {q}
                            </button>
                          ))}
                        </div>
                      )}

                      {msg.kbLinks && msg.kbLinks.length > 0 && (
                        <div className="space-y-1 border-t border-slate-200 pt-2 dark:border-white/15">
                          {msg.kbLinks.map((k) => (
                            <Link
                              key={`${k.source_kind}-${k.source_slug}`}
                              href={k.href}
                              onClick={() => setOpen(false)}
                              className="block text-[12px] font-bold text-[#0052cc] hover:underline dark:text-sky-200"
                            >
                              ↗ {k.title}
                            </Link>
                          ))}
                        </div>
                      )}

                      {msg.contacts && msg.contacts.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {msg.contacts.map((c) => (
                            <a
                              key={c.id}
                              href={c.tel_href}
                              className="rounded-full bg-white px-2.5 py-1 font-mono text-[12px] font-bold text-[#0b2559] shadow-xs hover:bg-slate-50 dark:bg-white/15 dark:text-white"
                            >
                              {c.name.split(" ")[0]}: {c.phone}
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {error && (
                  <div className="rounded-xl border border-rose-500/60 bg-rose-50 p-3 text-[13px] font-medium text-rose-950 dark:border-rose-400/40 dark:bg-rose-500/20 dark:text-rose-100 flex items-center justify-between gap-2">
                    <span>{error}</span>
                    {lastFailedPrompt && (
                      <button
                        type="button"
                        onClick={() => void sendMessage(lastFailedPrompt)}
                        className="shrink-0 rounded-full bg-rose-700 px-3 py-1 text-[12px] font-bold text-white hover:bg-rose-800"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                )}

                <div ref={endRef} />
              </div>

              {/* Input */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage(input);
                }}
                className="border-t border-slate-200 bg-white p-3 dark:border-white/15 dark:bg-[#001638] space-y-2"
              >
                {SECRET_HINT.test(input) && (
                  <p className="text-[12px] font-semibold text-amber-800 dark:text-amber-300">
                    Do not enter real PINs, OTPs, passwords, or card numbers.
                  </p>
                )}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Ask or paste a suspicious message..."
                    aria-label="Message"
                    className="flex-1 rounded-full border border-slate-300 bg-slate-50 px-4 py-2 text-[14px] text-slate-900 placeholder:text-slate-500 focus:border-[#0052cc] focus:bg-white focus:outline-none dark:border-white/25 dark:bg-[#00112b] dark:text-white dark:placeholder:text-slate-300 dark:focus:border-[#4db814]"
                  />
                  {loading ? (
                    <button
                      type="button"
                      onClick={() => abortRef.current?.abort()}
                      className="rounded-full bg-rose-600 px-4 py-2 text-[13px] font-bold text-white hover:bg-rose-700"
                    >
                      Stop
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={input.trim().length < 3}
                      className="rounded-full bg-[#0b2559] px-4 py-2 text-[13px] font-bold text-white hover:bg-[#003d99] disabled:opacity-50 dark:bg-[#4db814] dark:text-[#001433] dark:hover:bg-[#5cd11c]"
                    >
                      Send
                    </button>
                  )}
                </div>
              </form>
            </>
          )}
        </section>
      )}

      {/* Circular chat-bubble launcher floating above the green line */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? "Close safety helper" : "Open safety helper"}
        title="Ask Safety Helper"
        className="group relative flex h-14 w-14 items-center justify-center rounded-full bg-[#0052cc] text-white shadow-[0_10px_28px_rgba(0,41,102,0.45)] ring-2 ring-[#4db814]/80 transition-all duration-200 hover:-translate-y-1 hover:scale-105 hover:bg-[#0066ff]"
      >
        {open ? (
          <span className="text-xl font-bold leading-none">✕</span>
        ) : (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-7 w-7"
            aria-hidden="true"
          >
            <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
            <circle cx="9.5" cy="11.5" r="0.8" fill="currentColor" />
            <circle cx="12.5" cy="11.5" r="0.8" fill="currentColor" />
            <circle cx="15.5" cy="11.5" r="0.8" fill="currentColor" />
          </svg>
        )}
        <span className="absolute -right-0.5 -top-0.5 h-3.5 w-3.5 rounded-full bg-[#4db814] ring-2 ring-white dark:ring-[#001433]" />
      </button>
    </div>
  );
}
