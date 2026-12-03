export const LEARN_KINDS = ["lessons", "scams", "guides", "checklists"] as const;
export type LearnKind = (typeof LEARN_KINDS)[number];

export const AUDIENCES = ["general", "elderly", "youth", "parents", "institutions"] as const;
export type Audience = (typeof AUDIENCES)[number];

export type ContentSummary = {
  slug: string;
  topic: string;
  audiences: string[];
  language: string;
  fallback: boolean;
  title: string;
  summary: string;
};

export type ContentDetail = ContentSummary & {
  body: string;
  published_at: string | null;
};

export type ContentList = {
  items: ContentSummary[];
  count: number;
};

const API_BASE = process.env.API_ORIGIN ?? "http://127.0.0.1:8001";

export function isLearnKind(value: string): value is LearnKind {
  return (LEARN_KINDS as readonly string[]).includes(value);
}

export function isAudience(value: string): value is Audience {
  return (AUDIENCES as readonly string[]).includes(value);
}

export async function fetchLearnList(
  kind: LearnKind,
  opts: { lang: string; audience?: string | null; topic?: string | null },
): Promise<ContentList> {
  const params = new URLSearchParams({ lang: opts.lang });
  if (opts.audience && isAudience(opts.audience)) {
    params.set("audience", opts.audience);
  }
  if (opts.topic) {
    params.set("topic", opts.topic);
  }

  const res = await fetch(`${API_BASE}/api/v1/learn/${kind}?${params.toString()}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    return { items: [], count: 0 };
  }
  return (await res.json()) as ContentList;
}

export async function fetchLearnDetail(
  kind: LearnKind,
  slug: string,
  opts: { lang: string },
): Promise<ContentDetail | null> {
  const params = new URLSearchParams({ lang: opts.lang });
  const res = await fetch(
    `${API_BASE}/api/v1/learn/${kind}/${encodeURIComponent(slug)}?${params.toString()}`,
    { cache: "no-store" },
  );
  if (res.status === 404 || !res.ok) {
    return null;
  }
  return (await res.json()) as ContentDetail;
}
