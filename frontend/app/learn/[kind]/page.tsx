import { notFound } from "next/navigation";

import Footer from "@/components/Footer";
import Header from "@/components/Header";
import LearnCard from "@/components/LearnCard";
import LearnHubNav from "@/components/LearnHubNav";
import Reveal from "@/components/Reveal";
import { getDictionary } from "@/i18n/server";
import { fetchLearnList, isAudience, isLearnKind } from "@/lib/learn";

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

  const data = await fetchLearnList(kind, { lang: locale, audience: activeAudience });
  const anyFallback = data.items.some((item) => item.fallback);

  return (
    <>
      <Header />
      <main className="min-h-screen bg-[#d8e1eb] text-slate-900 dark:bg-[#001433] dark:text-white pt-28 pb-24 px-4 sm:px-8 transition-colors duration-300">
        <div className="mx-auto max-w-6xl space-y-10">
          <header className="space-y-4">
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {t.learn.kinds[kind]}
            </h1>
            <p className="max-w-2xl text-[17px] leading-relaxed text-slate-600 dark:text-slate-300">
              {t.learn.subtitle}
            </p>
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
          </header>

          {anyFallback && (
            <div className="rounded-[3px] border border-amber-400/50 bg-amber-50 px-4 py-3 text-[14px] font-medium text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
              {t.learn.fallbackNote}
            </div>
          )}

          {data.count === 0 ? (
            <div className="rounded-[3px] border border-slate-300/80 bg-white/80 p-8 text-center text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
              {t.learn.empty}
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {data.items.map((item, idx) => (
                <Reveal key={item.slug} delayMs={Math.min(idx * 45, 270)}>
                  <LearnCard
                    kind={kind}
                    item={item}
                    audienceLabels={t.learn.audiences}
                    fallbackBadge={t.learn.fallbackBadge}
                    readMoreLabel={t.learn.readMore}
                  />
                </Reveal>
              ))}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
