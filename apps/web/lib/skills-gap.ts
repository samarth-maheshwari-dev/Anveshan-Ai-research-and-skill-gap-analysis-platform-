/**
 * Words for the gap table and calibration mirror (PRD K.3 step 4, K-FR-17). Numbers come from the API (computed by
 * code); this file only turns them into plain sentences.
 */

/** How much the role needs a skill (priority 1–5). */
export const PRIORITY_WORD: Record<number, string> = {
  5: "Must have",
  4: "Very important",
  3: "Important",
  2: "Useful",
  1: "Nice to have",
};

export type GapStatus = "STRONG" | "DEVELOPING" | "UNVERIFIED" | "MISSING";
export type MirrorVerdict = "OVERRATED" | "UNDERRATED" | "NO_EVIDENCE" | "MATCHED";

/** Skill catalog category → the word a user reads ("You overrate backend"). */
const CATEGORY_WORD: Record<string, string> = {
  LANGUAGE: "programming languages",
  FRAMEWORK: "frameworks",
  FRONTEND: "frontend",
  MOBILE: "mobile",
  DATABASE: "databases",
  DEVOPS: "DevOps",
  CLOUD: "cloud",
  TOOL: "tools",
  CONCEPT: "core concepts",
  DATA: "data",
  DESIGN: "design",
  BUSINESS: "business skills",
  DOMAIN: "domain knowledge",
  SOFT: "soft skills",
};

export function categoryWord(category: string | undefined | null): string {
  return (category && CATEGORY_WORD[category]) ?? "other skills";
}

function list(words: string[]): string {
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

/** "You overrate frameworks, underrate data." — null when the evidence agrees with you (or there is none yet). */
export function mirrorSummary(over: string[] = [], under: string[] = []): string | null {
  const parts: string[] = [];
  if (over.length) parts.push(`overrate ${list(over.map(categoryWord))}`);
  if (under.length) parts.push(`underrate ${list(under.map(categoryWord))}`);
  return parts.length ? `You ${parts.join(", ")}.` : null;
}

/** "You said 4 · evidence —" / "You said 2 · evidence says 3". */
export function mirrorLine(selfRating: number, verifiedLevel: number | null | undefined): string {
  return `You said ${selfRating} · ${verifiedLevel == null ? "evidence —" : `evidence says ${verifiedLevel}`}`;
}

export const VERDICT_WORD: Record<MirrorVerdict, string> = {
  OVERRATED: "Rated higher than the evidence",
  UNDERRATED: "Better than you think",
  NO_EVIDENCE: "No proof yet",
  MATCHED: "Matches the evidence",
};

/** One line under the readiness number. */
export function readinessLine(percent: number, proven: number, counted: number): string {
  if (counted === 0) return "Nothing here can be proven yet — these skills are self-reported.";
  if (proven === 0) return `None of the ${counted} skills is proven at the needed level yet. Start with the top row.`;
  if (percent >= 100) return `All ${counted} skills are proven at the needed level.`;
  return `${proven} of ${counted} skills proven at the needed level, weighted by how much the role needs them.`;
}
