import BackToFeaturesLink from "@/components/BackToFeaturesLink";
import BreachChecker from "@/components/BreachChecker";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import LearnHero from "@/components/LearnHero";

export default function BreachPage() {
  return (
    <>
      <Header />
      <main className="min-h-screen bcs-page-bg text-slate-900 dark:text-white pt-24 pb-24 px-4 sm:px-8 lg:px-12 transition-colors duration-300">
        <div className="mx-auto max-w-[88rem] space-y-8">
          <LearnHero
            eyebrow="Breach Check"
            title="Zero-storage breach check"
            subtitle="Check if a password was exposed in known data leaks using 5-character k-anonymity, or review email breach hygiene—with zero data stored."
          />
          <div className="flex items-center justify-start border-b border-slate-200/90 pb-4 dark:border-sky-400/15">
            <BackToFeaturesLink />
          </div>
          <BreachChecker />
        </div>
      </main>
      <Footer />
    </>
  );
}
