import ApiStatus from "@/components/ApiStatus";
import Features from "@/components/Features";
import FlowMarquee from "@/components/FlowMarquee";
import Footer from "@/components/Footer";
import GoldenRule from "@/components/GoldenRule";
import Header from "@/components/Header";
import Hero from "@/components/Hero";
import HowItWorks from "@/components/HowItWorks";
import IncidentChatWidget from "@/components/IncidentChatWidget";
import Reveal from "@/components/Reveal";
import WaveEdge from "@/components/WaveEdge";
import { getDictionary } from "@/i18n/server";

export default async function Home() {
  const { t } = await getDictionary();

  return (
    <>
      <a
        href="#start"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[8px] focus:bg-brand-lime focus:px-4 focus:py-2 focus:font-semibold focus:text-brand-navy"
      >
        {t.skip}
      </a>
      <Header />
      <main className="relative bcs-page-bg text-slate-900 dark:text-white overflow-hidden transition-colors duration-300">
        <div className="relative flex min-h-dvh flex-col overflow-hidden text-slate-900 dark:text-white transition-colors duration-300">
          {/* Subtle architectural dot grid overlay */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(#00418116_1px,transparent_1px)] dark:bg-[radial-gradient(#38bdf814_1px,transparent_1px)] [background-size:28px_28px] opacity-75"
          />

          {/* Soft glacial aura in Light Mode + cosmic DarkBlue drift in Dark Mode */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-36 top-1/4 z-0 size-[32rem] rounded-full bg-[#0066ff]/10 dark:bg-digital-500/25 blur-3xl motion-safe:animate-drift"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-28 top-16 z-0 size-[26rem] rounded-full bg-sky-400/15 dark:bg-sky-400/15 blur-3xl motion-safe:animate-drift [animation-delay:-9s]"
          />
          <div
            aria-hidden="true"
            className="hidden dark:block pointer-events-none absolute left-1/3 bottom-12 z-0 size-80 rounded-full bg-calm/35 blur-3xl motion-safe:animate-drift [animation-delay:-4s]"
          />

          <Hero />
          <WaveEdge />
        </div>
        <FlowMarquee />
        <Features />
        <HowItWorks />
        <Reveal>
          <GoldenRule />
        </Reveal>
      </main>
      <Footer />
      <ApiStatus />
      <IncidentChatWidget />
    </>
  );
}
