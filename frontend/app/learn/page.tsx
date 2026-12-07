import Link from "next/link";

import Footer from "@/components/Footer";
import Header from "@/components/Header";
import LearnCard from "@/components/LearnCard";
import LearnHero from "@/components/LearnHero";
import LearnHubNav from "@/components/LearnHubNav";
import LearnSmartSearch from "@/components/LearnSmartSearch";
import ScrollFocusCard from "@/components/ScrollFocusCard";
import { getDictionary } from "@/i18n/server";
import { fetchLearnList, isAudience, LEARN_KINDS } from "@/lib/learn";

export default async function LearnHubPage({
  searchParams,
}: {
  searchParams: Promise<{ audience?: string }>;
}) {
  const { locale, t } = await getDictionary();
  const { audience } = await searchParams;
  const activeAudience = audience && isAudience(audience) ? audience : null;

  const results = await Promise.all(
    LEARN_KINDS.map(async (kind) => ({
      kind,
      data: await fetchLearnList(kind, { lang: locale, audience: activeAudience }),
    })),
  );

  const nonEmpty = results.filter((entry) => entry.data.count > 0);
  const searchableItems = results.flatMap(({ kind, data }) =>
    data.items.map((item) => ({
      kind,
      slug: item.slug,
      topic: item.topic,
      title: item.title,
      summary: item.summary,
      audiences: item.audiences,
    })),
  );
  const anyFallback = nonEmpty.some((entry) =>
    entry.data.items.some((item) => item.fallback),
  );

  return (
    <>
      <Header />
      <main className="min-h-screen bcs-page-bg text-slate-900 dark:text-white pt-28 pb-24 px-4 sm:px-8 lg:px-12 transition-colors duration-300">
        <div className="mx-auto max-w-[88rem] space-y-10">
          <LearnHero title={t.learn.title} subtitle={t.learn.subtitle}>
            <LearnHubNav
              activeKind="all"
              activeAudience={activeAudience}
              labels={{
                allKinds: t.learn.allKinds,
                allAudiences: t.learn.allAudiences,
                kinds: t.learn.kinds,
                audiences: t.learn.audiences,
              }}
            />
          </LearnHero>

          <LearnSmartSearch items={searchableItems} kindLabels={t.learn.kinds} />

          {anyFallback && (
            <div className="rounded-[8px] border border-amber-400/50 bg-amber-50 px-4 py-3 text-[14px] font-medium text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
              {t.learn.fallbackNote}
            </div>
          )}

          {nonEmpty.length === 0 ? (
            <div className="rounded-[8px] border border-slate-300/80 bg-white/80 p-8 text-center text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
              {t.learn.empty}
            </div>
          ) : (
            <div className="space-y-12">
              {nonEmpty.map(({ kind, data }, secIdx) => (
                <section
                  key={kind}
                  id={`section-${kind}`}
                  className="scroll-mt-28 space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/90 pb-3.5 dark:border-sky-400/15">
                    <h2 className="flex items-center gap-3 font-display text-2xl sm:text-[1.75rem] font-extrabold tracking-tight text-slate-950 dark:text-white">
                      <span className="bcs-pill-badge px-2.5 py-0.5 text-[11px] tabular-nums">
                        {String(secIdx + 1).padStart(2, "0")}
                      </span>
                      <span>{t.learn.kinds[kind]}</span>
                    </h2>
                    <Link
                      href={`/learn/${kind}${activeAudience ? `?audience=${activeAudience}` : ""}`}
                      className="group inline-flex items-center gap-2 rounded-[8px] border border-[#0066ff]/20 bg-white/85 px-4 py-1.5 text-[13px] font-bold text-[#004181] shadow-2xs transition-all duration-200 hover:border-[#0066ff]/40 hover:bg-[#0066ff] hover:text-white dark:border-sky-400/25 dark:bg-[#081736]/80 dark:text-sky-200 dark:hover:bg-sky-400 dark:hover:text-[#030b1c]"
                    >
                      <span>
                        {t.learn.readMore} ({data.count})
                      </span>
                      <span className="transition-transform duration-200 group-hover:translate-x-1">
                        →
                      </span>
                    </Link>
                  </div>
                  <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    {data.items.slice(0, 3).map((item) => (
                      <ScrollFocusCard key={`${kind}-${item.slug}`}>
                        <LearnCard
                          kind={kind}
                          item={item}
                          audienceLabels={t.learn.audiences}
                          fallbackBadge={t.learn.fallbackBadge}
                          readMoreLabel={t.learn.readMore}
                        />
                      </ScrollFocusCard>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
