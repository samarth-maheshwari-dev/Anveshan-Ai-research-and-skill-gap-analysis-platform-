"use client";

import { ArrowRight, FileUp, Target, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";

import { Alert } from "@/components/anveshan/alert";
import { ErrorLine } from "@/components/anveshan/error-line";
import { TargetStatus } from "@/components/skills/skill-badges";
import { Button } from "@/components/ui/button";
import { Overline, Skeleton } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import {
  useCreateTarget,
  useDeleteTarget,
  useTargets,
  useUploadResume,
  type TargetSummary,
} from "@/lib/api/hooks/skills";

const MAX_TARGETS = 3;
const EXAMPLES = ["Full Stack Developer", "AI Engineer", "HR Manager", "Digital Marketer", "Product Manager"];

/**
 * Skill gap analysis, step 1 (PRD K.1–K.3): pick a target role — Anveshan researches what it needs — and tell us
 * what you already know (resume now; GitHub and Project Defense come next).
 */
export function SkillsView() {
  const targets = useTargets();
  const items = targets.data?.items ?? [];

  return (
    <div>
      <Overline>Skill gap analysis</Overline>
      <h1 className="mt-2 text-display-lg font-semibold">Where do you stand for the job you want?</h1>
      <p className="mt-1 max-w-2xl text-body text-muted-foreground">
        Name a role. Anveshan researches what employers ask for and lists the skills, each with the sources that say so.
        Then add your resume so we can see what you claim — proof comes in the next steps.
      </p>

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <section aria-labelledby="targets" className="rounded-xl border border-border bg-surface shadow-card lg:col-span-2">
          <div className="border-b border-border px-6 py-4">
            <h2 id="targets" className="text-heading-sm font-semibold">
              Your target roles
            </h2>
          </div>
          <div className="p-6">
            <NewTarget disabled={items.length >= MAX_TARGETS} />
            <div className="mt-6">
              {targets.isPending ? (
                <div className="space-y-2">
                  <Skeleton className="h-14 w-full" />
                  <Skeleton className="h-14 w-full" />
                </div>
              ) : targets.isError ? (
                <ErrorLine message="Couldn't load your target roles." onRetry={() => void targets.refetch()} />
              ) : items.length === 0 ? (
                <p className="text-body-sm text-muted-foreground">No target role yet. Add one above to start.</p>
              ) : (
                <ul className="divide-y divide-border rounded-xl border border-border">
                  {items.map((t) => (
                    <TargetRow key={t.id} target={t} />
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>

        <ResumeCard />
      </div>
    </div>
  );
}

function NewTarget({ disabled }: { disabled: boolean }) {
  const [role, setRole] = useState("");
  const create = useCreateTarget();

  function submit(e: FormEvent) {
    e.preventDefault();
    const r = role.trim();
    if (r.length < 2) return;
    create.mutate(r, { onSuccess: () => setRole("") });
  }

  return (
    <form onSubmit={submit}>
      <Label htmlFor="role">Target role</Label>
      <div className="mt-2 flex flex-wrap gap-2">
        <Input
          id="role"
          value={role}
          onChange={(e) => setRole(e.target.value)}
          placeholder="Any role, e.g. Java Developer, HR Manager, Digital Marketer"
          maxLength={120}
          disabled={disabled}
          className="min-w-0 flex-1"
        />
        <Button type="submit" variant="primary" loading={create.isPending} disabled={disabled || role.trim().length < 2}>
          <Target aria-hidden /> Find required skills
        </Button>
      </div>
      <p className="mt-2 text-caption text-subtle-foreground">
        {disabled
          ? `You have ${MAX_TARGETS} target roles — delete one to add another.`
          : "Any job role works, tech or not. Uses one of today's research runs (takes a few minutes), unless this role was researched recently; then it's instant."}
      </p>
      {!disabled && (
        <div className="mt-3 flex flex-wrap gap-2">
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => setRole(ex)}
              className="rounded-full border border-border px-3 py-1 text-caption transition-colors hover:border-primary hover:text-primary"
            >
              {ex}
            </button>
          ))}
        </div>
      )}
      {create.isError && (
        <div className="mt-3">
          <Alert>{create.error.message}</Alert>
        </div>
      )}
    </form>
  );
}

function TargetRow({ target }: { target: TargetSummary }) {
  const del = useDeleteTarget();
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <Link href={`/skills/${target.id}`} className="group min-w-0 flex-1">
        <span className="block truncate text-body font-medium group-hover:text-primary">{target.roleName}</span>
        {target.statusReason && <span className="block text-caption text-muted-foreground">{target.statusReason}</span>}
      </Link>
      {target.status === "READY" && target.readiness != null ? (
        <span className="text-body-sm text-muted-foreground" title="Share of the role's skills proven at the needed level">
          <span className="tabular font-semibold text-foreground">{target.readiness}%</span> ready
        </span>
      ) : (
        <TargetStatus status={target.status} />
      )}
      <Link href={`/skills/${target.id}`} className="inline-flex min-h-11 items-center gap-1 text-body-sm text-primary">
        Open <ArrowRight aria-hidden className="size-4" />
      </Link>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Delete ${target.roleName}`}
        loading={del.isPending}
        onClick={() => {
          if (window.confirm(`Delete the target "${target.roleName}"? Its research report stays.`)) del.mutate(target.id!);
        }}
      >
        <Trash2 aria-hidden />
      </Button>
    </li>
  );
}

function ResumeCard() {
  const input = useRef<HTMLInputElement>(null);
  const upload = useUploadResume();
  const found = upload.data?.skills ?? [];

  return (
    <section aria-labelledby="resume" className="h-fit rounded-xl border border-border bg-surface p-6 shadow-card">
      <h2 id="resume" className="text-heading-sm font-semibold">
        Your resume
      </h2>
      <p className="mt-1 text-body-sm text-muted-foreground">
        We read it on our side (no AI) and note each skill it lists as{" "}
        <span className="font-medium text-foreground">claimed, not verified</span>. The file itself isn&apos;t stored.
      </p>
      <input
        ref={input}
        type="file"
        accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
        className="sr-only"
        aria-label="Choose your resume"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) upload.mutate(f);
          e.target.value = "";
        }}
      />
      <Button className="mt-4 w-full" loading={upload.isPending} onClick={() => input.current?.click()}>
        <FileUp aria-hidden /> Upload resume (PDF or text, ≤ 5 MB)
      </Button>
      {upload.isError && (
        <div className="mt-3">
          <Alert>{upload.error.message}</Alert>
        </div>
      )}
      {upload.isSuccess && (
        <div className="mt-4" role="status">
          <p className="text-body-sm font-medium">
            {found.length > 0 ? `Found ${found.length} skills in ${upload.data.fileName}` : "No known skills found in this file."}
          </p>
          {found.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {found.map((s) => (
                <li key={s.skillId} title={s.line} className="rounded-sm bg-surface-2 px-2 py-0.5 text-caption">
                  {s.name}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
