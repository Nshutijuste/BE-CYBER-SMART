import BackToFeaturesLink from "@/components/BackToFeaturesLink";
import CommandCenterWorkspace from "@/components/CommandCenterWorkspace";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import LearnHero from "@/components/LearnHero";

export default function CommandCenterPage() {
  return (
    <>
      <Header />
      <main className="min-h-screen bcs-page-bg text-slate-900 dark:text-white pt-24 pb-24 px-4 sm:px-8 lg:px-12 transition-colors duration-300">
        <div className="mx-auto max-w-[88rem] space-y-8">
          <LearnHero
            eyebrow="Unified Security Command Center"
            title="Crown-Jewel Asset & Posture Control"
            subtitle="Live asset inventory, NIST data classification, per-asset protection scoring (0–100, Grade A–F), and MFA-gated containment across Web, Desktop Guard, and Mobile."
          />
          <div className="flex items-center justify-start border-b border-slate-200/90 pb-4 dark:border-sky-400/15">
            <BackToFeaturesLink />
          </div>
          <CommandCenterWorkspace />
        </div>
      </main>
      <Footer />
    </>
  );
}
