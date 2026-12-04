import Footer from "@/components/Footer";
import Header from "@/components/Header";
import LearnHero from "@/components/LearnHero";
import ScamDrills from "@/components/ScamDrills";

export default function DrillsPage() {
  return (
    <>
      <Header />
      <main className="min-h-screen bg-[#d8e1eb] text-slate-900 dark:bg-[#001433] dark:text-white pt-24 pb-24 px-4 sm:px-8 transition-colors duration-300">
        <div className="mx-auto max-w-7xl space-y-10">
          <LearnHero
            eyebrow="Practice Drills"
            title="Spot the scam drills"
            subtitle="Test your instincts on realistic Rwandan SMS, WhatsApp, and call scenarios and learn the exact clue behind every verdict."
          />
          <ScamDrills />
        </div>
      </main>
      <Footer />
    </>
  );
}
