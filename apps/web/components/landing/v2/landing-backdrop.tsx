"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useEffect, useState } from "react";

import { GridPulse } from "@/components/ui/grid-pulse";

/**
 * The home page's one background, fixed behind every section: night that fades into day over the hero's
 * scroll, a short sunrise glow, and the Grid Pulse field on top (iris at the top, green, then sun at the bottom).
 */
export function LandingBackdrop() {
  const { scrollY } = useScroll();
  const reduce = useReducedMotion();
  const [vh, setVh] = useState(800);
  useEffect(() => {
    const set = () => setVh(window.innerHeight);
    set();
    window.addEventListener("resize", set);
    return () => window.removeEventListener("resize", set);
  }, []);

  // The hero is 200vh tall and pinned, so leaving the first screen runs from 0 to 1vh of scroll.
  // Driven by scroll position (not a timer), so it plays backward when the visitor scrolls up.
  // The hero's light text is gone by 0.28vh, and the dark "Hours of reading" line arrives at 0.6vh, after the
  // background is fully light — no text sits on a half-way grey.
  const night = useTransform(scrollY, [0.15 * vh, 0.55 * vh], [1, 0]);
  const sun = useTransform(scrollY, [0.1 * vh, 0.35 * vh, 0.6 * vh], [0, 1, 0]);
  // Background layer: moves at a quarter of the scroll speed while the hero is pinned (slow).
  const slowY = useTransform(scrollY, (v) => (reduce ? 0 : -0.25 * Math.min(v, vh)));

  return (
    <>
      <div aria-hidden className="day fixed inset-0 z-0 bg-background">
        <motion.div style={{ opacity: night }} className="dark absolute inset-0 bg-background">
          <motion.div
            style={{ y: slowY }}
            className="absolute inset-0 bg-[radial-gradient(60%_50%_at_85%_0%,var(--iris-soft),transparent_70%)]"
          />
        </motion.div>
        <motion.div
          style={{ opacity: sun, y: slowY }}
          className="absolute inset-0 bg-[radial-gradient(70%_55%_at_60%_110%,var(--sun-soft),transparent_70%)]"
        />
      </div>
      <GridPulse
        className="day fixed z-0 text-foreground [&>canvas]:blur-[10px]"
        style={{ "--grid-pulse-line": "color-mix(in oklab, var(--muted-foreground) 6%, transparent)" } as React.CSSProperties}
        cell={28}
        hueTop={265}
        hueSpan={235}
        saturation={70}
        intensity={0.45}
        ambient={3}
      />
    </>
  );
}
