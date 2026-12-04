import { describe, expect, it } from "vitest";

import { groupStages, progressCount, stageTitle, type RoadmapNode } from "../roadmap";

const n = (name: string, stage: number, position: number, progress = "TODO"): RoadmapNode => ({
  skillId: name,
  name,
  stage,
  position,
  progress,
});

describe("roadmap grouping (T-24-04 UI)", () => {
  it("groups by stage, top to bottom, alternating left and right in server order", () => {
    const stages = groupStages([n("Spring Boot", 3, 4), n("Java", 1, 1), n("Docker", 1, 2), n("Git", 1, 3), n("OOP", 2, 5)]);
    expect(stages.map((s) => s.stage)).toEqual([1, 2, 3]);
    expect(stages[0].left.map((x) => x.name)).toEqual(["Java", "Git"]);
    expect(stages[0].right.map((x) => x.name)).toEqual(["Docker"]);
    expect(stages[0].title).toBe("Start here");
  });

  it("counts progress and names late stages", () => {
    expect(progressCount([n("a", 1, 1, "DONE"), n("b", 1, 2, "STARTED"), n("c", 2, 3)])).toEqual({ done: 1, started: 1, total: 3 });
    expect(stageTitle(7)[0]).toBe("Expert");
  });
});
