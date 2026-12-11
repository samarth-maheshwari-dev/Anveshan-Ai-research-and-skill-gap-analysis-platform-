"use client";

import { ChevronLeft, ChevronRight, Flame, RotateCcw, Waypoints } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { FlipCard, LinkedCards, ScoreChip, type Answer } from "@/components/explorer/flip-card";
import { Button } from "@/components/ui/button";
import type { components } from "@/lib/api/schema";
import { quizContext, quizFor } from "@/lib/report-quiz";
import { NO_SCORE, buildDeck, cardHref, cardIndex, scoreAnswer, scoreWords, sourceMap, type Card, type Score } from "@/lib/report-cards";
import { cn } from "@/lib/utils";

import {
  CopyLinkButton,
  EYEBROW,
  QuizProof,
  ReportBack,
  ReportCardActions,
  ReportFront,
  linkedItems,
  useCopyLink,
  type ExplorerActions,
} from "./report-card";

export type { ExplorerActions } from "./report-card";

type Report = components["schemas"]["ReportView"];

type FlashcardDeckProps = ExplorerActions & {
  report: Report;
  /** Path of this report page, for "Copy link" (e.g. /research/{id}/report, or a share link later). */
  baseHref: string;
  initialCardId?: string | null;
  onCardChange?: (cardId: string) => void;
};

const CHAPTERS: { kind: Card["kind"]; word: string }[] = [
  { kind: "OVERVIEW", word: "Overview" },
  { kind: "SECTION", word: "The report" },
  { kind: "CLAIM", word: "Claims" },
  { kind: "LINK", word: "Connections" },
  { kind: "SOURCE", word: "Sources" },
];

/**
 * Report Explorer — flashcards (S-08): the report as a deck that tells its story — what it is about, each part in a
 * few sentences, the claims that matter, how sources back or fight each other, and which sources to trust. Most cards
 * ask the reader to guess first (the answer is the report's own data), then flip. Each answer lists its linked cards:
 * follow one and it slots in next, so the deck becomes a walk through the report's graph. The score lives in this
 * browser only. Keyboard: ← → move, Space flips, 1–4 pick an answer.
 */
export function FlashcardDeck({ report, baseHref, initialCardId, onCardChange, ...actions }: FlashcardDeckProps) {
  const index = useMemo(() => cardIndex(report), [report]);
  const nodes = useMemo(() => new Map(sourceMap(report).nodes.map((n) => [n.id, n])), [report]);
  const [order, setOrder] = useState<string[]>(() => {
    const ids = buildDeck(report).map((c) => c.id);
    // A link to a card outside the short deck (a ninth claim, a minor source) still opens it, right after the overview.
    if (initialCardId && index.has(initialCardId) && !ids.includes(initialCardId)) ids.splice(1, 0, initialCardId);
    return ids;
  });
  const all = useMemo(() => order.map((id) => index.get(id)).filter((c): c is Card => !!c), [order, index]);
  const [only, setOnly] = useState<Set<string> | null>(null);
  const cards = useMemo(() => (only ? all.filter((c) => only.has(c.id)) : all), [all, only]);
  const [pos, setPos] = useState(() => Math.max(0, all.findIndex((c) => c.id === initialCardId)));
  const [dir, setDir] = useState(1);
  const [flipped, setFlipped] = useState(false);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [score, setScore] = useState<Score>(NO_SCORE);
  const { copied, copy } = useCopyLink();
  const done = pos >= cards.length;
  const card = done ? null : cards[pos];
  const ctx = useMemo(() => quizContext(report), [report]);
  const quiz = card ? quizFor(card, ctx) : null;
  const answer = card ? answers[card.id] : undefined;

  useEffect(() => {
    if (card) onCardChange?.(card.id);
  }, [card, onCardChange]);

  const go = useCallback(
    (to: number) => {
      const next = Math.max(0, Math.min(cards.length, to));
      if (next === pos) return;
      setDir(next > pos ? 1 : -1);
      setPos(next);
      setFlipped(false);
    },
    [cards.length, pos],
  );

  /** Follow a linked card: go to it if it is in the deck, else slot it in right after this one. */
  const follow = (id: string) => {
    const at = cards.findIndex((c) => c.id === id);
    if (at >= 0) return go(at);
    if (!index.has(id)) return;
    const here = cards[pos]?.id;
    setOrder((o) => {
      const next = o.filter((x) => x !== id);
      next.splice(here ? next.indexOf(here) + 1 : next.length, 0, id);
      return next;
    });
    setOnly((s) => (s ? new Set(s).add(id) : s));
    setDir(1);
    setPos(pos + 1);
    setFlipped(false);
  };

  const pick = useCallback(
    (value: string) => {
      if (!card || !quiz || answers[card.id]) return;
      const correct = value === quiz.answer;
      setAnswers((a) => ({ ...a, [card.id]: { pick: value, correct } }));
      setScore((s) => scoreAnswer(s, correct));
      setFlipped(true);
    },
    [card, quiz, answers],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (e.key === "ArrowRight") go(pos + 1);
      else if (e.key === "ArrowLeft") go(pos - 1);
      else if ((e.key === " " || e.key === "Enter") && card && !(t instanceof HTMLButtonElement) && !(t instanceof HTMLAnchorElement)) {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (quiz && !answer && /^[1-4]$/.test(e.key)) {
        const o = quiz.options[Number(e.key) - 1];
        if (o) pick(o.value);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, pos, card, quiz, answer, pick]);

  const swipeX = useRef<number | null>(null);

  const restart = (ids: Set<string> | null) => {
    setOnly(ids);
    setDir(-1);
    setPos(0);
    setFlipped(false);
    setAnswers((a) => (ids ? Object.fromEntries(Object.entries(a).filter(([id]) => !ids.has(id))) : {}));
    setScore(NO_SCORE);
  };

  const missed = all.filter((c) => answers[c.id] && !answers[c.id].correct).map((c) => c.id);

  return (
    <section aria-label="Report flashcards" className="stage mx-auto max-w-3xl rounded-3xl border border-glass-border p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Chapters" className="flex flex-wrap gap-1.5">
          {CHAPTERS.map((ch) => {
            const first = cards.findIndex((c) => c.kind === ch.kind);
            if (first < 0) return null;
            const count = cards.filter((c) => c.kind === ch.kind).length;
            const here = card?.kind === ch.kind;
            return (
              <button
                key={ch.kind}
                type="button"
                onClick={() => go(first)}
                aria-current={here ? "step" : undefined}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-caption font-medium transition-colors duration-150 max-sm:h-10",
                  here ? "bg-primary text-primary-foreground shadow-card" : "glass text-muted-foreground hover:text-foreground",
                )}
              >
                {ch.word}
                <span className={cn("tabular font-mono text-micro", here ? "opacity-80" : "text-subtle-foreground")}>{count}</span>
              </button>
            );
          })}
        </nav>
        <ScoreChip score={score} />
      </div>

      <ol className="mt-4 flex gap-1" aria-label="Progress">
        {cards.map((c, i) => {
          const a = answers[c.id];
          return (
            <li key={c.id} className="flex-1">
              <button
                type="button"
                onClick={() => go(i)}
                aria-label={`Card ${i + 1}: ${EYEBROW[c.kind]}${a ? (a.correct ? ", answered right" : ", missed") : ""}`}
                aria-current={i === pos ? "step" : undefined}
                className={cn(
                  "block h-1.5 w-full rounded-full transition-colors duration-200",
                  i === pos ? "bg-primary" : a ? (a.correct ? "bg-trust-supported" : "bg-trust-conflict") : i < pos ? "bg-border-strong" : "bg-glass-border",
                )}
              />
            </li>
          );
        })}
      </ol>
      <p className="mt-2 flex justify-between text-caption text-subtle-foreground">
        <span className="tabular">{done ? "Finished" : `Card ${pos + 1} of ${cards.length}`}</span>
        <span className="max-sm:hidden">← → to move · Space to flip · 1–4 to answer</span>
      </p>

      <div
        className="relative mt-4"
        onPointerDown={(e) => (swipeX.current = e.clientX)}
        onPointerUp={(e) => {
          if (swipeX.current === null) return;
          const dx = e.clientX - swipeX.current;
          swipeX.current = null;
          if (Math.abs(dx) > 70) go(pos + (dx < 0 ? 1 : -1));
        }}
      >
        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <m.div
            key={card?.id ?? "done"}
            initial={{ opacity: 0, x: dir * 60, rotate: dir * 2 }}
            animate={{ opacity: 1, x: 0, rotate: 0 }}
            exit={{ opacity: 0, x: dir * -60, rotate: dir * -2 }}
            transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
          >
            {card ? (
              <FlipCard
                eyebrow={EYEBROW[card.kind]}
                front={<ReportFront card={card} nodes={nodes} prompt={quiz?.prompt} />}
                back={
                  <>
                    <QuizProof quiz={quiz} card={card} report={report} nodes={nodes} />
                    <ReportBack card={card} report={report} nodes={nodes} />
                    <LinkedCards items={linkedItems(card, index, nodes)} onGo={follow} />
                  </>
                }
                quiz={quiz}
                answer={answer}
                flipped={flipped}
                onFlip={setFlipped}
                onPick={pick}
                streak={score.streak}
                footer={
                  <>
                    <ReportCardActions card={card} here="deck" {...actions} />
                    <CopyLinkButton className="ml-auto" copied={copied === card.id} onCopy={() => copy(cardHref(baseHref, "cards", card.id), card.id)} />
                  </>
                }
              />
            ) : (
              <Finish
                score={score}
                missed={missed.length}
                onReview={() => restart(new Set(missed))}
                onRestart={() => restart(null)}
                onShowInGraph={actions.onShowInGraph ? () => actions.onShowInGraph!("overview") : undefined}
              />
            )}
          </m.div>
        </AnimatePresence>
      </div>

      <div className="mt-6 flex items-center justify-between gap-3">
        <Button variant="secondary" onClick={() => go(pos - 1)} disabled={pos === 0}>
          <ChevronLeft aria-hidden /> Back
        </Button>
        {card && !flipped && (
          <Button variant="ghost" onClick={() => setFlipped(true)}>
            <RotateCcw aria-hidden /> Flip
          </Button>
        )}
        <Button variant="primary" onClick={() => go(pos + 1)} disabled={done}>
          {pos === cards.length - 1 ? "Finish" : "Next"} <ChevronRight aria-hidden />
        </Button>
      </div>
    </section>
  );
}

function Finish({
  score,
  missed,
  onReview,
  onRestart,
  onShowInGraph,
}: {
  score: Score;
  missed: number;
  onReview: () => void;
  onRestart: () => void;
  onShowInGraph?: () => void;
}) {
  const pct = score.answered ? Math.round((score.right * 100) / score.answered) : 0;
  const r = 44;
  const c = 2 * Math.PI * r;
  return (
    <div className="glass-strong flex min-h-96 flex-col items-center justify-center rounded-2xl p-8 text-center">
      <div className="relative size-32">
        <span aria-hidden className="absolute inset-2 rounded-full bg-glow blur-xl" />
        <svg viewBox="0 0 100 100" className="relative size-full -rotate-90" role="img" aria-label={`${pct}% right`}>
          <circle cx="50" cy="50" r={r} fill="none" strokeWidth="8" className="stroke-glass-border" />
          <m.circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            strokeWidth="8"
            strokeLinecap="round"
            className="stroke-trust-supported"
            strokeDasharray={c}
            initial={{ strokeDashoffset: c }}
            animate={{ strokeDashoffset: c - (c * pct) / 100 }}
            transition={{ duration: 1, ease: [0.2, 0.8, 0.2, 1] }}
          />
        </svg>
        <span className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="tabular font-display text-heading-lg font-semibold">
            {score.right}/{score.answered}
          </span>
          <span className="text-micro text-subtle-foreground">right</span>
        </span>
      </div>
      <p className="mt-5 max-w-md font-display text-heading-md font-semibold">{scoreWords(score)}</p>
      {score.best >= 2 && (
        <p className="mt-2 inline-flex items-center gap-1.5 text-body-sm text-trust-weak">
          <Flame aria-hidden className="size-4" /> Best streak: {score.best}
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        {missed > 0 && (
          <Button variant="primary" onClick={onReview}>
            <RotateCcw aria-hidden /> Review the {missed} I missed
          </Button>
        )}
        <Button variant="secondary" onClick={onRestart}>
          Start again
        </Button>
        {onShowInGraph && (
          <Button variant="secondary" onClick={onShowInGraph}>
            <Waypoints aria-hidden /> See it all as a graph
          </Button>
        )}
      </div>
    </div>
  );
}
