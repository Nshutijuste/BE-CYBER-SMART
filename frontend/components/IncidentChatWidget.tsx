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
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {open && (
        <section
          aria-label="Incident helper chat"
          className="motion-safe:animate-rise flex h-[500px] max-h-[78vh] w-[calc(100vw-2.5rem)] max-w-[390px] flex-col overflow-hidden rounded-[3px] border border-slate-300 bg-white shadow-2xl dark:border-white/15 dark:bg-[#00193d]"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-200 bg-[#004181] px-4 py-3 text-white dark:border-white/10 dark:bg-[#00122e]">
            <div>
              <p className="font-display text-[14px] font-bold">Safety Helper</p>
              <p className="text-[11px] text-white/80">EN · RW · FR incident guidance</p>
            </div>
            <div className="flex items-center gap-3">
              <Link
                href="/triage"
                onClick={() => setOpen(false)}
                className="text-[11px] font-semibold text-white/90 hover:underline"
              >
                Full view →
              </Link>
              <button
                type="button"
                aria-label="Close chat"
                onClick={() => setOpen(false)}
                className="rounded-[3px] px-1.5 py-0.5 text-[14px] font-bold text-white/80 hover:bg-white/10 hover:text-white"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/70 dark:bg-[#001433]/60">
            {messages.length === 0 && (
              <div className="space-y-3">
                <p className="rounded-[3px] border border-slate-200 bg-white p-3 text-[13px] leading-relaxed text-slate-700 dark:border-white/10 dark:bg-[#001d47] dark:text-slate-200">
                  Paste a suspicious SMS, link, or call summary. Never share real PINs, codes, or passwords.
                </p>
                <div className="space-y-1.5">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="block w-full rounded-[3px] border border-slate-300/80 bg-white px-3 py-2 text-left text-[12px] font-medium text-slate-700 hover:border-[#004181]/50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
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
                <div
                  className={`max-w-[88%] rounded-[3px] px-3.5 py-2.5 text-[13px] leading-relaxed space-y-2 ${
                    msg.role === "user"
                      ? "bg-[#004181] text-white dark:bg-[#b2cde3] dark:text-[#001433]"
                      : "border border-slate-200 bg-white text-slate-800 dark:border-white/10 dark:bg-[#001d47] dark:text-slate-100"
                  }`}
                >
                  {msg.privacyWarning && (
                    <p className="rounded-[3px] bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-800 dark:bg-rose-500/15 dark:text-rose-200">
                      {msg.privacyWarning}
                    </p>
                  )}

                  {msg.content ? (
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  ) : (
                    <div className="flex items-center gap-1.5 py-1 text-slate-500 dark:text-slate-300">
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-current [animation-delay:-0.2s]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-current [animation-delay:-0.1s]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-current" />
                      <span className="ml-1 text-[11px]">Checking safety guides...</span>
                    </div>
                  )}

                  {msg.clarifyingQuestions && msg.clarifyingQuestions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {msg.clarifyingQuestions.slice(0, 2).map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => void sendMessage(q)}
                          className="rounded-[3px] border border-amber-400/50 bg-amber-50 px-2 py-1 text-left text-[11px] font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200"
                        >
                          + {q}
                        </button>
                      ))}
                    </div>
                  )}

                  {msg.kbLinks && msg.kbLinks.length > 0 && (
                    <div className="space-y-1 border-t border-slate-200/80 pt-1.5 dark:border-white/10">
                      {msg.kbLinks.map((k) => (
                        <Link
                          key={`${k.source_kind}-${k.source_slug}`}
                          href={k.href}
                          onClick={() => setOpen(false)}
                          className="block text-[11px] font-bold text-[#004181] hover:underline dark:text-[#b2cde3]"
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
                          className="rounded-[3px] bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-[#004181] hover:bg-slate-200 dark:bg-white/10 dark:text-[#b2cde3]"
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
              <div className="rounded-[3px] border border-rose-400/50 bg-rose-50 p-3 text-[12px] text-rose-900 dark:border-rose-400/30 dark:bg-rose-500/15 dark:text-rose-200 flex items-center justify-between gap-2">
                <span>{error}</span>
                {lastFailedPrompt && (
                  <button
                    type="button"
                    onClick={() => void sendMessage(lastFailedPrompt)}
                    className="shrink-0 rounded-[3px] bg-rose-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-800"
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
            className="border-t border-slate-200 bg-white p-3 dark:border-white/10 dark:bg-[#00193d] space-y-2"
          >
            {SECRET_HINT.test(input) && (
              <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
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
                className="flex-1 rounded-[3px] border border-slate-300 bg-white px-3 py-2 text-[13px] text-slate-900 placeholder:text-slate-400 focus:border-[#004181] focus:outline-none dark:border-white/15 dark:bg-[#001433] dark:text-white dark:focus:border-[#b2cde3]"
              />
              {loading ? (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="rounded-[3px] bg-rose-600 px-3 py-2 text-[12px] font-bold text-white hover:bg-rose-700"
                >
                  Stop
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={input.trim().length < 3}
                  className="rounded-[3px] bg-[#004181] px-3.5 py-2 text-[12px] font-bold text-white hover:bg-[#003466] disabled:opacity-50 dark:bg-[#b2cde3] dark:text-[#001433]"
                >
                  Send
                </button>
              )}
            </div>
          </form>
        </section>
      )}

      {/* Floating launcher */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? "Close safety helper" : "Open safety helper"}
        className="flex items-center gap-2 rounded-[3px] bg-[#004181] px-4 py-3 text-[14px] font-bold text-white shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#003466] dark:bg-[#b2cde3] dark:text-[#001433] dark:hover:bg-white"
      >
        <span className="h-2 w-2 rounded-full bg-brand-lime dark:bg-[#004181]" />
        <span>{open ? "Close Helper" : "Safety Helper"}</span>
      </button>
    </div>
  );
}
