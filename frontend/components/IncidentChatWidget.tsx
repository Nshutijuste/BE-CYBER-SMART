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
  const [size, setSize] = useState<{ width: number; height: number }>({
    width: 460,
    height: 620,
  });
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
    const onOpenChat = () => {
      setOpen(true);
      setView("chat");
    };
    window.addEventListener("bcs:open-chat", onOpenChat);
    return () => {
      window.removeEventListener("bcs:open-chat", onOpenChat);
      abortRef.current?.abort();
    };
  }, []);

  if (pathname === "/triage") {
    return null;
  }

  const isWide = size.width >= 620;

  const toggleWide = () => {
    setSize((prev) =>
      prev.width >= 620 ? { width: 460, height: 620 } : { width: 720, height: 680 },
    );
  };

  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const startW = size.width;
    const startH = size.height;

    const onMove = (ev: PointerEvent) => {
      const nextW = Math.min(Math.max(360, startW + (startX - ev.clientX)), Math.min(860, window.innerWidth - 32));
      const nextH = Math.min(Math.max(460, startH + (startY - ev.clientY)), Math.floor(window.innerHeight * 0.86));
      setSize({ width: nextW, height: nextH });
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const startNewChat = () => {
    abortRef.current?.abort();
    setMessages([]);
    setError(null);
    setLastFailedPrompt(null);
    setInput("");
    setLoading(false);
    setView("chat");
  };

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
    <div className="fixed bottom-20 sm:bottom-12 right-4 sm:right-7 z-50 flex flex-col items-end gap-3 pb-[env(safe-area-inset-bottom)]">
      {open && (
        <section
          aria-label="Incident helper chat"
          style={
            {
              "--chat-w": `${size.width}px`,
              "--chat-h": `${size.height}px`,
            } as React.CSSProperties
          }
          className="motion-safe:animate-rise fixed inset-x-3 top-20 bottom-20 sm:static sm:inset-auto sm:w-[min(calc(100vw-3rem),var(--chat-w))] sm:h-[min(calc(100dvh-8.5rem),var(--chat-h))] flex flex-col overflow-hidden rounded-2xl border border-[#004181]/25 bg-white shadow-[0_24px_64px_-12px_rgba(0,20,51,0.45)] dark:border-white/15 dark:bg-[#001638]"
        >
          {/* Top-left angle drag-to-resize handle (desktop) */}
          <div
            onPointerDown={startResize}
            title="Drag corner to resize"
            aria-label="Resize chat window"
            className="group/resize hidden sm:flex absolute left-0 top-0 z-30 h-6 w-6 cursor-nwse-resize items-start justify-start p-1.5"
          >
            <span className="h-2.5 w-2.5 rounded-tl-sm border-l-2 border-t-2 border-white/50 group-hover/resize:border-[#4db814] transition-colors" />
          </div>

          {view === "home" ? (
            /* ---------- HOME VIEW ---------- */
            <div className="flex flex-1 flex-col overflow-y-auto bg-gradient-to-b from-[#004181] via-[#003366] to-[#002255] dark:from-[#001d47] dark:via-[#001433] dark:to-[#000e24] text-white">
              <div className="px-6 pt-6 pb-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-[#4db814]">
                    <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden="true">
                      <path d="M12 2 4 5.5v6.2c0 5 3.4 9.6 8 10.8 4.6-1.2 8-5.8 8-10.8V5.5L12 2zm-1 13.4-3.2-3.2 1.4-1.4 1.8 1.8 4.1-4.1 1.4 1.4-5.5 5.5z" />
                    </svg>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={isWide ? "Compact chat view" : "Widen chat view"}
                      title={isWide ? "Compact view" : "Wider view"}
                      onClick={toggleWide}
                      className="hidden sm:flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-[15px] text-white hover:bg-white/25 transition-colors"
                    >
                      {isWide ? "⤡" : "⤢"}
                    </button>
                    <button
                      type="button"
                      aria-label="Close chat"
                      onClick={() => setOpen(false)}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-[15px] text-white hover:bg-white/25 transition-colors"
                    >
                      ✕
                    </button>
                  </div>
                </div>
                <div>
                  <h2 className="font-display text-2xl font-extrabold text-white">
                    Hello! Need any help?
                  </h2>
                  <p className="mt-1 text-[14px] text-sky-100">
                    Check a suspicious message, explore guides, or reach emergency support.
                  </p>
                </div>
              </div>

              <div className="flex-1 space-y-3.5 px-5 pb-6">
                {/* Chat with us card */}
                <div className="overflow-hidden rounded-xl bg-white text-slate-900 shadow-md dark:border dark:border-white/15 dark:bg-[#001d47] dark:text-white">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-white/10">
                    <p className="font-display text-[15px] font-extrabold text-slate-900 dark:text-white">
                      Chat with Safety Helper
                    </p>
                    <button
                      type="button"
                      onClick={startNewChat}
                      className="shrink-0 whitespace-nowrap rounded-full bg-[#004181]/10 px-3 py-1 text-[12px] font-bold text-[#004181] hover:bg-[#004181]/20 dark:bg-[#4db814]/15 dark:text-[#4db814] dark:hover:bg-[#4db814]/25 transition-colors"
                    >
                      + New chat
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-white/10">
                    {CHAT_TOPICS.map((topic) => (
                      <button
                        key={topic.label}
                        type="button"
                        onClick={() => void sendMessage(topic.prompt)}
                        className="flex w-full items-center gap-3 px-4 py-3 text-left text-[14px] font-semibold text-slate-800 hover:bg-sky-50 dark:text-slate-100 dark:hover:bg-[#002966] transition-colors"
                      >
                        <span className="text-lg">{topic.icon}</span>
                        <span className="flex-1">{topic.label}</span>
                        <span className="text-slate-400 dark:text-slate-500">›</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Knowledge base card */}
                <div className="overflow-hidden rounded-xl bg-white text-slate-900 shadow-md dark:border dark:border-white/15 dark:bg-[#001d47] dark:text-white">
                  <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-white/10">
                    <p className="font-display text-[15px] font-extrabold text-slate-900 dark:text-white">
                      Knowledge base
                    </p>
                    <Link
                      href="/learn"
                      onClick={() => setOpen(false)}
                      className="text-[13px] font-bold text-[#004181] hover:underline dark:text-sky-300"
                    >
                      View all →
                    </Link>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-white/10">
                    {KB_SHORTCUTS.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setOpen(false)}
                        className="flex items-center justify-between px-4 py-3 text-[14px] font-semibold text-slate-800 hover:bg-sky-50 dark:text-slate-100 dark:hover:bg-[#002966] transition-colors"
                      >
                        <span>{item.label}</span>
                        <span className="text-slate-400 dark:text-slate-500">↗</span>
                      </Link>
                    ))}
                  </div>
                </div>

                {/* Emergency contact quick card */}
                <Link
                  href="/triage"
                  onClick={() => setOpen(false)}
                  className="flex items-center justify-between rounded-xl bg-white px-4 py-3.5 text-[14px] font-extrabold text-[#004181] shadow-md hover:bg-sky-50 dark:border dark:border-white/15 dark:bg-[#001d47] dark:text-sky-200 dark:hover:bg-[#002966] transition-colors"
                >
                  <span>Emergency Contacts (RIB 166 · RNP 112)</span>
                  <span>→</span>
                </Link>
              </div>
            </div>
          ) : (
            /* ---------- CONVERSATION VIEW ---------- */
            <>
              <div className="flex items-center justify-between bg-[#004181] px-5 py-3.5 text-white dark:bg-[#002966]">
                <div className="flex items-center gap-2.5 pl-2">
                  <button
                    type="button"
                    aria-label="Back to helper home"
                    onClick={() => setView("home")}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-[15px] text-white hover:bg-white/25 transition-colors"
                  >
                    ←
                  </button>
                  <div>
                    <p className="font-display text-[16px] font-extrabold leading-tight text-white">
                      Safety Helper
                    </p>
                    <p className="text-[12px] font-medium text-sky-100">
                      EN · RW · FR · Instant guidance
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={startNewChat}
                    title="Start a new chat"
                    className="shrink-0 whitespace-nowrap rounded-full bg-white/15 px-3 py-1 text-[12px] font-bold text-white hover:bg-white/25 transition-colors"
                  >
                    + New chat
                  </button>
                  <button
                    type="button"
                    aria-label={isWide ? "Compact chat view" : "Widen chat view"}
                    title={isWide ? "Compact view" : "Wider view"}
                    onClick={toggleWide}
                    className="hidden sm:flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-[15px] text-white hover:bg-white/25 transition-colors"
                  >
                    {isWide ? "⤡" : "⤢"}
                  </button>
                  <button
                    type="button"
                    aria-label="Close chat"
                    onClick={() => setOpen(false)}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-[15px] text-white hover:bg-white/25 transition-colors"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Privacy notice */}
              <div className="border-b border-slate-200 bg-[#eef3f8] px-4 py-2 text-[12px] font-medium text-slate-700 dark:border-white/10 dark:bg-[#001d47] dark:text-slate-200">
                Never share real PINs, OTP codes, passwords, or card numbers.{" "}
                <Link
                  href="/triage"
                  onClick={() => setOpen(false)}
                  className="font-bold text-[#004181] hover:underline dark:text-sky-300"
                >
                  Open full view
                </Link>
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#f7f9fc] dark:bg-[#00122e]">
                {messages.length === 0 && (
                  <div className="flex items-start gap-2.5">
                    <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#004181] text-[#4db814]">
                      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                        <path d="M12 2 4 5.5v6.2c0 5 3.4 9.6 8 10.8 4.6-1.2 8-5.8 8-10.8V5.5L12 2z" />
                      </svg>
                    </span>
                    <div className="space-y-2.5">
                      <p className="rounded-2xl rounded-tl-sm border border-slate-200 bg-white px-4 py-3 text-[15px] font-medium leading-relaxed text-slate-900 shadow-xs dark:border-white/10 dark:bg-[#002255] dark:text-white">
                        Hello! Paste a suspicious SMS, WhatsApp message, or link below and I will help you check it.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {CHAT_TOPICS.slice(0, 3).map((t) => (
                          <button
                            key={t.label}
                            type="button"
                            onClick={() => void sendMessage(t.prompt)}
                            className="rounded-full border border-[#004181]/35 bg-white px-3.5 py-1.5 text-[13px] font-semibold text-[#004181] hover:bg-sky-50 dark:border-sky-300/30 dark:bg-[#001d47] dark:text-sky-100 dark:hover:bg-[#002966]"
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
                    <span className="mb-1 text-[12px] font-bold text-slate-600 dark:text-slate-300">
                      {msg.role === "user" ? "You" : "Be Cyber Smart"}
                    </span>
                    <div
                      className={`max-w-[90%] rounded-2xl px-4 py-3 text-[15px] leading-relaxed space-y-2.5 shadow-xs ${
                        msg.role === "user"
                          ? "rounded-br-sm bg-[#004181] text-white font-medium dark:bg-[#0066ff]"
                          : "rounded-tl-sm border border-slate-200 bg-white text-slate-900 dark:border-white/15 dark:bg-[#002255] dark:text-white"
                      }`}
                    >
                      {msg.privacyWarning && (
                        <p className="rounded-lg border border-rose-400/50 bg-rose-50 px-3 py-2 text-[13px] font-semibold text-rose-900 dark:bg-rose-500/20 dark:text-rose-100">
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
                          <span className="ml-1.5 text-[14px] font-semibold">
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
                              className="rounded-full border border-amber-500/60 bg-amber-50 px-3 py-1 text-left text-[13px] font-semibold text-amber-950 hover:bg-amber-100 dark:border-amber-400/40 dark:bg-amber-400/15 dark:text-amber-100"
                            >
                              + {q}
                            </button>
                          ))}
                        </div>
                      )}

                      {msg.kbLinks && msg.kbLinks.length > 0 && (
                        <div className="space-y-1.5 border-t border-slate-200 pt-2 dark:border-white/15">
                          {msg.kbLinks.map((k) => (
                            <Link
                              key={`${k.source_kind}-${k.source_slug}`}
                              href={k.href}
                              onClick={() => setOpen(false)}
                              className="block text-[13px] font-bold text-[#004181] hover:underline dark:text-sky-200"
                            >
                              ↗ {k.title}
                            </Link>
                          ))}
                        </div>
                      )}

                      {msg.contacts && msg.contacts.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {msg.contacts.map((c) => (
                            <a
                              key={c.id}
                              href={c.tel_href}
                              className="rounded-full bg-[#eef3f8] px-3 py-1 font-mono text-[13px] font-bold text-[#004181] hover:bg-sky-100 dark:bg-white/15 dark:text-white"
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
                  <div className="rounded-xl border border-rose-500/60 bg-rose-50 p-3.5 text-[14px] font-medium text-rose-950 dark:border-rose-400/40 dark:bg-rose-500/20 dark:text-rose-100 flex items-center justify-between gap-2">
                    <span>{error}</span>
                    {lastFailedPrompt && (
                      <button
                        type="button"
                        onClick={() => void sendMessage(lastFailedPrompt)}
                        className="shrink-0 rounded-full bg-rose-700 px-3.5 py-1.5 text-[13px] font-bold text-white hover:bg-rose-800"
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
                className="border-t border-slate-200 bg-white p-3.5 dark:border-white/15 dark:bg-[#001638] space-y-2"
              >
                {SECRET_HINT.test(input) && (
                  <p className="text-[13px] font-semibold text-amber-800 dark:text-amber-300">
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
                    className="min-w-0 flex-1 rounded-full border border-slate-300 bg-[#f7f9fc] px-4 py-2.5 text-[15px] text-slate-900 placeholder:text-slate-500 focus:border-[#004181] focus:bg-white focus:outline-none dark:border-white/25 dark:bg-[#00112b] dark:text-white dark:placeholder:text-slate-300 dark:focus:border-[#4db814]"
                  />
                  {loading ? (
                    <button
                      type="button"
                      onClick={() => abortRef.current?.abort()}
                      className="rounded-full bg-rose-600 px-4 py-2.5 text-[14px] font-bold text-white hover:bg-rose-700"
                    >
                      Stop
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={input.trim().length < 3}
                      className="rounded-full bg-[#004181] px-5 py-2.5 text-[14px] font-bold text-white hover:bg-[#003466] disabled:opacity-50 dark:bg-[#4db814] dark:text-[#001433] dark:hover:bg-[#5cd11c]"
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

      {/* Circular chat-bubble launcher floating above browser bars; hidden on open mobile sheet */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? "Close safety helper" : "Open safety helper"}
        title="Ask Safety Helper"
        className={`group relative h-14 w-14 items-center justify-center rounded-full bg-[#004181] text-white shadow-[0_10px_28px_rgba(0,41,102,0.45)] ring-2 ring-[#4db814]/85 transition-all duration-200 hover:-translate-y-1 hover:scale-105 hover:bg-[#0052cc] ${
          open ? "hidden sm:flex" : "flex"
        }`}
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
