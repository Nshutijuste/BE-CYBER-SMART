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
          <ReportScamForm />
        </div>
      </main>
      <Footer />
    </>
  );
}
