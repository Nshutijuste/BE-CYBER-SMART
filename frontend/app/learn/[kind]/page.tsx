import { notFound } from "next/navigation";

import Footer from "@/components/Footer";
import Header from "@/components/Header";
import LearnCard from "@/components/LearnCard";
import LearnHero from "@/components/LearnHero";
import LearnHubNav from "@/components/LearnHubNav";
import LearnSmartSearch from "@/components/LearnSmartSearch";
import ScrollFocusCard from "@/components/ScrollFocusCard";
import { getDictionary } from "@/i18n/server";
import { fetchLearnList, isAudience, isLearnKind, LEARN_KINDS } from "@/lib/learn";

export default async function LearnKindPage({
  params,
  searchParams,
}: {
  params: Promise<{ kind: string }>;
  searchParams: Promise<{ audience?: string }>;
}) {
  const { kind } = await params;
  if (!isLearnKind(kind)) {
    notFound();
  }

  const { locale, t } = await getDictionary();
  const { audience } = await searchParams;
  const activeAudience = audience && isAudience(audience) ? audience : null;

  const [data, allResults] = await Promise.all([
    fetchLearnList(kind, { lang: locale, audience: activeAudience }),
    Promise.all(
      LEARN_KINDS.map(async (k) => ({
        kind: k,
        data: await fetchLearnList(k, { lang: locale, audience: null }),
      })),
    ),
  ]);
  const searchableItems = allResults.flatMap(({ kind: k, data: d }) =>
    d.items.map((item) => ({
      kind: k,
      slug: item.slug,
      topic: item.topic,
      title: item.title,
      summary: item.summary,
      audiences: item.audiences,
    })),
  );
  const anyFallback = data.items.some((item) => item.fallback);

  return (
    <>
      <Header />
      <main className="min-h-screen bcs-page-bg text-slate-900 dark:text-white pt-28 pb-24 px-4 sm:px-8 lg:px-12 transition-colors duration-300">
        <div className="mx-auto max-w-[88rem] space-y-12">
          <LearnHero
            title={t.learn.kinds[kind]}
            subtitle={t.learn.subtitle}
            eyebrow={t.learn.title}
          >
            <LearnHubNav
              activeKind={kind}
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

          {data.count === 0 ? (
            <div className="rounded-[8px] border border-slate-300/80 bg-white/80 p-8 text-center text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
              {t.learn.empty}
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {data.items.map((item) => (
                <ScrollFocusCard key={item.slug}>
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
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
