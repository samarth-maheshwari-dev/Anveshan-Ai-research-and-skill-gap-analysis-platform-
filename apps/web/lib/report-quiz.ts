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
  /** One plain sentence under the question: what to do and what the options are. */
  hint?: string;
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

// ---------- fill in the missing number ----------

const NUMBER = /\b\d[\d,]*(?:\.\d+)?\s?(?:%|percent|per cent|million|billion|lakh|crore|thousand|years?|months?|weeks?|days?|hours?|minutes?|times)?/gi;

const numbersIn = (t: string) => [...t.matchAll(NUMBER)].map((m) => m[0].trim()).filter((s) => /\d/.test(s));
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

/**
 * Hide the claim's number (the fact a reader should remember). Claims without a number are not blanked: hiding a
 * random long word made questions nobody could reason about.
 */
function clozeFor(card: Extract<Card, { kind: "CLAIM" }>, ctx: QuizContext): Quiz | null {
  const others = ctx.claims.filter((c) => c.claimId !== card.claimId);
  const answer = numbersIn(card.text)[0];
  if (!answer) return null;
  const pool = [...others.flatMap((c) => numbersIn(c.text)), ...numberVariants(answer)];
  const at = card.text.indexOf(answer);
  if (at < 0) return null;
  const wrong = [...new Set(pool.filter((p) => !same(p, answer!) && !card.text.toLowerCase().includes(p.toLowerCase())))];
  if (wrong.length < 2) return null;
  const opts = pickSome(wrong, 3, `${card.id}:pool`).map((w) => ({ value: `w:${w}`, label: w }));
  return choice(card.id, "Which number is missing?", { value: `a:${answer}`, label: answer }, opts, {
    hint: "One number is hidden in the sentence. Pick the one the report found.",
    prompt: `${card.text.slice(0, at)}_____${card.text.slice(at + answer.length)}`,
    proofClaimId: card.claimId,
  });
}

/** Plain words for each trust label (computed by code, RULES §0.8), used as the answer options. */
const STRENGTH: { value: string; label: string }[] = [
  { value: "SUPPORTED", label: "Strong: other sources back it up" },
  { value: "WEAK", label: "Weak: little proof found" },
  { value: "CONFLICTING", label: "Disputed: sources disagree" },
  { value: "NO_SOURCE", label: "No source found" },
];

/** "How strong is the proof?" — for claims without a number. The answer is the claim's own trust label. */
function strengthFor(card: Extract<Card, { kind: "CLAIM" }>): Quiz | null {
  if (!STRENGTH.some((o) => o.value === card.label)) return null;
  return {
    question: "How strong is the proof for this fact?",
    hint: "Guess, then the card flips to show what the sources actually say.",
    options: STRENGTH.map((o) => ({ value: `t:${o.value}`, label: o.label })),
    answer: `t:${card.label}`,
    proofClaimId: card.claimId,
  };
}

/** Which source said it — used when a claim has neither a number nor a trust label. */
function whichSource(card: Extract<Card, { kind: "CLAIM" }>, ctx: QuizContext): Quiz | null {
  const right = ctx.sourceTitles.get(card.sourceId);
  if (!right) return null;
  const others = [...ctx.sourceTitles].filter(([id]) => id !== card.sourceId).map(([id, title]) => ({ value: `s:${id}`, label: short(title) }));
  return choice(card.id, "Which source does this fact come from?", { value: `s:${card.sourceId}`, label: short(right) }, pickSome(others, 3, card.id), {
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

const withHint = (q: Quiz | null, hint: string): Quiz | null => (q ? { ...q, hint } : null);

/** The question for a card, or null when the card only flips (the overview). */
export function quizFor(card: Card, ctx: QuizContext): Quiz | null {
  switch (card.kind) {
    case "CLAIM":
      return clozeFor(card, ctx) ?? strengthFor(card) ?? whichSource(card, ctx);
    case "SECTION": {
      const ids = ctx.sectionClaims.get(card.sectionId) ?? new Set(card.claimIds);
      const own = ctx.claims.filter((c) => ids.has(c.claimId));
      return withHint(
        whichClaim(card.id, `What does the part “${card.title}” say?`, own, ctx.claims.filter((c) => !ids.has(c.claimId))),
        "Only one of these comes from this part of the report.",
      );
    }
    case "SOURCE":
      return withHint(
        whichClaim(
        card.id,
        "Which fact did this source give the report?",
        ctx.claims.filter((c) => c.sourceId === card.sourceId),
        ctx.claims.filter((c) => c.sourceId !== card.sourceId),
        ),
        "Only one of these came from this source.",
      );
    case "LINK":
      return {
        question: "Do these two sources agree?",
        hint: "Source 2 made the claim below. Source 1 read it too. Did it agree?",
        options: [
          { value: "SUPPORTS", label: "Yes, they agree" },
          { value: "CONTRADICTS", label: "No, they disagree" },
        ],
        answer: card.link.kind,
        proofClaimId: card.claimId,
      };
    default:
      return null;
  }
}
