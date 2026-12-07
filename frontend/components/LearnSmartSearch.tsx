"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { LearnKind } from "@/lib/learn";

export type SearchableLearnItem = {
  kind: LearnKind;
  slug: string;
  topic: string;
  title: string;
  summary: string;
  audiences: string[];
};

const INTENT_SYNONYMS: Record<string, string[]> = {
  momo: ["mobile", "money", "pin", "182", "mtn", "airtel", "reversal", "transfer", "agent", "wallet"],
  pin: ["momo", "mobile", "money", "password", "secret", "ussd", "bank"],
  money: ["momo", "scam", "transfer", "reversal", "bank", "fraud", "cash", "rwf"],
  whatsapp: ["otp", "code", "hijack", "6-digit", "friend", "account", "chat", "verification"],
  otp: ["code", "whatsapp", "sms", "verification", "2fa", "mfa", "hijack", "two-step"],
  code: ["otp", "sms", "whatsapp", "ussd", "182", "verification", "2fa"],
  link: ["phishing", "url", "website", "domain", "fake", "click", "irembo", "lookalike"],
  phishing: ["link", "fake", "sms", "email", "domain", "impersonation", "scam"],
  fake: ["scam", "phishing", "impersonation", "lookalike", "spoof", "fraud"],
  password: ["passphrase", "breach", "leak", "account", "login", "2fa", "strong"],
  family: ["safe", "word", "parent", "parents", "child", "kid", "elderly", "grandparent", "call"],
  call: ["voice", "phone", "caller", "safe", "word", "reversal", "impersonation"],
  bank: ["institution", "impersonation", "brand", "sender", "phishing", "breach", "staff"],
  staff: ["institution", "breach", "playbook", "company", "admin", "email", "incident"],
  breach: ["leak", "password", "incident", "playbook", "compromise", "hacked", "stolen"],
  hack: ["hijack", "breach", "account", "stolen", "compromise", "recovery"],
  scam: ["fraud", "momo", "phishing", "fake", "lure", "impersonation"],
};

const QUICK_TOPICS = [
  "MoMo PIN",
  "Fake links",
  "WhatsApp code",
  "Family safe word",
  "Staff breach",
  "Passwords",
];

function bigrams(str: string): Set<string> {
  const s = str.toLowerCase().trim();
  const out = new Set<string>();
  for (let i = 0; i < s.length - 1; i++) {
    out.add(s.slice(i, i + 2));
  }
  return out;
}

function diceSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const ba = bigrams(a);
  const bb = bigrams(b);
  let overlap = 0;
  ba.forEach((g) => {
    if (bb.has(g)) overlap++;
  });
  return (2 * overlap) / (ba.size + bb.size);
}

function expandTokens(rawTokens: string[]): { direct: string[]; expanded: string[] } {
  const expanded = new Set<string>();
  for (const tok of rawTokens) {
    for (const [key, syns] of Object.entries(INTENT_SYNONYMS)) {
      if (tok === key || key.startsWith(tok) || (tok.length >= 3 && diceSimilarity(tok, key) >= 0.65)) {
        expanded.add(key);
        syns.forEach((s) => expanded.add(s));
      } else if (syns.some((s) => s === tok || (tok.length >= 3 && s.startsWith(tok)))) {
        expanded.add(key);
        syns.forEach((s) => expanded.add(s));
      }
    }
  }
  rawTokens.forEach((t) => expanded.delete(t));
  return { direct: rawTokens, expanded: Array.from(expanded) };
}

function scoreItem(item: SearchableLearnItem, query: string): { score: number; reason: string } {
  const q = query.toLowerCase().trim();
  if (!q) return { score: 0, reason: "" };

  const title = item.title.toLowerCase();
  const summary = item.summary.toLowerCase();
  const topic = item.topic.toLowerCase();
  const audiences = item.audiences.join(" ").toLowerCase();
  const haystack = `${title} ${summary} ${topic} ${audiences} ${item.kind}`;
  const hayWords = haystack.split(/[^a-z0-9]+/).filter((w) => w.length >= 2);

  let score = 0;
  let reason = "";

  if (title.includes(q)) {
    score += 120;
    reason = "Matches title";
  } else if (summary.includes(q)) {
    score += 75;
    reason = "Matches summary";
  }

  const rawTokens = q.split(/[^a-z0-9]+/).filter((w) => w.length >= 2);
  const { direct, expanded } = expandTokens(rawTokens);

  for (const tok of direct) {
    if (title.includes(tok)) {
      score += 40;
      if (!reason) reason = `Title mentions "${tok}"`;
    } else if (topic.includes(tok) || audiences.includes(tok)) {
      score += 28;
      if (!reason) reason = `Topic / audience match`;
    } else if (summary.includes(tok)) {
      score += 22;
      if (!reason) reason = `Mentions "${tok}"`;
    } else {
      // Typo-tolerant fuzzy match against individual words
      let bestSim = 0;
      for (const word of hayWords) {
        const sim = diceSimilarity(tok, word);
        if (sim > bestSim) bestSim = sim;
      }
      if (bestSim >= 0.55) {
        score += Math.round(bestSim * 30);
        if (!reason) reason = "Close spelling match";
      }
    }
  }

  for (const syn of expanded) {
    if (title.includes(syn)) {
      score += 18;
      if (!reason) reason = `Suggested for "${q}"`;
    } else if (summary.includes(syn) || topic.includes(syn)) {
      score += 10;
      if (!reason) reason = `Related topic`;
    }
  }

  return { score, reason };
}

export default function LearnSmartSearch({
  items,
  kindLabels,
}: {
  items: SearchableLearnItem[];
  kindLabels: Record<LearnKind, string>;
}) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const { suggestions, isFallback } = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      return { suggestions: [], isFallback: false };
    }
    const ranked = items
      .map((item) => ({ item, ...scoreItem(item, trimmed) }))
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);

    if (ranked.length > 0) {
      return { suggestions: ranked, isFallback: false };
    }
    // Always offer helpful fallback suggestions if query is very vague
    return {
      suggestions: items.slice(0, 4).map((item) => ({
        item,
        score: 1,
        reason: "Popular starter topic",
      })),
      isFallback: true,
    };
  }, [items, query]);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open || suggestions.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((idx) => (idx + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((idx) => (idx - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = suggestions[activeIndex]?.item;
      if (target) {
        setOpen(false);
        router.push(`/learn/${target.kind}/${target.slug}`);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div ref={containerRef} className="relative mx-auto w-full max-w-3xl">
      <div className="rounded-[8px] border border-slate-300/90 bg-white p-3 sm:p-4 shadow-[0_14px_34px_-12px_rgba(0,41,102,0.22),0_4px_12px_-4px_rgba(15,23,42,0.12)] dark:border-sky-400/25 dark:bg-[#051a3f] dark:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.85),0_0_0_1px_rgba(56,189,248,0.14)] space-y-3">
        <div className="relative flex items-center">
          <svg
            viewBox="0 0 24 24"
            className="pointer-events-none absolute left-4 size-5 text-slate-400 dark:text-sky-300/70"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="search"
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
              setOpen(true);
            }}
            onKeyDown={onKeyDown}
            placeholder="Search or describe what you need (e.g. 'momo pin', 'fake link', 'whatsapp code', 'family')..."
            aria-label="Search Learn Hub"
            className="w-full rounded-[8px] border border-slate-300 bg-slate-50 pl-12 pr-10 py-3 text-[15px] text-slate-900 placeholder:text-slate-400 focus:border-[#004181] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#004181] dark:border-white/15 dark:bg-[#001433] dark:text-white dark:placeholder:text-slate-400 dark:focus:border-brand-lime dark:focus:ring-brand-lime"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setActiveIndex(0);
              }}
              aria-label="Clear search"
              className="cursor-pointer absolute right-3 rounded-[6px] px-2 py-1 text-[13px] font-bold text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
            >
              ✕
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Try:
          </span>
          {QUICK_TOPICS.map((topic) => (
            <button
              key={topic}
              type="button"
              onClick={() => {
                setQuery(topic);
                setActiveIndex(0);
                setOpen(true);
              }}
              className="cursor-pointer rounded-[8px] border border-slate-300/90 bg-slate-50 px-3 py-1 text-[13px] font-semibold text-slate-700 hover:border-[#0066ff]/50 hover:bg-[#0066ff]/10 hover:text-[#004181] dark:border-sky-400/25 dark:bg-[#0a2a5e] dark:text-sky-100 dark:hover:border-sky-300/50 dark:hover:bg-[#113d82] dark:hover:text-white transition-colors"
            >
              {topic}
            </button>
          ))}
        </div>
      </div>

      {open && query.trim().length > 0 && (
        <div
          role="listbox"
          aria-label="Suggested Learn Hub articles"
          className="absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-[8px] border border-slate-300 bg-white shadow-[0_22px_48px_-14px_rgba(0,41,102,0.32)] dark:border-sky-400/30 dark:bg-[#051a3f] dark:shadow-[0_24px_54px_-14px_rgba(0,0,0,0.92)]"
        >
          <div className="border-b border-slate-200 bg-slate-50/90 px-4 py-2 text-[12px] font-bold uppercase tracking-wider text-slate-600 dark:border-sky-400/15 dark:bg-[#030B1C]/70 dark:text-sky-200">
            {isFallback
              ? `No exact match for "${query.trim()}" — suggested starting guides:`
              : `Suggested for "${query.trim()}" (${suggestions.length})`}
          </div>
          <ul className="divide-y divide-slate-200/80 dark:divide-sky-400/12 max-h-96 overflow-y-auto">
            {suggestions.map(({ item, reason }, idx) => {
              const highlighted = idx === activeIndex;
              return (
                <li key={`${item.kind}-${item.slug}`}>
                  <Link
                    href={`/learn/${item.kind}/${item.slug}`}
                    onClick={() => setOpen(false)}
                    onMouseEnter={() => setActiveIndex(idx)}
                    className={`block px-4 py-3.5 transition-colors ${
                      highlighted
                        ? "bg-[#0066ff]/10 dark:bg-[#0f3470]"
                        : "hover:bg-slate-50 dark:hover:bg-[#0a2a5e]"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[15px] font-extrabold text-slate-950 dark:text-white">
                        {item.title}
                      </span>
                      <div className="flex items-center gap-2">
                        {reason && (
                          <span className="text-[11.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                            {reason}
                          </span>
                        )}
                        <span className="rounded-[6px] border border-[#0066ff]/30 bg-[#0066ff]/10 px-2 py-0.5 text-[11px] font-bold text-[#004181] dark:border-sky-400/35 dark:bg-sky-400/15 dark:text-sky-200">
                          {kindLabels[item.kind]}
                        </span>
                      </div>
                    </div>
                    <p className="mt-1 line-clamp-1 text-[13.5px] text-slate-600 dark:text-slate-300">
                      {item.summary}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
