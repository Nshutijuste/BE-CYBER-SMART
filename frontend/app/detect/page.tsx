import BackToFeaturesLink from "@/components/BackToFeaturesLink";
import DetectWorkspace from "@/components/DetectWorkspace";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import LearnHero from "@/components/LearnHero";

export default function DetectPage() {
  return (
    <>
      <Header />
      <main className="min-h-screen bcs-page-bg text-slate-900 dark:text-white pt-24 pb-24 px-4 sm:px-8 lg:px-12 transition-colors duration-300">
        <div className="mx-auto max-w-[88rem] space-y-8">
          <LearnHero
            eyebrow="Scam Detection"
            title="Scam, link & number checker"
            subtitle="Inspect suspicious messages, check links safely with SSRF protection and VirusTotal, or verify phone numbers and USSD codes."
          />
          <div className="flex items-center justify-start">
            <BackToFeaturesLink />
          </div>
          <DetectWorkspace />
        </div>
      </main>
      <Footer />
    </>
  );
}
