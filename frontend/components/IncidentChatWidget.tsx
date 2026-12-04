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

const QUICK_PROMPTS = [
  "Someone sent me MoMo by mistake and wants a refund",
  "WhatsApp yanjye yasohotsemo nyuma yo gutanga kode",
  "Got a suspicious bank link asking for my card",
];

const SECRET_HINT =
  /(?:\b(?:\d[ -]*?){13,19}\b|\b(?:pin|otp|password|passcode)\s*(?:is|ni|est|:|=)?\s*\S{4,})/i;

export default function IncidentChatWidget() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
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
  }, [messages, loading, open]);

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
          className="motion-safe:animate-rise flex h-[530px] max-h-[78vh] w-[calc(100vw-2.5rem)] max-w-[405px] flex-col overflow-hidden rounded-[3px] border-2 border-[#004181]/40 bg-white shadow-[0_24px_60px_-15px_rgba(0,20,51,0.55)] dark:border-[#4db814]/50 dark:bg-[#00193d]"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-white/15 bg-gradient-to-r from-[#003366] to-[#0052cc] px-4 py-3.5 text-white">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-[3px] bg-white/15 text-[#4db814]">
                <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden="true">
                  <path d="M12 2 4 5.5v6.2c0 5 3.4 9.6 8 10.8 4.6-1.2 8-5.8 8-10.8V5.5L12 2zm-1 13.4-3.2-3.2 1.4-1.4 1.8 1.8 4.1-4.1 1.4 1.4-5.5 5.5z" />
                </svg>
              </span>
              <div>
                <p className="font-display text-[15px] font-extrabold leading-tight text-white">
                  Safety Helper
                </p>
                <p className="text-[12px] font-medium text-sky-100">
                  EN · RW · FR · Instant guidance
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <Link
                href="/triage"
                onClick={() => setOpen(false)}
                className="rounded-[3px] bg-white/15 px-2.5 py-1 text-[12px] font-bold text-white hover:bg-white/25 transition-colors"
              >
                Full view →
              </Link>
              <button
                type="button"
                aria-label="Close chat"
                onClick={() => setOpen(false)}
                className="rounded-[3px] px-2 py-1 text-[15px] font-bold text-white hover:bg-white/20"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-slate-100 dark:bg-[#00112b]">
            {messages.length === 0 && (
              <div className="space-y-3">
                <div className="rounded-[3px] border border-slate-300 bg-white p-3.5 text-[14px] font-medium leading-relaxed text-slate-900 shadow-xs dark:border-white/15 dark:bg-[#002255] dark:text-white">
                  Paste a suspicious SMS, link, or call summary. Never share real PINs, codes, or passwords.
                </div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Try an example
                </p>
                <div className="space-y-2">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="block w-full rounded-[3px] border border-slate-300 bg-white px-3.5 py-2.5 text-left text-[13px] font-semibold text-slate-900 hover:border-[#0052cc] hover:bg-sky-50 dark:border-white/20 dark:bg-[#001d47] dark:text-white dark:hover:border-[#4db814] dark:hover:bg-[#002966] transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
              >
                <span className="mb-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  {msg.role === "user" ? "You" : "Be Cyber Smart"}
                </span>
                <div
                  className={`max-w-[90%] rounded-[3px] px-3.5 py-3 text-[14px] leading-relaxed space-y-2.5 shadow-xs ${
                    msg.role === "user"
                      ? "bg-[#004181] text-white font-medium dark:bg-[#0066ff] dark:text-white"
                      : "border border-slate-300 bg-white text-slate-900 dark:border-white/20 dark:bg-[#002255] dark:text-white"
                  }`}
                >
                  {msg.privacyWarning && (
                    <p className="rounded-[3px] border border-rose-400/50 bg-rose-50 px-2.5 py-1.5 text-[12px] font-semibold text-rose-900 dark:bg-rose-500/20 dark:text-rose-100">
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
                          className="rounded-[3px] border border-amber-500/60 bg-amber-50 px-2.5 py-1 text-left text-[12px] font-semibold text-amber-950 hover:bg-amber-100 dark:border-amber-400/40 dark:bg-amber-400/15 dark:text-amber-100"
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
                          className="block text-[12px] font-bold text-[#004181] hover:underline dark:text-sky-200"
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
                          className="rounded-[3px] bg-slate-200 px-2.5 py-1 font-mono text-[12px] font-bold text-[#003366] hover:bg-slate-300 dark:bg-white/15 dark:text-white dark:hover:bg-white/25"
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
              <div className="rounded-[3px] border border-rose-500/60 bg-rose-50 p-3 text-[13px] font-medium text-rose-950 dark:border-rose-400/40 dark:bg-rose-500/20 dark:text-rose-100 flex items-center justify-between gap-2">
                <span>{error}</span>
                {lastFailedPrompt && (
                  <button
                    type="button"
                    onClick={() => void sendMessage(lastFailedPrompt)}
                    className="shrink-0 rounded-[3px] bg-rose-700 px-3 py-1.5 text-[12px] font-bold text-white hover:bg-rose-800"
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
            className="border-t border-slate-300 bg-white p-3 dark:border-white/15 dark:bg-[#00193d] space-y-2"
          >
            {SECRET_HINT.test(input) && (
              <p className="text-[12px] font-semibold text-amber-800 dark:text-amber-300">
                Do not enter real PINs, OTPs, passwords, or card numbers.
              </p>
            )}
            <div className="flex gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask or paste a suspicious message..."
                aria-label="Message"
                className="flex-1 rounded-[3px] border border-slate-300 bg-white px-3 py-2 text-[14px] text-slate-900 placeholder:text-slate-500 focus:border-[#004181] focus:outline-none dark:border-white/25 dark:bg-[#00112b] dark:text-white dark:placeholder:text-slate-300 dark:focus:border-[#4db814]"
              />
              {loading ? (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="rounded-[3px] bg-rose-600 px-3.5 py-2 text-[13px] font-bold text-white hover:bg-rose-700"
                >
                  Stop
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={input.trim().length < 3}
                  className="rounded-[3px] bg-[#004181] px-4 py-2 text-[13px] font-bold text-white hover:bg-[#003466] disabled:opacity-50 dark:bg-[#4db814] dark:text-[#001433] dark:hover:bg-[#5cd11c]"
                >
                  Send
                </button>
              )}
            </div>
          </form>
        </section>
      )}

      {/* Creative floating chat-bubble launcher positioned cleanly above the bottom green line */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? "Close safety helper" : "Open safety helper"}
        className="group relative flex items-center gap-3 rounded-[3px] border-2 border-[#4db814] bg-[#002966] px-4 py-3 text-white shadow-[0_12px_32px_rgba(0,20,51,0.45)] transition-all duration-200 hover:-translate-y-1 hover:bg-[#003d99] dark:bg-[#001d47] dark:hover:bg-[#002966]"
      >
        <span className="relative flex h-8 w-8 items-center justify-center rounded-[3px] bg-[#4db814] text-[#001433]">
          <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden="true">
            <path d="M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm3 5v2h10V9H7zm0 4v2h6v-2H7z" />
          </svg>
          <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-white ring-2 ring-[#002966]" />
        </span>
        <span className="text-left">
          <span className="block font-display text-[14px] font-extrabold leading-tight text-white">
            {open ? "Close Helper" : "Ask Safety Helper"}
          </span>
          <span className="block text-[11px] font-semibold text-[#b2cde3]">
            Scam &amp; incident chat
          </span>
        </span>
      </button>
    </div>
  );
}
