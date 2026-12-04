import type { components } from "./api/schema";

export type RoadmapNode = components["schemas"]["RoadmapNodeView"];

export type RoadmapStage = { stage: number; title: string; hint: string; left: RoadmapNode[]; right: RoadmapNode[] };

const TITLES: Record<number, [string, string]> = {
  1: ["Start here", "The basics everything else builds on."],
  2: ["Build on it", "Needs the step above."],
  3: ["Go deeper", "The core tools of the job."],
  4: ["Advanced", "What makes you stand out."],
};

export function stageTitle(stage: number): [string, string] {
  return TITLES[stage] ?? ["Expert", "For later, once the rest is solid."];
}

/**
 * Groups roadmap boxes into its vertical steps (stage 1 at the top), keeping the server's order inside a step, and
 * splits each step's boxes left / right of the spine like roadmap.sh (first, third … on the left).
 */
export function groupStages(nodes: RoadmapNode[]): RoadmapStage[] {
  const byStage = new Map<number, RoadmapNode[]>();
  for (const n of [...nodes].sort((a, b) => (a.position ?? 0) - (b.position ?? 0))) {
    const s = n.stage ?? 1;
    byStage.set(s, [...(byStage.get(s) ?? []), n]);
  }
  return [...byStage.entries()]
    .sort(([a], [b]) => a - b)
    .map(([stage, list]) => {
      const [title, hint] = stageTitle(stage);
      return {
        stage,
        title,
        hint,
        left: list.filter((_, i) => i % 2 === 0),
        right: list.filter((_, i) => i % 2 === 1),
      };
    });
}

/** "4 of 12 done" — DONE only (verified at the needed level). */
export function progressCount(nodes: RoadmapNode[]): { done: number; started: number; total: number } {
  return {
    done: nodes.filter((n) => n.progress === "DONE").length,
    started: nodes.filter((n) => n.progress === "STARTED").length,
    total: nodes.length,
  };
}
