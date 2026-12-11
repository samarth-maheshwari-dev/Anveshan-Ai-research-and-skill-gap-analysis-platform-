"use client";

import { ChevronLeft, ChevronRight, Maximize2, MousePointerClick, RotateCcw, X, type LucideIcon } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import {
  FLOW,
  columnsFor,
  curve,
  elbow,
  flowLayout,
  neighbours,
  pathTo,
  resolvePath,
  type FlowBox,
  type FlowLink,
  type FlowNode,
  type FlowTone,
} from "@/lib/flow-graph";
import { cn } from "@/lib/utils";

/** Line style per link kind. Every kind also has a word (legend) and an icon (on the card), never colour alone. */
export const LINK_STYLE: Record<FlowLink, { stroke: string; text: string; dash?: string }> = {
  child: { stroke: "stroke-border-strong", text: "text-muted-foreground" },
  origin: { stroke: "stroke-primary", text: "text-primary" },
  supports: { stroke: "stroke-trust-supported", text: "text-trust-supported" },
  contradicts: { stroke: "stroke-trust-conflict", text: "text-trust-conflict", dash: "7 5" },
  prerequisite: { stroke: "stroke-primary", text: "text-primary", dash: "5 5" },
  unlocks: { stroke: "stroke-border-strong", text: "text-muted-foreground", dash: "2 5" },
};

const TONE: Record<FlowTone, { chip: string; bar: string }> = {
  primary: { chip: "bg-primary-soft text-primary", bar: "bg-primary" },
  supported: { chip: "bg-trust-supported-bg text-trust-supported", bar: "bg-trust-supported" },
  weak: { chip: "bg-trust-weak-bg text-trust-weak", bar: "bg-trust-weak" },
  conflict: { chip: "bg-trust-conflict-bg text-trust-conflict", bar: "bg-trust-conflict" },
  none: { chip: "bg-trust-none-bg text-trust-none", bar: "bg-trust-none" },
};

export type FlowLegendItem = { link: FlowLink; word: string; Icon: LucideIcon };
export type FlowStat = { value: string | number; word: string };

type FlowGraphProps = {
  /** What the graph shows, for screen readers ("Report flow", "Skill map"). */
  label: string;
  root: FlowNode;
  /** A word over each column ("Parts", "Claims", "Sources"). */
  columnWords: readonly [string, string, string];
  /** The picked card in each column (ids, column 1 first); missing columns pick their first card. */
  path: readonly string[];
  onSelect: (path: string[]) => void;
  /** The flashcard open beside the graph, if any. */
  openCardId: string | null;
  /** Open a card (and pick the node it sits on, when given), or close it with null. */
  onOpen: (cardId: string | null, path?: string[]) => void;
  renderCard: (cardId: string) => ReactNode;
  /** Icon for each status key on the cards (trust labels, gap statuses …). */
  statusIcons: Record<string, LucideIcon>;
  legend: readonly FlowLegendItem[];
  stats: readonly FlowStat[];
  /** Controls in the top bar (view switch, score). */
  toolbar?: ReactNode;
  empty?: string;
};

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

function toggled(set: ReadonlySet<string>, key: string): ReadonlySet<string> {
  const next = new Set(set);
  if (!next.delete(key)) next.add(key);
  return next;
}

/**
 * The flow graph (Report Explorer → Graph, Skill Gap Analysis → Skill map), drawn like a mind map on a green-lit
 * stage: a glowing orb for the whole, then columns of glass flashcards joined by curved lines. Pick a card to fan out
 * what hangs off it; pick it again to flip it in place; the corner button opens the full flashcard (quiz, answer,
 * linked cards) in a glass panel beside the graph. Keyboard: every card is a button, Escape closes the panel.
 */
export function FlowGraph({
  label,
  root,
  columnWords,
  path,
  onSelect,
  openCardId,
  onOpen,
  renderCard,
  statusIcons,
  legend,
  stats,
  toolbar,
  empty = "Nothing to show yet.",
}: FlowGraphProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const [available, setAvailable] = useState(944);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const [flipped, setFlipped] = useState<ReadonlySet<string>>(() => new Set());

  useEffect(() => {
    const el = scroller.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w) setAvailable(Math.round(w));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const chain = useMemo(() => resolvePath(root, path), [root, path]);
  const columns = useMemo(() => columnsFor(root, chain), [root, chain]);
  const ids = chain.map((n) => n.id);
  const parentId = (col: number) => (col === 0 ? root.id : (chain[col - 1]?.id ?? ""));

  // A column shows all its cards when asked to, or when the picked card sits below the fold.
  const expandedCols = useMemo(() => {
    const s = new Set<number>();
    columns.forEach((c, i) => {
      const parent = i === 0 ? root.id : chain[i - 1]?.id;
      if ((parent && expanded.has(parent)) || (chain[i] && c.indexOf(chain[i]!) >= FLOW.perColumn)) s.add(i);
    });
    return s;
  }, [columns, chain, expanded, root.id]);
  const layout = useMemo(() => flowLayout(root, columns, available, expandedCols), [root, columns, available, expandedCols]);
  const linkIcons = useMemo(() => new Map(legend.map((l) => [l.link, l.Icon])), [legend]);

  const pick = (box: FlowBox) => {
    const { node, col } = box;
    const selected = ids[col] === node.id;
    if (selected || !node.children?.length) setFlipped((f) => toggled(f, `${parentId(col)}>${node.id}`));
    if (selected) return;
    onSelect([...ids.slice(0, col), node.id]);
    // On a narrow screen the graph scrolls sideways: bring this card and its branch into view.
    const el = scroller.current;
    if (el && layout.width > el.clientWidth + 1) el.scrollTo({ left: Math.max(0, box.x - FLOW.pad), behavior: "smooth" });
  };
  const openBox = (box: FlowBox) => box.node.cardId && onOpen(box.node.cardId, [...ids.slice(0, box.col), box.node.id]);

  const isOpen = openCardId !== null;
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onOpen(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onOpen]);
  // Focus moves into the card when it opens and back to where it was when it closes.
  useEffect(() => {
    if (isOpen) {
      const active = document.activeElement;
      if (active instanceof HTMLElement && !panel.current?.contains(active)) returnFocus.current = active;
      panel.current?.focus({ preventScroll: true });
    } else if (returnFocus.current) {
      const el = returnFocus.current;
      returnFocus.current = null;
      if (el.isConnected) el.focus({ preventScroll: true });
    }
  }, [isOpen]);

  // Where the open card sits in the graph, as a trail of short names.
  const trail = useMemo(() => {
    if (!openCardId) return [];
    if (openCardId === root.cardId) return [clip(root.title, 44)];
    const p = pathTo(root, openCardId);
    if (!p) return ["Linked card"];
    const out: string[] = [];
    let n: FlowNode | undefined = root;
    for (const id of p) {
      n = n?.children?.find((k) => k.id === id);
      if (n) out.push(clip(n.title, 22));
    }
    return out;
  }, [openCardId, root]);
  const near = openCardId ? neighbours(columns, openCardId) : null;
  const goNear = (n: FlowNode | undefined) => {
    if (n?.cardId && near) onOpen(n.cardId, [...ids.slice(0, near.col), n.id]);
  };

  // The lines: from each column's parent to every card in it; the picked branch glows and carries moving light.
  const edges = layout.columns.flatMap((col, i) => {
    const from = i === 0 ? layout.root : layout.columns[i - 1]!.find((b) => b.node.id === ids[i - 1]);
    if (!from) return [];
    return col.map((b, j) => ({ key: `${parentId(i)}>${b.node.id}`, d: layout.vertical ? elbow(from, b) : curve(from, b), link: b.node.link ?? "child", active: ids[i] === b.node.id, order: j }));
  });
  edges.sort((a, b) => Number(a.active) - Number(b.active));

  return (
    <section aria-label={label} className="stage relative overflow-hidden rounded-3xl border border-glass-border">
      <div className="relative flex flex-wrap items-center gap-3 px-4 pt-4 md:px-5">
        {toolbar}
        <p className="ml-auto flex items-center gap-1.5 text-caption text-subtle-foreground max-md:hidden">
          Pick a card to open its branch · pick it again to flip it · <Maximize2 aria-hidden className="size-3.5" /> opens the full flashcard
        </p>
        <p className="flex w-full items-center gap-1.5 text-caption text-subtle-foreground md:hidden">
          <MousePointerClick aria-hidden className="size-3.5" /> Tap a card to open its branch below, tap again to flip it.
        </p>
      </div>

      {(root.children?.length ?? 0) === 0 ? (
        <p className="glass mx-4 my-8 rounded-2xl p-6 text-center text-body-sm text-muted-foreground md:mx-5">{empty}</p>
      ) : (
        <div ref={scroller} className="relative overflow-x-auto overscroll-x-contain">
          <div className="relative" style={{ width: layout.width, height: layout.height }}>
            {layout.columns.map((col, i) =>
              col[0] ? (
                <span
                  key={columnWords[i]}
                  aria-hidden
                  className="absolute font-mono text-micro uppercase text-subtle-foreground"
                  style={{ left: layout.labels[i]!.x, top: layout.labels[i]!.y }}
                >
                  {columnWords[i]}
                </span>
              ) : null,
            )}

            <svg aria-hidden width={layout.width} height={layout.height} className="pointer-events-none absolute inset-0 overflow-visible">
              {edges.map((e) => {
                const s = LINK_STYLE[e.link];
                return (
                  <g key={e.key}>
                    {e.active && <path d={e.d} fill="none" strokeWidth={8} strokeLinecap="round" className="stroke-glow blur-xs" />}
                    <m.path
                      d={e.d}
                      fill="none"
                      strokeLinecap="round"
                      strokeWidth={e.active ? 2.25 : 1.5}
                      strokeDasharray={s.dash}
                      className={s.stroke}
                      // drawing by pathLength rewrites the dash pattern, so dashed kinds fade in instead
                      initial={s.dash ? { opacity: 0 } : { pathLength: 0, opacity: 0 }}
                      animate={s.dash ? { opacity: e.active ? 1 : 0.55 } : { pathLength: 1, opacity: e.active ? 1 : 0.55 }}
                      transition={{ duration: 0.5, delay: 0.04 * e.order, ease: "easeOut" }}
                    />
                    {e.active && !s.dash && (
                      <path d={e.d} fill="none" strokeWidth={2.25} strokeLinecap="round" className="flow-dash stroke-primary-foreground opacity-70" />
                    )}
                  </g>
                );
              })}
            </svg>

            <RootOrb box={layout.root} onOpen={root.cardId ? () => onOpen(root.cardId!, []) : undefined} />

            {layout.columns.map((col, i) =>
              col.map((box, j) => (
                <FlowCard
                  key={`${parentId(i)}>${box.node.id}`}
                  box={box}
                  order={j}
                  selected={ids[i] === box.node.id}
                  open={openCardId !== null && box.node.cardId === openCardId}
                  flipped={flipped.has(`${parentId(i)}>${box.node.id}`)}
                  StatusIcon={box.node.status ? statusIcons[box.node.status.key] : undefined}
                  LinkIcon={box.node.link ? linkIcons.get(box.node.link) : undefined}
                  onPick={() => pick(box)}
                  onOpen={box.node.cardId ? () => openBox(box) : undefined}
                />
              )),
            )}

            {layout.columns.map((col, i) => {
              const last = col[col.length - 1];
              if (!last || layout.hidden[i]! <= 0) return null;
              return (
                <button
                  key={`more-${i}`}
                  type="button"
                  onClick={() => setExpanded((s) => new Set(s).add(parentId(i)))}
                  className="glass absolute flex h-7 items-center justify-center rounded-full text-caption font-medium text-muted-foreground transition-colors duration-150 hover:text-primary"
                  style={{ left: last.x, top: last.y + last.h + FLOW.gapY, width: last.w }}
                >
                  +{layout.hidden[i]} more
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="relative flex flex-wrap items-center gap-2 px-4 pb-4 md:px-5">
        <ul aria-label="What the lines mean" className="glass flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl px-3 py-2">
          {legend.map(({ link, word, Icon }) => {
            const s = LINK_STYLE[link];
            return (
              <li key={link} className="flex items-center gap-1.5 text-caption">
                <svg aria-hidden width="22" height="6" className="shrink-0">
                  <line x1="1" y1="3" x2="21" y2="3" strokeWidth="2" strokeLinecap="round" strokeDasharray={s.dash} className={s.stroke} />
                </svg>
                <Icon aria-hidden className={cn("size-3.5", s.text)} />
                {word}
              </li>
            );
          })}
        </ul>
        <dl className="glass ml-auto flex items-stretch divide-x divide-glass-border rounded-xl">
          {stats.map((s) => (
            <div key={s.word} className="px-3 py-1.5 text-center">
              <dt className="tabular font-display text-heading-sm font-semibold">{s.value}</dt>
              <dd className="text-micro text-muted-foreground">{s.word}</dd>
            </div>
          ))}
        </dl>
      </div>

      <AnimatePresence>
        {openCardId && (
          // On a phone the card is a sheet over the page: dim and blur what is behind it; a tap there closes it.
          <m.button
            key="scrim"
            type="button"
            tabIndex={-1}
            aria-label="Close the flashcard"
            onClick={() => onOpen(null)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-background/70 backdrop-blur-sm md:hidden"
          />
        )}
        {openCardId && (
          <m.div
            key="panel"
            ref={panel}
            role="dialog"
            aria-label={`Flashcard: ${trail.join(", ")}`}
            tabIndex={-1}
            initial={{ opacity: 0, x: 32 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 32 }}
            transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}
            className="fixed inset-x-3 bottom-3 top-20 z-50 flex flex-col gap-2 outline-none md:absolute md:inset-x-auto md:bottom-3 md:right-3 md:top-3 md:z-20 md:w-96"
          >
            <div className="glass-strong flex items-center gap-1 rounded-xl py-1 pl-3 pr-1">
              <p className="min-w-0 flex-1 truncate text-caption text-muted-foreground">{trail.join(" › ")}</p>
              {near && (
                <>
                  <PanelButton label="Previous card" disabled={!near.prev} onClick={() => goNear(near.prev)}>
                    <ChevronLeft aria-hidden className="size-4" />
                  </PanelButton>
                  <PanelButton label="Next card" disabled={!near.next} onClick={() => goNear(near.next)}>
                    <ChevronRight aria-hidden className="size-4" />
                  </PanelButton>
                </>
              )}
              <PanelButton label="Close the flashcard" onClick={() => onOpen(null)}>
                <X aria-hidden className="size-4" />
              </PanelButton>
            </div>
            <m.div
              key={openCardId}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-2xl"
            >
              {renderCard(openCardId)}
            </m.div>
          </m.div>
        )}
      </AnimatePresence>
    </section>
  );
}

function PanelButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 hover:bg-primary-soft hover:text-primary disabled:opacity-35 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

/** The whole report (or role) as a glowing orb with a slow dashed orbit; opens the overview card. */
function RootOrb({ box, onOpen }: { box: FlowBox; onOpen?: () => void }) {
  const { node } = box;
  return (
    <div className="absolute" style={{ left: box.x, top: box.y, width: box.w, height: box.h }}>
      <span aria-hidden className="orbit absolute -inset-3 rounded-full border border-dashed border-primary/50" />
      <m.button
        type="button"
        onClick={onOpen}
        disabled={!onOpen}
        aria-label={`${node.title}: ${node.value ?? ""} ${node.valueWord ?? ""}. Open the overview card`}
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.97 }}
        transition={{ type: "spring", stiffness: 260, damping: 18 }}
        className="orb relative flex size-full flex-col items-center justify-center rounded-full text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
      >
        <span className="tabular font-display text-heading-lg font-semibold leading-none">{node.value}</span>
        <span className="mt-1 text-micro">{node.valueWord}</span>
      </m.button>
      <p className="absolute left-1/2 top-full mt-4 w-36 -translate-x-1/2 text-center">
        <span className="line-clamp-2 text-caption font-semibold">{node.title}</span>
        {node.meta && <span className="mt-0.5 block text-micro text-muted-foreground">{node.meta}</span>}
      </p>
    </div>
  );
}

type FlowCardProps = {
  box: FlowBox;
  order: number;
  selected: boolean;
  open: boolean;
  flipped: boolean;
  StatusIcon?: LucideIcon;
  LinkIcon?: LucideIcon;
  onPick: () => void;
  onOpen?: () => void;
};

/** One glass card on the graph: fixed size, flips in place (each face turns on its own, so the blur survives). */
function FlowCard({ box, order, selected, open, flipped, StatusIcon, LinkIcon, onPick, onOpen }: FlowCardProps) {
  const { node, col, x, y, w, h } = box;
  const leaf = !node.children?.length;
  const tone = node.status ? TONE[node.status.tone] : null;
  return (
    <m.div
      className="absolute left-0 top-0"
      style={{ width: w, height: h }}
      initial={{ opacity: 0, x: x - 16, y }}
      animate={{ opacity: 1, x, y }}
      transition={{ type: "spring", stiffness: 300, damping: 30, delay: Math.min(order, 8) * 0.03 }}
    >
      {selected && <span aria-hidden className="absolute -inset-2 rounded-2xl bg-glow blur-lg" />}
      <button
        type="button"
        onClick={onPick}
        aria-expanded={leaf ? undefined : selected}
        className={cn(
          "group relative block size-full rounded-xl text-left [perspective:900px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          selected && "outline-2 outline-offset-2 outline-primary",
          open && "outline-dashed",
        )}
      >
        <Face hidden={flipped} side="front">
          {tone && <span aria-hidden className={cn("absolute inset-y-3 left-0 w-0.5 rounded-full", tone.bar)} />}
          {col === 0 && (
            <>
              <span className="block truncate pr-6 font-mono text-micro uppercase text-subtle-foreground">{node.mark}</span>
              <span className="mt-0.5 line-clamp-2 text-body-sm font-semibold">{node.title}</span>
              <span className="mt-auto block truncate text-micro text-muted-foreground">{node.meta}</span>
            </>
          )}
          {col === 1 && (
            <>
              {node.meta && <span className="block truncate pr-6 text-micro text-subtle-foreground">{node.meta}</span>}
              <span className={cn("pr-5 text-caption font-medium", node.meta ? "mt-0.5 line-clamp-2" : "line-clamp-3")}>{node.title}</span>
              <span className="mt-auto flex items-center gap-2 pt-1">
                {node.status && tone && (
                  <span className={cn("inline-flex h-5 shrink-0 items-center gap-1 rounded-sm px-1.5 text-micro font-medium", tone.chip)}>
                    {StatusIcon && <StatusIcon aria-hidden className="size-3" />}
                    {node.status.word}
                  </span>
                )}
                {node.mark && <span className="truncate font-mono text-micro text-subtle-foreground">{node.mark}</span>}
              </span>
            </>
          )}
          {col === 2 && (
            <>
              <span title={node.meta} className={cn("flex items-center gap-1 pr-6 text-micro", node.link ? LINK_STYLE[node.link].text : "text-subtle-foreground")}>
                {LinkIcon && <LinkIcon aria-hidden className="size-3 shrink-0" />}
                <span className="truncate">{node.meta}</span>
              </span>
              <span className="mt-0.5 line-clamp-2 text-caption font-medium">
                {node.mark && <span className="font-mono text-micro text-subtle-foreground">{node.mark} </span>}
                {node.title}
              </span>
            </>
          )}
          {selected && !leaf && (
            <RotateCcw aria-hidden className="absolute bottom-2 right-2 size-3 text-subtle-foreground opacity-0 transition-opacity duration-150 group-hover:opacity-100" />
          )}
        </Face>
        <Face hidden={!flipped} side="back">
          {col === 2 ? (
            <span className="line-clamp-3 text-caption">{node.back?.[0] ?? node.title}</span>
          ) : (
            <>
              <span className="block font-mono text-micro uppercase text-primary">In short</span>
              {col === 0 ? (
                node.back && node.back.length > 1 ? (
                  <>
                    <span className="mt-0.5 line-clamp-2 text-caption">{node.back[0]}</span>
                    <span className="mt-0.5 line-clamp-1 text-micro text-muted-foreground">{node.back[1]}</span>
                  </>
                ) : (
                  <span className="mt-0.5 line-clamp-3 text-caption">{node.back?.[0] ?? node.title}</span>
                )
              ) : (
                <>
                  <span className="mt-0.5 line-clamp-1 text-caption font-semibold">{node.back?.[0] ?? node.title}</span>
                  {node.back?.[1] && <span className="mt-0.5 line-clamp-3 text-micro text-muted-foreground">{node.back[1]}</span>}
                </>
              )}
            </>
          )}
        </Face>
      </button>
      {onOpen && (
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Open the flashcard: ${clip(node.title, 60)}`}
          title="Open the flashcard"
          className={cn(
            "absolute right-1 top-1 flex size-7 items-center justify-center rounded-lg transition-colors duration-150 hover:bg-primary-soft hover:text-primary focus-visible:outline-2 focus-visible:outline-ring",
            open ? "bg-primary-soft text-primary" : "text-subtle-foreground",
          )}
        >
          <Maximize2 aria-hidden className="size-3.5" />
        </button>
      )}
    </m.div>
  );
}

const TURN = { duration: 0.5, ease: [0.3, 0.9, 0.3, 1] as const };

function Face({ hidden, side, children }: { hidden: boolean; side: "front" | "back"; children: ReactNode }) {
  const turned = side === "front" ? (hidden ? 180 : 0) : hidden ? -180 : 0;
  return (
    <m.span
      aria-hidden={hidden}
      initial={false}
      animate={{ rotateY: turned }}
      transition={TURN}
      className="glass absolute inset-0 flex flex-col overflow-hidden rounded-xl px-3 py-2.5 [backface-visibility:hidden]"
    >
      {side === "back" && <span aria-hidden className="absolute inset-x-3 top-0 h-px bg-primary" />}
      {children}
    </m.span>
  );
}
