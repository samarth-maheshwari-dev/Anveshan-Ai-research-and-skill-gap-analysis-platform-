"use client";

import { motion, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform, type MotionValue } from "motion/react";
import Image from "next/image";
import { useEffect, useRef, type ReactNode } from "react";

import { IconSupported } from "./icons";

const STEPS: { kicker: string; title: string; body: string; src: string; alt: string; tone: string; chip: ReactNode }[] = [
  {
    kicker: "Step one",
    title: "You ask a question.",
    body: "Homework, a college project or work. Plain words are fine.",
    src: "/landing/how-ask.jpg",
    alt: "Laptop, notepad and coffee on a wooden desk",
    tone: "text-primary",
    chip: <p className="fs-body font-medium">Why do volcanoes erupt?</p>,
  },
  {
    kicker: "Step two",
    title: "You approve the plan.",
    body: "It splits your question into smaller ones. Edit them, then press Start.",
    src: "/landing/how-plan.jpg",
    alt: "Notebook open to a to-do page",
    tone: "text-iris",
    chip: (
      <ol className="flex flex-col gap-1.5 fs-body">
        {["What is magma made of?", "What builds pressure underground?", "Which eruptions show this?"].map((q, i) => (
          <li key={q} className="flex gap-3">
            <span className="font-mono fs-label leading-[inherit] text-iris">0{i + 1}</span>
            {q}
          </li>
        ))}
      </ol>
    ),
  },
  {
    kicker: "Step three",
    title: "You get a report with proof.",
    body: "Tap the number on any line to see the exact sentence it came from.",
    src: "/landing/how-report.jpg",
    alt: "Open notebook beside a laptop",
    tone: "text-sun",
    chip: (
      <div>
        <p className="fs-body">
          Gas trapped in magma pushes upward until the rock above gives way <sup className="fs-label text-primary">[1]</sup>
        </p>
        <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-trust-supported-bg px-2.5 py-1 fs-label font-semibold text-trust-supported">
          <IconSupported className="size-4" /> Supported
        </span>
      </div>
    ),
  },
];

function Panel({ i, p }: { i: number; p: MotionValue<number> }) {
  const s = STEPS[i]!;
  const c = i / (STEPS.length - 1);
  // Each panel turns towards the viewer as it reaches the centre, and away as it leaves.
  const rotateY = useTransform(p, [c - 0.5, c, c + 0.5], [-16, 0, 16]);
  const scale = useTransform(p, [c - 0.5, c, c + 0.5], [0.9, 1, 0.9]);
  const opacity = useTransform(p, [c - 0.5, c, c + 0.5], [0.55, 1, 0.55]);
  const imgX = useTransform(p, [c - 0.5, c + 0.5], ["-6%", "6%"]);
  return (
    <motion.article
      style={{ rotateY, scale, opacity }}
      className="relative h-[72svh] w-[72vw] shrink-0 overflow-hidden rounded-[28px] shadow-float"
    >
      <motion.div style={{ x: imgX }} className="absolute -inset-x-[8%] inset-y-0">
        <Image src={s.src} alt={s.alt} fill sizes="80vw" className="object-cover" />
      </motion.div>
      <div aria-hidden className="absolute inset-0 photo-scrim" />
      <div className="dark relative flex h-full flex-col justify-between p-8 text-foreground md:p-12">
        <div className="max-w-[26rem]">
          <p className={`fs-label font-medium uppercase tracking-[0.14em] ${s.tone}`}>
            0{i + 1} · {s.kicker}
          </p>
          <h3 className="mt-4 font-display fs-title font-medium">{s.title}</h3>
          <p className="mt-4 fs-body text-foreground/85">{s.body}</p>
        </div>
        <div className="day glass-strong max-w-[24rem] self-end rounded-2xl p-5 text-foreground">{s.chip}</div>
      </div>
    </motion.article>
  );
}

/** How it works: a pinned section that scrolls sideways through three real photos, one per step. */
export function HowScroll() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const p = useSpring(scrollYProgress, { stiffness: 90, damping: 24, mass: 0.5 });
  // How far the track must travel: its width minus the screen, measured so phones and desktops both end on the last photo.
  const track = useRef<HTMLDivElement>(null);
  const travel = useMotionValue(0);
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const measure = () => travel.set(Math.max(0, el.scrollWidth - window.innerWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [travel, reduce]);
  const x = useTransform(() => -p.get() * travel.get());

  if (reduce) {
    return (
      <div className="mx-auto flex max-w-[1400px] flex-col gap-6 px-5 py-16 md:px-10">
        {STEPS.map((s, i) => (
          <div key={s.kicker} className="[&>article]:!h-[60svh] [&>article]:!w-full">
            <Panel i={i} p={scrollYProgress} />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div ref={ref} className="relative h-[320vh]">
      <div className="sticky top-0 flex h-svh items-center overflow-hidden" style={{ perspective: 1400 }}>
        <motion.div ref={track} style={{ x }} className="flex w-max gap-[4vw] px-[14vw] max-md:[&>article]:w-[84vw]">
          {STEPS.map((s, i) => (
            <Panel key={s.kicker} i={i} p={p} />
          ))}
        </motion.div>
      </div>
    </div>
  );
}
