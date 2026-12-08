/**
 * Report Explorer (S-08 flashcards + source map): everything below is built by code from the report the server sent —
 * claims, their stored verdicts, citations and source tiers. No model decides a link, a label or an answer (RULES §0.8).
 * Pure functions, no React — unit-tested in lib/__tests__/report-cards.test.ts.
 */

import type { components } from "@/lib/api/schema";
import { countLabels, plainText, type DocNode, type TrustCounts } from "@/lib/report";

type Report = components["schemas"]["ReportView"];
type Claim = components["schemas"]["ClaimView"];
type Source = components["schemas"]["SourceView"];

export type LinkKind = "SUPPORTS" | "CONTRADICTS" | "CO_CITED";

/** One line on the source map: `from` checked (or sat next to) a claim that came from `to`. */
export type SourceLink = {
  id: string;
  kind: LinkKind;
  from: string;
  to: string;
  claimIds: string[];
  sectionTitles: string[];
};

export type SourceNode = {
  id: string;
  title: string;
  site: string;
  tier: string;
  numbers: number[];
  claimCount: number;
};

export type SourceMap = { nodes: SourceNode[]; links: SourceLink[] };

export type QuizOption = { value: string; label: string };

export type Card =
  | { kind: "OVERVIEW"; id: string; title: string; sources: number; claims: number; sections: number; counts: TrustCounts; findings: string[] }
  | { kind: "SECTION"; id: string; sectionId: string; index: number; total: number; title: string; gist: string; claimIds: string[]; sourceIds: string[] }
  | { kind: "CLAIM"; id: string; claimId: string; text: string; label: string; quote: string; sourceId: string; numbers: number[]; supports: string[]; contradicts: string[] }
  | { kind: "LINK"; id: string; link: SourceLink; claimText: string; claimId: string }
  | { kind: "SOURCE"; id: string; sourceId: string; node: SourceNode; supportsGiven: number; contradictionsGiven: number; linkedTo: number };

/** What the user guesses on a card, and the right answer (from data, never a model). Cards without a quiz flip only. */
export function quizFor(card: Card): { question: string; options: QuizOption[]; answer: string } | null {
  switch (card.kind) {
    case "CLAIM":
      return {
        question: "How well do the sources back this claim?",
        options: [
          { value: "SUPPORTED", label: "Supported" },
          { value: "WEAK", label: "Weak" },
          { value: "CONFLICTING", label: "Conflicting" },
          { value: "NO_SOURCE", label: "No source" },
        ],
        answer: card.label,
      };
    case "LINK":
      return {
        question: "Does the first source agree with the second?",
        options: [
          { value: "SUPPORTS", label: "It supports it" },
          { value: "CONTRADICTS", label: "It contradicts it" },
        ],
        answer: card.link.kind,
      };
    case "SOURCE":
      return card.node.tier === "HIGH" || card.node.tier === "MEDIUM" || card.node.tier === "LOW"
        ? {
            question: "How credible is this source?",
            options: [
              { value: "HIGH", label: "High" },
              { value: "MEDIUM", label: "Medium" },
              { value: "LOW", label: "Low" },
            ],
            answer: card.node.tier,
          }
        : null;
    default:
      return null;
  }
}

/** A claim's stored verdicts (labelReason.verdicts): which source said what about it. Malformed entries are skipped. */
export function claimVerdicts(claim: Claim | undefined): { sourceId: string; verdict: string }[] {
  const raw = (claim?.labelReason as { verdicts?: unknown } | undefined)?.verdicts;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((v) => {
    const o = v as { sourceId?: unknown; verdict?: unknown };
    return typeof o?.sourceId === "string" && typeof o?.verdict === "string" ? [{ sourceId: o.sourceId, verdict: o.verdict }] : [];
  });
}

/** Citation atoms in a TipTap doc, in reading order. */
export function docCitations(node: unknown): { claimId: string; sourceId: string }[] {
  if (!node || typeof node !== "object") return [];
  const n = node as DocNode;
  const own =
    n.type === "citation" && typeof n.attrs?.claimId === "string"
      ? [{ claimId: n.attrs.claimId, sourceId: typeof n.attrs.sourceId === "string" ? n.attrs.sourceId : "" }]
      : [];
  return [...own, ...(n.content ?? []).flatMap(docCitations)];
}

/** The first sentences of a section, at most `max` characters, cut on a sentence (or word) boundary. */
export function gist(doc: unknown, max = 320): string {
  const text = plainText(doc as DocNode)
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
  if (end > max * 0.4) return cut.slice(0, end + 1);
  return `${cut.slice(0, cut.lastIndexOf(" ")).trimEnd()}…`;
}

const short = (id: string) => id.replaceAll("-", "").slice(0, 8);

/* Stable flashcard ids: the same report gives the same ids, so `?card=` / `?focus=` links survive a reload. */
export const sourceCardId = (sourceId: string) => `src-${short(sourceId)}`;
export const claimCardId = (claimId: string) => `claim-${short(claimId)}`;
export const sectionCardId = (sectionId: string) => `sec-${short(sectionId)}`;
export const linkId = (kind: LinkKind, from: string, to: string) =>
  `${kind === "SUPPORTS" ? "s" : kind === "CONTRADICTS" ? "x" : "c"}-${short(from)}-${short(to)}`;
const sourceName = (s: Source | undefined) => s?.title || s?.site || "Untitled source";

function addTo<K, V>(m: Map<K, Set<V>>, k: K, v: V) {
  const set = m.get(k) ?? new Set<V>();
  set.add(v);
  m.set(k, set);
}

/**
 * The source map: one node per source the report cites, and links between them — SUPPORTS / CONTRADICTS from the
 * verdicts the server stored (another source checked a claim that came from this one), CO_CITED when two sources are
 * cited in the same section and nothing stronger joins them. Sorted, so the same report always draws the same map.
 */
export function sourceMap(report: Report): SourceMap {
  const sources = report.sources ?? {};
  const claims = report.claims ?? {};

  const numbers = new Map<string, Set<number>>();
  const claimSets = new Map<string, Set<string>>();
  for (const c of report.citations ?? []) {
    if (!c.sourceId || !sources[c.sourceId]) continue;
    if (typeof c.n === "number") addTo(numbers, c.sourceId, c.n);
    if (c.claimId) addTo(claimSets, c.sourceId, c.claimId);
  }
  for (const [id, c] of Object.entries(claims)) if (c.sourceId && sources[c.sourceId]) addTo(claimSets, c.sourceId, id);

  const byId = new Map<string, SourceLink>();
  const add = (kind: LinkKind, from: string, to: string, claimId: string | null, section: string | null) => {
    const id = linkId(kind, from, to);
    const link = byId.get(id) ?? { id, kind, from, to, claimIds: [], sectionTitles: [] };
    if (claimId && !link.claimIds.includes(claimId)) link.claimIds.push(claimId);
    if (section && !link.sectionTitles.includes(section)) link.sectionTitles.push(section);
    byId.set(id, link);
  };

  for (const claimId of Object.keys(claims).sort()) {
    const c = claims[claimId];
    const origin = c.sourceId;
    if (!origin || !sources[origin]) continue;
    for (const v of claimVerdicts(c)) {
      if (v.sourceId === origin || !sources[v.sourceId]) continue;
      if (v.verdict === "SUPPORTS" || v.verdict === "CONTRADICTS") add(v.verdict, v.sourceId, origin, claimId, null);
    }
  }

  const strong = new Set([...byId.values()].map((l) => [l.from, l.to].sort().join("|")));
  for (const s of report.sections ?? []) {
    if (s.key === "references") continue;
    const ids = [...new Set(docCitations(s.contentDoc).map((c) => c.sourceId || claims[c.claimId]?.sourceId || ""))]
      .filter((id) => id && sources[id])
      .sort();
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) {
        if (!strong.has(`${ids[i]}|${ids[j]}`)) add("CO_CITED", ids[i], ids[j], null, s.title ?? null);
      }
  }

  const linked = new Set([...byId.values()].flatMap((l) => [l.from, l.to]));
  const nodes = Object.entries(sources)
    .filter(([id]) => numbers.has(id) || claimSets.has(id) || linked.has(id))
    .map(([id, s]) => ({
      id,
      title: sourceName(s),
      site: s.site ?? "",
      tier: s.credibilityTier ?? "",
      numbers: [...(numbers.get(id) ?? [])].sort((a, b) => a - b),
      claimCount: claimSets.get(id)?.size ?? 0,
    }))
    .sort((a, b) => (a.numbers[0] ?? 1e9) - (b.numbers[0] ?? 1e9) || a.title.localeCompare(b.title));

  const order: Record<LinkKind, number> = { CONTRADICTS: 0, SUPPORTS: 1, CO_CITED: 2 };
  const links = [...byId.values()].sort(
    (a, b) => order[a.kind] - order[b.kind] || b.claimIds.length - a.claimIds.length || a.id.localeCompare(b.id),
  );
  return { nodes, links };
}

const TIER_RANK: Record<string, number> = { HIGH: 3, MEDIUM: 2, LOW: 1 };

/** What a link means for the reader, in one sentence — decided by the link kind and the two tiers, never a model. */
export function linkMeaning(kind: LinkKind, fromTier: string, toTier: string): string {
  const f = TIER_RANK[fromTier] ?? 0;
  const t = TIER_RANK[toTier] ?? 0;
  if (kind === "SUPPORTS") {
    return f >= 2
      ? "An independent, credible source confirms it, so you can lean on this claim more."
      : "Only a low-credibility source agrees. Treat it as a hint, not proof.";
  }
  if (kind === "CONTRADICTS") {
    if (f > t) return "The source that disagrees is the more credible one. Check this claim before you use it.";
    if (f === t) return "Two equally credible sources disagree. Present both sides in your own work.";
    return "The disagreement comes from a less credible source. The claim still stands, but mention the debate.";
  }
  return "The report uses both sources for the same part, so read them together.";
}

/** The evidence list the label explanation reads, built from a claim's stored verdicts and the sources' tiers. */
export function claimEvidence(claim: Claim | undefined, sources: Record<string, Source>) {
  return claimVerdicts(claim).map((v) => ({
    own: v.sourceId === claim?.sourceId,
    verdict: v.verdict,
    credibilityTier: sources[v.sourceId]?.credibilityTier,
  }));
}

/** Citation numbers as the reader sees them, e.g. "[1, 4]". */
export function numbersText(nums: number[]): string {
  return nums.length ? `[${nums.join(", ")}]` : "";
}

type Parts = {
  overview: Extract<Card, { kind: "OVERVIEW" }>;
  sections: Extract<Card, { kind: "SECTION" }>[];
  claims: Extract<Card, { kind: "CLAIM" }>[];
  links: Extract<Card, { kind: "LINK" }>[];
  sources: Extract<Card, { kind: "SOURCE" }>[];
};

/**
 * Every card the report can give, each group already in its reading order: claims conflicts first, then weak, then
 * most cited; links contradictions first; sources most leaned on first. The deck takes the top of each group; the
 * graph can open any of them.
 */
export function deckParts(report: Report): Parts {
  const claims = report.claims ?? {};
  const sources = report.sources ?? {};
  const map = sourceMap(report);

  const uses = new Map<string, number>();
  const claimNumbers = new Map<string, Set<number>>();
  for (const c of report.citations ?? []) {
    if (!c.claimId) continue;
    uses.set(c.claimId, (uses.get(c.claimId) ?? 0) + 1);
    if (typeof c.n === "number") addTo(claimNumbers, c.claimId, c.n);
  }

  const all = (report.sections ?? []).filter((s) => s.key !== "references");
  const overview: Parts["overview"] = {
    kind: "OVERVIEW",
    id: "overview",
    title: report.title ?? "Research report",
    sources: map.nodes.length,
    claims: Object.keys(claims).length,
    sections: all.length,
    counts: countLabels(Object.values(claims).map((c) => c.trustLabel)),
    findings: Object.entries(claims)
      .filter(([, c]) => c.trustLabel === "SUPPORTED" && c.text && c.text.length <= 200)
      .sort(([a, ca], [b, cb]) => (uses.get(b) ?? 0) - (uses.get(a) ?? 0) || ca.text!.length - cb.text!.length || a.localeCompare(b))
      .slice(0, 3)
      .map(([, c]) => c.text!),
  };

  const readable = all.filter((s) => gist(s.contentDoc).length > 0);
  const sections = readable.map((s, i): Parts["sections"][number] => {
    const cites = docCitations(s.contentDoc);
    return {
      kind: "SECTION",
      id: sectionCardId(s.id ?? String(i)),
      sectionId: s.id ?? "",
      index: i + 1,
      total: readable.length,
      title: s.title ?? `Section ${i + 1}`,
      gist: gist(s.contentDoc),
      claimIds: [...new Set(cites.map((c) => c.claimId))].filter((id) => claims[id]),
      sourceIds: [...new Set(cites.map((c) => c.sourceId || claims[c.claimId]?.sourceId || ""))].filter((id) => id && sources[id]),
    };
  });

  const claimCards = Object.entries(claims)
    .filter(([, c]) => c.text && c.trustLabel && c.sourceId)
    .sort(
      ([a, ca], [b, cb]) =>
        (CLAIM_RANK[ca.trustLabel!] ?? 9) - (CLAIM_RANK[cb.trustLabel!] ?? 9) || (uses.get(b) ?? 0) - (uses.get(a) ?? 0) || a.localeCompare(b),
    )
    .map(([claimId, c]): Parts["claims"][number] => {
      const verdicts = claimVerdicts(c).filter((v) => v.sourceId !== c.sourceId && sources[v.sourceId]);
      return {
        kind: "CLAIM",
        id: claimCardId(claimId),
        claimId,
        text: c.text!,
        label: c.trustLabel!,
        quote: c.quote ?? "",
        sourceId: c.sourceId!,
        numbers: [...(claimNumbers.get(claimId) ?? [])].sort((a, b) => a - b),
        supports: [...new Set(verdicts.filter((v) => v.verdict === "SUPPORTS").map((v) => v.sourceId))],
        contradicts: [...new Set(verdicts.filter((v) => v.verdict === "CONTRADICTS").map((v) => v.sourceId))],
      };
    });

  const links = map.links
    .filter((l) => l.kind !== "CO_CITED" && l.claimIds.length > 0)
    .map((link): Parts["links"][number] => ({ kind: "LINK", id: link.id, link, claimId: link.claimIds[0]!, claimText: claims[link.claimIds[0]!]?.text ?? "" }));

  const sourceCards = [...map.nodes]
    .sort((a, b) => b.claimCount - a.claimCount || (a.numbers[0] ?? 1e9) - (b.numbers[0] ?? 1e9))
    .map((node): Parts["sources"][number] => {
      const given = map.links.filter((l) => l.from === node.id);
      const touching = map.links.filter((l) => l.from === node.id || l.to === node.id);
      return {
        kind: "SOURCE",
        id: sourceCardId(node.id),
        sourceId: node.id,
        node,
        supportsGiven: given.filter((l) => l.kind === "SUPPORTS").reduce((s, l) => s + l.claimIds.length, 0),
        contradictionsGiven: given.filter((l) => l.kind === "CONTRADICTS").reduce((s, l) => s + l.claimIds.length, 0),
        linkedTo: new Set(touching.map((l) => (l.from === node.id ? l.to : l.from))).size,
      };
    });

  return { overview, sections, claims: claimCards, links, sources: sourceCards };
}

/** Claims in reading order: conflicts first, then weak, supported, unchecked. */
export const CLAIM_RANK: Record<string, number> = { CONFLICTING: 0, WEAK: 1, SUPPORTED: 2, NO_SOURCE: 3 };

/**
 * The deck, in the order that tells the report's story: overview → one card per section (its gist, so the report makes
 * sense without reading it) → the claims that matter most (conflicts first, then most cited) → how sources agree or
 * disagree → the sources leaned on most. Ids are stable, so `?card=<id>` links keep working after a reload.
 */
export function buildDeck(report: Report, limits = { claims: 8, links: 8, sources: 6 }): Card[] {
  const p = deckParts(report);
  return [
    p.overview,
    ...p.sections,
    ...p.claims.slice(0, limits.claims),
    ...p.links.slice(0, limits.links),
    ...p.sources.slice(0, limits.sources),
  ];
}

/** Every card by id — the graph opens any claim, source or link, not only the ones in the deck. */
export function cardIndex(report: Report): Map<string, Card> {
  const p = deckParts(report);
  return new Map([p.overview, ...p.sections, ...p.claims, ...p.links, ...p.sources].map((c) => [c.id, c]));
}

const clip = (text: string, n: number) => (text.length > n ? `${text.slice(0, n - 1).trimEnd()}…` : text);

/** A short name for a card, for "Linked cards" chips: the section title, "Claim [1]: …", "Healthline supports [1]". */
export function cardLabel(card: Card, nodes: Map<string, SourceNode>): string {
  switch (card.kind) {
    case "OVERVIEW":
      return "Overview";
    case "SECTION":
      return clip(card.title, 32);
    case "CLAIM":
      return clip(`Claim ${numbersText(card.numbers)}: ${card.text}`.replace("Claim : ", "Claim: "), 40);
    case "LINK": {
      const from = nodes.get(card.link.from);
      const to = nodes.get(card.link.to);
      const name = (n: SourceNode | undefined) => (n?.numbers.length ? numbersText(n.numbers) : clip(n?.title ?? "a source", 18));
      return `${name(from)} ${card.link.kind === "SUPPORTS" ? "supports" : "contradicts"} ${name(to)}`;
    }
    case "SOURCE":
      return clip(`${numbersText(card.node.numbers)} ${card.node.title}`.trim(), 34);
  }
}

/**
 * The cards a card is connected to — the edges of the report's graph, as flashcards: a section → its claims; a claim →
 * the sections that use it, the source it came from and the links that check it; a link → its claim and both sources;
 * a source → its links and the claims it gave. Only cards that exist; at most `max`.
 */
export function relatedCards(card: Card, index: Map<string, Card>, max = 6): Card[] {
  const ids: string[] = [];
  const all = [...index.values()];
  switch (card.kind) {
    case "OVERVIEW":
      ids.push(...all.filter((c) => c.kind === "SECTION").map((c) => c.id));
      break;
    case "SECTION":
      ids.push(...card.claimIds.map(claimCardId));
      break;
    case "CLAIM":
      ids.push(
        sourceCardId(card.sourceId),
        ...card.contradicts.map((x) => linkId("CONTRADICTS", x, card.sourceId)),
        ...card.supports.map((s) => linkId("SUPPORTS", s, card.sourceId)),
        ...all.filter((c) => c.kind === "SECTION" && c.claimIds.includes(card.claimId)).map((c) => c.id),
      );
      break;
    case "LINK":
      ids.push(claimCardId(card.claimId), sourceCardId(card.link.from), sourceCardId(card.link.to));
      break;
    case "SOURCE":
      ids.push(
        ...all.filter((c) => c.kind === "LINK" && (c.link.from === card.sourceId || c.link.to === card.sourceId)).map((c) => c.id),
        ...all.filter((c) => c.kind === "CLAIM" && c.sourceId === card.sourceId).map((c) => c.id),
      );
      break;
  }
  return [...new Set(ids)]
    .filter((id) => id !== card.id)
    .map((id) => index.get(id))
    .filter((c): c is Card => !!c)
    .slice(0, max);
}

/** The quiz score, kept in the browser only: right answers, answered cards, current and best streak. */
export type Score = { right: number; answered: number; streak: number; best: number };

export const NO_SCORE: Score = { right: 0, answered: 0, streak: 0, best: 0 };

export function scoreAnswer(score: Score, correct: boolean): Score {
  const streak = correct ? score.streak + 1 : 0;
  return { right: score.right + (correct ? 1 : 0), answered: score.answered + 1, streak, best: Math.max(score.best, streak) };
}

/** A few words for the end of the deck, by how many the reader got right. */
export function scoreWords(score: Score): string {
  if (score.answered === 0) return "You went through the whole report. Next time, guess before you flip to test yourself.";
  const pct = score.right / score.answered;
  if (pct >= 0.85) return "Research detective! You can tell strong evidence from weak.";
  if (pct >= 0.6) return "Good eye. Go back to the cards you missed and read their quotes.";
  return "Evidence is tricky. Re-read the conflicting and weak claims: that's where reports can mislead.";
}

/** Where the explorer is: the view, the open card, the graph branch (node ids, column 1 first) or the source-web focus. */
export type ExplorerPlace = {
  view: "cards" | "graph" | "web" | "map";
  card?: string | null;
  path?: readonly string[] | null;
  focus?: string | null;
};

/** A plain link to one place in this report's explorer, for "Copy link" (node ids never contain a dot). */
export function explorerHref(base: string, place: ExplorerPlace): string {
  const q = new URLSearchParams({ view: place.view });
  if (place.path?.length) q.set("path", place.path.join("."));
  if (place.focus) q.set("focus", place.focus);
  if (place.card) q.set("card", place.card);
  return `${base}?${q.toString()}`;
}

/** A link to one card (or a whole view) of this report's explorer. */
export function cardHref(base: string, view: ExplorerPlace["view"], cardId?: string | null): string {
  return explorerHref(base, { view, card: cardId });
}

/** `?path=a.b.c` back into node ids. */
export function parsePath(value: string | null | undefined): string[] | null {
  const ids = (value ?? "").split(".").filter(Boolean);
  return ids.length ? ids.slice(0, 3) : null;
}
