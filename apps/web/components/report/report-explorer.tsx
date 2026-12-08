"use client";

import { ArrowRight, BookOpen, Layers, Network, Waypoints } from "lucide-react";
import * as m from "motion/react-m";
import { useMemo } from "react";

import type { components } from "@/lib/api/schema";
import { buildDeck, cardIndex } from "@/lib/report-cards";
import { cn } from "@/lib/utils";

import { FlashcardDeck } from "./flashcard-deck";
import type { ExplorerActions } from "./report-card";
import { ReportGraph, type GraphPlace } from "./report-graph";
import { SourceMapView } from "./source-map";

type Report = components["schemas"]["ReportView"];

export type ExplorerView = "read" | "cards" | "graph" | "web";

/** `?view=` → a view; the old `map` (source map) is now the graph's "Source web". */
export function asView(v: string | null | undefined): ExplorerView {
  if (v === "cards" || v === "graph" || v === "web") return v;
  return v === "map" ? "web" : "read";
}

const TABS: { view: ExplorerView; word: string; short: string; Icon: typeof BookOpen }[] = [
  { view: "read", word: "Read", short: "Read", Icon: BookOpen },
  { view: "cards", word: "Flashcards", short: "Cards", Icon: Layers },
  { view: "graph", word: "Graph", short: "Graph", Icon: Waypoints },
];

/** Read / Flashcards / Graph switch for a report (S-08). Same three ways in, signed in or on a shared link. */
export function ExplorerTabs({ view, onChange, className }: { view: ExplorerView; onChange: (v: ExplorerView) => void; className?: string }) {
  return (
    <div role="tablist" aria-label="Ways to explore the report" className={cn("inline-flex rounded-full border border-border bg-surface-2 p-1", className)}>
      {TABS.map(({ view: v, word, short, Icon }) => {
        const on = v === view || (v === "graph" && view === "web");
        return (
          <button
            key={v}
            role="tab"
            type="button"
            aria-selected={on}
            onClick={() => onChange(v)}
            className={cn(
              "relative inline-flex h-9 items-center gap-2 rounded-full px-4 text-body-sm font-medium transition-colors duration-150 max-sm:h-11 max-sm:px-3",
              on ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {on && <m.span layoutId="explorer-tab" aria-hidden className="absolute inset-0 rounded-full bg-primary shadow-card" transition={{ type: "spring", stiffness: 400, damping: 32 }} />}
            <Icon aria-hidden className="relative size-4" />
            <span className="relative whitespace-nowrap max-sm:hidden">{word}</span>
            <span className="relative whitespace-nowrap sm:hidden">{short}</span>
          </button>
        );
      })}
    </div>
  );
}

const MODES = [
  { view: "graph", word: "Report flow", Icon: Waypoints },
  { view: "web", word: "Source web", Icon: Network },
] as const;

/** Inside the graph: the report's flow (parts → claims → sources) or the web of sources checking each other. */
function GraphModes({ view, onChange }: { view: "graph" | "web"; onChange: (v: ExplorerView) => void }) {
  return (
    <div role="group" aria-label="Graph view" className="glass inline-flex rounded-full p-1">
      {MODES.map(({ view: v, word, Icon }) => {
        const on = v === view;
        return (
          <button
            key={v}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(v)}
            className={cn(
              "relative inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-caption font-medium transition-colors duration-150 max-sm:h-10",
              on ? "text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {on && <m.span layoutId="graph-mode" aria-hidden className="absolute inset-0 rounded-full bg-surface shadow-card" transition={{ type: "spring", stiffness: 400, damping: 32 }} />}
            <Icon aria-hidden className={cn("relative size-3.5", on && "text-primary")} />
            <span className="relative whitespace-nowrap">{word}</span>
          </button>
        );
      })}
    </div>
  );
}

/** "No time to read?" — the invitation into the deck and the graph, shown above the report in the reading view. */
export function ExplorerInvite({ report, onStart, onGraph }: { report: Report; onStart: () => void; onGraph: () => void }) {
  const n = useMemo(() => buildDeck(report).length, [report]);
  const minutes = Math.max(1, Math.round((n * 12) / 60));
  return (
    <div className="stage group flex flex-col gap-5 overflow-hidden rounded-2xl border border-glass-border p-5 sm:flex-row sm:items-center md:p-6">
      <button type="button" onClick={onStart} aria-hidden tabIndex={-1} className="relative mx-auto h-24 w-32 shrink-0 sm:mx-0">
        <span aria-hidden className="absolute inset-4 rounded-full bg-glow blur-xl" />
        {[-10, -2, 6].map((deg, i) => (
          <m.span
            key={deg}
            className={cn("glass absolute inset-x-4 inset-y-2 rounded-lg", i === 2 && "flex items-center justify-center")}
            initial={{ rotate: 0, y: 6, opacity: 0 }}
            animate={{ rotate: deg, y: 0, opacity: 1 }}
            whileHover={{ rotate: deg * 1.8, y: -4 }}
            transition={{ type: "spring", stiffness: 220, damping: 16, delay: 0.1 + i * 0.08 }}
          >
            {i === 2 && <Layers aria-hidden className="size-6 text-primary" />}
          </m.span>
        ))}
      </button>
      <div className="min-w-0 flex-1">
        <p className="font-display text-heading-md font-semibold">No time to read? Understand it in {minutes} minute{minutes === 1 ? "" : "s"}.</p>
        <p className="mt-1 text-body-sm text-muted-foreground">
          {n} flashcards walk you through every part and test you on the claims. The graph shows how every part, claim and source connects, and each node flips.
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <button
          type="button"
          onClick={onStart}
          className="inline-flex h-10 items-center gap-2 rounded-full border border-primary bg-primary px-4 text-body font-semibold text-primary-foreground shadow-card transition-transform duration-200 hover:-translate-y-0.5 max-sm:h-11"
        >
          Start flashcards <ArrowRight aria-hidden className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
        </button>
        <button
          type="button"
          onClick={onGraph}
          className="glass inline-flex h-10 items-center gap-2 rounded-full px-4 text-body font-semibold text-foreground transition-colors duration-150 hover:text-primary max-sm:h-11"
        >
          <Waypoints aria-hidden className="size-4" /> See the graph
        </button>
      </div>
    </div>
  );
}

type ReportExplorerProps = ExplorerActions & {
  report: Report;
  view: Exclude<ExplorerView, "read">;
  baseHref: string;
  /** The card to open the deck on; the deck starts over on it when `deckKey` changes (not on every card turned). */
  cardId?: string | null;
  deckKey?: number;
  /** The graph's place (`?path=` and `?card=`). */
  graphPath?: string[] | null;
  graphCard?: string | null;
  /** The source web's selection (`?focus=`). */
  focusId?: string | null;
  onOpenCard: (cardId: string) => void;
  onCardChange?: (cardId: string) => void;
  onGraphChange: (place: GraphPlace, push?: boolean) => void;
  onFocusChange?: (id: string | null) => void;
  onViewChange: (view: ExplorerView) => void;
};

/**
 * Report Explorer (S-08): the flashcard deck, the report-flow graph or the source web for one report. Takes the
 * report itself and callbacks, no data hooks — so the shared read-only page (F-FR-9, P27) can show the same thing
 * without signing in.
 */
export function ReportExplorer({
  report,
  view,
  baseHref,
  cardId,
  deckKey = 0,
  graphPath = null,
  graphCard = null,
  focusId,
  onOpenCard,
  onCardChange,
  onGraphChange,
  onFocusChange,
  onViewChange,
  ...actions
}: ReportExplorerProps) {
  const cardIds = useMemo(() => new Set(cardIndex(report).keys()), [report]);
  return (
    <m.div key={view === "cards" ? "cards" : "graph"} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
      {view === "cards" ? (
        <FlashcardDeck key={deckKey} report={report} baseHref={baseHref} initialCardId={cardId} onCardChange={onCardChange} {...actions} />
      ) : view === "graph" ? (
        <ReportGraph
          report={report}
          baseHref={baseHref}
          path={graphPath}
          cardId={graphCard}
          onChange={onGraphChange}
          toolbar={<GraphModes view="graph" onChange={onViewChange} />}
          {...actions}
        />
      ) : (
        <SourceMapView
          report={report}
          focusId={focusId}
          onFocusChange={onFocusChange}
          cardIds={cardIds}
          onOpenCard={onOpenCard}
          onOpenClaim={actions.onOpenClaim}
          toolbar={<GraphModes view="web" onChange={onViewChange} />}
        />
      )}
    </m.div>
  );
}
