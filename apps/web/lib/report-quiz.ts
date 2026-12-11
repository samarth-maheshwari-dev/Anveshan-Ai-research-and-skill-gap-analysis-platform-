/**
 * Report flashcard quiz (S-08): real multiple-choice questions about what the report found, built by code from the
 * report's stored claims, quotes, citations and sections. No model writes a question or decides an answer
 * (RULES §0.8). Every answer points at one claim, so the card can show the exact passage and the source it came from.
 * Same report + same card = same question and same option order (seeded by the card id).
 */

import type { components } from "@/lib/api/schema";
import { deckParts, type Card } from "@/lib/report-cards";

type Report = components["schemas"]["ReportView"];

export type QuizOption = { value: string; label: string };

export type Quiz = {
  question: string;
  /** Fill-in-the-blank: the claim with the answer hidden. The card front shows this instead of the claim. */
  prompt?: string;
  options: QuizOption[];
  answer: string;
  /** The claim whose source passage proves the answer, shown on the back after answering. */
  proofClaimId?: string;
};

type QuizClaim = { claimId: string; text: string; sourceId: string };
export type QuizContext = {
  claims: QuizClaim[];
  /** Section id → claim ids cited in it. */
  sectionClaims: Map<string, Set<string>>;
  sourceTitles: Map<string, string>;
};

export function quizContext(report: Report): QuizContext {
  const parts = deckParts(report);
  return {
    claims: parts.claims.map((c) => ({ claimId: c.claimId, text: c.text, sourceId: c.sourceId })),
    sectionClaims: new Map(parts.sections.map((s) => [s.sectionId, new Set(s.claimIds)])),
    sourceTitles: new Map(Object.entries(report.sources ?? {}).map(([id, s]) => [id, s.title || s.site || "Untitled source"])),
  };
}

const MAX_OPTION = 150;
const short = (t: string) => (t.length > MAX_OPTION ? `${t.slice(0, MAX_OPTION - 1).trimEnd()}…` : t);

/** Small deterministic PRNG so option order is stable for a card but not always "answer first". */
function seeded(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], seed: string): T[] {
  const out = [...items];
  const rnd = seeded(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Pick up to `n` items, spread over the list (stable), so distractors are not always the first claims. */
function pickSome<T>(items: T[], n: number, seed: string): T[] {
  return shuffle(items, seed).slice(0, n);
}

function choice(seed: string, question: string, right: QuizOption, wrong: QuizOption[], extra: Partial<Quiz> = {}): Quiz | null {
  const distinct = wrong.filter((w, i, all) => w.label !== right.label && all.findIndex((x) => x.label === w.label) === i);
  if (distinct.length === 0) return null;
  return { question, options: shuffle([right, ...distinct.slice(0, 3)], seed), answer: right.value, ...extra };
}

// ---------- fill in the blank ----------

const STOP = new Set(
  "about above after again against among because been before being below between both could does doing during each from further having here into itself more most other ought same should some such than that their theirs them themselves then there these they this those through under until very were what when where which while whom with would your yours also many much often usually people report reports study studies shows show found finds according said says using used make makes".split(
    " ",
  ),
);

const NUMBER = /\b\d[\d,]*(?:\.\d+)?\s?(?:%|percent|per cent|million|billion|lakh|crore|thousand|years?|months?|weeks?|days?|hours?|minutes?|times)?/gi;
const WORD = /\b[A-Za-z][A-Za-z-]{5,}\b/g;

const numbersIn = (t: string) => [...t.matchAll(NUMBER)].map((m) => m[0].trim()).filter((s) => /\d/.test(s));
const wordsIn = (t: string) => [...t.matchAll(WORD)].map((m) => m[0]).filter((w) => !STOP.has(w.toLowerCase()));
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** "40 percent" → ["80 percent", "20 percent", "50 percent"]: same unit, clearly different values. */
function numberVariants(token: string): string[] {
  const m = /^([\d,]+(?:\.\d+)?)(.*)$/.exec(token);
  if (!m) return [];
  const n = Number(m[1]!.replace(/,/g, ""));
  if (!Number.isFinite(n) || n === 0) return [];
  const unit = m[2] ?? "";
  const fmt = (v: number) => `${Number.isInteger(n) ? Math.round(v) : Math.round(v * 10) / 10}${unit}`;
  return [fmt(n * 2), fmt(n / 2), fmt(n + (n >= 10 ? 10 : 1))].filter((v) => v !== token);
}

/** Hide the most telling part of the claim: a number if it has one, else its longest content word. */
function clozeFor(card: Extract<Card, { kind: "CLAIM" }>, ctx: QuizContext): Quiz | null {
  const others = ctx.claims.filter((c) => c.claimId !== card.claimId);
  const nums = numbersIn(card.text);
  let answer: string | undefined;
  let pool: string[] = [];
  if (nums.length) {
    answer = nums[0]!;
    pool = [...others.flatMap((c) => numbersIn(c.text)), ...numberVariants(answer)];
  } else {
    const words = wordsIn(card.text).sort((a, b) => b.length - a.length);
    answer = words[0];
    if (answer) pool = others.flatMap((c) => wordsIn(c.text)).filter((w) => Math.abs(w.length - answer!.length) <= 4);
  }
  if (!answer) return null;
  const at = card.text.indexOf(answer);
  if (at < 0) return null;
  const wrong = [...new Set(pool.filter((p) => !same(p, answer!) && !card.text.toLowerCase().includes(p.toLowerCase())))];
  if (wrong.length < 2) return null;
  const opts = pickSome(wrong, 3, `${card.id}:pool`).map((w) => ({ value: `w:${w}`, label: w }));
  return choice(card.id, "Fill in the blank: what did the report find?", { value: `a:${answer}`, label: answer }, opts, {
    prompt: `${card.text.slice(0, at)}_____${card.text.slice(at + answer.length)}`,
    proofClaimId: card.claimId,
  });
}

/** Which source said it — used when a claim has nothing good to blank out. */
function whichSource(card: Extract<Card, { kind: "CLAIM" }>, ctx: QuizContext): Quiz | null {
  const right = ctx.sourceTitles.get(card.sourceId);
  if (!right) return null;
  const others = [...ctx.sourceTitles].filter(([id]) => id !== card.sourceId).map(([id, title]) => ({ value: `s:${id}`, label: short(title) }));
  return choice(card.id, "Which source does this claim come from?", { value: `s:${card.sourceId}`, label: short(right) }, pickSome(others, 3, card.id), {
    proofClaimId: card.claimId,
  });
}

/** Which of these claims belongs to the card (a part of the report, or one source). */
function whichClaim(seed: string, question: string, own: QuizClaim[], others: QuizClaim[]): Quiz | null {
  const right = own[0];
  if (!right || others.length === 0) return null;
  const wrong = pickSome(others, 3, seed).map((c) => ({ value: `c:${c.claimId}`, label: short(c.text) }));
  return choice(seed, question, { value: `c:${right.claimId}`, label: short(right.text) }, wrong, { proofClaimId: right.claimId });
}

/** The question for a card, or null when the card only flips (the overview). */
export function quizFor(card: Card, ctx: QuizContext): Quiz | null {
  switch (card.kind) {
    case "CLAIM":
      return clozeFor(card, ctx) ?? whichSource(card, ctx);
    case "SECTION": {
      const ids = ctx.sectionClaims.get(card.sectionId) ?? new Set(card.claimIds);
      const own = ctx.claims.filter((c) => ids.has(c.claimId));
      return whichClaim(card.id, `Which of these does “${card.title}” say?`, own, ctx.claims.filter((c) => !ids.has(c.claimId)));
    }
    case "SOURCE":
      return whichClaim(
        card.id,
        "Which of these claims came from this source?",
        ctx.claims.filter((c) => c.sourceId === card.sourceId),
        ctx.claims.filter((c) => c.sourceId !== card.sourceId),
      );
    case "LINK":
      return {
        question: "The first source checked this claim from the second one. What did it find?",
        options: [
          { value: "SUPPORTS", label: "It backs the claim up" },
          { value: "CONTRADICTS", label: "It says the opposite" },
        ],
        answer: card.link.kind,
        proofClaimId: card.claimId,
      };
    default:
      return null;
  }
}
