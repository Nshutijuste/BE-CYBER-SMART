import DetectWorkspace from "@/components/DetectWorkspace";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import LearnHero from "@/components/LearnHero";

export default function DetectPage() {
  return (
    <>
      <Header />
      <main className="min-h-screen bg-[#d8e1eb] text-slate-900 dark:bg-[#001433] dark:text-white pt-24 pb-24 px-4 sm:px-8 transition-colors duration-300">
        <div className="mx-auto max-w-7xl space-y-10">
          <LearnHero
            eyebrow="Scam Detection"
            title="Scam, link & number checker"
            subtitle="Inspect suspicious messages, check links safely with SSRF protection and VirusTotal, or verify phone numbers and USSD codes."
          />
          <DetectWorkspace />
        </div>
      </main>
      <Footer />
    </>
  );
}
