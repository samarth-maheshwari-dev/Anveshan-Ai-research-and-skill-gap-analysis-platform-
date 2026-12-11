import { describe, expect, test } from "vitest";

import type { components } from "@/lib/api/schema";
import { FLOW, columnsFor, curve, flowLayout, neighbours, pathTo, resolvePath, type FlowNode } from "@/lib/flow-graph";
import { cardIndex, cardLabel, relatedCards, sourceMap } from "@/lib/report-cards";
import { reportFlow } from "@/lib/report-flow";
import { skillCards, skillFlow, skillInfos, skillQuiz, type SkillCard } from "@/lib/skills-flow";

type Report = components["schemas"]["ReportView"];
type Target = components["schemas"]["TargetView"];

const A = "aaaaaaaa-0000-0000-0000-000000000001";
const B = "bbbbbbbb-0000-0000-0000-000000000002";
const C = "cccccccc-0000-0000-0000-000000000003";
const D = "dddddddd-0000-0000-0000-000000000004";
const cite = (claimId: string, sourceId: string, n: number) => ({ type: "citation", attrs: { claimId, sourceId, n } });
const para = (...content: object[]) => ({ type: "paragraph", content });
const text = (t: string) => ({ type: "text", text: t });

/** c1 from A (NEJM): B backs it, C (a blog) disputes it, A's own verdict is ignored; c2 from D stands alone. */
const report: Report = {
  title: "Does intermittent fasting help weight loss?",
  sources: {
    [A]: { title: "NEJM randomized trial", credibilityTier: "HIGH" },
    [B]: { title: "Cochrane review", credibilityTier: "HIGH" },
    [C]: { title: "Healthline blog", credibilityTier: "LOW" },
    [D]: { title: "Times of India", credibilityTier: "MEDIUM" },
  },
  claims: {
    c1: { text: "Fasting works about as well as calorie counting.", trustLabel: "CONFLICTING", sourceId: A, labelReason: { verdicts: [{ sourceId: A, verdict: "SUPPORTS" }, { sourceId: B, verdict: "SUPPORTS" }, { sourceId: C, verdict: "CONTRADICTS" }] } },
    c2: { text: "Many people in India try fasting.", trustLabel: "WEAK", sourceId: D, labelReason: { verdicts: [] } },
  },
  citations: [
    { n: 1, claimId: "c1", sourceId: A },
    { n: 2, claimId: "c2", sourceId: D },
  ],
  sections: [
    { id: "11111111-aaaa", key: "findings", title: "Findings", contentDoc: { type: "doc", content: [para(text("Many try it. "), cite("c2", D, 2), text(" It matches calorie counting. "), cite("c1", A, 1))] } },
    { id: "22222222-bbbb", key: "references", title: "References", contentDoc: { type: "doc", content: [para(text("[1] NEJM"))] } },
  ],
};

const node = (id: string, children: FlowNode[] = [], cardId = id): FlowNode => ({ id, title: id, cardId, children });
const tree = node("root", [node("a", [node("a1", [node("a1x")]), node("a2")]), node("b", [node("b1")])], "overview");

describe("Flow graph (Report Explorer graph + skill map)", () => {
  test("T-17-12 resolvePath / columnsFor / pathTo: first cards picked by default, unknown ids fall back, deep links find the node", () => {
    expect(resolvePath(tree, []).map((n) => n.id)).toEqual(["a", "a1"]);
    expect(resolvePath(tree, ["b"]).map((n) => n.id)).toEqual(["b", "b1"]);
    expect(resolvePath(tree, ["zzz", "a2"]).map((n) => n.id)).toEqual(["a", "a2"]);
    expect(resolvePath(tree, ["a", "a1", "a1x"]).map((n) => n.id)).toEqual(["a", "a1", "a1x"]);
    expect(resolvePath(tree, ["a", "a1", "nope"]).map((n) => n.id)).toEqual(["a", "a1"]);
    expect(columnsFor(tree, resolvePath(tree, [])).map((c) => c.map((n) => n.id))).toEqual([["a", "b"], ["a1", "a2"], ["a1x"]]);
    expect(columnsFor(tree, resolvePath(tree, ["b"])).map((c) => c.map((n) => n.id))).toEqual([["a", "b"], ["b1"]]);
    expect(pathTo(tree, "a1x")).toEqual(["a", "a1", "a1x"]);
    expect(pathTo(tree, "overview")).toEqual([]);
    expect(pathTo(tree, "missing")).toBeNull();
    // the same card deep in one branch and one column up in another: the shallower one wins
    const twice = node("root", [node("a", [node("a1", [node("dup-leaf", [], "dup")])]), node("b", [node("dup-skill", [], "dup")])]);
    expect(pathTo(twice, "dup")).toEqual(["b", "dup-skill"]);
    expect(neighbours([[node("a"), node("b")], [node("a1"), node("a2")]], "a2")).toEqual({ col: 1, prev: node("a1"), next: undefined });
  });

  test("T-17-13 flowLayout: columns left → right with even gaps, cards never overlap, long columns fold, narrow canvas stacks top → bottom", () => {
    const col = (n: number, p: string) => Array.from({ length: n }, (_, i) => node(`${p}${i}`));
    const l = flowLayout(tree, [col(3, "s"), col(10, "c"), col(2, "x")], 944);
    expect(l.width).toBe(944);
    expect(l.root.x).toBe(FLOW.pad);
    const [c0, c1, c2] = l.columns;
    expect(c0![0]!.x).toBe(FLOW.pad + FLOW.root + 60);
    expect(c1![0]!.x - (c0![0]!.x + FLOW.width[0])).toBe(60);
    expect(c2![0]!.x + FLOW.width[2] + FLOW.pad).toBe(944);
    expect(c1).toHaveLength(FLOW.perColumn);
    expect(l.hidden).toEqual([0, 10 - FLOW.perColumn, 0]);
    for (const c of l.columns) for (let i = 1; i < c.length; i++) expect(c[i]!.y - c[i - 1]!.y).toBe(c[i - 1]!.h + FLOW.gapY);
    for (const c of l.columns) expect(c[0]!.y).toBeGreaterThanOrEqual(FLOW.pad);
    expect(flowLayout(tree, [col(3, "s"), col(10, "c")], 944, new Set([1])).hidden).toEqual([0, 0]);
    // Phone: no sideways scroll; columns stack below each other, each inside the canvas.
    const phone = flowLayout(tree, [col(2, "s"), col(3, "c")], 360);
    expect(phone.vertical).toBe(true);
    expect(phone.width).toBe(360);
    for (const c of phone.columns) for (const b of c) expect(b.x + b.w).toBeLessThanOrEqual(360);
    expect(phone.columns[1]![0]!.y).toBeGreaterThan(phone.columns[0]!.at(-1)!.y + phone.columns[0]!.at(-1)!.h);
    expect(phone.height).toBeGreaterThan(phone.columns[1]!.at(-1)!.y);
    expect(l.vertical).toBe(false);
    const wide = flowLayout(tree, [col(2, "s")], 1400);
    expect(wide.root.x).toBeGreaterThan(FLOW.pad);
    expect(curve(l.root, c0![0]!)).toMatch(new RegExp(`^M ${l.root.x + l.root.w} ${l.root.y + l.root.h / 2} C`));
  });

  test("T-17-14 reportFlow: report → parts → claims (conflicts first) → the source it came from, then disputes, then backers", () => {
    const root = reportFlow(report);
    expect(root.value).toBe("0%");
    expect(root.cardId).toBe("overview");
    expect(root.children!.map((s) => s.title)).toEqual(["Findings"]);
    const part = root.children![0]!;
    expect(part.meta).toBe("2 claims · 1 conflicting");
    expect(part.children!.map((c) => c.cardId)).toEqual(["claim-c1", "claim-c2"]);
    const claim = part.children![0]!;
    expect(claim.status).toEqual({ key: "CONFLICTING", word: "Conflicting", tone: "conflict" });
    expect(claim.children!.map((l) => [l.link, l.cardId])).toEqual([
      ["origin", "src-aaaaaaaa"],
      ["contradicts", "x-cccccccc-aaaaaaaa"],
      ["supports", "s-bbbbbbbb-aaaaaaaa"],
    ]);
    const index = cardIndex(report);
    const every = (n: FlowNode): FlowNode[] => [n, ...(n.children ?? []).flatMap(every)];
    for (const n of every(root)) expect(index.has(n.cardId!), n.cardId).toBe(true);
    expect(pathTo(root, "x-cccccccc-aaaaaaaa")).toEqual(["sec-11111111", "claim-c1", "x-cccccccc-aaaaaaaa"]);
  });

  test("T-17-15 relatedCards: flashcards linked like the graph — claim ↔ source ↔ link ↔ section", () => {
    const index = cardIndex(report);
    const nodes = new Map(sourceMap(report).nodes.map((n) => [n.id, n]));
    expect(relatedCards(index.get("claim-c1")!, index).map((c) => c.id)).toEqual([
      "src-aaaaaaaa",
      "x-cccccccc-aaaaaaaa",
      "s-bbbbbbbb-aaaaaaaa",
      "sec-11111111",
    ]);
    expect(relatedCards(index.get("x-cccccccc-aaaaaaaa")!, index).map((c) => c.id)).toEqual(["claim-c1", "src-cccccccc", "src-aaaaaaaa"]);
    expect(relatedCards(index.get("sec-11111111")!, index).map((c) => c.id)).toEqual(["claim-c2", "claim-c1"]);
    expect(cardLabel(index.get("x-cccccccc-aaaaaaaa")!, nodes)).toBe("Healthline blog contradicts [1]");
    expect(cardLabel(index.get("claim-c2")!, nodes)).toBe("Claim [2]: Many people in India try fas…");
  });
});

const R = "r0000000-0000-0000-0000-000000000001";
const J = "j0000000-0000-0000-0000-000000000002";
const N = "n0000000-0000-0000-0000-000000000003";
const G = "g0000000-0000-0000-0000-000000000004";
const H = "h0000000-0000-0000-0000-000000000005";

/** Full stack: React and Node need JavaScript, JavaScript needs HTML (added by the roadmap as a prerequisite). */
const target: Target = {
  roleName: "Full Stack Developer",
  readiness: { percent: 25, proven: 1, counted: 4 },
  gap: [
    { skillId: R, name: "React", category: "FRAMEWORK", status: "MISSING", priority: 5, requiredLevel: 3, selfRating: 2 },
    { skillId: J, name: "JavaScript", category: "LANGUAGE", status: "DEVELOPING", priority: 5, requiredLevel: 4, selfRating: 3, verifiedLevel: 2 },
    { skillId: N, name: "Node.js", category: "FRAMEWORK", status: "UNVERIFIED", priority: 4, requiredLevel: 3 },
    { skillId: G, name: "Git", category: "TOOL", status: "STRONG", priority: 3, requiredLevel: 2, verifiedLevel: 3 },
  ],
  roadmap: [
    { skillId: H, name: "HTML", category: "FRONTEND", addedAsPrerequisite: true, stage: 1, position: 0, prerequisites: [] },
    { skillId: J, name: "JavaScript", category: "LANGUAGE", stage: 2, position: 1, prerequisites: [H], description: "The language of the web.", topics: ["Closures"] },
    { skillId: R, name: "React", category: "FRAMEWORK", stage: 3, position: 2, prerequisites: [J], findings: [{ text: "Most postings ask for React." }], proofTask: "Build a todo app." },
    { skillId: N, name: "Node.js", category: "FRAMEWORK", stage: 3, position: 3, prerequisites: [J] },
    { skillId: G, name: "Git", category: "TOOL", stage: 1, position: 4, prerequisites: [] },
  ],
};

describe("Skill map (Skill Gap Analysis)", () => {
  test("T-24-12 skillFlow: role → areas → skills (gap order) → learn-first and opens-up skills, every node a card", () => {
    expect(skillInfos(target).map((s) => [s.name, s.status])).toEqual([
      ["React", "MISSING"],
      ["JavaScript", "DEVELOPING"],
      ["Node.js", "UNVERIFIED"],
      ["Git", "STRONG"],
      ["HTML", null],
    ]);
    const root = skillFlow(target);
    expect(root.value).toBe("25%");
    expect(root.children!.map((a) => a.title)).toEqual(["Frameworks", "Programming languages", "Tools", "Frontend"]);
    const frameworks = root.children![0]!;
    expect(frameworks.meta).toBe("1 unverified · 1 missing");
    expect(frameworks.children!.map((s) => [s.title, s.status?.word, s.mark])).toEqual([
      ["React", "Missing", "Needs L3"],
      ["Node.js", "Unverified", "Needs L3"],
    ]);
    const js = root.children![1]!.children![0]!;
    expect(js.children!.map((l) => [l.link, l.title])).toEqual([
      ["prerequisite", "HTML"],
      ["unlocks", "React"],
      ["unlocks", "Node.js"],
    ]);
    const cards = skillCards(target);
    const every = (n: FlowNode): FlowNode[] => [n, ...(n.children ?? []).flatMap(every)];
    for (const n of every(root)) expect(cards.has(n.cardId!), n.cardId).toBe(true);
    const role = cards.get("role") as Extract<SkillCard, { kind: "ROLE" }>;
    expect(role.counts).toEqual({ STRONG: 1, DEVELOPING: 1, UNVERIFIED: 1, MISSING: 1 });
    expect(role.mustHaves).toEqual(["React", "JavaScript"]);
  });

  test("T-24-13 skillQuiz: 'learn first' never offers an earlier skill as a wrong answer; no prerequisite → its priority", () => {
    const cards = skillCards(target);
    const all = skillInfos(target);
    const react = skillQuiz(cards.get("skill-r0000000")!, all)!;
    expect(react.answer).toBe(J);
    expect(react.options.map((o) => o.label)).toEqual(["Git", "JavaScript", "Node.js"]);
    expect(react.options.map((o) => o.label)).not.toContain("HTML");
    expect(skillQuiz(cards.get("skill-g0000000")!, all)!.answer).toBe("IMPORTANT");
    expect(skillQuiz(cards.get("skill-h0000000")!, all)!.answer).toBe("USEFUL");
    expect(skillQuiz(cards.get("role")!, all)).toBeNull();
  });
});
