import Link from "next/link";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import LearnHero from "@/components/LearnHero";
import ReportScamForm from "@/components/ReportScamForm";

export default function ReportPage() {
  return (
    <>
      <Header />
      <main className="min-h-screen bg-[#d8e1eb] text-slate-900 dark:bg-[#001433] dark:text-white pt-24 pb-24 px-4 sm:px-8 transition-colors duration-300">
        <div className="mx-auto max-w-7xl space-y-10">
          <LearnHero
            eyebrow="Report a Scam"
            title="Report an incident safely"
            subtitle="Submit a scam or suspicious contact anonymously or with your details for follow-up. Any accidental PINs or passwords are automatically redacted."
          />
          <div className="flex justify-end">
            <Link
              href="/track"
              className="rounded-[3px] border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#004197] shadow-sm hover:bg-slate-50 dark:border-slate-800 dark:bg-[#051a3f] dark:text-[#7fb8ff]"
            >
              Already submitted? Track case status →
            </Link>
          </div>
          <ReportScamForm />
        </div>
      </main>
      <Footer />
    </>
  );
}
