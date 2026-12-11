/**
 * Flow graph — the graph view of the Report Explorer and the skill map: a tree drawn left → right like a mind map.
 * A glowing root orb, then up to three columns of glass cards; picking a card in one column fans out its children in
 * the next. Every node can be a flashcard (`cardId`). Pure: data shapes, which columns show for a selection, where each
 * card sits and the curve between two cards. Tested in lib/__tests__/flow-graph.test.ts.
 */

/** Meaningful tones only (RULES rule 14): the accent, or a status colour that always comes with an icon + word. */
export type FlowTone = "primary" | "supported" | "weak" | "conflict" | "none";

/** How a node hangs off its parent — picks the line style and the word for it. */
export type FlowLink = "child" | "origin" | "supports" | "contradicts" | "prerequisite" | "unlocks";

/** A status shown as icon + word. `key` picks the icon (a trust label, a gap status, …). */
export type FlowStatus = { key: string; word: string; tone: FlowTone };

export type FlowNode = {
  id: string;
  title: string;
  /** One short line on the front of the card. */
  meta?: string;
  /** A short mono mark: citation numbers "[1, 4]", "Part 2", "Needs L3". */
  mark?: string;
  status?: FlowStatus;
  /** 1–2 short lines on the back of the card (it flips in place). */
  back?: string[];
  link?: FlowLink;
  /** The full flashcard this node opens. */
  cardId?: string;
  /** Root only: the big number in the orb and its word ("62%", "supported"). */
  value?: string;
  valueWord?: string;
  children?: FlowNode[];
};

/** Columns after the root. */
export const MAX_DEPTH = 3;

/**
 * The selected node in each column for a path of ids (column 1 first). A missing or unknown id in the first
 * `autoDepth` columns falls back to that column's first card, so the graph always shows its depth; after that the
 * chain stops.
 */
export function resolvePath(root: FlowNode, path: readonly string[], autoDepth = 2): FlowNode[] {
  const chain: FlowNode[] = [];
  let parent = root;
  for (let col = 0; col < MAX_DEPTH; col++) {
    const kids = parent.children ?? [];
    const picked = kids.find((k) => k.id === path[col]) ?? (col < autoDepth ? kids[0] : undefined);
    if (!picked) break;
    chain.push(picked);
    parent = picked;
  }
  return chain;
}

/** The columns to draw for a chain: the root's children, then the children of each picked node. */
export function columnsFor(root: FlowNode, chain: readonly FlowNode[]): FlowNode[][] {
  const cols: FlowNode[][] = [];
  let kids = root.children ?? [];
  for (let col = 0; col < MAX_DEPTH && kids.length > 0; col++) {
    cols.push(kids);
    kids = chain[col]?.children ?? [];
  }
  return cols;
}

/**
 * The path (ids, column 1 first) to the node that opens `cardId`: the shallowest one, then the first in reading order
 * (a skill opens in its own column, not as another skill's "learn first" leaf); [] for the root.
 */
export function pathTo(root: FlowNode, cardId: string): string[] | null {
  if (root.cardId === cardId) return [];
  let level: { node: FlowNode; trail: string[] }[] = [{ node: root, trail: [] }];
  for (let depth = 0; depth < MAX_DEPTH && level.length > 0; depth++) {
    const next: typeof level = [];
    for (const { node, trail } of level) {
      for (const k of node.children ?? []) {
        const t = [...trail, k.id];
        if (k.cardId === cardId) return t;
        next.push({ node: k, trail: t });
      }
    }
    level = next;
  }
  return null;
}

/** Sizes in px. Columns keep fixed card sizes so a card can flip in place without moving its neighbours. */
export const FLOW = {
  pad: 24,
  root: 104,
  rootLabel: 72,
  width: [184, 232, 196] as const,
  height: [96, 108, 72] as const,
  gapY: 12,
  more: 40,
  minGap: 56,
  maxGap: 150,
  minHeight: 460,
  perColumn: 6,
};

export type FlowBox = { node: FlowNode; col: number; x: number; y: number; w: number; h: number };
export type FlowLayout = {
  width: number;
  height: number;
  root: FlowBox;
  columns: FlowBox[][];
  hidden: number[];
  /** Phones: columns stacked top to bottom instead of side by side, so nothing scrolls sideways. */
  vertical: boolean;
  /** Where each column's name goes. */
  labels: { x: number; y: number }[];
};

/** Vertical layout: each deeper column steps right by this much, with its connector rail in the step. */
const INDENT = 18;
const LABEL_ROOM = 22;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Where every card sits for a canvas `available` px wide: root orb on the left, columns spread evenly (gaps between
 * `minGap` and `maxGap`, the whole picture centred), each column centred vertically. Long columns show `perColumn`
 * cards plus a "+N more" button unless expanded. Room for all three columns is always kept, so picking a card never
 * makes the picture jump. When the canvas is too narrow, `width` grows past it (the view scrolls sideways).
 */
export function flowLayout(root: FlowNode, columns: FlowNode[][], available: number, expanded: ReadonlySet<number> = new Set()): FlowLayout {
  const shown = columns.map((c, i) => (expanded.has(i) || c.length <= FLOW.perColumn ? c : c.slice(0, FLOW.perColumn)));
  const hidden = columns.map((c, i) => c.length - shown[i]!.length);
  const colHeight = (i: number) => {
    const n = shown[i]!.length;
    return n * FLOW.height[i]! + Math.max(0, n - 1) * FLOW.gapY + (hidden[i]! > 0 ? FLOW.more : 0);
  };
  const content = Math.max(FLOW.root + FLOW.rootLabel, ...shown.map((_, i) => colHeight(i)));
  const height = Math.max(FLOW.minHeight, content + FLOW.pad * 2);
  const fixed = FLOW.pad * 2 + FLOW.root + FLOW.width.reduce((s, w) => s + w, 0);
  if (available < fixed + FLOW.minGap * MAX_DEPTH) return verticalLayout(root, shown, hidden, available, colHeight);
  const gap = Math.round(clamp((available - fixed) / MAX_DEPTH, FLOW.minGap, FLOW.maxGap));
  const needed = fixed + gap * MAX_DEPTH;
  const width = Math.max(Math.round(available), needed);
  const offset = Math.max(0, Math.round((width - needed) / 2));

  const rootBox: FlowBox = {
    node: root,
    col: -1,
    x: FLOW.pad + offset,
    y: Math.round((height - FLOW.root - FLOW.rootLabel) / 2),
    w: FLOW.root,
    h: FLOW.root,
  };
  let x = rootBox.x + FLOW.root + gap;
  const boxes = shown.map((c, i) => {
    const w = FLOW.width[i]!;
    const h = FLOW.height[i]!;
    const top = Math.round((height - colHeight(i)) / 2);
    const col = c.map((node, j) => ({ node, col: i, x, y: top + j * (h + FLOW.gapY), w, h }));
    x += w + gap;
    return col;
  });
  const labels = boxes.map((c) => ({ x: (c[0]?.x ?? 0) + 4, y: 4 }));
  return { width, height, root: rootBox, columns: boxes, hidden, vertical: false, labels };
}

/** Narrow screens: root orb on top, then each column as a full-width stack below the one before, indented a step. */
function verticalLayout(
  root: FlowNode,
  shown: FlowNode[][],
  hidden: number[],
  available: number,
  colHeight: (i: number) => number,
): FlowLayout {
  const width = Math.max(240, Math.round(available));
  const pad = 16;
  const rootBox: FlowBox = { node: root, col: -1, x: Math.round((width - FLOW.root) / 2), y: pad, w: FLOW.root, h: FLOW.root };
  let y = pad + FLOW.root + FLOW.rootLabel + 8;
  const labels: { x: number; y: number }[] = [];
  const boxes = shown.map((c, i) => {
    const x = pad + INDENT * (i + 1);
    const w = width - x - pad;
    const h = FLOW.height[i]!;
    labels.push({ x: x + 4, y });
    const top = y + LABEL_ROOM;
    const col = c.map((node, j) => ({ node, col: i, x, y: top + j * (h + FLOW.gapY), w, h }));
    if (c.length) y = top + colHeight(i) + 28;
    return col;
  });
  return { width, height: Math.max(y, FLOW.minHeight / 2), root: rootBox, columns: boxes, hidden, vertical: true, labels };
}

/** Vertical layout's link: down a rail just left of the child column, then a rounded turn into the card's left side. */
export function elbow(a: Pick<FlowBox, "x" | "y" | "w" | "h" | "col">, b: Pick<FlowBox, "x" | "y" | "h">): string {
  const rail = b.x - INDENT / 2 - 2;
  const y1 = a.y + a.h;
  const x1 = a.col < 0 ? a.x + a.w / 2 : rail;
  const y2 = b.y + b.h / 2;
  const r = 8;
  const start = a.col < 0 ? `M ${x1} ${y1} V ${y1 + 12} H ${rail}` : `M ${x1} ${y1}`;
  return `${start} V ${y2 - r} Q ${rail} ${y2} ${rail + r} ${y2} H ${b.x}`;
}

/** A smooth S-curve from the right middle of `a` to the left middle of `b`. */
export function curve(a: Pick<FlowBox, "x" | "y" | "w" | "h">, b: Pick<FlowBox, "x" | "y" | "h">): string {
  const x1 = a.x + a.w;
  const y1 = a.y + a.h / 2;
  const x2 = b.x;
  const y2 = b.y + b.h / 2;
  const dx = Math.max(24, (x2 - x1) * 0.55);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

/** The cards before and after `cardId` in its column (for ← → in the open card), or nothing when it isn't shown. */
export function neighbours(columns: FlowNode[][], cardId: string): { col: number; prev?: FlowNode; next?: FlowNode } | null {
  for (let col = 0; col < columns.length; col++) {
    const withCards = columns[col]!.filter((n) => n.cardId);
    const i = withCards.findIndex((n) => n.cardId === cardId);
    if (i >= 0) return { col, prev: withCards[i - 1], next: withCards[i + 1] };
  }
  return null;
}
