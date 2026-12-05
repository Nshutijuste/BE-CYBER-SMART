import BackToFeaturesLink from "@/components/BackToFeaturesLink";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import LearnHero from "@/components/LearnHero";
import TriageChecker from "@/components/TriageChecker";

export default function TriagePage() {
  return (
    <>
      <Header />
      <main className="min-h-screen bcs-page-bg text-slate-900 dark:text-white pt-24 pb-24 px-4 sm:px-8 lg:px-12 transition-colors duration-300">
        <div className="mx-auto max-w-[88rem] space-y-8">
          <LearnHero
            eyebrow="Incident Triage"
            title="Check a suspicious message"
            subtitle="Paste an SMS, WhatsApp message, or call summary in English, Kinyarwanda, or French to identify the threat category and your safest next step."
          />
          <div className="flex items-center justify-start border-b border-slate-200/90 pb-4 dark:border-sky-400/15">
            <BackToFeaturesLink />
          </div>
          <TriageChecker />
        </div>
      </main>
      <Footer />
    </>
  );
}
