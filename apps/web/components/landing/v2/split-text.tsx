"use client";

import { motion, useReducedMotion } from "motion/react";
import type { CSSProperties, ElementType } from "react";

/** `accent` colours a part; `face` also sets it in the accent serif (used once, in the hero). */
type Part = { text: string; accent?: boolean; face?: boolean };

/**
 * A heading split into letters. Screen readers get the full sentence once from `aria-label`; the letters are
 * `aria-hidden`. Two modes:
 * - default (the hero, on page open): a pure-CSS staggered reveal (`.reveal-letter` in globals.css) — each letter
 *   moves up, fades and un-blurs, ~22 ms apart. It plays once, needs no JavaScript (the letters are in the server
 *   HTML and end fully visible), and is skipped with reduced motion.
 * - `inView`: letters rise out of a mask the first time the heading scrolls into view.
 */
export function SplitText({
  parts,
  as: Tag = "h1",
  className,
  delay = 0,
  inView = false,
}: {
  parts: Part[];
  as?: ElementType;
  className?: string;
  delay?: number;
  inView?: boolean;
}) {
  const reduce = useReducedMotion();
  let n = 0;
  const label = parts.map((p) => p.text).join("");
  const partClass = (part: Part) => (part.face ? "font-accent italic text-primary" : part.accent ? "text-primary" : undefined);
  const words = (text: string, letter: (ch: string, i: number, key: number) => React.ReactNode, wordClass: string) =>
    text.split(/(\s+)/).map((word, wi) =>
      /^\s+$/.test(word) ? (
        <span key={wi}> </span>
      ) : (
        <span key={wi} className={wordClass}>
          {[...word].map((ch, ci) => letter(ch, n++, ci))}
        </span>
      ),
    );

  if (!inView) {
    return (
      <Tag className={className} aria-label={label} data-grid-avoid>
        <span aria-hidden className="block">
          {parts.map((part, pi) => (
            <span key={pi} className={partClass(part)}>
              {words(
                part.text,
                (ch, i, key) => (
                  <span key={key} className="reveal-letter" style={{ "--i": i } as CSSProperties}>
                    {ch}
                  </span>
                ),
                "inline-block whitespace-nowrap",
              )}
            </span>
          ))}
        </span>
      </Tag>
    );
  }

  return (
    <Tag className={className} aria-label={label} data-grid-avoid>
      <motion.span
        aria-hidden
        initial={reduce ? "show" : "hide"}
        whileInView="show"
        viewport={{ once: true, margin: "-80px" }}
        className="block"
      >
        {parts.map((part, pi) => (
          <span key={pi} className={partClass(part)}>
            {words(
              part.text,
              (ch, i, key) => (
                <span key={key} className="inline-block">
                  <motion.span
                    className="inline-block"
                    variants={{
                      hide: { y: "120%" },
                      show: { y: "0%", transition: { duration: 0.9, delay: delay + i * 0.022, ease: [0.19, 1, 0.22, 1] } },
                    }}
                  >
                    {ch}
                  </motion.span>
                </span>
              ),
              "-mx-[0.12em] -mb-[0.2em] -mt-[0.15em] inline-block overflow-hidden whitespace-nowrap px-[0.12em] pb-[0.2em] pt-[0.15em] align-bottom",
            )}
          </span>
        ))}
      </motion.span>
    </Tag>
  );
}
