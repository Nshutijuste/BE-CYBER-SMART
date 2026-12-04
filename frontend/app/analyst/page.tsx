import AnalystQueue from "@/components/AnalystQueue";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import LearnHero from "@/components/LearnHero";

export default function AnalystPage() {
  return (
    <>
      <Header />
      <main className="min-h-screen bg-[#d8e1eb] text-slate-900 dark:bg-[#001433] dark:text-white pt-24 pb-24 px-4 sm:px-8 transition-colors duration-300">
        <div className="mx-auto max-w-7xl space-y-10">
          <LearnHero
            eyebrow="Analyst Workflow"
            title="Case review & triage queue"
            subtitle="Review decrypted scam reports, inspect suspect indicators, download evidence PDFs, and transition case statuses."
          />
          <AnalystQueue />
        </div>
      </main>
      <Footer />
    </>
  );
}
