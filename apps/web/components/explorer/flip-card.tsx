"use client";

import { CircleCheck, CircleX, Flame, RotateCcw, Swords, Trophy, type LucideIcon } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import type { ReactNode } from "react";

import type { Score } from "@/lib/report-cards";
import { cn } from "@/lib/utils";

export type { Quiz } from "@/lib/report-quiz";
import type { Quiz } from "@/lib/report-quiz";
export type Answer = { pick: string; correct: boolean };

type FlipCardProps = {
  eyebrow: string;
  front: ReactNode;
  back: ReactNode;
  /** Guess before you flip; the answer is always the data. No quiz → the card only flips. */
  quiz?: Quiz | null;
  answer?: Answer;
  flipped: boolean;
  onFlip: (flipped: boolean) => void;
  onPick?: (value: string) => void;
  streak?: number;
  /** Actions under the answer (links into the report, the graph, copy link …). */
  footer?: ReactNode;
  /** `deck`: the big study card; `panel`: the card that opens beside a graph. */
  size?: "deck" | "panel";
};

/**
 * A glass flashcard (Report Explorer, skill map): question on the front, answer on the back, a real 3D flip.
 * The hidden face is inert, so keyboard and screen readers only ever meet the side you see. Reduced motion: the
 * flip becomes instant (MotionConfig).
 */
export function FlipCard({ eyebrow, front, back, quiz, answer, flipped, onFlip, onPick, streak = 0, footer, size = "deck" }: FlipCardProps) {
  const answerLabel = quiz ? (quiz.options.find((o) => o.value === quiz.answer)?.label ?? quiz.answer) : "";
  return (
    <div className="grid [perspective:1600px]">
      <Face side="front" hidden={flipped} size={size} eyebrow={eyebrow} onFlip={quiz && !answer ? undefined : () => onFlip(true)}>
        {front}
        {quiz ? (
          <div className="mt-6">
            <p className="text-body font-semibold">{quiz.question}</p>
            {quiz.hint && <p className="mt-0.5 text-caption text-muted-foreground">{quiz.hint}</p>}
            <div className={cn("mt-3 grid gap-2", size === "deck" && quiz.options.length > 2 && quiz.options.every((o) => o.label.length <= 40) && "sm:grid-cols-2")}>
              {quiz.options.map((o, i) => {
                const isRight = !!answer && o.value === quiz.answer;
                const isWrongPick = !!answer && o.value === answer.pick && !answer.correct;
                return (
                <button
                  key={o.value}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPick?.(o.value);
                  }}
                  disabled={!!answer}
                  aria-label={isRight ? `${o.label} (right answer)` : isWrongPick ? `${o.label} (your answer, wrong)` : undefined}
                  className={cn(
                    "glass group flex min-h-11 items-center gap-3 rounded-lg border px-4 py-2 text-left text-body-sm font-medium transition-[background-color,transform] duration-150",
                    !answer && "border-transparent hover:-translate-y-0.5 hover:bg-primary-soft",
                    isRight && "border-trust-supported bg-trust-supported-bg",
                    isWrongPick && "border-trust-conflict bg-trust-conflict-bg",
                    answer && !isRight && !isWrongPick && "border-transparent opacity-60",
                  )}
                >
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-sm border border-glass-border font-mono text-micro text-subtle-foreground group-hover:text-primary">
                    {isRight ? <CircleCheck aria-hidden className="size-4 text-trust-supported" /> : isWrongPick ? <CircleX aria-hidden className="size-4 text-trust-conflict" /> : i + 1}
                  </span>
                  <span className="min-w-0 flex-1">{o.label}</span>
                </button>
                );
              })}
            </div>
            {!answer && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onFlip(true);
                }}
                className="mt-3 text-caption text-subtle-foreground underline underline-offset-4 hover:text-foreground"
              >
                Skip the guess, just show me
              </button>
            )}
          </div>
        ) : (
          <p className="mt-auto flex items-center gap-2 pt-6 text-caption text-subtle-foreground">
            <RotateCcw aria-hidden className="size-3.5" /> Tap the card to flip it
          </p>
        )}
      </Face>

      <Face side="back" hidden={!flipped} size={size} eyebrow={eyebrow} onFlip={() => onFlip(false)}>
        {quiz && answer && <Verdict answer={answer} correct={answerLabel} streak={streak} />}
        {quiz && !answer && <p className="mb-4 text-caption text-subtle-foreground">Answer: {answerLabel}</p>}
        {back}
        {footer && (
          <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-glass-border pt-4" onClick={(e) => e.stopPropagation()}>
            {footer}
          </div>
        )}
      </Face>
    </div>
  );
}

const FLIP = { duration: 0.55, ease: [0.3, 0.9, 0.3, 1] as const };

function Face({
  side,
  hidden,
  size,
  eyebrow,
  onFlip,
  children,
}: {
  side: "front" | "back";
  hidden: boolean;
  size: "deck" | "panel";
  eyebrow: string;
  onFlip?: () => void;
  children: ReactNode;
}) {
  // Each face turns on its own (no shared 3D context), so the glass blur keeps working while it flips.
  const turned = side === "front" ? (hidden ? 180 : 0) : hidden ? -180 : 0;
  return (
    <m.div
      inert={hidden}
      aria-hidden={hidden}
      onClick={onFlip}
      initial={false}
      animate={{ rotateY: turned }}
      transition={FLIP}
      className={cn(
        "glass-strong relative col-start-1 row-start-1 flex flex-col overflow-hidden rounded-2xl [backface-visibility:hidden]",
        size === "deck" ? "min-h-96 p-6 md:p-8" : "min-h-80 p-5",
        hidden && "pointer-events-none",
        onFlip && "cursor-pointer",
      )}
    >
      {/* a thin line of light along the top edge: green on the answer side */}
      <span aria-hidden className={cn("absolute inset-x-8 top-0 h-px", side === "back" ? "bg-primary" : "bg-glass-border")} />
      <div className="mb-4 flex items-center justify-between gap-3">
        <span className="font-mono text-micro uppercase text-subtle-foreground">{eyebrow}</span>
        <span className={cn("font-mono text-micro uppercase", side === "back" ? "text-primary" : "text-subtle-foreground")}>
          {side === "front" ? "Question" : "Answer"}
        </span>
      </div>
      {/* a size container: what is inside lays out by the card's width (wide deck card or narrow side panel) */}
      <div className="@container flex flex-1 flex-col">{children}</div>
    </m.div>
  );
}

export function ScoreChip({ score }: { score: Score }) {
  return (
    <div className="flex items-center gap-2" aria-live="polite">
      <span className="glass inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-caption font-medium">
        <Trophy aria-hidden className="size-3.5 text-primary" />
        <span className="tabular">
          {score.right}/{score.answered}
        </span>
        <span className="text-subtle-foreground">right</span>
      </span>
      <AnimatePresence>
        {score.streak >= 2 && (
          <m.span
            key={score.streak}
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.6, opacity: 0 }}
            className="inline-flex h-8 items-center gap-1 rounded-full bg-trust-weak-bg px-3 text-caption font-semibold text-trust-weak"
          >
            <Flame aria-hidden className="size-3.5" /> {score.streak} in a row
          </m.span>
        )}
      </AnimatePresence>
    </div>
  );
}

function Verdict({ answer, correct, streak }: { answer: Answer; correct: string; streak: number }) {
  return (
    <m.div
      initial={{ y: -8, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ delay: 0.3 }}
      className={cn(
        "relative mb-5 flex items-center gap-2 rounded-lg px-4 py-3 text-body-sm font-semibold",
        answer.correct ? "bg-trust-supported-bg text-trust-supported" : "bg-trust-conflict-bg text-trust-conflict",
      )}
    >
      {answer.correct ? <CircleCheck aria-hidden className="size-4" /> : <Swords aria-hidden className="size-4" />}
      {answer.correct ? (streak >= 3 ? `Right! ${streak} in a row` : "Right!") : `Not quite. The answer is ${correct}.`}
      {answer.correct && <Burst />}
    </m.div>
  );
}

const BURST = ["bg-trust-supported", "bg-primary", "bg-trust-weak", "bg-trust-supported", "bg-primary", "bg-trust-weak", "bg-trust-supported", "bg-primary"];

/** A small burst of dots for a right answer (decoration; reduced motion turns the movement off). */
function Burst() {
  return (
    <span aria-hidden className="pointer-events-none absolute right-6 top-1/2">
      {BURST.map((c, i) => {
        const a = (i / BURST.length) * Math.PI * 2;
        return (
          <m.span
            key={i}
            className={cn("absolute size-1.5 rounded-full", c)}
            initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
            animate={{ x: Math.cos(a) * 28, y: Math.sin(a) * 28, opacity: 0, scale: 0.4 }}
            transition={{ duration: 0.7, delay: 0.35, ease: "easeOut" }}
          />
        );
      })}
    </span>
  );
}

export type LinkedItem = { id: string; label: string; Icon: LucideIcon };

/** "Linked cards": the cards this one connects to (the graph's edges), as chips you can follow. */
export function LinkedCards({ items, onGo }: { items: LinkedItem[]; onGo: (id: string) => void }) {
  if (items.length === 0) return null;
  return (
    <div className="mt-5">
      <p className="font-mono text-micro uppercase text-subtle-foreground">Linked cards</p>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {items.map(({ id, label, Icon }) => (
          <li key={id}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onGo(id);
              }}
              className="glass inline-flex min-h-8 max-w-64 items-center gap-1.5 rounded-full px-3 text-caption font-medium transition-colors duration-150 hover:text-primary"
            >
              <Icon aria-hidden className="size-3.5 shrink-0 text-primary" />
              <span className="truncate">{label}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
