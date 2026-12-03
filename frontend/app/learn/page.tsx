import Link from "next/link";

import Footer from "@/components/Footer";
import Header from "@/components/Header";
import LearnCard from "@/components/LearnCard";
import LearnHubNav from "@/components/LearnHubNav";
import Reveal from "@/components/Reveal";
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
        <div className="mx-auto max-w-6xl space-y-10">
          <header className="space-y-4">
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-extrabold tracking-tight text-slate-900 dark:text-white">
              {t.learn.title}
            </h1>
            <p className="max-w-2xl text-[17px] sm:text-[18px] leading-relaxed text-slate-600 dark:text-slate-300">
              {t.learn.subtitle}
            </p>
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
          </header>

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
            <div className="space-y-12">
              {nonEmpty.map(({ kind, data }) => (
                <section key={kind} className="space-y-5">
                  <div className="flex items-baseline justify-between border-b border-slate-300/80 pb-2.5 dark:border-white/15">
                    <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                      {t.learn.kinds[kind]}
                    </h2>
                    <Link
                      href={`/learn/${kind}${activeAudience ? `?audience=${activeAudience}` : ""}`}
                      className="text-[14px] font-bold text-[#004181] hover:underline dark:text-[#b2cde3]"
                    >
                      {t.learn.readMore} ({data.count}) →
                    </Link>
                  </div>
                  <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {data.items.map((item, idx) => (
                      <Reveal key={`${kind}-${item.slug}`} delayMs={Math.min(idx * 50, 250)}>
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
