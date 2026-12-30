"use client";

import { motion, useMotionValue, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";

import { HeroTyper } from "@/components/landing/hero-typer";

import { AnswerButton } from "./answer-button";
import { ReadingStack } from "./reading-stack";
import { SplitText } from "./split-text";

/**
 * Hero content. The night → day background lives in LandingBackdrop (fixed, behind the whole page).
 * Scroll-linked, three speeds while the visitor leaves the first screen: the backdrop glow moves slowly
 * (LandingBackdrop), the headline and sentence move with the page (normal), the search box and button move
 * faster (foreground). Only transform and opacity animate; reduced motion keeps everything still.
 */
export function NightHero() {
  const section = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollY, scrollYProgress: p } = useScroll({ target: section, offset: ["start start", "end end"] });
  const still = useMotionValue(0.95);

  const heroOpacity = useTransform(p, [0, 0.14], [1, 0]);
  const contentY = useTransform(scrollY, (v) => (reduce ? 0 : -v));
  const foreY = useTransform(scrollY, (v) => (reduce ? 0 : -1.6 * v));
  const msgOpacity = useTransform(p, [0.42, 0.56], [0, 1]);
  const msgY = useTransform(p, [0.42, 0.6], [reduce ? 0 : 40, 0]);

  return (
    <section ref={section} aria-label="Introduction" className="day relative h-[300vh] text-foreground">
      <div className="sticky top-0 h-svh overflow-hidden">
        <motion.div
          style={{ opacity: heroOpacity }}
          className="dark relative z-10 mx-auto grid h-full max-w-[1400px] grid-cols-12 content-center gap-x-6 px-5 pb-10 pt-24 md:content-end md:pt-32 text-foreground md:px-10 md:pb-20"
        >
          <motion.div style={{ y: contentY }} className="col-span-12 lg:col-span-11">
            <SplitText
              className="font-display fs-headline font-medium"
              parts={[{ text: "Ask a question. Get an answer " }, { text: "with proof.", accent: true, face: true }]}
            />
          </motion.div>

          <div className="col-span-12 mt-12 grid grid-cols-12 items-end gap-x-6 gap-y-8 md:mt-16">
            <motion.div style={{ y: contentY }} className="col-span-12 md:col-span-5">
              <p
                data-grid-avoid
                style={{ "--d": "720ms" } as React.CSSProperties}
                className="reveal-then max-w-[34ch] fs-body text-muted-foreground"
              >
                Anveshan reads books, papers and articles, then writes a short report. Every line links to its source.
              </p>
            </motion.div>
            <motion.div style={{ y: foreY }} className="col-span-12 md:col-span-7 lg:col-span-6 lg:col-start-7">
              <div className="reveal-then flex flex-col gap-4" style={{ "--d": "820ms" } as React.CSSProperties}>
                <HeroTyper />
                <AnswerButton href="/login" idle="Start free" reply="Ask a question" className="self-start" />
              </div>
            </motion.div>
          </div>
        </motion.div>

        <motion.div
          style={{ opacity: msgOpacity, y: msgY }}
          className="pointer-events-none absolute inset-0 z-10 mx-auto grid max-w-[1400px] grid-cols-12 content-center items-center gap-x-6 gap-y-6 px-5 md:px-10"
        >
          <ReadingStack p={reduce ? still : p} />
          <p data-grid-avoid className="relative z-10 col-span-12 text-center font-display fs-title font-medium">
            Hours of reading.
            <br />
            <span className="text-primary">One report.</span>
          </p>
        </motion.div>
      </div>
    </section>
  );
}
