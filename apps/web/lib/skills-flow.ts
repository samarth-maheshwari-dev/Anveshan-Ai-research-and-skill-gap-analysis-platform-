/**
 * The skill map (Skill Gap Analysis → Skill map): a target role as a flow graph — the role → its skill areas → the
 * skills in an area → what to learn first and what each skill opens up — and a flashcard for every node. Status,
 * levels and order come from the API (computed by code: gap analysis, roadmap); this file only arranges them and
 * builds each card's quiz from the same data. Tested in lib/__tests__/flow-graph.test.ts.
 */

import type { components } from "@/lib/api/schema";
import type { FlowNode, FlowTone } from "@/lib/flow-graph";
import { PRIORITY_WORD, categoryWord, type GapStatus } from "@/lib/skills-gap";

type Target = components["schemas"]["TargetView"];

export const GAP_WORD: Record<GapStatus, string> = { STRONG: "Strong", DEVELOPING: "Developing", UNVERIFIED: "Unverified", MISSING: "Missing" };
const GAP_TONE: Record<GapStatus, FlowTone> = { STRONG: "supported", DEVELOPING: "weak", UNVERIFIED: "none", MISSING: "conflict" };
const GAP_ORDER: GapStatus[] = ["STRONG", "DEVELOPING", "UNVERIFIED", "MISSING"];

const short = (id: string) => id.replaceAll("-", "").slice(0, 8);
export const skillCardId = (skillId: string) => `skill-${short(skillId)}`;
export const areaCardId = (category: string) => `area-${category.toLowerCase()}`;

/** Everything the map and the cards know about one skill. `status` is null for a skill added only as a prerequisite. */
export type SkillInfo = {
  skillId: string;
  name: string;
  category: string;
  status: GapStatus | null;
  required: number | null;
  self: number | null;
  verified: number | null;
  priority: number;
  description: string;
  findings: string[];
  topics: string[];
  proofTask: string;
  prerequisites: string[];
  origin: string;
  soft: boolean;
};

export type SkillCard =
  | { kind: "ROLE"; id: "role"; role: string; readiness: number; total: number; counts: Record<GapStatus, number>; mustHaves: string[] }
  | { kind: "AREA"; id: string; category: string; word: string; skills: SkillInfo[] }
  | { kind: "SKILL"; id: string; role: string; skill: SkillInfo; prerequisites: SkillInfo[]; unlocks: SkillInfo[] };

const isGap = (s: unknown): s is GapStatus => typeof s === "string" && (GAP_ORDER as string[]).includes(s);

/**
 * The skills in the order the gap table uses (priority × gap, from the API), then the ones the roadmap added as
 * prerequisites (by step). Details come from the roadmap node of the same skill.
 */
export function skillInfos(target: Target): SkillInfo[] {
  const roadmap = new Map((target.roadmap ?? []).filter((n) => n.skillId).map((n) => [n.skillId!, n]));
  const seen = new Set<string>();
  const out: SkillInfo[] = [];
  const push = (skillId: string, status: GapStatus | null, gapRow?: components["schemas"]["GapRowView"]) => {
    if (seen.has(skillId)) return;
    seen.add(skillId);
    const n = roadmap.get(skillId);
    out.push({
      skillId,
      name: n?.name ?? gapRow?.name ?? "Skill",
      category: n?.category ?? gapRow?.category ?? "CONCEPT",
      status,
      required: gapRow?.requiredLevel ?? n?.requiredLevel ?? null,
      self: gapRow?.selfRating ?? n?.selfRating ?? null,
      verified: gapRow?.verifiedLevel ?? n?.verifiedLevel ?? null,
      priority: gapRow?.priority ?? n?.priority ?? 2,
      description: n?.description ?? "",
      findings: (n?.findings ?? []).map((f) => f.text ?? "").filter(Boolean),
      topics: n?.topics ?? [],
      proofTask: n?.proofTask ?? "",
      prerequisites: (n?.prerequisites ?? []).filter((id) => id !== skillId),
      origin: n?.addedAsPrerequisite ? "PREREQUISITE" : (n?.origin ?? ""),
      soft: gapRow?.soft ?? n?.soft ?? false,
    });
  };
  for (const g of target.gap ?? []) if (g.skillId) push(g.skillId, isGap(g.status) ? g.status : "MISSING", g);
  const rest = [...roadmap.values()].sort((a, b) => (a.stage ?? 9) - (b.stage ?? 9) || (a.position ?? 0) - (b.position ?? 0));
  for (const n of rest) push(n.skillId!, null);
  return out;
}

/** Every skill-map card by id: the role, one per area (in order of first appearance), one per skill. */
export function skillCards(target: Target): Map<string, SkillCard> {
  const infos = skillInfos(target);
  const byId = new Map(infos.map((s) => [s.skillId, s]));
  const role = target.roleName ?? "This role";
  const counts = { STRONG: 0, DEVELOPING: 0, UNVERIFIED: 0, MISSING: 0 } as Record<GapStatus, number>;
  for (const s of infos) if (s.status) counts[s.status]++;
  const cards = new Map<string, SkillCard>();
  cards.set("role", {
    kind: "ROLE",
    id: "role",
    role,
    readiness: target.readiness?.percent ?? 0,
    total: infos.filter((s) => s.status).length,
    counts,
    mustHaves: infos.filter((s) => s.status && s.status !== "STRONG" && s.priority >= 5).slice(0, 4).map((s) => s.name),
  });
  for (const category of [...new Set(infos.map((s) => s.category))]) {
    cards.set(areaCardId(category), {
      kind: "AREA",
      id: areaCardId(category),
      category,
      word: capitalize(categoryWord(category)),
      skills: infos.filter((s) => s.category === category),
    });
  }
  for (const s of infos) {
    cards.set(skillCardId(s.skillId), {
      kind: "SKILL",
      id: skillCardId(s.skillId),
      role,
      skill: s,
      prerequisites: s.prerequisites.map((id) => byId.get(id)).filter((x): x is SkillInfo => !!x),
      unlocks: infos.filter((o) => o.prerequisites.includes(s.skillId)),
    });
  }
  return cards;
}

function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

const levels = (s: SkillInfo) => `Needed ${s.required ?? "—"} · You said ${s.self ?? "—"} · Proven ${s.verified ?? "—"}`;

function statusOf(s: SkillInfo) {
  return s.status
    ? { key: s.status, word: GAP_WORD[s.status], tone: GAP_TONE[s.status] }
    : { key: "PREREQUISITE", word: "Learn first", tone: "primary" as FlowTone };
}

/** The role → areas → skills → learn-first / opens-up graph. */
export function skillFlow(target: Target): FlowNode {
  const cards = skillCards(target);
  const role = cards.get("role") as Extract<SkillCard, { kind: "ROLE" }>;
  const leaf = (s: SkillInfo, link: "prerequisite" | "unlocks"): FlowNode => ({
    id: `${link === "prerequisite" ? "pre" : "unl"}-${short(s.skillId)}`,
    title: s.name,
    meta: `${link === "prerequisite" ? "Learn first" : "Opens up"} · ${statusOf(s).word}`,
    link,
    back: [levels(s), s.description].filter(Boolean).slice(0, 2),
    cardId: skillCardId(s.skillId),
  });
  const areas = [...cards.values()].filter((c): c is Extract<SkillCard, { kind: "AREA" }> => c.kind === "AREA");
  return {
    id: "role",
    title: role.role,
    value: `${role.readiness}%`,
    valueWord: "ready",
    meta: `${role.total} skills · ${areas.length} areas`,
    cardId: "role",
    children: areas.map((a) => {
      const by = (st: GapStatus) => a.skills.filter((s) => s.status === st).length;
      const parts = GAP_ORDER.filter((st) => by(st) > 0).map((st) => `${by(st)} ${GAP_WORD[st].toLowerCase()}`);
      const top = [...a.skills].sort((x, y) => y.priority - x.priority).slice(0, 3).map((s) => s.name);
      return {
        id: a.id,
        title: a.word,
        mark: `${a.skills.length} skill${a.skills.length === 1 ? "" : "s"}`,
        meta: parts.slice(0, 2).join(" · ") || "Learn-first skills",
        back: [`Most needed: ${top.join(", ")}`, `${by("STRONG")} of ${a.skills.filter((s) => s.status).length} proven so far`],
        cardId: a.id,
        children: a.skills.map((s) => {
          const c = cards.get(skillCardId(s.skillId)) as Extract<SkillCard, { kind: "SKILL" }>;
          return {
            id: skillCardId(s.skillId),
            title: s.name,
            mark: s.required ? `Needs L${s.required}` : undefined,
            status: statusOf(s),
            meta: s.status ? PRIORITY_WORD[s.priority] ?? "Useful" : "Other skills build on it",
            back: [levels(s), s.description].filter(Boolean).slice(0, 2),
            cardId: c.id,
            children: [...c.prerequisites.map((p) => leaf(p, "prerequisite")), ...c.unlocks.map((u) => leaf(u, "unlocks"))],
          };
        }),
      };
    }),
  };
}

export type SkillQuiz = { question: string; options: { value: string; label: string }[]; answer: string };

const PRIORITY_BUCKETS = [
  { value: "MUST", label: "Must have", min: 5 },
  { value: "VERY", label: "Very important", min: 4 },
  { value: "IMPORTANT", label: "Important", min: 3 },
  { value: "USEFUL", label: "Useful / nice to have", min: 0 },
];

/**
 * A skill card's question, answered by the data: "What should you learn before X?" (one real prerequisite against
 * skills that come after it or sit beside it) or, when nothing comes first, "How much does this role need X?"
 * (its priority). Role and area cards only flip.
 */
export function skillQuiz(card: SkillCard, all: SkillInfo[]): SkillQuiz | null {
  if (card.kind !== "SKILL") return null;
  const s = card.skill;
  const byName = (a: SkillInfo, b: SkillInfo) => a.name.localeCompare(b.name);
  if (card.prerequisites.length > 0) {
    const answer = [...card.prerequisites].sort(byName)[0]!;
    // Every skill that comes before this one, directly or not — none of them may be offered as a wrong answer.
    const byId = new Map(all.map((o) => [o.skillId, o]));
    const before = new Set<string>();
    const stack = [...s.prerequisites];
    while (stack.length > 0) {
      const id = stack.pop()!;
      if (before.has(id)) continue;
      before.add(id);
      stack.push(...(byId.get(id)?.prerequisites ?? []));
    }
    const pool = [...card.unlocks, ...all.filter((o) => o.category === s.category), ...all].filter(
      (o) => o.skillId !== s.skillId && !before.has(o.skillId),
    );
    const distractors = [...new Map(pool.map((o) => [o.skillId, o])).values()].slice(0, 2);
    if (distractors.length > 0) {
      return {
        question: `What should you learn before ${s.name}?`,
        options: [answer, ...distractors].sort(byName).map((o) => ({ value: o.skillId, label: o.name })),
        answer: answer.skillId,
      };
    }
  }
  return {
    question: `How much does this role need ${s.name}?`,
    options: PRIORITY_BUCKETS.map(({ value, label }) => ({ value, label })),
    answer: PRIORITY_BUCKETS.find((b) => s.priority >= b.min)!.value,
  };
}
