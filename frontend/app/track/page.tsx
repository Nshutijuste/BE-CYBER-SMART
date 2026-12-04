import CaseTracker from "@/components/CaseTracker";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import LearnHero from "@/components/LearnHero";

export default function TrackPage() {
  return (
    <>
      <Header />
      <main className="min-h-screen bg-[#d8e1eb] text-slate-900 dark:bg-[#001433] dark:text-white pt-24 pb-24 px-4 sm:px-8 transition-colors duration-300">
        <div className="mx-auto max-w-7xl space-y-10">
          <LearnHero
            eyebrow="Case Tracking"
            title="Track your report status"
            subtitle="Enter your BCS reference code to follow triage and investigation progress or download your evidence PDF."
          />
          <CaseTracker />
        </div>
      </main>
      <Footer />
    </>
  );
}
