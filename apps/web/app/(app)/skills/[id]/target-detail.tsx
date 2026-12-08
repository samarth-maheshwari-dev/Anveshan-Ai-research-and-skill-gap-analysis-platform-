"use client";

import { ArrowLeft, ExternalLink, RotateCcw, Waypoints } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Alert } from "@/components/anveshan/alert";
import { ErrorLine } from "@/components/anveshan/error-line";
import { GapView } from "@/components/skills/gap-view";
import { RoadmapView } from "@/components/skills/roadmap-view";
import { LevelPips, SkillLabel, TargetStatus } from "@/components/skills/skill-badges";
import { SkillMap } from "@/components/skills/skill-map";
import { Button } from "@/components/ui/button";
import { Overline, Skeleton } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { ApiError } from "@/lib/api/errors";
import { runHref, type RunStatus } from "@/lib/api/hooks/runs";
import { isWorking, useRateSkill, useRetryTarget, useTarget, type RequiredSkill } from "@/lib/api/hooks/skills";
import { PRIORITY_WORD } from "@/lib/skills-gap";

const PRIORITY = PRIORITY_WORD;

/** One target role: research status, required skills with the user's self-rating and evidence so far (PRD K.2–K.3). */
export function TargetDetail({ id }: { id: string }) {
  const target = useTarget(id);
  const retry = useRetryTarget(id);
  const [tab, setTab] = useState<"gap" | "map" | "roadmap" | "skills">("gap");

  if (target.isPending) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  if (target.isError) {
    const notFound = target.error instanceof ApiError && target.error.status === 404;
    return notFound ? (
      <div>
        <h1 className="text-heading-lg font-semibold">This target role doesn&apos;t exist</h1>
        <Link href="/skills" className="mt-4 inline-flex min-h-11 items-center gap-1 text-primary">
          <ArrowLeft aria-hidden className="size-4" /> Back to skill gap analysis
        </Link>
      </div>
    ) : (
      <ErrorLine message="Couldn't load this target role." onRetry={() => void target.refetch()} />
    );
  }

  const t = target.data;
  const skills = t.skills ?? [];
  const runLink = t.researchRunId ? runHref(t.researchRunId, t.runStatus as RunStatus | undefined) : null;

  return (
    <div>
      <Link href="/skills" className="inline-flex min-h-11 items-center gap-1 text-body-sm text-muted-foreground hover:text-primary">
        <ArrowLeft aria-hidden className="size-4" /> Skill gap analysis
      </Link>
      <Overline className="mt-2">Target role</Overline>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-display-lg font-semibold">{t.roleName}</h1>
        <TargetStatus status={t.status} />
      </div>
      {runLink && (
        <Link href={runLink} className="mt-2 inline-flex min-h-11 items-center gap-1 text-body-sm text-primary">
          {t.runStatus === "COMPLETED" ? "Read the research report behind this list" : "Watch the research"}
          <ExternalLink aria-hidden className="size-4" />
        </Link>
      )}

      {isWorking(t.status) && (
        <div className="mt-6" role="status">
          <Alert tone="info">
            {t.status === "EXTRACTING"
              ? "The research is done. Reading the findings to list the skills…"
              : (t.statusReason ?? "Researching what this role needs. This page updates by itself.")}
          </Alert>
        </div>
      )}
      {t.status === "FAILED" && (
        <div className="mt-6">
          <Alert
            action={
              <Button size="sm" loading={retry.isPending} onClick={() => retry.mutate()}>
                <RotateCcw aria-hidden /> Try again
              </Button>
            }
          >
            {t.statusReason ?? "Something went wrong."}
          </Alert>
          {retry.isError && <p className="mt-2 text-body-sm text-danger">{retry.error.message}</p>}
        </div>
      )}

      {t.status === "READY" && (
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="View" className="inline-flex rounded-md border border-border bg-surface-2 p-1">
          {(
            [
              ["gap", "Where you stand"],
              ["map", "Skill map"],
              ["roadmap", "Roadmap"],
              ["skills", "Skills & your rating"],
            ] as const
          ).map(([key, word]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={
                tab === key
                  ? "inline-flex min-h-10 items-center gap-1.5 rounded-sm bg-surface px-4 text-body-sm font-medium shadow-card"
                  : "inline-flex min-h-10 items-center gap-1.5 rounded-sm px-4 text-body-sm text-muted-foreground hover:text-foreground"
              }
            >
              {key === "map" && <Waypoints aria-hidden className="size-4 text-primary" />}
              {word}
            </button>
          ))}
        </div>
        <Button
          size="sm"
          variant="ghost"
          loading={retry.isPending}
          onClick={() => retry.mutate()}
          title="Reads the research again with the latest rules. Uses one AI call, no new research."
        >
          <RotateCcw aria-hidden /> Refresh skill list
        </Button>
        </div>
      )}
      {t.status === "READY" && retry.isError && <p className="mt-2 text-body-sm text-danger">{retry.error.message}</p>}

      {t.status === "READY" && tab === "gap" && (
        <div className="mt-6">
          <GapView readiness={t.readiness} gap={t.gap ?? []} mirror={t.mirror} onRateSkills={() => setTab("skills")} />
        </div>
      )}

      {t.status === "READY" && tab === "map" && (
        <div className="mt-6">
          <SkillMap target={t} onOpenRoadmap={() => setTab("roadmap")} />
        </div>
      )}

      {t.status === "READY" && tab === "roadmap" && (
        <section aria-label="Roadmap" className="mt-6 rounded-xl border border-border bg-surface p-6 shadow-card">
          <RoadmapView
            nodes={t.roadmap ?? []}
            reportHref={t.researchRunId && t.runStatus === "COMPLETED" ? `/research/${t.researchRunId}/report` : null}
          />
        </section>
      )}

      {t.status === "READY" && tab === "skills" && (
        <section aria-labelledby="required" className="mt-6 rounded-xl border border-border bg-surface shadow-card">
          <div className="border-b border-border px-6 py-4">
            <h2 id="required" className="text-heading-sm font-semibold">
              Required skills ({skills.length})
            </h2>
            <p className="mt-1 text-body-sm text-muted-foreground">
              Rate yourself honestly — your rating is compared with your evidence later. Upload a resume on the{" "}
              <Link href="/skills" className="text-primary underline underline-offset-4">
                skills page
              </Link>{" "}
              to add claims.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-body-sm">
              <thead className="text-caption text-subtle-foreground">
                <tr className="border-b border-border">
                  <th scope="col" className="px-6 py-3 font-medium">Skill</th>
                  <th scope="col" className="px-3 py-3 font-medium">Needed</th>
                  <th scope="col" className="px-3 py-3 font-medium">Your rating</th>
                  <th scope="col" className="px-3 py-3 font-medium">Evidence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {skills.map((s) => (
                  <SkillRow key={s.skillId} skill={s} />
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function SkillRow({ skill }: { skill: RequiredSkill }) {
  const rate = useRateSkill();
  const evidence = skill.evidence ?? [];
  return (
    <tr className="align-top">
      <th scope="row" className="px-6 py-4 font-normal">
        <span className="block font-medium">{skill.name}</span>
        <span className="block text-caption text-subtle-foreground">
          {PRIORITY[skill.priority ?? 3]} · backed by {skill.claimIds?.length ?? 0} source finding
          {(skill.claimIds?.length ?? 0) === 1 ? "" : "s"}
        </span>
      </th>
      <td className="px-3 py-4">
        <LevelPips level={skill.requiredLevel} label="Needed" />
      </td>
      <td className="px-3 py-4">
        <Select
          aria-label={`Your rating for ${skill.name}`}
          value={skill.selfRating ?? ""}
          disabled={rate.isPending}
          onChange={(e) =>
            rate.mutate({ skillId: skill.skillId!, rating: e.target.value === "" ? null : Number(e.target.value) })
          }
          className="w-40"
        >
          <option value="">Not at all</option>
          <option value="1">1 · Heard of it</option>
          <option value="2">2 · Followed a tutorial</option>
          <option value="3">3 · Built features</option>
          <option value="4">4 · Design &amp; review</option>
          <option value="5">5 · Expert</option>
        </Select>
        {rate.isError && <p className="mt-1 text-caption text-danger">{rate.error.message}</p>}
      </td>
      <td className="px-3 py-4">
        <SkillLabel label={skill.soft ? "SELF_REPORTED" : skill.label} />
        {evidence.length > 0 && (
          <ul className="mt-2 space-y-1">
            {evidence.map((e) => (
              <li key={e.id} className="max-w-xs text-caption text-muted-foreground">
                {e.reasoning}
              </li>
            ))}
          </ul>
        )}
      </td>
    </tr>
  );
}
