import { describe, expect, test } from "vitest";

import type { components } from "@/lib/api/schema";
import {
  buildDeck,
  cardHref,
  explorerHref,
  parsePath,
  claimEvidence,
  claimVerdicts,
  gist,
  linkMeaning,
  NO_SCORE,
  quizFor,
  scoreAnswer,
  sourceMap,
  type Card,
} from "@/lib/report-cards";

type Report = components["schemas"]["ReportView"];

const A = "aaaaaaaa-0000-0000-0000-000000000001";
const B = "bbbbbbbb-0000-0000-0000-000000000002";
const C = "cccccccc-0000-0000-0000-000000000003";
const D = "dddddddd-0000-0000-0000-000000000004";

const cite = (claimId: string, sourceId: string, n: number) => ({ type: "citation", attrs: { claimId, sourceId, n } });
const para = (...content: object[]) => ({ type: "paragraph", content });
const text = (t: string) => ({ type: "text", text: t });

/** Intermittent fasting: c1 from A (NEJM), B supports it, C (a blog) contradicts it; c2 from D is single-source. */
const report: Report = {
  title: "Does intermittent fasting help weight loss?",
  sources: {
    [A]: { title: "NEJM randomized trial", site: "nejm.org", credibilityTier: "HIGH" },
    [B]: { title: "Cochrane review", site: "cochrane.org", credibilityTier: "HIGH" },
    [C]: { title: "Healthline blog", site: "healthline.com", credibilityTier: "LOW" },
    [D]: { title: "Times of India", site: "toi.in", credibilityTier: "MEDIUM" },
  },
  claims: {
    c1: {
      text: "Fasting works about as well as calorie counting.",
      trustLabel: "CONFLICTING",
      quote: "no significant difference",
      sourceId: A,
      labelReason: { verdicts: [{ sourceId: A, verdict: "SUPPORTS" }, { sourceId: B, verdict: "SUPPORTS" }, { sourceId: C, verdict: "CONTRADICTS" }, { bad: 1 }] },
    },
    c2: { text: "Many people in India try fasting.", trustLabel: "WEAK", quote: "many try", sourceId: D, labelReason: { verdicts: [] } },
  },
  citations: [
    { n: 1, claimId: "c1", sourceId: A },
    { n: 2, claimId: "c2", sourceId: D },
  ],
  sections: [
    { id: "11111111-aaaa", key: "findings", title: "Findings", contentDoc: { type: "doc", content: [para(text("Fasting matches calorie counting. "), cite("c1", A, 1), text(" Many try it."), cite("c2", D, 2))] } },
    { id: "22222222-bbbb", key: "references", title: "References", contentDoc: { type: "doc", content: [para(text("[1] NEJM"))] } },
  ],
};

describe("Report Explorer (S-08 flashcards + source map)", () => {
  test("T-17-06 sourceMap: supports / contradicts from stored verdicts, co-cited from sections, own verdict ignored", () => {
    const m = sourceMap(report);
    expect(m.nodes.map((n) => n.title)).toEqual(["NEJM randomized trial", "Times of India", "Cochrane review", "Healthline blog"]);
    expect(m.nodes[0].numbers).toEqual([1]);
    expect(m.links.map((l) => [l.kind, l.from, l.to])).toEqual([
      ["CONTRADICTS", C, A],
      ["SUPPORTS", B, A],
      ["CO_CITED", A, D],
    ]);
    expect(m.links[0].claimIds).toEqual(["c1"]);
    expect(m.links[2].sectionTitles).toEqual(["Findings"]);
    expect(sourceMap(report).links.map((l) => l.id)).toEqual(m.links.map((l) => l.id));
  });

  test("T-17-07 buildDeck: tells the story in order — overview, sections (not references), claims (conflicts first), links, sources", () => {
    const deck = buildDeck(report);
    expect(deck.map((c) => c.kind)).toEqual(["OVERVIEW", "SECTION", "CLAIM", "CLAIM", "LINK", "LINK", "SOURCE", "SOURCE", "SOURCE", "SOURCE"]);
    const overview = deck[0] as Extract<Card, { kind: "OVERVIEW" }>;
    expect(overview.counts).toEqual({ SUPPORTED: 0, WEAK: 1, CONFLICTING: 1, NO_SOURCE: 0 });
    expect(overview.sections).toBe(1);
    const section = deck[1] as Extract<Card, { kind: "SECTION" }>;
    expect(section.gist).toBe("Fasting matches calorie counting. [1] Many try it.[2]");
    expect(section.sourceIds).toEqual([A, D]);
    const claim = deck[2] as Extract<Card, { kind: "CLAIM" }>;
    expect(claim.label).toBe("CONFLICTING");
    expect(claim.supports).toEqual([B]);
    expect(claim.contradicts).toEqual([C]);
    expect(claim.numbers).toEqual([1]);
    expect(new Set(deck.map((c) => c.id)).size).toBe(deck.length);
  });

  test("T-17-08 quizFor: the answer is the data (label, verdict, tier); overview and section cards only flip", () => {
    const deck = buildDeck(report);
    expect(quizFor(deck[0])).toBeNull();
    expect(quizFor(deck[1])).toBeNull();
    expect(quizFor(deck[2])?.answer).toBe("CONFLICTING");
    expect(quizFor(deck.find((c) => c.kind === "LINK")!)?.answer).toBe("CONTRADICTS");
    const src = deck.find((c) => c.kind === "SOURCE" && c.sourceId === C) as Extract<Card, { kind: "SOURCE" }>;
    expect(quizFor(src)?.answer).toBe("LOW");
    expect(quizFor({ ...src, node: { ...src.node, tier: "" } })).toBeNull();
  });

  test("T-17-09 gist + verdicts: long text cut on a sentence; malformed verdicts skipped", () => {
    const long = { type: "doc", content: [para(text("Fasting matched calorie counting in the trial. " + "word ".repeat(100)))] };
    expect(gist(long, 80)).toBe("Fasting matched calorie counting in the trial.");
    expect(gist({ type: "doc", content: [para(text("x ".repeat(100)))] }, 20).endsWith("…")).toBe(true);
    expect(gist(null)).toBe("");
    expect(claimVerdicts(report.claims!.c1)).toHaveLength(3);
    expect(claimVerdicts(undefined)).toEqual([]);
  });

  test("T-17-11 linkMeaning + claimEvidence: the reader's takeaway follows the link kind and the two tiers", () => {
    expect(linkMeaning("CONTRADICTS", "LOW", "HIGH")).toMatch(/less credible/);
    expect(linkMeaning("CONTRADICTS", "HIGH", "LOW")).toMatch(/more credible/);
    expect(linkMeaning("CONTRADICTS", "HIGH", "HIGH")).toMatch(/both sides/);
    expect(linkMeaning("SUPPORTS", "MEDIUM", "HIGH")).toMatch(/independent/);
    expect(linkMeaning("SUPPORTS", "LOW", "HIGH")).toMatch(/hint/);
    expect(claimEvidence(report.claims!.c1, report.sources!)).toEqual([
      { own: true, verdict: "SUPPORTS", credibilityTier: "HIGH" },
      { own: false, verdict: "SUPPORTS", credibilityTier: "HIGH" },
      { own: false, verdict: "CONTRADICTS", credibilityTier: "LOW" },
    ]);
  });

  test("T-17-10 score + links: streak resets on a miss, best is kept; card links are plain query strings", () => {
    let s = scoreAnswer(NO_SCORE, true);
    s = scoreAnswer(s, true);
    s = scoreAnswer(s, false);
    expect(s).toEqual({ right: 2, answered: 3, streak: 0, best: 2 });
    expect(cardHref("/research/r1/report", "cards", "x-cccccccc-aaaaaaaa")).toBe("/research/r1/report?view=cards&card=x-cccccccc-aaaaaaaa");
    expect(cardHref("/research/r1/report", "map")).toBe("/research/r1/report?view=map");
    const graph = explorerHref("/research/r1/report", { view: "graph", path: ["sec-11111111", "claim-c1"], card: "claim-c1" });
    expect(graph).toBe("/research/r1/report?view=graph&path=sec-11111111.claim-c1&card=claim-c1");
    expect(parsePath(new URL(graph, "http://x").searchParams.get("path"))).toEqual(["sec-11111111", "claim-c1"]);
    expect(parsePath("")).toBeNull();
  });
});
