"use client";

import { GraduationCap, Layers, LockOpen, Route, Waypoints } from "lucide-react";
import { useCallback, useMemo, useState } from "react";

import { ScoreChip, type Answer } from "@/components/explorer/flip-card";
import { FlowGraph, type FlowLegendItem } from "@/components/explorer/flow-graph";
import { GAP_STATUS } from "@/components/skills/skill-badges";
import { Button } from "@/components/ui/button";
import type { components } from "@/lib/api/schema";
import { pathTo, resolvePath } from "@/lib/flow-graph";
import { NO_SCORE, scoreAnswer, type Score } from "@/lib/report-cards";
import { skillCards, skillFlow, skillInfos, type SkillCard } from "@/lib/skills-flow";

import { SkillCardPanel } from "./skill-cards";

type Target = components["schemas"]["TargetView"];

const LEGEND: FlowLegendItem[] = [
  { link: "child", word: "In this area", Icon: Layers },
  { link: "prerequisite", word: "Learn first", Icon: GraduationCap },
  { link: "unlocks", word: "Opens up", Icon: LockOpen },
];

const STATUS_ICONS = { ...Object.fromEntries(Object.entries(GAP_STATUS).map(([k, v]) => [k, v.Icon])), PREREQUISITE: GraduationCap };

/**
 * Skill Gap Analysis → Skill map (PRD K.3–K.4): the target role as a graph of glass flashcards — the role, its skill
 * areas, the skills in each (status, needed level) and what to learn first / what each skill opens up. Every node flips
 * in place and opens a full card with a quiz; status, levels and order come from the gap analysis and roadmap (code,
 * not a model). The score is kept in this browser only.
 */
export function SkillMap({ target, onOpenRoadmap }: { target: Target; onOpenRoadmap?: () => void }) {
  const root = useMemo(() => skillFlow(target), [target]);
  const cards = useMemo(() => skillCards(target), [target]);
  const all = useMemo(() => skillInfos(target), [target]);
  const [path, setPath] = useState<string[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [score, setScore] = useState<Score>(NO_SCORE);

  /** Picking a node fans out its branch; with a card open, the card follows the pick. */
  const onSelect = useCallback(
    (p: string[]) => {
      setPath(p);
      if (open) setOpen(resolvePath(root, p)[p.length - 1]?.cardId ?? null);
    },
    [open, root],
  );
  const onOpen = useCallback((id: string | null, p?: string[]) => {
    if (p) setPath(p);
    setOpen(id);
  }, []);
  /** A linked card: jump to the skill's own place on the map and open it. */
  const go = useCallback(
    (id: string) => {
      const p = pathTo(root, id);
      if (p) setPath(p);
      setOpen(id);
    },
    [root],
  );
  const onAnswer = useCallback((id: string, pick: string, correct: boolean) => {
    setAnswers((a) => (a[id] ? a : { ...a, [id]: { pick, correct } }));
    setScore((s) => scoreAnswer(s, correct));
  }, []);

  const role = cards.get("role") as Extract<SkillCard, { kind: "ROLE" }> | undefined;

  return (
    <FlowGraph
      label={`Skill map for ${target.roleName ?? "this role"}: skill areas, skills and what to learn first`}
      root={root}
      columnWords={["Areas", "Skills", "Learn first · Opens up"]}
      path={path}
      onSelect={onSelect}
      openCardId={open}
      onOpen={onOpen}
      renderCard={(id) => {
        const card = cards.get(id);
        if (!card) return null;
        return (
          <SkillCardPanel
            key={id}
            card={card}
            cards={cards}
            all={all}
            answer={answers[id]}
            streak={score.streak}
            onAnswer={onAnswer}
            onGo={go}
            footer={
              onOpenRoadmap && card.kind === "SKILL" ? (
                <Button size="sm" variant="secondary" onClick={onOpenRoadmap}>
                  <Route aria-hidden /> See it on the roadmap
                </Button>
              ) : undefined
            }
          />
        );
      }}
      statusIcons={STATUS_ICONS}
      legend={LEGEND}
      stats={[
        { value: `${role?.readiness ?? 0}%`, word: "ready" },
        { value: role?.total ?? 0, word: "skills" },
        { value: role?.counts.STRONG ?? 0, word: "proven" },
        { value: role?.counts.MISSING ?? 0, word: "missing" },
      ]}
      toolbar={
        <>
          <span className="glass inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-caption font-medium">
            <Waypoints aria-hidden className="size-3.5 text-primary" /> Skill map
          </span>
          {score.answered > 0 && <ScoreChip score={score} />}
        </>
      }
      empty="No skills yet: they appear here once the research for this role has been read."
    />
  );
}
