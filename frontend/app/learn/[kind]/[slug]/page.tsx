import Link from "next/link";
import { notFound } from "next/navigation";

import CommunityReviewWidget from "@/components/CommunityReviewWidget";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import InteractiveChecklist from "@/components/InteractiveChecklist";
import ReadingProgress from "@/components/ReadingProgress";
import SafeMarkdown from "@/components/SafeMarkdown";
import { getDictionary } from "@/i18n/server";
import { type Audience, fetchLearnDetail, isLearnKind } from "@/lib/learn";

export default async function LearnDetailPage({
  params,
}: {
  params: Promise<{ kind: string; slug: string }>;
}) {
  const { kind, slug } = await params;
  if (!isLearnKind(kind)) {
    notFound();
  }

  const { locale, t } = await getDictionary();
  const detail = await fetchLearnDetail(kind, slug, { lang: locale });
  if (!detail) {
    notFound();
  }

  const kindLabel = t.learn.kinds[kind];
  const backToKindLabel = t.learn.backToKind.replace("{kind}", kindLabel);
  const formattedDate = detail.published_at
    ? new Date(detail.published_at).toLocaleDateString(locale, {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : null;

  return (
    <>
      <ReadingProgress />
      <Header />
      <main className="min-h-screen bcs-page-bg text-slate-900 dark:text-white pt-28 pb-24 px-4 sm:px-8 lg:px-12 transition-colors duration-300">
        <article className="mx-auto max-w-6xl space-y-7">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-2.5 text-[13px] font-bold"
          >
            <Link
              href={`/learn/${kind}`}
              className="group bcs-btn-secondary inline-flex items-center gap-2 px-3.5 py-2 text-[13px]"
            >
              <span
                aria-hidden="true"
                className="transition-transform duration-200 group-hover:-translate-x-0.5"
              >
                ←
              </span>
              <span>{backToKindLabel}</span>
            </Link>
            <Link
              href="/learn"
              className="inline-flex items-center rounded-[8px] border border-slate-200/90 bg-white/75 px-3.5 py-2 text-[13px] font-semibold text-slate-600 transition-colors hover:border-[#0066ff]/30 hover:bg-white hover:text-[#004181] dark:border-sky-400/18 dark:bg-[#081736]/70 dark:text-slate-300 dark:hover:border-sky-400/35 dark:hover:text-white"
            >
              {t.learn.backToAll}
            </Link>
          </nav>

          <div className="bcs-card motion-safe:animate-rise p-6 sm:p-10 lg:p-12 space-y-7">
            <header className="space-y-4 border-b border-slate-200 pb-6 dark:border-white/10">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-[8px] bg-[#1e344f]/10 px-2.5 py-0.5 text-[12px] font-bold uppercase tracking-wider text-[#1e344f] dark:bg-[#b2cde3]/15 dark:text-[#b2cde3]">
                  {detail.topic}
                </span>
                {detail.audiences.map((aud) => (
                  <span
                    key={aud}
                    className="rounded-[8px] bg-slate-100 px-2.5 py-0.5 text-[12px] font-medium text-slate-600 dark:bg-white/5 dark:text-slate-300"
                  >
                    {t.learn.audiences[aud as Audience] ?? aud}
                  </span>
                ))}
                {formattedDate && (
                  <span className="ml-auto text-[12px] text-slate-500 dark:text-slate-400">
                    {t.learn.publishedOn.replace("{date}", formattedDate)}
                  </span>
                )}
              </div>

              <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold leading-tight text-slate-900 dark:text-white">
                {detail.title}
              </h1>
              <p className="text-[17px] leading-relaxed text-slate-600 dark:text-slate-300">
                {detail.summary}
              </p>

              {detail.fallback && (
                <div className="rounded-[8px] border border-amber-400/50 bg-amber-50 px-4 py-3 text-[14px] font-medium text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
                  {t.learn.fallbackNote}
                </div>
              )}
            </header>

            {kind === "checklists" ? (
              <InteractiveChecklist slug={detail.slug} content={detail.body} />
            ) : (
              <SafeMarkdown content={detail.body} />
            )}
          </div>

          <CommunityReviewWidget slug={detail.slug} kind={kind} language={detail.language} />
        </article>
      </main>
      <Footer />
    </>
  );
}
