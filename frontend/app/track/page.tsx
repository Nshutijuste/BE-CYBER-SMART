import BackToFeaturesLink from "@/components/BackToFeaturesLink";
import CaseTracker from "@/components/CaseTracker";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import LearnHero from "@/components/LearnHero";

export default function TrackPage() {
  return (
    <>
      <Header />
      <main className="min-h-screen bcs-page-bg text-slate-900 dark:text-white pt-24 pb-24 px-4 sm:px-8 lg:px-12 transition-colors duration-300">
        <div className="mx-auto max-w-[88rem] space-y-8">
          <BackToFeaturesLink />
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
