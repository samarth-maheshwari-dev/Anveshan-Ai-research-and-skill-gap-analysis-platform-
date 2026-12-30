"use client";

import {
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "motion/react";
import { useRef, useState, type ComponentType, type SVGProps } from "react";

import { cn } from "@/lib/utils";

import { IconArticle, IconBook, IconGlobe, IconPaper, IconSupported } from "./icons";

type Tone = "sun" | "iris" | "primary" | "neutral";
const TONE: Record<Tone, { chip: string; spine: string }> = {
  sun: { chip: "bg-sun-soft text-sun", spine: "bg-sun" },
  iris: { chip: "bg-iris-soft text-iris", spine: "bg-iris" },
  primary: { chip: "bg-primary-soft text-primary", spine: "bg-primary" },
  neutral: { chip: "bg-surface-2 text-muted-foreground", spine: "bg-border-strong" },
};

type Source = { kind: string; Icon: ComponentType<SVGProps<SVGSVGElement>>; tone: Tone; title: string; meta: string; where: string };
const SOURCES: Source[] = [
  { kind: "Textbook", Icon: IconBook, tone: "sun", title: "Immunology, chapter 11", meta: "p. 214–231", where: "Library" },
  { kind: "Paper", Icon: IconPaper, tone: "iris", title: "Memory B cells after vaccination", meta: "reviewed", where: "Journal" },
  { kind: "Article", Icon: IconArticle, tone: "primary", title: "How mRNA vaccines work", meta: "health desk", where: "Health site" },
  { kind: "Paper", Icon: IconPaper, tone: "iris", title: "T-cell response over time", meta: "reviewed", where: "Journal" },
  { kind: "Encyclopedia", Icon: IconGlobe, tone: "neutral", title: "Vaccine", meta: "overview", where: "Encyclopedia" },
  { kind: "Textbook", Icon: IconBook, tone: "sun", title: "Herd immunity, explained", meta: "ch. 4", where: "Library" },
];
const CHOSEN = 1;
const QUOTE = "After vaccination, memory B cells stay in the body and respond faster when the real germ appears.";

const BEATS = [
  { title: "It searches.", body: "Finds books, papers and websites for your question." },
  { title: "It reads every page.", body: "Reads each source in full." },
  {
    title: "It keeps the exact sentence.",
    body: "Quotes the line that answers you and labels how strong it is.",
  },
];
const BEAT_TONE = [{ text: "text-primary" }, { text: "text-iris" }, { text: "text-sun" }];

const STOPS = [0, 0.24, 0.56, 0.84, 1];
const ease = [0.19, 1, 0.22, 1] as const;

function DeckCard({ i, p }: { i: number; p: MotionValue<number> }) {
  const c = i - (SOURCES.length - 1) / 2;
  const chosen = i === CHOSEN;
  const s = SOURCES[i]!;
  const tone = TONE[s.tone];

  const x = useTransform(p, STOPS, [c * 70, 0, c * 118, chosen ? 0 : c * 178, chosen ? 0 : c * 182]);
  const y = useTransform(p, STOPS, [320, c * -8, c * c * 7 - 6, chosen ? 0 : Math.abs(c) * 36, chosen ? 0 : Math.abs(c) * 38]);
  const z = useTransform(p, STOPS, [-1500 - i * 90, -i * 30, -Math.abs(c) * 120 - i * 14, chosen ? 0 : -520, chosen ? 0 : -540]);
  const rotateX = useTransform(p, STOPS, [58, 14, 5, chosen ? -2 : 8, chosen ? 0 : 8]);
  const rotateY = useTransform(p, STOPS, [c * -28, 0, c * -6, chosen ? -9 : c * -18, chosen ? 0 : c * -18]);
  const rotateZ = useTransform(p, STOPS, [c * 16, c * 1.8, c * 6.5, chosen ? 0 : c * 9, chosen ? 0 : c * 9]);
  const opacity = useTransform(p, STOPS, [0, 1, 1, chosen ? 1 : 0.14, chosen ? 1 : 0.12]);
  const scale = useTransform(p, STOPS, [0.9, 1, 1, chosen ? 1.12 : 0.92, chosen ? 1.12 : 0.92]);
  const scanY = useTransform(p, [0.3, 0.54], [0, chosen ? 38 : 70]);
  const scanO = useTransform(p, [0.28, 0.32, 0.52, 0.56], [0, 1, 1, 0]);
  const marker = useTransform(p, [0.7, 0.86], [0, 1]);
  const badge = useTransform(p, [0.84, 0.92], [0, 1]);
  const badgeY = useTransform(p, [0.84, 0.92], [8, 0]);

  return (
    <motion.article
      style={{ x, y, z, rotateX, rotateY, rotateZ, opacity, scale, transformStyle: "preserve-3d" }}
      className="absolute left-1/2 top-1/2 -ml-[170px] -mt-[230px] flex h-[460px] w-[340px] [backface-visibility:hidden] antialiased flex-col overflow-hidden rounded-[22px] border border-border bg-surface p-6 shadow-float"
    >
      <span aria-hidden className={cn("absolute inset-x-8 top-0 h-[3px] rounded-b-full", tone.spine)} />
      <div className="flex items-center justify-between">
        <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 fs-label font-medium", tone.chip)}>
          <s.Icon className="size-4" /> {s.kind}
        </span>
        <span className="truncate pl-3 font-mono fs-label text-subtle-foreground">{s.meta}</span>
      </div>
      <h3 className="mt-5 fs-lead font-medium text-foreground">{s.title}</h3>

      <div className="relative mt-5 flex flex-col gap-2.5" aria-hidden>
        {(chosen ? [92, 100, 70] : [92, 100, 78, 96, 64]).map((w, k) => (
          <span key={k} className="h-1.5 rounded-full bg-surface-3" style={{ width: `${w}%` }} />
        ))}
        <motion.span
          style={{ y: scanY, opacity: scanO }}
          className="absolute -inset-x-2 top-0 h-6 -translate-y-1/2 rounded-md bg-iris-soft/70 ring-1 ring-iris/30"
        />
      </div>

      {chosen && (
        <p className="relative mt-5 fs-body text-foreground">
          {/* The highlight is a copy of the quote behind it whose opacity follows scroll (opacity only, no layout). */}
          <span aria-hidden className="absolute inset-0">
            <motion.span
              style={{ opacity: marker }}
              className="box-decoration-clone bg-[linear-gradient(var(--marker),var(--marker))] bg-[length:100%_42%] bg-[position:0_88%] bg-no-repeat text-transparent"
            >
              {QUOTE}
            </motion.span>
          </span>
          <span className="relative">{QUOTE}</span>
        </p>
      )}

      <div className="mt-auto flex items-center justify-between pt-4">
        <span className="font-mono fs-label text-subtle-foreground">{s.where}</span>
        {chosen && (
          <motion.span
            style={{ opacity: badge, y: badgeY }}
            className="inline-flex items-center gap-1.5 rounded-full bg-trust-supported-bg px-2.5 py-1 fs-label font-semibold text-trust-supported"
          >
            <IconSupported className="size-4" /> Supported
          </motion.span>
        )}
      </div>

    </motion.article>
  );
}

/** (01) What it does — a pinned, scroll-linked 3D deck: sources arrive, get read line by line, one exact sentence is kept. */
export function SourceDeck() {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const smooth = useSpring(scrollYProgress, { stiffness: 70, damping: 22, mass: 0.6 });
  // Reduced motion: the deck is shown at rest in its final, readable state and does not move with scroll.
  const still = useMotionValue(0.95);
  const p = reduce ? still : smooth;
  const [beat, setBeat] = useState(0);
  useMotionValueEvent(scrollYProgress, "change", (v) => setBeat(v < 0.28 ? 0 : v < 0.6 ? 1 : 2));

  const tx = useMotionValue(0);
  const ty = useMotionValue(0);
  const tiltX = useSpring(ty, { stiffness: 70, damping: 18 });
  const tiltY = useSpring(tx, { stiffness: 70, damping: 18 });

  return (
    <section ref={ref} aria-labelledby="what-title" className="relative h-[200vh]">
      <div className="sticky top-0 flex h-svh items-center overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(45%_55%_at_70%_35%,var(--iris-soft),transparent_70%),radial-gradient(35%_40%_at_95%_100%,var(--sun-soft),transparent_70%)]" />

        <div className="relative mx-auto grid w-full max-w-[1400px] grid-cols-12 items-center gap-x-6 gap-y-6 px-5 md:px-10">
          <div className="col-span-12 lg:col-span-5">
            <p className="fs-label font-medium uppercase tracking-[0.14em] text-primary">What it does</p>
            <h2 data-grid-avoid id="what-title" className="mt-4 font-display fs-title font-medium">
              It reads the sources for you.
            </h2>
            <ol className="mt-8 hidden flex-col md:flex lg:mt-12">
              {BEATS.map((b, i) => (
                <li key={b.title} className="grid grid-cols-[3rem_1fr] items-baseline py-5">
                  <span
                    className={cn(
                      "font-mono fs-label font-medium tabular-nums transition-colors duration-700",
                      i === beat ? BEAT_TONE[i]!.text : "text-subtle-foreground",
                    )}
                  >
                    0{i + 1}
                  </span>
                  <motion.div
                    initial={false}
                    animate={{ opacity: reduce || i === beat ? 1 : 0.5, x: 0 }}
                    transition={{ duration: 0.7, ease }}
                  >
                    <h3 className="fs-lead font-medium text-foreground">{b.title}</h3>
                    <p data-grid-avoid className="mt-2 max-w-[34ch] fs-body text-muted-foreground">{b.body}</p>
                  </motion.div>
                </li>
              ))}
            </ol>
            <div className="mt-6 md:hidden" aria-live="polite">
              <div className="flex gap-1.5" aria-hidden>
                {BEATS.map((_, i) => (
                  <span key={i} className={cn("h-1 flex-1 rounded-full transition-colors duration-500", i <= beat ? "bg-primary" : "bg-surface-3")} />
                ))}
              </div>
              <p className={cn("mt-4 font-mono fs-label", BEAT_TONE[beat]!.text)}>0{beat + 1} / 03</p>
              <p className="mt-1 fs-lead font-medium text-foreground">{BEATS[beat]!.title}</p>
              <p className="mt-1 fs-body text-muted-foreground">{BEATS[beat]!.body}</p>
            </div>
          </div>

          <div
            className="col-span-12 h-[52svh] lg:col-span-7 lg:h-[80svh]"
            style={{ perspective: 1500 }}
            onPointerMove={(e) => {
              if (reduce) return;
              const r = e.currentTarget.getBoundingClientRect();
              tx.set(((e.clientX - r.left) / r.width - 0.5) * 14);
              ty.set(-((e.clientY - r.top) / r.height - 0.5) * 10);
            }}
            onPointerLeave={() => {
              tx.set(0);
              ty.set(0);
            }}
          >
            <motion.div
              style={{ rotateX: tiltX, rotateY: tiltY, transformStyle: "preserve-3d" }}
              className="relative size-full origin-center max-md:scale-[0.7] md:max-lg:scale-[0.7]"
            >
              {SOURCES.map((s, i) => (
                <DeckCard key={s.title} i={i} p={p} />
              ))}
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}
