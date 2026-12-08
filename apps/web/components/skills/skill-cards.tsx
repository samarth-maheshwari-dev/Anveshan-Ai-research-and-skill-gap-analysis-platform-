"use client";

import { GraduationCap, Layers, LockOpen, Quote, Target } from "lucide-react";
import { useState, type ReactNode } from "react";

import { FlipCard, LinkedCards, type Answer, type LinkedItem } from "@/components/explorer/flip-card";
import { GAP_STATUS, GapStatusBadge, LevelPips } from "@/components/skills/skill-badges";
import { PRIORITY_WORD, categoryWord, type GapStatus } from "@/lib/skills-gap";
import { areaCardId, skillCardId, skillQuiz, type SkillCard, type SkillInfo } from "@/lib/skills-flow";

const EYEBROW: Record<SkillCard["kind"], string> = { ROLE: "Your target role", AREA: "Skill area", SKILL: "Skill check" };
const ORDER: GapStatus[] = ["STRONG", "DEVELOPING", "UNVERIFIED", "MISSING"];

const capitalize = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);

/** The cards a skill card links to: a role → its areas; an area → its skills; a skill → what comes first, what it opens, its area. */
export function skillLinks(card: SkillCard, cards: Map<string, SkillCard>): LinkedItem[] {
  const statusIcon = (s: SkillInfo) => (s.status ? GAP_STATUS[s.status]!.Icon : GraduationCap);
  switch (card.kind) {
    case "ROLE":
      return [...cards.values()].flatMap((c) => (c.kind === "AREA" ? [{ id: c.id, label: c.word, Icon: Layers }] : []));
    case "AREA":
      return card.skills.slice(0, 8).map((s) => ({ id: skillCardId(s.skillId), label: s.name, Icon: statusIcon(s) }));
    case "SKILL":
      return [
        ...card.prerequisites.map((s) => ({ id: skillCardId(s.skillId), label: `Learn first: ${s.name}`, Icon: GraduationCap })),
        ...card.unlocks.map((s) => ({ id: skillCardId(s.skillId), label: `Opens: ${s.name}`, Icon: LockOpen })),
        { id: areaCardId(card.skill.category), label: capitalize(categoryWord(card.skill.category)), Icon: Layers },
      ]
        .filter((l) => cards.has(l.id))
        .slice(0, 8);
  }
}

function LearnFirstBadge() {
  return (
    <span className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-sm bg-primary-soft px-2 text-caption font-medium text-primary">
      <GraduationCap aria-hidden className="size-3.5" /> Learn first
    </span>
  );
}

function Front({ card }: { card: SkillCard }) {
  switch (card.kind) {
    case "ROLE":
      return (
        <>
          <h3 className="font-display text-heading-lg font-semibold leading-tight">{card.role}</h3>
          <p className="mt-4 text-body text-muted-foreground">
            This role needs {card.total} skill{card.total === 1 ? "" : "s"}. How ready do you think you are? Make a guess, then flip to see what your evidence says.
          </p>
        </>
      );
    case "AREA":
      return (
        <>
          <p className="font-mono text-caption text-primary">
            {card.skills.length} skill{card.skills.length === 1 ? "" : "s"}
          </p>
          <h3 className="mt-2 font-display text-heading-lg font-semibold">{card.word}</h3>
          <ul className="mt-4 flex flex-wrap gap-1.5">
            {card.skills.slice(0, 6).map((s) => (
              <li key={s.skillId} className="glass rounded-full px-2.5 py-1 text-caption font-medium">
                {s.name}
              </li>
            ))}
          </ul>
          <p className="mt-4 text-body-sm text-muted-foreground">Which of these have you proven? Flip to see.</p>
        </>
      );
    case "SKILL": {
      const s = card.skill;
      return (
        <>
          <p className="font-mono text-caption uppercase text-subtle-foreground">{categoryWord(s.category)}</p>
          <h3 className="mt-2 font-display text-heading-lg font-semibold">{s.name}</h3>
          {s.required ? (
            <p className="mt-3 flex items-center gap-3 text-body-sm text-muted-foreground">
              Needed for {card.role}: <LevelPips level={s.required} label="Needed" />
            </p>
          ) : (
            <p className="mt-3 text-body-sm text-muted-foreground">Not on the role&apos;s list itself, but other skills build on it.</p>
          )}
        </>
      );
    }
  }
}

function Back({ card }: { card: SkillCard }) {
  switch (card.kind) {
    case "ROLE":
      return (
        <>
          <p className="text-body-sm font-semibold">How ready you are</p>
          <p className="mt-1 flex items-baseline gap-2">
            <span className="tabular font-display text-display-lg font-semibold text-primary">{card.readiness}%</span>
            <span className="text-body-sm text-muted-foreground">of the role, proven by evidence</span>
          </p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-glass-border" aria-hidden>
            <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, Math.max(0, card.readiness))}%` }} />
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-2 @lg:grid-cols-4">
            {ORDER.map((st) => (
              <div key={st} className="glass rounded-lg p-3">
                <dt className="tabular font-display text-heading-md font-semibold">{card.counts[st]}</dt>
                <dd className="mt-1">
                  <GapStatusBadge status={st} />
                </dd>
              </div>
            ))}
          </dl>
          {card.mustHaves.length > 0 && (
            <p className="mt-4 text-body-sm">
              <span className="font-semibold">Close these first: </span>
              {card.mustHaves.join(", ")}
            </p>
          )}
        </>
      );
    case "AREA":
      return (
        <>
          <h3 className="font-display text-heading-md font-semibold">{card.word}</h3>
          <ul className="mt-3 space-y-2">
            {card.skills.slice(0, 8).map((s) => (
              <li key={s.skillId} className="flex items-center justify-between gap-3 text-body-sm">
                <span className="min-w-0 truncate font-medium">{s.name}</span>
                {s.status ? <GapStatusBadge status={s.status} /> : <LearnFirstBadge />}
              </li>
            ))}
          </ul>
        </>
      );
    case "SKILL": {
      const s = card.skill;
      return (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {s.status ? <GapStatusBadge status={s.status} /> : <LearnFirstBadge />}
            {s.status && <span className="text-caption text-subtle-foreground">{PRIORITY_WORD[s.priority] ?? "Useful"}</span>}
            {s.soft && <span className="text-caption text-subtle-foreground">· soft skill, self-reported</span>}
          </div>
          <dl className="mt-4 grid grid-cols-3 gap-2">
            {(
              [
                ["Needed", s.required],
                ["You said", s.self],
                ["Proven", s.verified],
              ] as const
            ).map(([word, level]) => (
              <div key={word} className="glass rounded-lg p-2.5">
                <dt className="text-micro text-muted-foreground">{word}</dt>
                <dd className="mt-1">
                  <LevelPips level={level} label={word} />
                </dd>
              </div>
            ))}
          </dl>
          {s.description && <p className="mt-4 text-body-sm">{s.description}</p>}
          {s.findings.length > 0 && (
            <div className="mt-4">
              <p className="flex items-center gap-1.5 text-caption font-medium">
                <Quote aria-hidden className="size-3.5 text-primary" /> What the research found
              </p>
              <ul className="mt-1.5 space-y-1.5">
                {s.findings.slice(0, 3).map((f, i) => (
                  <li key={i} className="border-l-2 border-primary pl-3 text-body-sm text-muted-foreground">
                    {f}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {s.topics.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Topics to learn">
              {s.topics.slice(0, 8).map((t) => (
                <li key={t} className="glass rounded-full px-2.5 py-1 text-caption">
                  {t}
                </li>
              ))}
            </ul>
          )}
          {s.proofTask && (
            <p className="glass mt-4 rounded-lg p-3 text-body-sm">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Target aria-hidden className="size-3.5 text-primary" /> Prove it:
              </span>{" "}
              {s.proofTask}
            </p>
          )}
        </>
      );
    }
  }
}

type SkillCardPanelProps = {
  card: SkillCard;
  cards: Map<string, SkillCard>;
  all: SkillInfo[];
  answer?: Answer;
  streak: number;
  onAnswer: (cardId: string, pick: string, correct: boolean) => void;
  onGo: (cardId: string) => void;
  footer?: ReactNode;
};

/**
 * One skill-map flashcard beside the graph: guess first (what to learn before it, or how much the role needs it — the
 * answer is the gap analysis and roadmap, computed by code), then flip for levels, findings, topics and a proof task.
 */
export function SkillCardPanel({ card, cards, all, answer, streak, onAnswer, onGo, footer }: SkillCardPanelProps) {
  const [flipped, setFlipped] = useState(!!answer);
  const quiz = skillQuiz(card, all);
  return (
    <FlipCard
      size="panel"
      eyebrow={EYEBROW[card.kind]}
      front={<Front card={card} />}
      back={
        <>
          <Back card={card} />
          <LinkedCards items={skillLinks(card, cards)} onGo={onGo} />
        </>
      }
      quiz={quiz}
      answer={answer}
      flipped={flipped}
      onFlip={setFlipped}
      onPick={(value) => {
        if (!quiz || answer) return;
        onAnswer(card.id, value, value === quiz.answer);
        setFlipped(true);
      }}
      streak={streak}
      footer={footer}
    />
  );
}
