"use client";

import { ArrowRight, BookOpen, CircleCheck, Layers, Link2, Swords } from "lucide-react";
import * as m from "motion/react-m";
import { useMemo, useState, useSyncExternalStore, type ReactNode } from "react";

import { TierBadge } from "@/components/anveshan/trust-label";
import { Button } from "@/components/ui/button";
import type { components } from "@/lib/api/schema";
import { linkMeaning, numbersText, sourceCardId, sourceMap, type LinkKind, type SourceLink, type SourceNode } from "@/lib/report-cards";
import { cn } from "@/lib/utils";

type Report = components["schemas"]["ReportView"];

type SourceMapViewProps = {
  report: Report;
  /** A source id or link id to select first (from `?focus=`). */
  focusId?: string | null;
  onFocusChange?: (id: string | null) => void;
  /** Ids of every flashcard of the report, so "Open its flashcard" only shows when there is one. */
  cardIds: Set<string>;
  onOpenCard: (cardId: string) => void;
  onOpenClaim?: (claimId: string) => void;
  /** Controls for the top bar (the graph's view switch). */
  toolbar?: ReactNode;
};

const KIND: Record<LinkKind, { word: string; Icon: typeof CircleCheck; stroke: string; fill: string; dash?: string; chip: string }> = {
  SUPPORTS: { word: "Agree", Icon: CircleCheck, stroke: "stroke-trust-supported", fill: "fill-trust-supported", chip: "bg-trust-supported-bg text-trust-supported" },
  CONTRADICTS: { word: "Disagree", Icon: Swords, stroke: "stroke-trust-conflict", fill: "fill-trust-conflict", dash: "7 4", chip: "bg-trust-conflict-bg text-trust-conflict" },
  CO_CITED: { word: "Used together", Icon: Link2, stroke: "stroke-border-strong", fill: "fill-border-strong", dash: "2 5", chip: "bg-surface-2 text-muted-foreground" },
};

const TIER_RING: Record<string, string> = {
  HIGH: "stroke-trust-supported",
  MEDIUM: "stroke-primary",
  LOW: "stroke-trust-weak",
};

/** Per screen: smallest ring radius and longest label. A phone keeps both small so words stay readable when scaled down. */
export const WIDE = { minR: 170, label: 26 };
export const PHONE = { minR: 100, label: 14 };
type Canvas = typeof WIDE;
/** Approx. px per label character (caption size) — reserves room for names outside the ring. */
export const CHAR = 6.6;

const PHONE_QUERY = "(max-width: 639px)";
function usePhone() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(PHONE_QUERY);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(PHONE_QUERY).matches,
    () => false,
  );
}

type Placed = SourceNode & { x: number; y: number; r: number; a: number };
type Web = { nodes: Placed[]; W: number; H: number };

/**
 * Sources on a ring, most-cited first from the top, so the same report always draws the same picture. The ring grows
 * with the number of sources so neighbouring circles never touch, circles get smaller when there are many, and the
 * canvas keeps room around the ring for the names (they sit outside it, pointing away from the centre).
 */
export function layout(nodes: SourceNode[], { minR, label }: Canvas): Web {
  const n = nodes.length;
  const cap = n <= 12 ? 30 : n <= 20 ? 22 : 17;
  const R = Math.max(minR, (n * (2 * cap + 10)) / (2 * Math.PI));
  const mx = label * CHAR + 12;
  const W = Math.round(2 * (R + cap + mx));
  const H = Math.round(2 * (R + cap + 34));
  const cx = W / 2;
  const cy = H / 2;
  const placed = nodes.map((node, i) => {
    const a = -Math.PI / 2 + (i / Math.max(1, n)) * Math.PI * 2;
    const r = Math.min(cap, 12 + 3.5 * Math.sqrt(node.claimCount));
    return n === 1 ? { ...node, x: cx, y: cy, r, a } : { ...node, x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R, r, a };
  });
  return { nodes: placed, W, H };
}

/** Where a name goes: just outside its circle, away from the ring's centre, anchored so it grows outward. */
export function labelAt(p: Placed) {
  const cos = Math.cos(p.a);
  const sin = Math.sin(p.a);
  const d = p.r + 8;
  const anchor = cos > 0.35 ? "start" : cos < -0.35 ? "end" : "middle";
  const dy = sin > 0.35 ? 12 : sin < -0.35 ? -4 : 4;
  return { x: p.x + cos * d, y: p.y + sin * d + dy, anchor } as const;
}

/** A gently bent line from the edge of one circle to the edge of the other (arrow tip lands on the border). */
function curve(a: Placed, b: Placed): string {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const sx = a.x + ux * (a.r + 3);
  const sy = a.y + uy * (a.r + 3);
  const ex = b.x - ux * (b.r + 7);
  const ey = b.y - uy * (b.r + 7);
  const mx = (sx + ex) / 2 - uy * len * 0.12;
  const my = (sy + ey) / 2 + ux * len * 0.12;
  return `M ${sx} ${sy} Q ${mx} ${my} ${ex} ${ey}`;
}

/**
 * Report Explorer → Graph → Source web (S-08): every source as a circle (size = claims it gave, ring = credibility), and lines
 * for how they connect — one checked the other's claim and agreed (Supports), disagreed (Contradicts), or the report
 * used both in the same part (Cited together). Click a circle or a line for its story; everything has a word, not
 * only a colour, and the same links are listed in words below.
 */
export function SourceMapView({ report, focusId, onFocusChange, cardIds, onOpenCard, onOpenClaim, toolbar }: SourceMapViewProps) {
  const map = useMemo(() => sourceMap(report), [report]);
  const canvas = usePhone() ? PHONE : WIDE;
  const web = useMemo(() => layout(map.nodes, canvas), [map.nodes, canvas]);
  const { W, H, nodes: placed } = web;
  const byId = useMemo(() => new Map(placed.map((p) => [p.id, p])), [placed]);
  const [shown, setShown] = useState<Record<LinkKind, boolean>>({ SUPPORTS: true, CONTRADICTS: true, CO_CITED: false });
  const [selected, setSelected] = useState<string | null>(focusId && (byId.has(focusId) || map.links.some((l) => l.id === focusId)) ? focusId : null);
  const [hover, setHover] = useState<string | null>(null);

  const select = (id: string | null) => {
    const next = id === selected ? null : id;
    setSelected(next);
    onFocusChange?.(next);
  };

  const links = map.links.filter((l) => shown[l.kind] && byId.has(l.from) && byId.has(l.to));
  const active = hover ?? selected;
  const activeLink = map.links.find((l) => l.id === active);
  const near = new Set<string>();
  if (active && byId.has(active)) {
    near.add(active);
    links.forEach((l) => (l.from === active || l.to === active) && (near.add(l.from), near.add(l.to)));
  } else if (activeLink) {
    near.add(activeLink.from).add(activeLink.to);
  }
  const dim = (id: string) => active !== null && near.size > 0 && !near.has(id);
  const linkDim = (l: SourceLink) => active !== null && (activeLink ? activeLink.id !== l.id : !(l.from === active || l.to === active));

  const counts = { SUPPORTS: 0, CONTRADICTS: 0, CO_CITED: 0 } as Record<LinkKind, number>;
  map.links.forEach((l) => counts[l.kind]++);
  const claims = report.claims ?? {};
  const sources = report.sources ?? {};
  const [showAll, setShowAll] = useState(false);
  /** The list below: disagreements first (what a reader must check), then agreements; "used together" is left to the map. */
  const listed = map.links
    .filter((l) => l.kind !== "CO_CITED")
    .sort((a, b) => (a.kind === b.kind ? b.claimIds.length - a.claimIds.length : a.kind === "CONTRADICTS" ? -1 : 1));

  if (map.nodes.length === 0) {
    return (
      <section aria-label="Source web" className="stage rounded-3xl border border-glass-border p-4 md:p-5">
        {toolbar}
        <p className="glass mx-auto mt-6 max-w-xl rounded-2xl p-6 text-center text-body-sm text-muted-foreground">This report doesn&apos;t cite any sources yet.</p>
      </section>
    );
  }

  return (
    <section aria-label="Source web" className="stage grid grid-cols-[minmax(0,1fr)] gap-5 rounded-3xl border border-glass-border p-4 md:p-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      {toolbar && <div className="lg:col-span-2">{toolbar}</div>}
      <Summary sources={map.nodes.length} agree={counts.SUPPORTS} disagree={counts.CONTRADICTS} />
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Show links">
          {(Object.keys(KIND) as LinkKind[]).map((k) => {
            const K = KIND[k];
            return (
              <button
                key={k}
                type="button"
                aria-pressed={shown[k]}
                onClick={() => setShown((s) => ({ ...s, [k]: !s[k] }))}
                className={cn(
                  "glass inline-flex h-8 items-center gap-2 rounded-full px-3 text-caption font-medium transition-opacity duration-150 max-sm:h-10",
                  !shown[k] && "opacity-50",
                )}
              >
                <svg aria-hidden width="22" height="6" className="shrink-0">
                  <line x1="1" y1="3" x2="21" y2="3" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={K.dash} className={K.stroke} />
                </svg>
                <K.Icon aria-hidden className="size-3.5" />
                {K.word}
                <span className="tabular font-mono text-micro text-subtle-foreground">{counts[k]}</span>
              </button>
            );
          })}
          <span className="ml-auto text-caption text-subtle-foreground max-sm:hidden">Bigger circle = the report used it more</span>
        </div>

        <div className="glass mt-4 overflow-hidden rounded-2xl">
          <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`Map of ${map.nodes.length} sources and ${map.links.length} connections`} onClick={() => select(null)}>
            <defs>
              {(Object.keys(KIND) as LinkKind[]).map((k) => (
                <marker key={k} id={`arrow-${k}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" className={KIND[k].fill} />
                </marker>
              ))}
            </defs>

            {links.map((l, i) => {
              const a = byId.get(l.from)!;
              const b = byId.get(l.to)!;
              const K = KIND[l.kind];
              const on = active === l.id;
              const d = curve(a, b);
              return (
                <g key={l.id} className={cn("transition-opacity duration-200", linkDim(l) && "opacity-15")}>
                  <m.path
                    d={d}
                    fill="none"
                    strokeWidth={on ? 4 : 2 + Math.min(2, l.claimIds.length * 0.5)}
                    strokeLinecap="round"
                    strokeDasharray={K.dash}
                    markerEnd={l.kind === "CO_CITED" ? undefined : `url(#arrow-${l.kind})`}
                    className={K.stroke}
                    // pathLength drawing rewrites the dash pattern, so dashed kinds (Contradicts, Cited together) fade in instead
                    initial={K.dash ? { opacity: 0 } : { pathLength: 0, opacity: 0 }}
                    animate={K.dash ? { opacity: 1 } : { pathLength: 1, opacity: 1 }}
                    transition={{ duration: 0.7, delay: 0.25 + i * 0.04, ease: "easeOut" }}
                  />
                  {/* wide invisible hit area so thin lines are easy to click */}
                  <path
                    d={d}
                    fill="none"
                    strokeWidth="16"
                    className="cursor-pointer stroke-transparent outline-none focus-visible:stroke-ring focus-visible:[stroke-opacity:0.3]"
                    role="button"
                    tabIndex={0}
                    aria-label={`${a.title} ${K.word.toLowerCase()} ${b.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      select(l.id);
                    }}
                    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), select(l.id))}
                    onMouseEnter={() => setHover(l.id)}
                    onMouseLeave={() => setHover(null)}
                  />
                </g>
              );
            })}

            {placed.map((n, i) => {
              const on = active === n.id;
              // Few sources: every name. Many: only the circle in focus, so names never pile on each other.
              const showLabel = placed.length <= (canvas === PHONE ? 8 : 12) || on || selected === n.id;
              const at = labelAt(n);
              return (
                <m.g
                  key={n.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${n.title}, ${n.tier ? `${n.tier.toLowerCase()} credibility, ` : ""}cited as ${numbersText(n.numbers) || "none"}`}
                  aria-pressed={selected === n.id}
                  className={cn("cursor-pointer outline-none transition-opacity duration-200 focus-visible:[&>circle:first-child]:stroke-ring", dim(n.id) && "opacity-25")}
                  style={{ transformBox: "fill-box", transformOrigin: "center" }}
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 260, damping: 18, delay: i * 0.035 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    select(n.id);
                  }}
                  onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), select(n.id))}
                  onMouseEnter={() => setHover(n.id)}
                  onMouseLeave={() => setHover(null)}
                >
                  {(on || selected === n.id) && <circle cx={n.x} cy={n.y} r={n.r + 16} className="pointer-events-none fill-glow" />}
                  <circle cx={n.x} cy={n.y} r={n.r + (on ? 4 : 0)} strokeWidth={on ? 4 : 3} className={cn("fill-surface transition-all duration-200", TIER_RING[n.tier] ?? "stroke-border-strong")} />
                  <text x={n.x} y={n.y} textAnchor="middle" dominantBaseline="central" className="pointer-events-none fill-foreground font-mono text-micro font-semibold">
                    {n.numbers[0] ?? "•"}
                  </text>
                  {showLabel && (
                    <text
                      x={at.x}
                      y={at.y}
                      textAnchor={at.anchor}
                      className="pointer-events-none fill-muted-foreground text-caption"
                    >
                      {n.title.length > canvas.label ? `${n.title.slice(0, canvas.label - 1)}…` : n.title}
                    </text>
                  )}
                </m.g>
              );
            })}
          </svg>
        </div>
        <p className="mt-2 text-caption text-subtle-foreground">
          <span className="font-medium text-foreground">Tip:</span> tap a circle to see one source&apos;s friends and rivals, or tap a line to read the exact claim.
        </p>
      </div>

      <aside aria-label="Details" aria-live="polite" className="lg:sticky lg:top-20 lg:self-start">
        <m.div
          key={selected ?? "none"}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
          className="glass-strong rounded-2xl p-5"
        >
          {selected && byId.has(selected) ? (
            <SourceDetail
              node={byId.get(selected)!}
              reason={sources[selected]?.credibilityReason}
              links={map.links.filter((l) => l.from === selected || l.to === selected)}
              byId={byId}
              onSelect={select}
              onOpenCard={cardIds.has(sourceCardId(selected)) ? () => onOpenCard(sourceCardId(selected)) : undefined}
            />
          ) : selected && map.links.some((l) => l.id === selected) ? (
            <LinkDetail
              link={map.links.find((l) => l.id === selected)!}
              byId={byId}
              claims={claims}
              onOpenClaim={onOpenClaim}
              onOpenCard={cardIds.has(selected) ? () => onOpenCard(selected) : undefined}
            />
          ) : (
            <Guide map={map} byId={byId} onSelect={select} onOpenCard={() => onOpenCard("overview")} />
          )}
        </m.div>
      </aside>

      {listed.length > 0 && (
        <div className="glass rounded-xl p-4 lg:col-span-2">
          <p className="text-body-sm font-semibold">The same, as a simple list</p>
          <p className="text-caption text-subtle-foreground">Disagreements first: those are the facts worth a second look.</p>
          <ul className="mt-3 divide-y divide-border">
            {(showAll ? listed : listed.slice(0, 6)).map((l) => (
              <li key={l.id}>
                <button type="button" onClick={() => select(l.id)} className="flex w-full items-start gap-3 py-2.5 text-left text-body-sm hover:text-primary">
                  <KindChip kind={l.kind} />
                  <LinkSentence link={l} byId={byId} />
                </button>
              </li>
            ))}
          </ul>
          {listed.length > 6 && (
            <Button size="sm" variant="ghost" className="mt-2" onClick={() => setShowAll((v) => !v)}>
              {showAll ? "Show less" : `Show all ${listed.length}`}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

/** Source titles can be a whole sentence; one line is enough to recognise them (full title on hover). */
function shortTitle(t: string, max = 60) {
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

/** One-glance answer before the map: how many sources, how often they agree and disagree, and what that means. */
function Summary({ sources, agree, disagree }: { sources: number; agree: number; disagree: number }) {
  const checked = agree + disagree;
  const verdict =
    checked === 0
      ? "No source checked another one, so each fact rests on its own source."
      : disagree === 0
        ? "The sources agree with each other. That makes this report easier to trust."
        : disagree <= agree
          ? "Mostly agreement, with a few disagreements worth a look (red below)."
          : "Sources often disagree here. Read the red ones before you rely on a fact.";
  const tiles = [
    { n: sources, word: sources === 1 ? "source read" : "sources read", ink: "text-foreground" },
    { n: agree, word: agree === 1 ? "time they agree" : "times they agree", ink: "text-trust-supported" },
    { n: disagree, word: disagree === 1 ? "time they disagree" : "times they disagree", ink: "text-trust-conflict" },
  ];
  return (
    <div className="glass rounded-2xl p-4 md:p-5 lg:col-span-2">
      <p className="text-body font-semibold">{verdict}</p>
      <dl className="mt-3 grid grid-cols-3 gap-3">
        {tiles.map((t) => (
          <div key={t.word}>
            <dt className={cn("tabular font-display text-heading-lg font-semibold", t.ink)}>{t.n}</dt>
            <dd className="text-caption text-muted-foreground">{t.word}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function KindChip({ kind }: { kind: LinkKind }) {
  const K = KIND[kind];
  return (
    <span className={cn("inline-flex h-6 shrink-0 items-center gap-1 rounded-sm px-2 text-caption font-medium", K.chip)}>
      <K.Icon aria-hidden className="size-3.5" />
      {K.word}
    </span>
  );
}

function LinkSentence({ link, byId }: { link: SourceLink; byId: Map<string, Placed> }) {
  const a = byId.get(link.from);
  const b = byId.get(link.to);
  const tag = (n: Placed | undefined) => (
    <span className="font-medium" title={n?.title}>
      {numbersText(n?.numbers ?? [])} {shortTitle(n?.title ?? "")}
    </span>
  );
  if (link.kind === "CO_CITED")
    return (
      <span>
        {tag(a)} and {tag(b)} are cited together in {link.sectionTitles.join(", ") || "the report"}.
      </span>
    );
  return (
    <span>
      {tag(a)} {link.kind === "SUPPORTS" ? "agrees with" : "disagrees with"} {tag(b)} on {link.claimIds.length} fact{link.claimIds.length === 1 ? "" : "s"}.
    </span>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <p className="font-mono text-micro uppercase text-subtle-foreground">{title}</p>
      {children}
    </>
  );
}

function Guide({ map, byId, onSelect, onOpenCard }: { map: ReturnType<typeof sourceMap>; byId: Map<string, Placed>; onSelect: (id: string) => void; onOpenCard: () => void }) {
  const fights = map.links.filter((l) => l.kind === "CONTRADICTS").slice(0, 3);
  const hub = [...map.nodes].sort((a, b) => b.claimCount - a.claimCount)[0];
  return (
    <Panel title="How to read this web">
      <p className="mt-2 text-body-sm text-muted-foreground">
        Each circle is one source the report read. A <span className="font-medium text-trust-supported">green line</span> means two sources say the same thing. A <span className="font-medium text-trust-conflict">red dashed line</span> means they disagree.
      </p>
      {hub && (
        <button type="button" onClick={() => onSelect(hub.id)} className="glass mt-4 block w-full rounded-lg p-3 text-left transition-colors duration-150 hover:bg-primary-soft">
          <span className="text-caption text-subtle-foreground">The report leans most on</span>
          <span className="mt-0.5 block truncate text-body-sm font-semibold">
            {numbersText(hub.numbers)} {hub.title}
          </span>
        </button>
      )}
      {fights.length > 0 && (
        <>
          <p className="mt-4 flex items-center gap-1.5 text-caption font-medium">
            <Swords aria-hidden className="size-3.5 text-trust-conflict" /> Where sources disagree
          </p>
          <ul className="mt-2 space-y-1.5">
            {fights.map((l) => (
              <li key={l.id}>
                <button type="button" onClick={() => onSelect(l.id)} className="text-left text-body-sm hover:text-primary">
                  <LinkSentence link={l} byId={byId} />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {map.links.length === 0 && <p className="mt-4 text-body-sm text-muted-foreground">No source checked another one yet: each claim here rests on the source it came from.</p>}
      <Button size="sm" variant="primary" className="mt-5" onClick={onOpenCard}>
        <Layers aria-hidden /> Learn it with flashcards
      </Button>
    </Panel>
  );
}

function SourceDetail({
  node,
  reason,
  links,
  byId,
  onSelect,
  onOpenCard,
}: {
  node: Placed;
  reason?: string;
  links: SourceLink[];
  byId: Map<string, Placed>;
  onSelect: (id: string) => void;
  onOpenCard?: () => void;
}) {
  return (
    <Panel title={`Source ${numbersText(node.numbers)}`}>
      <p className="mt-2 font-display text-heading-sm font-semibold">{node.title}</p>
      {node.site && <p className="text-caption text-subtle-foreground">{node.site}</p>}
      <div className="mt-3">
        <TierBadge tier={node.tier} reason={reason} />
      </div>
      <p className="mt-3 text-body-sm text-muted-foreground">
        Gave {node.claimCount} claim{node.claimCount === 1 ? "" : "s"} to the report and is linked to {links.length} other source{links.length === 1 ? "" : "s"}.
      </p>
      {links.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {links.slice(0, 8).map((l) => {
            const other = byId.get(l.from === node.id ? l.to : l.from);
            return (
              <li key={l.id}>
                <button type="button" onClick={() => onSelect(l.id)} className="flex w-full items-center gap-2 rounded-md p-1.5 text-left text-body-sm hover:bg-surface-2">
                  <KindChip kind={l.kind} />
                  {l.kind !== "CO_CITED" && <ArrowRight aria-hidden className={cn("size-3.5 shrink-0 text-subtle-foreground", l.to === node.id && "rotate-180")} />}
                  <span className="truncate">{other?.title}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {onOpenCard && (
        <Button size="sm" variant="primary" className="mt-4" onClick={onOpenCard}>
          <Layers aria-hidden /> Open its flashcard
        </Button>
      )}
    </Panel>
  );
}

function LinkDetail({
  link,
  byId,
  claims,
  onOpenClaim,
  onOpenCard,
}: {
  link: SourceLink;
  byId: Map<string, Placed>;
  claims: Record<string, { text?: string }>;
  onOpenClaim?: (claimId: string) => void;
  onOpenCard?: () => void;
}) {
  const a = byId.get(link.from);
  const b = byId.get(link.to);
  return (
    <Panel title="Connection">
      <div className="mt-3 space-y-2">
        <p className="truncate text-body-sm font-semibold">
          <span className="font-mono text-micro">{numbersText(a?.numbers ?? [])}</span> {a?.title}
        </p>
        <KindChip kind={link.kind} />
        <p className="truncate text-body-sm font-semibold">
          <span className="font-mono text-micro">{numbersText(b?.numbers ?? [])}</span> {b?.title}
        </p>
      </div>
      <p className="glass mt-4 rounded-lg p-3 text-body-sm">
        <span className="font-semibold">Why it matters: </span>
        {linkMeaning(link.kind, a?.tier ?? "", b?.tier ?? "")}
      </p>
      {link.claimIds.length > 0 && (
        <>
          <p className="mt-4 text-caption font-medium">On {link.claimIds.length === 1 ? "this claim" : `these ${link.claimIds.length} claims`}</p>
          <ul className="mt-2 space-y-2">
            {link.claimIds.slice(0, 3).map((id) => (
              <li key={id} className="text-body-sm">
                “{claims[id]?.text}”
                {onOpenClaim && (
                  <button type="button" onClick={() => onOpenClaim(id)} className="ml-1 inline-flex items-center gap-1 text-caption text-primary underline underline-offset-4">
                    <BookOpen aria-hidden className="size-3" /> in the report
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {link.kind === "CO_CITED" && link.sectionTitles.length > 0 && (
        <p className="mt-4 text-body-sm text-muted-foreground">Both are used in: {link.sectionTitles.join(", ")}.</p>
      )}
      {onOpenCard && (
        <Button size="sm" variant="primary" className="mt-4" onClick={onOpenCard}>
          <Layers aria-hidden /> Quiz me on this
        </Button>
      )}
    </Panel>
  );
}
