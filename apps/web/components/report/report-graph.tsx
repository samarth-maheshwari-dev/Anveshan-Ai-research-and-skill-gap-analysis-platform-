"use client";

import { CircleCheck, FileText, ListTree, Swords } from "lucide-react";
import { useCallback, useMemo, useState, type ReactNode } from "react";

import { TRUST } from "@/components/anveshan/trust-label";
import { ScoreChip, type Answer } from "@/components/explorer/flip-card";
import { FlowGraph, type FlowLegendItem } from "@/components/explorer/flow-graph";
import type { components } from "@/lib/api/schema";
import { pathTo, resolvePath } from "@/lib/flow-graph";
import { countLabels } from "@/lib/report";
import { NO_SCORE, cardIndex, explorerHref, scoreAnswer, sourceMap, type Score } from "@/lib/report-cards";
import { reportFlow } from "@/lib/report-flow";

import { ReportCardPanel, type ExplorerActions } from "./report-card";

type Report = components["schemas"]["ReportView"];

/** Where the graph is: the picked branch and the open card. */
export type GraphPlace = { path: string[]; card: string | null };

type ReportGraphProps = ExplorerActions & {
  report: Report;
  /** Path of this report page, for "Copy link". */
  baseHref: string;
  /** From `?path=` (null: start from the open card, or the first part). */
  path: string[] | null;
  /** From `?card=`: the flashcard open beside the graph. */
  cardId: string | null;
  onChange: (place: GraphPlace, push?: boolean) => void;
  toolbar?: ReactNode;
};

const LEGEND: FlowLegendItem[] = [
  { link: "child", word: "Part of", Icon: ListTree },
  { link: "origin", word: "Came from", Icon: FileText },
  { link: "supports", word: "Backs it up", Icon: CircleCheck },
  { link: "contradicts", word: "Disputes it", Icon: Swords },
];

const STATUS_ICONS = Object.fromEntries(Object.entries(TRUST).map(([k, v]) => [k, v.Icon]));

/**
 * Report Explorer → Graph → Report flow (S-08): the report as a mind map of glass flashcards — the report, its parts,
 * the claims each part makes, and the sources behind each claim (the one it came from, the ones that back it, the
 * ones that dispute it). Every node flips in place and opens its full flashcard beside the graph; the place is kept in
 * the URL (`?view=graph&path=…&card=…`), so any card can be shared. The quiz score stays in this browser.
 */
export function ReportGraph({ report, baseHref, path, cardId, onChange, toolbar, ...actions }: ReportGraphProps) {
  const root = useMemo(() => reportFlow(report), [report]);
  const index = useMemo(() => cardIndex(report), [report]);
  const nodes = useMemo(() => new Map(sourceMap(report).nodes.map((n) => [n.id, n])), [report]);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [score, setScore] = useState<Score>(NO_SCORE);

  const open = cardId && index.has(cardId) ? cardId : null;
  const current = useMemo(() => path ?? (cardId ? pathTo(root, cardId) : null) ?? [], [path, cardId, root]);

  /** Picking a node fans out its branch; with a card open, the card follows the pick. */
  const onSelect = useCallback(
    (p: string[]) => {
      const picked = resolvePath(root, p)[p.length - 1];
      onChange({ path: p, card: open && picked?.cardId ? picked.cardId : null });
    },
    [root, open, onChange],
  );
  const onOpen = useCallback((id: string | null, p?: string[]) => onChange({ path: p ?? current, card: id }, id !== null), [current, onChange]);
  /** A linked card: jump to where it sits on the graph (or keep the branch if it isn't drawn) and open it. */
  const go = useCallback((id: string) => onChange({ path: pathTo(root, id) ?? current, card: id }, true), [root, current, onChange]);
  const onAnswer = useCallback((id: string, pick: string, correct: boolean) => {
    setAnswers((a) => (a[id] ? a : { ...a, [id]: { pick, correct } }));
    setScore((s) => scoreAnswer(s, correct));
  }, []);

  const counts = countLabels(Object.values(report.claims ?? {}).map((c) => c.trustLabel));
  const claims = counts.SUPPORTED + counts.WEAK + counts.CONFLICTING + counts.NO_SOURCE;

  return (
    <FlowGraph
      label="Report flow: the report, its parts, their claims and the sources behind them"
      root={root}
      columnWords={["Parts", "Claims", "Sources"]}
      path={current}
      onSelect={onSelect}
      openCardId={open}
      onOpen={onOpen}
      renderCard={(id) => {
        const card = index.get(id);
        if (!card) return null;
        return (
          <ReportCardPanel
            key={id}
            card={card}
            report={report}
            nodes={nodes}
            index={index}
            answer={answers[id]}
            streak={score.streak}
            onAnswer={onAnswer}
            onGo={go}
            href={explorerHref(baseHref, { view: "graph", path: pathTo(root, id) ?? current, card: id })}
            {...actions}
          />
        );
      }}
      statusIcons={STATUS_ICONS}
      legend={LEGEND}
      stats={[
        { value: root.children?.length ?? 0, word: "parts" },
        { value: claims, word: "claims" },
        { value: nodes.size, word: "sources" },
        { value: counts.CONFLICTING, word: "conflicting" },
      ]}
      toolbar={
        <>
          {toolbar}
          {score.answered > 0 && <ScoreChip score={score} />}
        </>
      }
      empty="This report has no parts with citations yet, so there is nothing to connect."
    />
  );
}
