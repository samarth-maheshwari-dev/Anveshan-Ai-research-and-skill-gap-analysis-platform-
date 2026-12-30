"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  CircleAlert,
  CircleCheck,
  CirclePause,
  ExternalLink,
  FileText,
  LoaderCircle,
  Pause,
  Play,
  RotateCcw,
  Square,
  Swords,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Alert } from "@/components/anveshan/alert";
import { ErrorLine } from "@/components/anveshan/error-line";
import { TierBadge } from "@/components/anveshan/trust-label";
import { FrogMascot, type FrogMascotState } from "@/components/ui/ai-agent-mascot";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge, Overline, Skeleton } from "@/components/ui/card";
import { ApiError } from "@/lib/api/errors";
import {
  runHref,
  useCreateRun,
  useRetryStep,
  useRun,
  useRunAction,
  useRunSources,
  useSkipSource,
  type CreateRun,
  type Run,
  type RunSource,
  type RunStatus,
} from "@/lib/api/hooks/runs";
import { useRunEvents, type RunEvent } from "@/lib/sse/use-run-events";
import { cn } from "@/lib/utils";

const STATUS: Record<RunStatus, { label: string; Icon: typeof CircleCheck; tone: string }> = {
  PLANNING: { label: "Planning", Icon: LoaderCircle, tone: "bg-surface-2 text-foreground" },
  AWAITING_APPROVAL: { label: "Waiting for you", Icon: CirclePause, tone: "bg-surface-2 text-foreground" },
  RUNNING: { label: "Running", Icon: LoaderCircle, tone: "bg-primary-soft text-primary" },
  PAUSED: { label: "Paused", Icon: CirclePause, tone: "bg-surface-2 text-foreground" },
  COMPLETED: { label: "Completed", Icon: CircleCheck, tone: "bg-primary-soft text-primary" },
  FAILED: { label: "Failed", Icon: CircleAlert, tone: "bg-danger-soft text-danger" },
  CANCELLED: { label: "Stopped", Icon: Square, tone: "bg-surface-2 text-muted-foreground" },
};

/** The stages in order (TECHSPEC §12.1) with the words the user sees. */
const STAGES: { kind: string; label: string }[] = [
  { kind: "PLAN", label: "Plan" },
  { kind: "SEARCH", label: "Search" },
  { kind: "FETCH", label: "Read sources" },
  { kind: "RELEVANCE", label: "Pick passages" },
  { kind: "EXTRACT", label: "Extract claims" },
  { kind: "VERIFY", label: "Verify claims" },
  { kind: "LABEL", label: "Label trust" },
  { kind: "WRITE_SECTION", label: "Write report" },
  { kind: "ASSEMBLE", label: "Assemble report" },
];

const REDIRECT_MS = 3000;

/**
 * S-07 Live Research Room (APPFLOW §5.4): steps on the left, what is happening now (sources with [Skip],
 * conflicts) in the middle, the live log on the right. Live over SSE; the run keeps going if the tab closes.
 */
export function LiveView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const run = useRun(id);
  const status = run.data?.status;
  const active = status === "RUNNING" || status === "PAUSED";
  const { events, live } = useRunEvents(id, !!status && status !== "PLANNING" && status !== "AWAITING_APPROVAL");
  const sources = useRunSources(id, !!status && status !== "PLANNING" && status !== "AWAITING_APPROVAL");

  // plan stages live on their own screen
  useEffect(() => {
    if (status === "PLANNING" || status === "AWAITING_APPROVAL") router.replace(runHref(id, status));
  }, [status, id, router]);

  // fresh events → refresh the run and its sources (cheap, only when something happened)
  const seen = useRef(0);
  useEffect(() => {
    if (events.length === seen.current) return;
    const fresh = events.slice(seen.current);
    seen.current = events.length;
    if (fresh.some((e) => e.type.startsWith("step.") || e.type.startsWith("run.") || e.type === "report.ready")) {
      void qc.invalidateQueries({ queryKey: ["run", id] });
    }
    if (fresh.some((e) => e.type === "source.added" || e.type === "source.skipped")) {
      void qc.invalidateQueries({ queryKey: ["run-sources", id] });
    }
  }, [events, id, qc]);

  // E-FR-6: report ready → "Open report", then automatically after 3 s
  useEffect(() => {
    if (status !== "COMPLETED") return;
    const t = setTimeout(() => router.push(`/research/${id}/report`), REDIRECT_MS);
    return () => clearTimeout(t);
  }, [status, id, router]);

  if (run.isPending) return <Skeleton className="mx-auto h-60 max-w-6xl" />;
  if (run.isError) {
    if (run.error instanceof ApiError && run.error.status === 404) {
      return <Alert className="mx-auto max-w-4xl">This research doesn&apos;t exist or isn&apos;t yours.</Alert>;
    }
    return <ErrorLine message="Couldn't load this research." onRetry={() => void run.refetch()} />;
  }
  const r = run.data;
  const progress = Math.round(Number(r.progress ?? 0));

  return (
    <div className="mx-auto max-w-6xl">
      <LiveHero run={r} progress={progress} live={live} active={active} events={events} />
      {r.status === "COMPLETED" && (
        <Alert
          tone="info"
          className="mt-6"
          action={
            <Link href={`/research/${id}/report`} className={buttonVariants({ variant: "primary", size: "sm" })}>
              <FileText aria-hidden /> Open report
            </Link>
          }
        >
          Report ready. Opening it in a moment…
        </Alert>
      )}
      {r.status === "CANCELLED" && (
        <Alert tone="neutral" className="mt-6">
          This research was stopped. What it found so far is shown below.
        </Alert>
      )}
      {r.status === "FAILED" && <FailedNotice run={r} />}

      <div className="mt-6">
        <NowPanel runId={id} active={active} sources={sources.data ?? []} loading={sources.isPending} events={events} />
      </div>
    </div>
  );
}

/** What each stage is doing, in plain words, for the header line under the topic. */
const DOING: Record<string, string> = {
  PLAN: "Planning the questions",
  SEARCH: "Searching the web",
  FETCH: "Reading sources",
  RELEVANCE: "Picking the passages that matter",
  EXTRACT: "Pulling out claims",
  VERIFY: "Checking each claim against its source",
  LABEL: "Labelling trust",
  WRITE_SECTION: "Writing the report",
  ASSEMBLE: "Putting the report together",
};
/** The frog's look for each stage. */
const LOOK: Record<string, FrogMascotState> = {
  PLAN: "thinking",
  SEARCH: "searching",
  FETCH: "reading",
  RELEVANCE: "checking",
  EXTRACT: "working",
  VERIFY: "checking",
  LABEL: "thinking",
  WRITE_SECTION: "writing",
  ASSEMBLE: "assembling",
};

/** What the frog says in his cloud, one per stage. */
const SAYS: Record<string, string> = {
  PLAN: "Splitting your question into smaller ones.",
  SEARCH: "Looking for sources on each question.",
  FETCH: "Opening each source and reading it.",
  RELEVANCE: "Keeping only the passages that answer you.",
  EXTRACT: "Writing down each claim and where it came from.",
  VERIFY: "Checking every claim against its source.",
  LABEL: "Marking each claim supported, weak or conflicting.",
  WRITE_SECTION: "Writing the report, with a citation on every line.",
  ASSEMBLE: "Putting the sections together.",
};

function currentStage(run: Run) {
  const steps = run.steps ?? [];
  return STAGES.find(({ kind }) => {
    const mine = steps.filter((x) => x.kind === kind);
    return mine.length === 0 || mine.some((x) => x.status !== "DONE" && x.status !== "SKIPPED");
  });
}

function mascotState(run: Run, stage?: string): FrogMascotState {
  switch (run.status) {
    case "COMPLETED":
      return "done";
    case "FAILED":
      return "limit";
    case "RUNNING":
      return (stage ? LOOK[stage] : undefined) ?? "working";
    case "PLANNING":
      return "thinking";
    default:
      return "idle";
  }
}

/** The header: topic, what is happening now, a large progress figure, and the frog showing the run's mood. */
function LiveHero({ run, progress, live, active, events }: { run: Run; progress: number; live: boolean; active: boolean; events: RunEvent[] }) {
  const s = STATUS[run.status ?? "RUNNING"];
  const stage = currentStage(run);
  const doneStages = STAGES.filter(({ kind }) => {
    const mine = (run.steps ?? []).filter((x) => x.kind === kind);
    return mine.length > 0 && mine.every((x) => x.status === "DONE" || x.status === "SKIPPED");
  }).length;
  const line =
    run.status === "COMPLETED" ? "Report ready" :
    run.status === "FAILED" ? "A step failed" :
    run.status === "CANCELLED" ? "Nothing more will be added" :
    run.status === "PAUSED" ? "Waiting to continue" :
    stage ? DOING[stage.kind] : "Working";
  const mood = mascotState(run, stage?.kind);
  return (
    <header className="relative isolate overflow-hidden rounded-2xl border border-border bg-surface">
      <Image
        src="/landing/read-2.jpg"
        alt=""
        fill
        priority
        sizes="(min-width: 1024px) 1152px, 100vw"
        className="-z-20 object-cover opacity-60"
      />
      <div aria-hidden className="live-hero-fade absolute inset-0 -z-10" />
      <div className="grid items-center gap-6 p-6 md:grid-cols-[minmax(0,1fr)_20rem] md:p-10">
        <div className="min-w-0">
          <Overline>Research</Overline>
          <h1 className="mt-3 max-w-[30ch] text-balance text-heading-lg font-semibold lg:text-display-lg">{run.topic}</h1>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Badge className={s.tone}>
              <s.Icon aria-hidden className={cn(run.status === "RUNNING" && "animate-spin")} /> {s.label}
            </Badge>
            {active && (
              <span className="inline-flex items-center gap-1.5 text-caption text-subtle-foreground">
                <span aria-hidden className={cn("size-2 rounded-full", live ? "bg-primary motion-safe:animate-pulse" : "bg-border-strong")} />
                {live ? "Live" : "Reconnecting…"}
              </span>
            )}
            {run.status === "PAUSED" && run.pauseReason && run.pauseReason !== "USER" && (
              <span className="text-body-sm text-muted-foreground">
                The service is busy right now. It resumes on its own
                {run.resumeAt ? ` at ${new Date(run.resumeAt).toLocaleTimeString()}` : ""}.
              </span>
            )}
          </div>

          <div className="mt-8 flex items-end gap-5">
            <p className="tabular font-display text-display-xl font-semibold leading-none md:text-display-2xl" aria-hidden>
              {progress}
              <span className="text-heading-lg text-muted-foreground">%</span>
            </p>
            <div className="min-w-0 pb-1">
              <p className="text-body font-medium" aria-live="polite">{line}</p>
              <p className="tabular text-caption text-subtle-foreground">
                Stage {Math.min(doneStages + (run.status === "COMPLETED" ? 0 : 1), STAGES.length)} of {STAGES.length}
              </p>
            </div>
          </div>
          <ol className="mt-4 grid grid-cols-9 gap-1" aria-label="Stages">
            {STAGES.map(({ kind, label }, i) => (
              <li
                key={kind}
                title={label}
                className={cn(
                  "h-1.5 rounded-full transition-colors duration-500",
                  i < doneStages ? "bg-primary" : stage?.kind === kind && active ? "bg-primary/45 motion-safe:animate-pulse" : "bg-surface-2",
                )}
              >
                <span className="sr-only">{label}</span>
              </li>
            ))}
          </ol>
          <RunControls run={run} />
        </div>

        <div className="order-first flex flex-row-reverse items-start gap-3 md:order-none md:flex-col md:items-stretch md:gap-2">
          <ThoughtCloud
            id={run.status === "RUNNING" && stage ? stage.kind : (run.status ?? "")}
            title={line}
            text={
              run.status === "RUNNING" && stage ? SAYS[stage.kind] :
              run.status === "COMPLETED" ? "Done. Opening your report." :
              run.status === "FAILED" ? "Something went wrong. You can retry the step." :
              run.status === "PAUSED" ? "Taking a break. Press Resume when you are ready." :
              "This research was stopped."
            }
            events={events}
          />
          <div className="relative w-24 shrink-0 md:mx-auto md:w-40">
            <div aria-hidden className="live-hero-glow absolute -inset-6 -z-10" />
            <FrogMascot state={mood} label={`Anveshan: ${line}`} followPointer />
          </div>
        </div>
      </div>
    </header>
  );
}

/** Pause, Resume, Stop and Retry: what the user can do while the research runs. */
function RunControls({ run }: { run: Run }) {
  const action = useRunAction(run.id!);
  const retry = useRetryStep(run.id!);
  const [confirmStop, setConfirmStop] = useState(false);
  const steps = run.steps ?? [];
  const failed = steps.filter((x) => x.status === "FAILED");
  const active = run.status === "RUNNING" || run.status === "PAUSED";
  return (
    <div className="mt-6">
      {failed.filter((f) => f.kind !== "PLAN").map((f) => (
        <div key={f.id} className="mt-4 rounded-md border border-danger/40 bg-danger-soft p-3 text-body-sm">
          <p className="flex items-start gap-2">
            <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-danger" />
            {f.lastError ?? "This step failed."}
          </p>
          {f.kind !== "PLAN" && (
            <Button size="sm" variant="secondary" className="mt-2" loading={retry.isPending} onClick={() => retry.mutate(f.id!)}>
              <RotateCcw aria-hidden /> Retry this step
            </Button>
          )}
        </div>
      ))}
      {retry.isError && (
        <p className="mt-2 text-caption text-danger">{retry.error instanceof ApiError ? retry.error.message : "Couldn't retry."}</p>
      )}

      {active && (
        <div className="flex flex-wrap items-start gap-2">
          {run.status === "RUNNING" ? (
            <Button variant="secondary" disabled={action.isPending} onClick={() => action.mutate("pause")}>
              <Pause aria-hidden /> Pause
            </Button>
          ) : (
            <Button variant="primary" disabled={action.isPending} onClick={() => action.mutate("resume")}>
              <Play aria-hidden /> Resume
            </Button>
          )}
          {run.status === "RUNNING" && action.isSuccess && action.variables === "pause" && (
            <p className="w-full text-caption text-subtle-foreground">Pausing after the current step…</p>
          )}
          {!confirmStop ? (
            <Button variant="danger" disabled={action.isPending} onClick={() => setConfirmStop(true)}>
              <Square aria-hidden /> Stop
            </Button>
          ) : (
            <div role="alertdialog" aria-label="Stop this research?" className="glass-strong rounded-xl border border-border-strong p-3">
              <p className="text-body-sm">Stop this research? You can still see what was found.</p>
              <div className="mt-2 flex gap-2">
                <Button size="sm" variant="danger" onClick={() => { action.mutate("cancel"); setConfirmStop(false); }}>
                  Stop research
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmStop(false)}>
                  Keep going
                </Button>
              </div>
            </div>
          )}
          {action.isError && (
            <p className="w-full text-caption text-danger">{action.error instanceof ApiError ? action.error.message : "Couldn't do that."}</p>
          )}
        </div>
      )}
    </div>
  );
}

function NowPanel({
  runId,
  active,
  sources,
  loading,
  events,
}: {
  runId: string;
  active: boolean;
  sources: RunSource[];
  loading: boolean;
  events: RunEvent[];
}) {
  const skip = useSkipSource(runId);
  const conflicts = events.filter((e) => e.type === "conflict.found");
  const used = sources.filter((s) => s.status === "USED").length;
  return (
    <section aria-labelledby="now" className="rounded-2xl border border-border bg-surface p-5">
      <h2 id="now" className="text-heading-sm font-semibold">
        Now
      </h2>
      <p className="mt-1 text-body-sm text-muted-foreground">
        {loading ? "Loading sources…" : sources.length === 0 ? "Sources appear here as they are read." : `${used} sources in use`}
      </p>
      {sources.length === 0 && active && <Waiting rows={3} />}
      <ul className="mt-3 divide-y divide-border">
        {sources.map((s) => {
          const skipped = s.status === "REJECTED_BY_USER";
          return (
            <li key={s.sourceId} className="flex items-start justify-between gap-3 py-3" data-testid="live-source">
              <div className="min-w-0">
                <p className={cn("truncate text-body-sm font-medium", skipped && "text-subtle-foreground line-through")}>
                  {s.url ? (
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="hover:underline">
                      {s.title}
                      <ExternalLink aria-hidden className="ml-1 inline size-3 align-baseline" />
                    </a>
                  ) : (
                    s.title
                  )}
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-2 text-caption text-subtle-foreground">
                  <span>{s.site ?? "your file"}</span>
                  <span>·</span>
                  <span>{(s.type ?? "").toLowerCase()}</span>
                  <span>·</span>
                  <span className="tabular">{s.claims ?? 0} claims</span>
                </p>
                <div className="mt-1.5">
                  {skipped ? (
                    <Badge className="bg-surface-2 text-muted-foreground">Skipped</Badge>
                  ) : (
                    <TierBadge tier={s.tier} reason={s.tierReason} />
                  )}
                </div>
              </div>
              {active && !skipped && (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Skip ${s.title}`}
                  disabled={skip.isPending}
                  onClick={() => skip.mutate(s.sourceId!)}
                >
                  Skip
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {skip.isError && (
        <p className="mt-2 text-caption text-danger">{skip.error instanceof ApiError ? skip.error.message : "Couldn't skip."}</p>
      )}
      {conflicts.length > 0 && (
        <div className="mt-4 space-y-2">
          {conflicts.map((c) => (
            <p key={c.id} className="flex items-start gap-2 rounded-md bg-trust-conflict-bg p-3 text-body-sm text-foreground">
              <Swords aria-hidden className="mt-0.5 size-4 shrink-0 text-trust-conflict" />
              <span>
                <strong className="font-medium">Conflicting:</strong> {String(c.data.text ?? "")}{" "}
                <span className="text-caption text-muted-foreground">
                  ({String(c.data.supporting ?? 0)} for, {String(c.data.contradicting ?? 0)} against)
                </span>
              </span>
            </p>
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * A failed run says why in plain words. A failed PLAN can't be retried in place (no FAILED → PLANNING), so
 * "Start again" creates a new run with the same topic and options (a fresh Idempotency-Key per click).
 */
function FailedNotice({ run }: { run: Run }) {
  const router = useRouter();
  const create = useCreateRun();
  const failed = run.steps?.find((x) => x.status === "FAILED");
  if (failed?.kind !== "PLAN") return null; // other failed steps show [Retry this step] in the Steps panel
  return (
    <>
      <Alert
        className="mt-6"
        action={
          <Button
            size="sm"
            variant="primary"
            loading={create.isPending}
            disabled={create.isSuccess}
            onClick={() =>
              create.mutate(
                {
                  body: { ...(run.config as Omit<CreateRun, "topic">), topic: run.topic ?? "" },
                  idempotencyKey: crypto.randomUUID(),
                },
                { onSuccess: (next) => router.push(`/research/${next.id}/plan`) },
              )
            }
          >
            <RotateCcw aria-hidden /> Start again
          </Button>
        }
      >
        {failed.lastError ?? "This research stopped because a step failed."}
      </Alert>
      {create.isError && (
        <Alert className="mt-3">
          {create.error instanceof ApiError ? create.error.message : "Couldn't start again. Try once more."}
        </Alert>
      )}
    </>
  );
}

/** Soft placeholder rows while the first sources and log lines are on their way. */
function Waiting({ rows, short = false }: { rows: number; short?: boolean }) {
  return (
    <div aria-hidden className="mt-4 space-y-4">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="space-y-2" style={{ opacity: 1 - i * 0.22 }}>
          <Skeleton className={cn("h-3.5 rounded-full", short ? "w-11/12" : "w-3/4")} />
          {!short && <Skeleton className="h-3 w-1/2 rounded-full" />}
        </div>
      ))}
    </div>
  );
}

/**
 * The frog's thought cloud: what he is doing now, and his latest thought (the newest log line), which
 * fades in each time a new one arrives. Nothing else: the frog's look tells the rest.
 */
function ThoughtCloud({ id, title, text, events }: { id: string; title: string; text?: string; events: RunEvent[] }) {
  const reduce = useReducedMotion();
  const thought = useMemo(() => events.filter((e) => e.type === "log" && e.data.message).at(-1), [events]);
  const fade = {
    initial: reduce ? false : ({ opacity: 0, y: 6 } as const),
    animate: { opacity: 1, y: 0 },
    exit: reduce ? { opacity: 0 } : { opacity: 0, y: -4 },
    transition: { duration: 0.3, ease: [0.2, 0, 0, 1] as const },
  };
  return (
    <section
      aria-label="What Anveshan is thinking"
      className="glass-strong relative min-w-0 flex-1 rounded-3xl border border-border p-4 shadow-lg md:flex-none"
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={id} {...fade}>
          <p className="text-caption font-semibold text-primary">{title}</p>
          {text && <p className="mt-0.5 text-body-sm text-foreground">{text}</p>}
        </motion.div>
      </AnimatePresence>
      {thought && (
        <div className="mt-2 min-h-10" aria-live="polite" data-testid="live-log">
          <AnimatePresence mode="wait" initial={false}>
            <motion.p
              key={thought.id}
              {...fade}
              className={cn(
                "line-clamp-2 text-caption italic",
                thought.data.level === "WARN" ? "text-trust-weak" : "text-muted-foreground",
              )}
            >
              “{String(thought.data.message)}”
            </motion.p>
          </AnimatePresence>
        </div>
      )}
      <span aria-hidden className="glass-strong absolute -left-2 top-6 size-3 rounded-full border border-border md:left-1/2 md:top-auto md:-bottom-2.5" />
      <span aria-hidden className="glass-strong absolute -left-4 top-9 size-1.5 rounded-full border border-border md:left-[54%] md:top-auto md:-bottom-5" />
    </section>
  );
}
