"use client";

import { motion, useMotionValue, useReducedMotion, useTime, useTransform, type MotionValue } from "motion/react";
import Image from "next/image";
import { useEffect, useSyncExternalStore } from "react";

const noop = () => () => {};

/** Real photos (Unsplash licence, no people): what Anveshan reads for you. */
const PHOTOS = [
  { src: "/landing/read-1.jpg", alt: "Long library aisle lit by hanging bulbs" },
  { src: "/landing/read-2.jpg", alt: "Old books standing on a shelf" },
  { src: "/landing/read-3.jpg", alt: "Wall of full bookshelves" },
  { src: "/landing/read-4.jpg", alt: "Curved library corridor lined with books" },
  { src: "/landing/read-5.jpg", alt: "Open book in a room of book stacks" },
  { src: "/landing/read-6.jpg", alt: "Open book with coffee and glasses" },
];
const LAP_MS = 48_000; // one full orbit

function Photo({
  i,
  p,
  t,
  rx,
  ry,
}: {
  i: number;
  p: MotionValue<number>;
  t: MotionValue<number>;
  rx: MotionValue<number>;
  ry: MotionValue<number>;
}) {
  const base = (i / PHOTOS.length) * Math.PI * 2;
  // Scroll brings the ring in: photos start far out and settle on the orbit.
  const reach = useTransform(p, [0.4, 0.58], [1.6, 1]);
  const angle = useTransform(t, (ms) => base + (ms / LAP_MS) * Math.PI * 2);
  const x = useTransform(() => Math.cos(angle.get()) * rx.get() * reach.get());
  const y = useTransform(() => Math.sin(angle.get()) * ry.get() * reach.get());
  const rotate = useTransform(angle, (a) => Math.cos(a) * 8);
  const scale = useTransform(angle, (a) => 0.86 + (Math.sin(a) + 1) * 0.09); // nearer at the bottom
  const opacity = useTransform(p, [0.4, 0.55], [0, 1]);
  const ph = PHOTOS[i]!;
  return (
    <motion.figure
      style={{ x, y, rotate, scale, opacity }}
      className="absolute left-1/2 top-1/2 -ml-[75px] -mt-[94px] h-[188px] w-[150px] overflow-hidden rounded-2xl border-4 border-surface bg-surface shadow-float max-md:-ml-[50px] max-md:-mt-[63px] max-md:h-[126px] max-md:w-[100px]"
    >
      <Image src={ph.src} alt={ph.alt} fill sizes="150px" className="object-cover" />
    </motion.figure>
  );
}

/** Six real sources circle the line "Hours of reading. One report." Transform and opacity only, on motion's frame loop. */
export function ReadingStack({ p }: { p: MotionValue<number> }) {
  const reduce = useReducedMotion();
  const clock = useTime();
  const still = useMotionValue(0);
  const t = reduce ? still : clock;
  // The orbit depends on the clock and window size, so it is drawn only on the client (no hydration mismatch).
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const rx = useMotionValue(560);
  const ry = useMotionValue(300);
  useEffect(() => {
    const size = () => {
      const phone = window.innerWidth < 768;
      rx.set(phone ? window.innerWidth * 0.3 : Math.min(window.innerWidth * 0.4, 620));
      ry.set(phone ? window.innerHeight * 0.3 : Math.min(window.innerHeight * 0.33, 320));
    };
    size();
    window.addEventListener("resize", size);
    return () => window.removeEventListener("resize", size);
  }, [rx, ry]);
  if (!mounted) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {PHOTOS.map((ph, i) => (
        <Photo key={ph.src} i={i} p={p} t={t} rx={rx} ry={ry} />
      ))}
    </div>
  );
}
