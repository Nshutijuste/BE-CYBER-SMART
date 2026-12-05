import Link from "next/link";
import BackToFeaturesLink from "@/components/BackToFeaturesLink";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import LearnHero from "@/components/LearnHero";
import ReportScamForm from "@/components/ReportScamForm";

export default function ReportPage() {
  return (
    <>
      <Header />
      <main className="min-h-screen bcs-page-bg text-slate-900 dark:text-white pt-24 pb-24 px-4 sm:px-8 lg:px-12 transition-colors duration-300">
        <div className="mx-auto max-w-[88rem] space-y-8">
          <LearnHero
            eyebrow="Report a Scam"
            title="Report an incident safely"
            subtitle="Submit a scam or suspicious contact anonymously or with your details for follow-up. Any accidental PINs or passwords are automatically redacted."
          />
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/90 pb-4 dark:border-sky-400/15">
            <BackToFeaturesLink />
            <Link
              href="/track"
              className="bcs-btn-secondary inline-flex items-center gap-2 px-4 py-2 text-[13.5px] font-bold"
            >
              <span>Already submitted? Track case status</span>
              <span aria-hidden="true">→</span>
            </Link>
          </div>
          <ReportScamForm />
        </div>
      </main>
      <Footer />
    </>
  );
}
