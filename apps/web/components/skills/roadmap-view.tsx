"use client";

import { BookOpen, CircleCheck, CircleDashed, CircleDot, ExternalLink, Hammer, Lightbulb, Link2, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { buttonVariants } from "@/components/ui/button";
import { groupStages, progressCount, type RoadmapNode } from "@/lib/roadmap";
import { cn } from "@/lib/utils";

import { LevelPips, SkillLabel } from "./skill-badges";

const PROGRESS = {
  DONE: { word: "Done", Icon: CircleCheck, tone: "text-primary" },
  STARTED: { word: "Started", Icon: CircleDot, tone: "text-trust-weak" },
  TODO: { word: "To do", Icon: CircleDashed, tone: "text-subtle-foreground" },
} as const;

const PRIORITY: Record<number, string> = { 5: "Must have", 4: "Very important", 3: "Important", 2: "Useful", 1: "Nice to have" };

/** Where a skill on the list came from (D-124) — said in words, never hidden. */
const ORIGIN: Record<string, { short: string; long: string }> = {
  RESEARCH: { short: "From research", long: "Found in the research sources for this role." },
  ROLE_BASELINE: { short: "Standard for role", long: "Part of the standard roadmap for this role." },
  GENERAL: { short: "AI suggested", long: "Suggested by AI from general knowledge — not found in the sources." },
  PREREQUISITE: { short: "Learn first", long: "Not on the list, but the skills after it build on it." },
};

function progressOf(n: RoadmapNode) {
  return PROGRESS[(n.progress as keyof typeof PROGRESS) ?? "TODO"] ?? PROGRESS.TODO;
}

/**
 * The target's roadmap in the roadmap.sh style: a spine of steps top to bottom, the skills of each step branching
 * left and right. Click a box for why it's needed (the research findings), what comes first and how to prove it.
 */
export function RoadmapView({ nodes, reportHref }: { nodes: RoadmapNode[]; reportHref: string | null }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const byId = new Map(nodes.map((n) => [n.skillId!, n]));
  const open = openId ? byId.get(openId) : undefined;
  const stages = groupStages(nodes);
  const count = progressCount(nodes);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Legend />
        <p className="text-body-sm text-muted-foreground" aria-live="polite">
          <span className="tabular font-semibold text-foreground">{count.done}</span> of {count.total} done
          {count.started > 0 && <> · {count.started} started</>}
        </p>
      </div>

      <ol className="relative mt-8" aria-label="Roadmap steps">
        {/* the spine */}
        <span aria-hidden className="absolute bottom-0 left-4 top-0 w-0.5 bg-primary md:left-1/2 md:-translate-x-1/2" />
        {stages.map((s) => (
          <li key={s.stage} className="relative pb-12 last:pb-2">
            <div className="relative z-10 flex md:justify-center">
              <div className="ml-9 rounded-md border-2 border-foreground bg-marker px-5 py-2 text-center shadow-card md:ml-0">
                <p className="text-body font-semibold">
                  Step {s.stage} · {s.title}
                </p>
                <p className="text-caption text-muted-foreground">{s.hint}</p>
              </div>
            </div>
            <div className="mt-5 grid gap-3 pl-9 md:grid-cols-2 md:gap-x-24 md:pl-0">
              <ul className="space-y-3 md:justify-self-end">
                {s.left.map((n) => (
                  <Box key={n.skillId} node={n} side="left" onOpen={() => setOpenId(n.skillId!)} />
                ))}
              </ul>
              <ul className="space-y-3 md:justify-self-start">
                {s.right.map((n) => (
                  <Box key={n.skillId} node={n} side="right" onOpen={() => setOpenId(n.skillId!)} />
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ol>

      {open && (
        <DetailPanel
          node={open}
          byId={byId}
          reportHref={reportHref}
          onOpen={(id) => setOpenId(id)}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
}

function Legend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-2 text-caption text-muted-foreground" aria-label="Legend">
      {Object.values(PROGRESS).map((p) => (
        <li key={p.word} className="inline-flex items-center gap-1.5">
          <p.Icon aria-hidden className={cn("size-4", p.tone)} /> {p.word}
        </li>
      ))}
      <li className="inline-flex items-center gap-1.5">
        <span aria-hidden className="inline-block h-3 w-5 rounded-sm border-2 border-dashed border-foreground" /> Learn first
        (not asked for, but needed)
      </li>
    </ul>
  );
}

function Box({ node, side, onOpen }: { node: RoadmapNode; side: "left" | "right"; onOpen: () => void }) {
  const p = progressOf(node);
  return (
    <li className="relative">
      {/* dotted branch to the spine (desktop) */}
      <span
        aria-hidden
        className={cn(
          "absolute top-1/2 hidden w-24 border-t-2 border-dotted border-primary md:block",
          side === "left" ? "left-full" : "right-full",
        )}
      />
      <span aria-hidden className="absolute -left-5 top-1/2 w-5 border-t-2 border-dotted border-primary md:hidden" />
      <button
        type="button"
        onClick={onOpen}
        aria-haspopup="dialog"
        className={cn(
          "flex min-h-12 w-full items-center gap-3 rounded-md border-2 border-foreground px-4 py-2.5 text-left shadow-card transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:w-64",
          node.progress === "DONE" ? "bg-primary-soft" : "bg-surface",
          node.addedAsPrerequisite && "border-dashed",
        )}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body font-medium">{node.name}</span>
          <span className="block text-caption text-muted-foreground">
            {node.addedAsPrerequisite ? "Learn first" : PRIORITY[node.priority ?? 3]} · level {node.requiredLevel}
            {node.origin === "GENERAL" && " · AI suggested"}
          </span>
        </span>
        <p.Icon aria-label={p.word} className={cn("size-5 shrink-0", p.tone)} />
      </button>
    </li>
  );
}

function DetailPanel({
  node,
  byId,
  reportHref,
  onOpen,
  onClose,
}: {
  node: RoadmapNode;
  byId: Map<string, RoadmapNode>;
  reportHref: string | null;
  onOpen: (id: string) => void;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const p = progressOf(node);
  const prereqs = (node.prerequisites ?? []).map((id) => byId.get(id)).filter((x): x is RoadmapNode => !!x);
  const unlocks = [...byId.values()].filter((n) => (n.prerequisites ?? []).includes(node.skillId!));

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [node.skillId, onClose]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button type="button" aria-label="Close" tabIndex={-1} className="absolute inset-0 bg-inverse/40" onClick={onClose} />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="skill-panel-title"
        className="relative h-full w-full max-w-md overflow-y-auto border-l border-border bg-surface p-6 shadow-float"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className={cn("inline-flex items-center gap-1.5 text-caption font-medium", p.tone)}>
              <p.Icon aria-hidden className="size-4" /> {p.word} · Step {node.stage}
            </p>
            <h2 id="skill-panel-title" className="mt-1 text-heading-lg font-semibold">
              {node.name}
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            className={buttonVariants({ variant: "ghost", size: "icon" })}
            aria-label="Close"
            onClick={onClose}
          >
            <X aria-hidden />
          </button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <SkillLabel label={node.label} />
          <span className="inline-flex h-6 items-center rounded-sm bg-surface-2 px-2 text-caption text-muted-foreground">
            {(ORIGIN[node.origin ?? "RESEARCH"] ?? ORIGIN.RESEARCH).short}
          </span>
        </div>
        {node.description && <p className="mt-4 text-body text-foreground">{node.description}</p>}

        <dl className="mt-6 grid grid-cols-[auto_1fr] items-center gap-x-6 gap-y-3 text-body-sm">
          <dt className="text-muted-foreground">Needed</dt>
          <dd>
            <LevelPips level={node.requiredLevel} label="Needed" />
          </dd>
          <dt className="text-muted-foreground">You said</dt>
          <dd>
            {node.selfRating ? <LevelPips level={node.selfRating} label="You said" /> : <span className="text-subtle-foreground">Not rated</span>}
          </dd>
          <dt className="text-muted-foreground">Proven</dt>
          <dd>
            {node.verifiedLevel ? (
              <LevelPips level={node.verifiedLevel} label="Proven" />
            ) : (
              <span className="text-subtle-foreground">Not yet</span>
            )}
          </dd>
        </dl>

        {(node.topics ?? []).length > 0 && (
          <PanelSection Icon={BookOpen} title="What to learn">
            <ol className="space-y-1.5">
              {(node.topics ?? []).map((t, i) => (
                <li key={t} className="flex items-start gap-2">
                  <span className="tabular mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-primary-soft text-caption font-medium text-primary">
                    {i + 1}
                  </span>
                  {t}
                </li>
              ))}
            </ol>
          </PanelSection>
        )}

        <PanelSection Icon={Lightbulb} title="Why you need it">
          {node.addedAsPrerequisite ? (
            <p>The research didn&apos;t list this one, but the skills after it build on it — so learn it first.</p>
          ) : (node.findings ?? []).length > 0 ? (
            <ul className="space-y-2">
              {(node.findings ?? []).map((f) => (
                <li key={f.claimId} className="rounded-md border-l-2 border-primary bg-surface-2 px-3 py-2">
                  {f.text}
                </li>
              ))}
            </ul>
          ) : (
            <p>
              {PRIORITY[node.priority ?? 3]} for this role. {(ORIGIN[node.origin ?? "RESEARCH"] ?? ORIGIN.RESEARCH).long}
            </p>
          )}
          {reportHref && (node.findings ?? []).length > 0 && (
            <Link href={reportHref} className="mt-2 inline-flex min-h-11 items-center gap-1 text-primary">
              See the sources in the report <ExternalLink aria-hidden className="size-4" />
            </Link>
          )}
        </PanelSection>

        {(prereqs.length > 0 || unlocks.length > 0) && (
          <PanelSection Icon={Link2} title="How it connects">
            {prereqs.length > 0 && (
              <>
                <p className="text-muted-foreground">Learn first</p>
                <Chips nodes={prereqs} onOpen={onOpen} />
              </>
            )}
            {unlocks.length > 0 && (
              <>
                <p className="mt-3 text-muted-foreground">Opens the way to</p>
                <Chips nodes={unlocks} onOpen={onOpen} />
              </>
            )}
          </PanelSection>
        )}

        <PanelSection Icon={Hammer} title="Prove it">
          <p>{node.proofTask}</p>
          <p className="mt-2 text-caption text-subtle-foreground">
            Proof from your GitHub and a short project interview turns this box to Done (next steps).
          </p>
        </PanelSection>
      </section>
    </div>
  );
}

function PanelSection({ Icon, title, children }: { Icon: typeof Lightbulb; title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6 border-t border-border pt-5 text-body-sm">
      <h3 className="mb-2 inline-flex items-center gap-2 text-body font-semibold">
        <Icon aria-hidden className="size-4 text-primary" /> {title}
      </h3>
      {children}
    </section>
  );
}

function Chips({ nodes, onOpen }: { nodes: RoadmapNode[]; onOpen: (id: string) => void }) {
  return (
    <ul className="mt-1.5 flex flex-wrap gap-2">
      {nodes.map((n) => (
        <li key={n.skillId}>
          <button
            type="button"
            onClick={() => onOpen(n.skillId!)}
            className="min-h-11 rounded-full border border-border-strong px-3 text-caption transition-colors hover:border-primary hover:text-primary"
          >
            {n.name}
          </button>
        </li>
      ))}
    </ul>
  );
}
