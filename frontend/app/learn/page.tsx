import Link from "next/link";

import Footer from "@/components/Footer";
import Header from "@/components/Header";
import LearnCard from "@/components/LearnCard";
import LearnHero from "@/components/LearnHero";
import LearnHubNav from "@/components/LearnHubNav";
import LearnJourneyRail from "@/components/LearnJourneyRail";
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
  const anyFallback = nonEmpty.some((entry) =>
    entry.data.items.some((item) => item.fallback),
  );

  return (
    <>
      <Header />
      <main className="min-h-screen bg-[#d8e1eb] text-slate-900 dark:bg-[#001433] dark:text-white pt-28 pb-24 px-4 sm:px-8 transition-colors duration-300">
        <div className="mx-auto max-w-7xl space-y-12">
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

          {anyFallback && (
            <div className="rounded-[3px] border border-amber-400/50 bg-amber-50 px-4 py-3 text-[14px] font-medium text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
              {t.learn.fallbackNote}
            </div>
          )}

          {nonEmpty.length === 0 ? (
            <div className="rounded-[3px] border border-slate-300/80 bg-white/80 p-8 text-center text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
              {t.learn.empty}
            </div>
          ) : (
            <div className="flex flex-col lg:flex-row lg:items-start gap-8">
              <LearnJourneyRail
                sections={nonEmpty.map(({ kind, data }) => ({
                  id: `section-${kind}`,
                  label: t.learn.kinds[kind],
                  count: data.count,
                }))}
              />
              <div className="flex-1 min-w-0 space-y-12">
                {nonEmpty.map(({ kind, data }, secIdx) => (
                  <section
                    key={kind}
                    id={`section-${kind}`}
                    className="scroll-mt-28 space-y-5"
                  >
                    <div className="flex items-baseline justify-between border-b border-slate-300/80 pb-2.5 dark:border-white/15">
                      <h2 className="flex items-center gap-3 font-display text-2xl font-bold text-slate-900 dark:text-white">
                        <span className="font-mono text-[13px] font-bold text-[#004181] dark:text-[#b2cde3]">
                          {String(secIdx + 1).padStart(2, "0")}
                        </span>
                        <span>{t.learn.kinds[kind]}</span>
                      </h2>
                      <Link
                        href={`/learn/${kind}${activeAudience ? `?audience=${activeAudience}` : ""}`}
                        className="text-[14px] font-bold text-[#004181] hover:underline dark:text-[#b2cde3]"
                      >
                        {t.learn.readMore} ({data.count}) →
                      </Link>
                    </div>
                    <div
                      className={`grid gap-5 sm:grid-cols-2 ${
                        nonEmpty.length > 1 ? "" : "lg:grid-cols-3"
                      }`}
                    >
                      {data.items.slice(0, 4).map((item) => (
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
                    {data.count > 4 && (
                      <div className="pt-2 flex justify-end">
                        <Link
                          href={`/learn/${kind}${activeAudience ? `?audience=${activeAudience}` : ""}`}
                          className="group inline-flex items-center gap-2 rounded-[3px] border border-[#004181]/25 bg-white/85 px-4 py-2 text-[14px] font-bold text-[#004181] shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#004181] hover:text-white dark:border-[#b2cde3]/25 dark:bg-white/5 dark:text-[#b2cde3] dark:hover:bg-[#b2cde3] dark:hover:text-[#001433]"
                        >
                          <span>
                            {t.learn.readMore} ({data.count})
                          </span>
                          <span className="transition-transform duration-200 group-hover:translate-x-1">
                            →
                          </span>
                        </Link>
                      </div>
                    )}
                  </section>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
