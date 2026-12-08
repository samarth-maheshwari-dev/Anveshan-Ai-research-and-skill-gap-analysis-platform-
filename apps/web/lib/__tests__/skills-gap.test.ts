import { describe, expect, test } from "vitest";

import { categoryWord, mirrorLine, mirrorSummary, readinessLine } from "../skills-gap";

describe("T-24-11 calibration mirror words (K-FR-17)", () => {
  test("self-rating vs evidence line", () => {
    expect(mirrorLine(4, null)).toBe("You said 4 · evidence —");
    expect(mirrorLine(2, 3)).toBe("You said 2 · evidence says 3");
  });

  test("summary names over- and underrated categories in plain words", () => {
    expect(mirrorSummary(["FRAMEWORK"], ["DATA"])).toBe("You overrate frameworks, underrate data.");
    expect(mirrorSummary(["DEVOPS", "CLOUD", "TOOL"], [])).toBe("You overrate DevOps, cloud and tools.");
    expect(mirrorSummary([], [])).toBeNull();
    expect(categoryWord("SOMETHING_NEW")).toBe("other skills");
  });
});

describe("T-24-06 readiness line", () => {
  test("explains the number", () => {
    expect(readinessLine(0, 0, 4)).toContain("None of the 4 skills");
    expect(readinessLine(64, 2, 4)).toContain("2 of 4 skills proven");
    expect(readinessLine(100, 4, 4)).toContain("All 4 skills");
    expect(readinessLine(0, 0, 0)).toContain("self-reported");
  });
});
