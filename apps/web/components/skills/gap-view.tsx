import { GAP_STATUS, GapStatusBadge, LevelPips } from "@/components/skills/skill-badges";
import type { GapRow, Mirror, Readiness } from "@/lib/api/hooks/skills";
import {
  PRIORITY_WORD,
  VERDICT_WORD,
  categoryWord,
  mirrorLine,
  mirrorSummary,
  readinessLine,
  type MirrorVerdict,
} from "@/lib/skills-gap";
import { cn } from "@/lib/utils";

const CONFIDENCE: Record<string, string> = { HIGH: "High", MEDIUM: "Medium", LOW: "Low", NONE: "None" };
const STATUS_ORDER = ["STRONG", "DEVELOPING", "UNVERIFIED", "MISSING"] as const;
const STATUS_ICON: Record<(typeof STATUS_ORDER)[number], string> = {
  STRONG: "text-trust-supported",
  DEVELOPING: "text-trust-weak",
  UNVERIFIED: "text-trust-none",
  MISSING: "text-trust-conflict",
};
const VERDICT_TONE: Record<MirrorVerdict, string> = {
  OVERRATED: "text-trust-weak",
  UNDERRATED: "text-trust-supported",
  NO_EVIDENCE: "text-muted-foreground",
  MATCHED: "text-trust-supported",
};

type GapViewProps = { readiness?: Readiness; gap: GapRow[]; mirror?: Mirror; onRateSkills: () => void };

/**
 * "Where do I stand?" for one target role (PRD K.3 step 4, K-FR-17, K-FR-23): readiness %, the gap table sorted by
 * priority × gap, and the calibration mirror. Every number is computed by the API; nothing is decided here.
 */
export function GapView({ readiness, gap, mirror, onRateSkills }: GapViewProps) {
  const percent = readiness?.percent ?? 0;
  const entries = mirror?.entries ?? [];
  const summary = mirrorSummary(mirror?.overratedCategories, mirror?.underratedCategories);
  return (
    <div className="space-y-6">
      <section aria-labelledby="readiness" className="rounded-xl border border-border bg-surface p-6 shadow-card">
        <h2 id="readiness" className="text-heading-sm font-semibold">
          Readiness
        </h2>
        <div className="mt-3 flex flex-wrap items-end gap-x-6 gap-y-3">
          <p className="text-display-lg font-semibold tabular">{percent}%</p>
          <p className="max-w-prose pb-2 text-body-sm text-muted-foreground">
            {readinessLine(percent, readiness?.proven ?? 0, readiness?.counted ?? 0)}
          </p>
        </div>
        <div
          role="progressbar"
          aria-label="Readiness for this role"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="mt-3 h-2 overflow-hidden rounded-full bg-surface-2"
        >
          <span className="block h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
        </div>
        <p className="mt-3 text-caption text-subtle-foreground">
          Only proof raises this number: a scanned project, a passed challenge or a Project Defense. Resume claims and
          your own rating don&apos;t.
        </p>
        <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2" aria-label="Skills by status">
          {STATUS_ORDER.map((s) => {
            const g = GAP_STATUS[s];
            return (
              <li key={s} className="inline-flex items-center gap-1.5 text-body-sm">
                <g.Icon aria-hidden className={cn("size-4", STATUS_ICON[s])} />
                <span className="tabular font-semibold">{gap.filter((r) => r.status === s).length}</span>
                <span className="text-muted-foreground">{g.word}</span>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="gap" className="rounded-xl border border-border bg-surface shadow-card">
        <div className="border-b border-border px-6 py-4">
          <h2 id="gap" className="text-heading-sm font-semibold">
            Skill gap
          </h2>
          <p className="mt-1 text-body-sm text-muted-foreground">
            Biggest gap in the most important skills first. &ldquo;Proven&rdquo; is the level your evidence shows.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-body-sm">
            <thead className="text-caption text-subtle-foreground">
              <tr className="border-b border-border">
                <th scope="col" className="px-6 py-3 font-medium">Skill</th>
                <th scope="col" className="px-3 py-3 font-medium">Needed</th>
                <th scope="col" className="px-3 py-3 font-medium">Proven</th>
                <th scope="col" className="px-3 py-3 font-medium">Confidence</th>
                <th scope="col" className="px-3 py-3 font-medium">Gap</th>
                <th scope="col" className="px-3 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {gap.map((r) => (
                <tr key={r.skillId} className="align-top">
                  <th scope="row" className="px-6 py-4 font-normal">
                    <span className="block font-medium">{r.name}</span>
                    <span className="block text-caption text-subtle-foreground">
                      {PRIORITY_WORD[r.priority ?? 3]} · {categoryWord(r.category)}
                      {r.claimed ? " · on your resume" : ""}
                    </span>
                  </th>
                  <td className="px-3 py-4">
                    <LevelPips level={r.requiredLevel} label="Needed" />
                  </td>
                  <td className="px-3 py-4">
                    <LevelPips level={r.verifiedLevel} label="Proven" />
                  </td>
                  <td className="px-3 py-4 text-muted-foreground">
                    {r.soft ? "Self-reported" : (CONFIDENCE[r.confidence ?? "NONE"] ?? "None")}
                  </td>
                  <td className="px-3 py-4 tabular">
                    {r.soft ? "—" : r.gap === 0 ? "Met" : `${r.gap} level${r.gap === 1 ? "" : "s"}`}
                  </td>
                  <td className="px-3 py-4">
                    <GapStatusBadge status={r.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="mirror" className="rounded-xl border border-border bg-surface p-6 shadow-card">
        <h2 id="mirror" className="text-heading-sm font-semibold">
          You vs your evidence
        </h2>
        {entries.length === 0 ? (
          <p className="mt-2 text-body-sm text-muted-foreground">
            Rate yourself first, then see how your view compares with the evidence.{" "}
            <button type="button" onClick={onRateSkills} className="min-h-11 text-primary underline underline-offset-4">
              Rate your skills
            </button>
          </p>
        ) : (
          <>
            {summary && <p className="mt-2 text-body font-medium">{summary}</p>}
            <ul className="mt-3 divide-y divide-border">
              {entries.map((e) => {
                const v = (e.verdict ?? "NO_EVIDENCE") as MirrorVerdict;
                return (
                  <li key={e.skillId} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                    <span className="font-medium">{e.name}</span>
                    <span className="text-body-sm tabular text-muted-foreground">
                      {mirrorLine(e.selfRating ?? 0, e.verifiedLevel)}
                    </span>
                    <span className={cn("w-full text-caption sm:w-auto", VERDICT_TONE[v])}>{VERDICT_WORD[v]}</span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
