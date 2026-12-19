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
  scoreAnswer,
  sourceMap,
  type Card,
} from "@/lib/report-cards";
import { quizContext, quizFor } from "@/lib/report-quiz";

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

  test("T-17-08 quiz: real questions about the content, the answer is the data, and it points at its source", () => {
    const deck = buildDeck(report);
    const ctx = quizContext(report);
    expect(quizFor(deck[0], ctx)).toBeNull(); // overview only flips

    // c1 has no number to blank out → "how strong is the proof?", answered by its own (code-computed) trust label
    const claim = quizFor(deck[2], ctx)!;
    expect(claim.prompt).toBeUndefined();
    expect(claim.question).toBe("How strong is the proof for this fact?");
    expect(claim.answer).toBe("t:CONFLICTING");
    expect(claim.options.map((o) => o.value)).toEqual(["t:SUPPORTED", "t:WEAK", "t:CONFLICTING", "t:NO_SOURCE"]);
    expect(claim.hint).toBeTruthy();
    expect(claim.proofClaimId).toBe("c1");
    // no trust label either → "which source said it?"
    const unlabelled = quizFor({ ...(deck[2] as Extract<Card, { kind: "CLAIM" }>), label: "" }, ctx)!;
    expect(unlabelled.answer).toBe(`s:${A}`);
    expect(unlabelled.options.map((o) => o.label)).toContain("NEJM randomized trial");
    expect(quizFor(deck[2], ctx)).toEqual(claim); // same card, same question and order

    const link = quizFor(deck.find((c) => c.kind === "LINK")!, ctx)!;
    expect(link.answer).toBe("CONTRADICTS");
    expect(link.question).toBe("Do these two sources agree?");
    expect(link.proofClaimId).toBe("c1");

    const fromA = deck.find((c) => c.kind === "SOURCE" && c.sourceId === A)!;
    expect(quizFor(fromA, ctx)).toMatchObject({ answer: "c:c1", proofClaimId: "c1" });
    expect(quizFor(fromA, ctx)!.options).toHaveLength(2);
    // C gave no claim of its own, and the only section holds every claim: nothing honest to ask → flip only
    expect(quizFor(deck.find((c) => c.kind === "SOURCE" && c.sourceId === C)!, ctx)).toBeNull();
    expect(quizFor(deck[1], ctx)).toBeNull();
  });

  test("T-17-16 quiz fill-in-the-blank: hides a number only, options from other claims, never repeats the answer", () => {
    const card: Extract<Card, { kind: "CLAIM" }> = { kind: "CLAIM", id: "claim-x", claimId: "x", text: "Apps return 40 percent of lost items within a week.", label: "SUPPORTED", quote: "", sourceId: A, numbers: [], supports: [], contradicts: [] };
    const ctx = {
      claims: [
        { claimId: "x", text: card.text, sourceId: A },
        { claimId: "y", text: "Only 12 percent of students report a loss.", sourceId: B },
      ],
      sectionClaims: new Map(),
      sourceTitles: new Map([[A, "NEJM"], [B, "Cochrane"]]),
    };
    const q = quizFor(card, ctx)!;
    expect(q.prompt).toBe("Apps return _____ of lost items within a week.");
    expect(q.answer).toBe("a:40 percent");
    expect(q.options).toHaveLength(4);
    expect(q.options.map((o) => o.label)).toContain("12 percent");
    expect(new Set(q.options.map((o) => o.label)).size).toBe(4);
    expect(q.proofClaimId).toBe("x");

    const words = { ...card, id: "claim-w", text: "Volunteers organise collection drives across hostels." };
    const wq = quizFor(words, { ...ctx, claims: [{ claimId: "w", text: words.text, sourceId: A }, { claimId: "z", text: "Students prefer smartphone reminders and campus noticeboards.", sourceId: B }] })!;
    // no number: no random word is blanked; the card asks how strong the proof is instead
    expect(wq.prompt).toBeUndefined();
    expect(wq.answer).toBe("t:SUPPORTED");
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
