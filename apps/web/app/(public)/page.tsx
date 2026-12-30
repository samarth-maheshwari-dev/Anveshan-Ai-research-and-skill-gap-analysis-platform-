import type { Metadata } from "next";
import Link from "next/link";

import { Logo } from "@/components/anveshan/logo";
import { Faq } from "@/components/landing/faq";
import { ProofCard } from "@/components/landing/proof-card";
import { Reveal } from "@/components/landing/reveal";
import { HowScroll } from "@/components/landing/v2/how-scroll";
import { GridPulse } from "@/components/ui/grid-pulse";
import { AnswerButton } from "@/components/landing/v2/answer-button";
import { LandingBackdrop } from "@/components/landing/v2/landing-backdrop";
import { NightHero } from "@/components/landing/v2/night-hero";
import { SourceDeck } from "@/components/landing/v2/source-deck";
import { SplitText } from "@/components/landing/v2/split-text";
import { TrustLedger } from "@/components/landing/trust-ledger";
import { buttonVariants } from "@/components/ui/button";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";

export const metadata: Metadata = { alternates: { canonical: "/" } };

/** Structured data so search engines know this is a free web app (schema.org). */
const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: SITE_NAME,
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  applicationCategory: "EducationalApplication",
  operatingSystem: "Any",
  offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
};

const GETS = [
  ["A short report", "Plain words. Readable in two minutes."],
  ["A source for every line", "Tap a number to see the exact quote."],
  ["Proof labels", "Each fact is marked Supported, Weak, Conflicting or No source."],
  ["5 free reports a day", "No card. Sign in with Google or GitHub."],
];

const H2 = "font-display fs-title font-medium";
const KICKER = "fs-label font-medium uppercase tracking-[0.14em]";

/** S-01 Landing: night turns into day as the visitor scrolls; each section answers what, how, and what you get. */
export default function LandingPage() {
  return (
    <div className="landing relative isolate min-h-screen">
      <LandingBackdrop />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD).replace(/</g, "\\u003c") }} />
      <header className="dark fixed inset-x-0 top-4 z-40 px-4">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between rounded-full border border-glass-border bg-background/85 pl-5 text-foreground pr-2 backdrop-blur-xl backdrop-saturate-150 md:px-6 md:pr-2">
          <Link href="/" aria-label="Anveshan home" className="mi rounded-full hover:opacity-80">
            <Logo />
          </Link>
          <nav aria-label="Account" className="flex items-center gap-1">
            <Link href="/login" className={`${buttonVariants({ variant: "ghost", size: "sm" })} mi max-[380px]:hidden`}>
              Sign in
            </Link>
            <Link href="/login" className={`${buttonVariants({ variant: "primary", size: "sm" })} mi rounded-full`}>
              Start free
            </Link>
          </nav>
        </div>
      </header>

      <main className="relative z-[1]">
        <NightHero />

        <div className="day text-foreground">
          <SourceDeck />

          <section id="how" aria-labelledby="how-title" className="scroll-mt-16">
            <div className="mx-auto grid max-w-[1400px] grid-cols-12 gap-x-6 px-5 pt-16 md:px-10 md:pt-36">
              <p className={`${KICKER} col-span-12 text-iris`}>How it works</p>
              <SplitText
                as="h2"
                inView
                className={`${H2} col-span-12 mt-4 lg:col-span-8`}
                parts={[{ text: "You approve the plan. " }, { text: "It does the reading.", accent: true }]}
              />
            </div>
            <HowScroll />
          </section>

          <section aria-labelledby="get-title" className="relative overflow-hidden">
            <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(40%_50%_at_90%_40%,var(--sun-soft),transparent_70%)]" />
            <div className="relative mx-auto grid max-w-[1400px] grid-cols-12 gap-x-6 gap-y-14 px-5 py-16 md:px-10 md:py-36">
              <Reveal className="col-span-12 lg:col-span-5">
                <p className={`${KICKER} text-sun`}>What you get</p>
                <h2 data-grid-avoid id="get-title" className={`${H2} mt-4`}>
                  A report you can check.
                </h2>
                <ul className="mt-8 flex flex-col md:mt-12">
                  {GETS.map(([t, d], i) => (
                    <li key={t} className="grid grid-cols-[3rem_1fr] items-baseline py-5">
                      <span className={`font-mono fs-label font-medium tabular-nums ${["text-primary", "text-iris", "text-sun", "text-primary"][i]}`}>0{i + 1}</span>
                      <div>
                        <h3 className="fs-lead font-medium text-foreground">{t}</h3>
                        <p data-grid-avoid className="mt-2 max-w-[42ch] fs-body text-muted-foreground">{d}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </Reveal>
              <Reveal delay={0.12} className="col-span-12 lg:col-span-6 lg:col-start-7 lg:self-center">
                <ProofCard />
              </Reveal>
            </div>
          </section>

          <section aria-labelledby="labels">
            <div className="mx-auto grid max-w-[1400px] grid-cols-12 gap-x-6 px-5 py-16 md:px-10 md:py-36">
              <Reveal className="col-span-12 lg:col-span-8">
                <p className={`${KICKER} text-primary`}>Labels</p>
                <h2 data-grid-avoid id="labels" className={`${H2} mt-4`}>
                  Every fact is labelled.
                </h2>
                <p data-grid-avoid className="mt-6 max-w-[48ch] fs-body text-muted-foreground">
                  Code sets each label from the sources. The AI never decides it.
                </p>
              </Reveal>
              <Reveal delay={0.1} className="col-span-12 mt-10 md:mt-14">
                <TrustLedger />
              </Reveal>
            </div>
          </section>

          <section aria-labelledby="faq" className="mx-auto grid max-w-[1400px] grid-cols-12 gap-x-6 gap-y-10 px-5 py-16 md:px-10 md:py-36">
            <Reveal className="col-span-12 lg:col-span-4">
              <p className={`${KICKER} text-iris`}>FAQ</p>
              <h2 data-grid-avoid id="faq" className={`${H2} mt-4`}>
                Questions
              </h2>
            </Reveal>
            <Reveal delay={0.1} className="col-span-12 lg:col-span-7 lg:col-start-6">
              <Faq />
            </Reveal>
          </section>
        </div>

        <section className="dark relative overflow-hidden bg-background text-foreground">
          <GridPulse
            cell={28}
            hueTop={265}
            hueSpan={235}
            saturation={70}
            intensity={0.4}
            className="[--grid-pulse-line:color-mix(in_oklab,var(--color-foreground)_4%,transparent)] [&>canvas]:blur-[10px]"
          />
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_60%_at_50%_120%,color-mix(in_oklab,var(--sun)_30%,transparent),transparent_70%)]" />
          <div className="relative mx-auto grid max-w-[1400px] grid-cols-12 gap-x-6 px-5 py-28 md:px-10 md:py-44">
            <SplitText
              as="h2"
              inView
              className="col-span-12 font-display fs-headline font-medium lg:col-span-11"
              parts={[{ text: "Your first report is " }, { text: "one click away.", accent: true }]}
            />
            <div className="col-span-12 mt-12 flex flex-wrap items-center gap-x-10 gap-y-6">
              <AnswerButton href="/login" idle="Start free" reply="Ask a question" />
              <p data-grid-avoid className="max-w-[36ch] fs-body text-muted-foreground">Free. No card. Sign in with Google or GitHub.</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="dark relative z-[1] bg-background text-muted-foreground">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-4 px-5 py-8 md:px-10">
          <Logo />
          <p className="fs-body">Always check important facts before you submit your work.</p>
        </div>
      </footer>
    </div>
  );
}
