"use client";

import {
  ArrowRight,
  BookOpen,
  Check,
  CircleCheck,
  Copy,
  ExternalLink,
  FileText,
  Network,
  Quote,
  Sparkles,
  Swords,
  Waypoints,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { EvidenceBar } from "@/components/anveshan/evidence-bar";
import { TierBadge, TrustLabel, isTrustLabel } from "@/components/anveshan/trust-label";
import { FlipCard, LinkedCards, type Answer, type LinkedItem } from "@/components/explorer/flip-card";
import { Button } from "@/components/ui/button";
import type { components } from "@/lib/api/schema";
import { labelExplanation } from "@/lib/report";
import { cardLabel, claimEvidence, linkMeaning, numbersText, relatedCards, type Card, type SourceNode } from "@/lib/report-cards";
import { quizContext, quizFor, type Quiz } from "@/lib/report-quiz";
import { cn } from "@/lib/utils";

type Report = components["schemas"]["ReportView"];

export type ExplorerActions = {
  /** Open a claim's exact passage in the report (signed-in Report Studio only). */
  onOpenClaim?: (claimId: string) => void;
  /** Jump to a section in the reading view. */
  onReadSection?: (sectionId: string) => void;
  /** Show a card on the report graph. */
  onShowInGraph?: (cardId: string) => void;
  /** Show a source or link on the source web ("" = the whole web). */
  onShowOnWeb?: (focusId: string) => void;
};

export const EYEBROW: Record<Card["kind"], string> = {
  OVERVIEW: "Start here",
  SECTION: "One part of the report",
  CLAIM: "Fact check",
  LINK: "Do sources agree?",
  SOURCE: "Meet a source",
};

/** The icon a card wears in "Linked cards" chips. */
export function cardIcon(card: Card) {
  switch (card.kind) {
    case "OVERVIEW":
      return Sparkles;
    case "SECTION":
      return BookOpen;
    case "CLAIM":
      return Quote;
    case "LINK":
      return card.link.kind === "CONTRADICTS" ? Swords : CircleCheck;
    case "SOURCE":
      return FileText;
  }
}

/** The cards this one links to, as chips ("Linked cards"). */
export function linkedItems(card: Card, index: Map<string, Card>, nodes: Map<string, SourceNode>): LinkedItem[] {
  return relatedCards(card, index).map((c) => ({ id: c.id, label: cardLabel(c, nodes), Icon: cardIcon(c) }));
}

/** Copies a link to the clipboard and says so for two seconds. */
export function useCopyLink() {
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = useCallback((href: string, key: string) => {
    void navigator.clipboard?.writeText(window.location.origin + href);
    setCopied(key);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied((c) => (c === key ? null : c)), 2000);
  }, []);
  return { copied, copy };
}

export function CopyLinkButton({ copied, onCopy, className }: { copied: boolean; onCopy: () => void; className?: string }) {
  return (
    <Button size="sm" variant="ghost" className={className} onClick={onCopy} aria-label="Copy a link to this card">
      {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
      {copied ? "Link copied" : "Copy link"}
    </Button>
  );
}

export function SourcePill({ node, className }: { node: SourceNode | undefined; className?: string }) {
  if (!node) return null;
  return (
    <span className={cn("glass inline-flex max-w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-body-sm", className)}>
      {node.numbers.length > 0 && <span className="shrink-0 font-mono text-micro font-medium">{numbersText(node.numbers)}</span>}
      <span className="truncate font-medium">{node.title}</span>
    </span>
  );
}

/** The question side of a report card. Sizes follow the card's own width (deck or side panel). */
export function ReportFront({ card, nodes, prompt }: { card: Card; nodes: Map<string, SourceNode>; /** Fill-in-the-blank: shown instead of the claim. */ prompt?: string }) {
  switch (card.kind) {
    case "OVERVIEW":
      return (
        <>
          <h3 className="font-display text-heading-lg font-semibold leading-tight @2xl:text-display-lg">{card.title}</h3>
          <dl className="mt-6 grid grid-cols-3 gap-3">
            {(
              [
                [card.sources, "sources"],
                [card.claims, "claims checked"],
                [card.sections, "parts"],
              ] as const
            ).map(([n, w]) => (
              <div key={w} className="glass rounded-lg p-3">
                <dt className="tabular font-display text-heading-lg font-semibold">{n}</dt>
                <dd className="text-caption text-muted-foreground">{w}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-6 text-body text-muted-foreground">
            No time to read it all? Go through these cards. They walk you through every part, the claims that matter, and how the sources agree or disagree.
          </p>
        </>
      );
    case "SECTION":
      return (
        <>
          <p className="tabular font-mono text-caption text-primary">
            Part {card.index} of {card.total}
          </p>
          <h3 className="mt-2 font-display text-heading-md font-semibold @2xl:text-heading-lg">{card.title}</h3>
          <p className="mt-4 text-body text-muted-foreground">Read the title, think what this part is about, then answer below.</p>
          {card.sourceIds.length > 0 && (
            <p className="mt-4 text-caption text-subtle-foreground">
              Built on {card.sourceIds.length} source{card.sourceIds.length === 1 ? "" : "s"}
            </p>
          )}
        </>
      );
    case "CLAIM":
      return (
        <>
          <p className="flex items-center gap-2 font-mono text-caption text-subtle-foreground">
            <Quote aria-hidden className="size-3.5" /> The report says {numbersText(card.numbers)}
          </p>
          <p className="mt-3 font-display text-heading-sm font-semibold @2xl:text-heading-md">{prompt ?? card.text}</p>
          {/* "Which source?" questions must not show the answer on the front. */}
          {prompt && (
            <>
              <p className="mt-3 text-caption text-muted-foreground">from</p>
              <SourcePill node={nodes.get(card.sourceId)} className="mt-1 self-start" />
            </>
          )}
        </>
      );
    case "LINK":
      return (
        <>
          <div className="flex flex-col items-start gap-2 @lg:flex-row @lg:items-center">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="shrink-0 text-caption font-semibold text-subtle-foreground">Source 1</span>
              <SourcePill node={nodes.get(card.link.from)} />
            </span>
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-primary font-mono text-body font-semibold text-primary">
              ?
            </span>
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="shrink-0 text-caption font-semibold text-subtle-foreground">Source 2</span>
              <SourcePill node={nodes.get(card.link.to)} />
            </span>
          </div>
          <p className="mt-5 text-caption text-muted-foreground">Source 2 said:</p>
          <p className="mt-1 text-body font-medium">“{card.claimText}”</p>
        </>
      );
    case "SOURCE":
      return (
        <>
          <p className="font-mono text-caption text-subtle-foreground">Cited as {numbersText(card.node.numbers) || "—"}</p>
          <h3 className="mt-2 font-display text-heading-md font-semibold @2xl:text-heading-lg">{card.node.title}</h3>
          {card.node.site && <p className="mt-1 text-body-sm text-muted-foreground">{card.node.site}</p>}
        </>
      );
  }
}

/** The answer side of a report card: the evidence, in the report's own data. */
export function ReportBack({ card, report, nodes }: { card: Card; report: Report; nodes: Map<string, SourceNode> }) {
  const sources = report.sources ?? {};
  switch (card.kind) {
    case "OVERVIEW":
      return (
        <>
          <p className="text-body-sm font-semibold">How much of it holds up</p>
          <EvidenceBar className="mt-2" counts={card.counts} />
          {card.findings.length > 0 && (
            <>
              <p className="mt-5 text-body-sm font-semibold">What it found</p>
              <ol className="mt-2 space-y-2">
                {card.findings.map((f, i) => (
                  <li key={i} className="flex gap-3 text-body-sm">
                    <span className="tabular font-mono text-caption text-primary">{String(i + 1).padStart(2, "0")}</span>
                    {f}
                  </li>
                ))}
              </ol>
            </>
          )}
        </>
      );
    case "SECTION":
      return (
        <>
          <h3 className="font-display text-heading-md font-semibold">{card.title}</h3>
          <p className="mt-3 text-body">{card.gist}</p>
          {card.sourceIds.length > 0 && (
            <div className="mt-auto pt-5">
              <p className="text-caption text-subtle-foreground">Sources behind this part</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {card.sourceIds.slice(0, 6).map((id) => (
                  <SourcePill key={id} node={nodes.get(id)} className="max-w-64" />
                ))}
              </div>
            </div>
          )}
        </>
      );
    case "CLAIM": {
      const claim = report.claims?.[card.claimId];
      return (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {isTrustLabel(card.label) && <TrustLabel label={card.label} />}
            <span className="font-mono text-caption text-subtle-foreground">{numbersText(card.numbers)}</span>
          </div>
          <p className="mt-3 text-body-sm text-muted-foreground">{labelExplanation(card.label, claimEvidence(claim, sources))}</p>
          <SourceProof claimId={card.claimId} report={report} nodes={nodes} />
          <div className="mt-4 grid gap-3 @lg:grid-cols-2">
            <SourceList icon={<CircleCheck aria-hidden className="size-3.5 text-trust-supported" />} word="Also says so" ids={card.supports} nodes={nodes} />
            <SourceList icon={<Swords aria-hidden className="size-3.5 text-trust-conflict" />} word="Says the opposite" ids={card.contradicts} nodes={nodes} />
          </div>
        </>
      );
    }
    case "LINK": {
      const from = nodes.get(card.link.from);
      const to = nodes.get(card.link.to);
      const supports = card.link.kind === "SUPPORTS";
      return (
        <>
          <div className="flex flex-col items-start gap-2 @lg:flex-row @lg:items-center">
            <SourcePill node={from} />
            <span
              className={cn(
                "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-caption font-semibold",
                supports ? "bg-trust-supported-bg text-trust-supported" : "bg-trust-conflict-bg text-trust-conflict",
              )}
            >
              {supports ? <CircleCheck aria-hidden className="size-3.5" /> : <Swords aria-hidden className="size-3.5" />}
              {supports ? "supports" : "contradicts"}
              <ArrowRight aria-hidden className="size-3.5" />
            </span>
            <SourcePill node={to} />
          </div>
          <p className="mt-4 text-body font-medium">“{card.claimText}”</p>
          <p className="glass mt-3 rounded-lg p-3 text-body-sm">
            <span className="font-semibold">Why it matters: </span>
            {linkMeaning(card.link.kind, from?.tier ?? "", to?.tier ?? "")}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <TierBadge tier={from?.tier} reason={sources[card.link.from]?.credibilityReason} />
            <TierBadge tier={to?.tier} reason={sources[card.link.to]?.credibilityReason} />
          </div>
          {card.link.claimIds.length > 1 && (
            <p className="mt-3 text-caption text-subtle-foreground">They are linked on {card.link.claimIds.length} claims in this report.</p>
          )}
        </>
      );
    }
    case "SOURCE": {
      const s = sources[card.sourceId];
      return (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <TierBadge tier={card.node.tier} reason={s?.credibilityReason} />
            {s?.publishedAt && <span className="text-caption text-subtle-foreground">Published {s.publishedAt.slice(0, 4)}</span>}
          </div>
          {s?.credibilityReason && <p className="mt-3 text-body-sm text-muted-foreground">{s.credibilityReason}</p>}
          <dl className="mt-4 grid grid-cols-2 gap-3 @lg:grid-cols-4">
            {(
              [
                [card.node.claimCount, "claims it gave"],
                [card.supportsGiven, "it confirmed"],
                [card.contradictionsGiven, "it disputed"],
                [card.linkedTo, "sources linked"],
              ] as const
            ).map(([n, w]) => (
              <div key={w} className="glass rounded-lg p-3">
                <dt className="tabular font-display text-heading-md font-semibold">{n}</dt>
                <dd className="text-caption text-muted-foreground">{w}</dd>
              </div>
            ))}
          </dl>
          {s?.url && /^https?:\/\//.test(s.url) && (
            <a
              href={s.url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              onClick={(e) => e.stopPropagation()}
              className="mt-4 inline-flex items-center gap-1.5 self-start text-body-sm text-primary underline underline-offset-4"
            >
              Open the source <ExternalLink aria-hidden className="size-3.5" />
            </a>
          )}
        </>
      );
    }
  }
}

/**
 * Where an answer comes from: the source (title, site, credibility and why), the exact words it says, and a link to
 * open it. Quote and tier are stored data, never written by a model.
 */
export function SourceProof({ claimId, report, nodes, title = "Where this comes from" }: { claimId: string; report: Report; nodes: Map<string, SourceNode>; title?: string }) {
  const claim = report.claims?.[claimId];
  const sourceId = claim?.sourceId;
  const s = sourceId ? report.sources?.[sourceId] : undefined;
  if (!claim || !sourceId) return null;
  return (
    <div className="glass mt-4 rounded-xl p-4" data-testid="source-proof">
      <p className="font-mono text-micro uppercase text-subtle-foreground">{title}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <SourcePill node={nodes.get(sourceId)} className="max-w-full" />
        <TierBadge tier={s?.credibilityTier} reason={s?.credibilityReason} />
      </div>
      {s?.credibilityReason && <p className="mt-2 text-caption text-muted-foreground">{s.credibilityReason}</p>}
      {claim.quote && (
        <blockquote className="mt-3 border-l-2 border-primary pl-3 text-body-sm italic">
          “{claim.quote}”
          <footer className="mt-1 text-caption not-italic text-subtle-foreground">Exact words from the source</footer>
        </blockquote>
      )}
      {s?.url && /^https?:\/\//.test(s.url) && (
        <a
          href={s.url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          onClick={(e) => e.stopPropagation()}
          className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-body-sm text-primary underline underline-offset-4"
        >
          Open the source <ExternalLink aria-hidden className="size-3.5" />
        </a>
      )}
    </div>
  );
}

/** Proof for quiz answers on cards whose back doesn't already show the claim's source (claims show it themselves). */
export function QuizProof({ quiz, card, report, nodes }: { quiz: Quiz | null; card: Card; report: Report; nodes: Map<string, SourceNode> }) {
  if (!quiz?.proofClaimId || card.kind === "CLAIM") return null;
  return <SourceProof claimId={quiz.proofClaimId} report={report} nodes={nodes} title="The answer, and where it comes from" />;
}

function SourceList({ icon, word, ids, nodes }: { icon: ReactNode; word: string; ids: string[]; nodes: Map<string, SourceNode> }) {
  return (
    <div className="glass rounded-lg p-3">
      <p className="flex items-center gap-1.5 text-caption font-medium">
        {icon} {word}
      </p>
      {ids.length ? (
        <ul className="mt-2 space-y-1">
          {ids.slice(0, 4).map((id) => (
            <li key={id} className="truncate text-body-sm">
              <span className="font-mono text-micro">{numbersText(nodes.get(id)?.numbers ?? [])}</span> {nodes.get(id)?.title}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-body-sm text-subtle-foreground">No other source</p>
      )}
    </div>
  );
}

/** Ways out of a card: into the report, onto the graph, onto the source web (whatever the page offers). */
export function ReportCardActions({ card, here, onOpenClaim, onReadSection, onShowInGraph, onShowOnWeb }: { card: Card; here: "deck" | "graph" } & ExplorerActions) {
  return (
    <>
      {card.kind === "SECTION" && onReadSection && card.sectionId && (
        <Button size="sm" variant="secondary" onClick={() => onReadSection(card.sectionId)}>
          <BookOpen aria-hidden /> Read this part
        </Button>
      )}
      {(card.kind === "CLAIM" || card.kind === "LINK") && onOpenClaim && (
        <Button size="sm" variant="secondary" onClick={() => onOpenClaim(card.claimId)}>
          <BookOpen aria-hidden /> See it in the report
        </Button>
      )}
      {here === "deck" && onShowInGraph && (
        <Button size="sm" variant="secondary" onClick={() => onShowInGraph(card.id)}>
          <Waypoints aria-hidden /> Show in graph
        </Button>
      )}
      {(card.kind === "LINK" || card.kind === "SOURCE") && onShowOnWeb && (
        <Button size="sm" variant="secondary" onClick={() => onShowOnWeb(card.kind === "LINK" ? card.link.id : card.sourceId)}>
          <Network aria-hidden /> Source web
        </Button>
      )}
    </>
  );
}

type ReportCardPanelProps = ExplorerActions & {
  card: Card;
  report: Report;
  nodes: Map<string, SourceNode>;
  index: Map<string, Card>;
  answer?: Answer;
  streak: number;
  onAnswer: (cardId: string, pick: string, correct: boolean) => void;
  /** Follow a linked card. */
  onGo: (cardId: string) => void;
  /** This card's own link, for "Copy link". */
  href: string;
};

/** One report flashcard beside the graph: the same card as in the deck, with its quiz, answer and linked cards. */
export function ReportCardPanel({ card, report, nodes, index, answer, streak, onAnswer, onGo, href, ...actions }: ReportCardPanelProps) {
  const [flipped, setFlipped] = useState(!!answer);
  const { copied, copy } = useCopyLink();
  const ctx = useMemo(() => quizContext(report), [report]);
  const quiz = quizFor(card, ctx);
  return (
    <FlipCard
      size="panel"
      eyebrow={EYEBROW[card.kind]}
      front={<ReportFront card={card} nodes={nodes} prompt={quiz?.prompt} />}
      back={
        <>
          <QuizProof quiz={quiz} card={card} report={report} nodes={nodes} />
          <ReportBack card={card} report={report} nodes={nodes} />
          <LinkedCards items={linkedItems(card, index, nodes)} onGo={onGo} />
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
      footer={
        <>
          <ReportCardActions card={card} here="graph" {...actions} />
          <CopyLinkButton className="ml-auto" copied={copied === card.id} onCopy={() => copy(href, card.id)} />
        </>
      }
    />
  );
}
