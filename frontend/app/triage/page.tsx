import Footer from "@/components/Footer";
import Header from "@/components/Header";
import LearnHero from "@/components/LearnHero";
import TriageChecker from "@/components/TriageChecker";

export default function TriagePage() {
  return (
    <>
      <Header />
      <main className="min-h-screen bg-[#d8e1eb] text-slate-900 dark:bg-[#001433] dark:text-white pt-24 pb-24 px-4 sm:px-8 transition-colors duration-300">
        <div className="mx-auto max-w-7xl space-y-10">
          <LearnHero
            eyebrow="Incident Triage"
            title="Check a suspicious message"
            subtitle="Paste an SMS, WhatsApp message, or call summary in English, Kinyarwanda, or French to identify the threat category and your safest next step."
          />
          <TriageChecker />
        </div>
      </main>
      <Footer />
    </>
  );
}
