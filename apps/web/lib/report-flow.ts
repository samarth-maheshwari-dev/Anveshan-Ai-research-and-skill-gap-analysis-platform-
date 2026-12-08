/**
 * The report as a flow graph (Report Explorer → Graph): the report → its parts → the claims each part cites → the
 * sources behind each claim (the one it came from, the ones that back it, the ones that dispute it). Every node opens
 * the matching flashcard. Built by code from the report — labels, links and tiers are the server's, never a model's.
 * Tested in lib/__tests__/flow-graph.test.ts.
 */

import type { components } from "@/lib/api/schema";
import type { FlowNode, FlowStatus, FlowTone } from "@/lib/flow-graph";
import { countLabels, labelExplanation } from "@/lib/report";
import {
  CLAIM_RANK,
  claimCardId,
  claimEvidence,
  claimVerdicts,
  docCitations,
  gist,
  linkId,
  linkMeaning,
  numbersText,
  sectionCardId,
  sourceCardId,
  sourceMap,
} from "@/lib/report-cards";

type Report = components["schemas"]["ReportView"];

const TRUST: Record<string, { word: string; tone: FlowTone }> = {
  SUPPORTED: { word: "Supported", tone: "supported" },
  WEAK: { word: "Weak evidence", tone: "weak" },
  CONFLICTING: { word: "Conflicting", tone: "conflict" },
  NO_SOURCE: { word: "No source found", tone: "none" },
};

export function tierWord(tier: string | undefined): string {
  return tier === "HIGH" ? "High credibility" : tier === "MEDIUM" ? "Medium credibility" : tier === "LOW" ? "Low credibility" : "Credibility unknown";
}

/** The tier in one word, for the small line on a source card ("Supports · High"); the card's back has the full words. */
const tierShort = (tier: string | undefined) => (tier === "HIGH" ? "High" : tier === "MEDIUM" ? "Medium" : tier === "LOW" ? "Low" : "Unrated");

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export function reportFlow(report: Report): FlowNode {
  const claims = report.claims ?? {};
  const sources = report.sources ?? {};
  const map = sourceMap(report);
  const nodes = new Map(map.nodes.map((n) => [n.id, n]));
  const counts = countLabels(Object.values(claims).map((c) => c.trustLabel));
  const total = counts.SUPPORTED + counts.WEAK + counts.CONFLICTING + counts.NO_SOURCE;

  const numbers = new Map<string, number[]>();
  for (const c of report.citations ?? []) {
    if (!c.claimId || typeof c.n !== "number") continue;
    const list = numbers.get(c.claimId) ?? [];
    if (!list.includes(c.n)) list.push(c.n);
    numbers.set(c.claimId, list.sort((a, b) => a - b));
  }
  const firstNumber = (id: string) => numbers.get(id)?.[0] ?? 1e9;
  const sourceTitle = (id: string) => nodes.get(id)?.title ?? sources[id]?.title ?? "Untitled source";

  const claimNode = (claimId: string): FlowNode => {
    const c = claims[claimId]!;
    const origin = c.sourceId ?? "";
    const verdicts = claimVerdicts(c).filter((v) => v.sourceId !== origin && sources[v.sourceId]);
    const backers = [...new Set(verdicts.filter((v) => v.verdict === "SUPPORTS").map((v) => v.sourceId))];
    const critics = [...new Set(verdicts.filter((v) => v.verdict === "CONTRADICTS").map((v) => v.sourceId))];
    const t = TRUST[c.trustLabel ?? ""] ?? TRUST.NO_SOURCE!;
    const status: FlowStatus = { key: c.trustLabel ?? "NO_SOURCE", word: t.word, tone: t.tone };
    const originTier = sources[origin]?.credibilityTier ?? "";

    const leaves: FlowNode[] = [];
    if (sources[origin]) {
      leaves.push({
        id: sourceCardId(origin),
        title: sourceTitle(origin),
        mark: numbersText(nodes.get(origin)?.numbers ?? []),
        meta: `Said it · ${tierShort(originTier)}`,
        link: "origin",
        back: [
          [tierWord(originTier), sources[origin]?.credibilityReason].filter(Boolean).join(": "),
          `Gave ${plural(nodes.get(origin)?.claimCount ?? 1, "claim")} to the report`,
        ],
        cardId: sourceCardId(origin),
      });
    }
    for (const [kind, ids] of [["CONTRADICTS", critics], ["SUPPORTS", backers]] as const) {
      for (const id of ids) {
        const tier = sources[id]?.credibilityTier ?? "";
        leaves.push({
          id: linkId(kind, id, origin),
          title: sourceTitle(id),
          mark: numbersText(nodes.get(id)?.numbers ?? []),
          meta: `${kind === "SUPPORTS" ? "Supports" : "Contradicts"} · ${tierShort(tier)}`,
          link: kind === "SUPPORTS" ? "supports" : "contradicts",
          back: [`${tierWord(tier)}. ${linkMeaning(kind, tier, originTier)}`],
          cardId: linkId(kind, id, origin),
        });
      }
    }

    return {
      id: claimCardId(claimId),
      title: c.text ?? "",
      mark: numbersText(numbers.get(claimId) ?? []),
      status,
      back: [
        `Backed by ${backers.length} · disputed by ${critics.length}`,
        labelExplanation(c.trustLabel, claimEvidence(c, sources)),
      ],
      cardId: claimCardId(claimId),
      children: leaves,
    };
  };

  const sectionNodes = (report.sections ?? [])
    .filter((s) => s.key !== "references" && gist(s.contentDoc).length > 0)
    .map((s, i): FlowNode => {
      const ids = [...new Set(docCitations(s.contentDoc).map((c) => c.claimId))]
        .filter((id) => claims[id]?.text)
        .sort((a, b) => (CLAIM_RANK[claims[a]!.trustLabel ?? ""] ?? 9) - (CLAIM_RANK[claims[b]!.trustLabel ?? ""] ?? 9) || firstNumber(a) - firstNumber(b) || a.localeCompare(b));
      const conflicts = ids.filter((id) => claims[id]!.trustLabel === "CONFLICTING").length;
      const weak = ids.filter((id) => claims[id]!.trustLabel === "WEAK").length;
      return {
        id: sectionCardId(s.id ?? String(i)),
        title: s.title ?? `Part ${i + 1}`,
        mark: `Part ${i + 1}`,
        meta: [plural(ids.length, "claim"), conflicts ? `${conflicts} conflicting` : weak ? `${weak} weak` : ""].filter(Boolean).join(" · "),
        back: [gist(s.contentDoc, 150)],
        cardId: sectionCardId(s.id ?? String(i)),
        children: ids.map(claimNode),
      };
    });

  return {
    id: "root",
    title: report.title ?? "Research report",
    value: `${total ? Math.round((counts.SUPPORTED * 100) / total) : 0}%`,
    valueWord: "supported",
    meta: `${plural(map.nodes.length, "source")} · ${plural(total, "claim")}`,
    cardId: "overview",
    children: sectionNodes,
  };
}
