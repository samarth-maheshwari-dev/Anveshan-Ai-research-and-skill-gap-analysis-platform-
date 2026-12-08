import {
  CircleCheck,
  CircleDashed,
  CircleDot,
  CircleHelp,
  CircleX,
  FileText,
  Hourglass,
  MessageCircle,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";

/** PRD K.6 labels — always icon + words, never colour alone (APPFLOW §2.4). */
const LABELS: Record<string, { word: string; Icon: LucideIcon; tone: string }> = {
  VERIFIED: { word: "Verified", Icon: CircleCheck, tone: "bg-trust-supported-bg text-trust-supported" },
  CLAIMED: { word: "Claimed, not verified", Icon: FileText, tone: "bg-trust-weak-bg text-trust-weak" },
  SELF_REPORTED: { word: "Self-reported", Icon: MessageCircle, tone: "bg-surface-2 text-muted-foreground" },
  UNVERIFIED: { word: "No evidence yet", Icon: CircleDashed, tone: "bg-surface-2 text-muted-foreground" },
};

export function SkillLabel({ label, className }: { label: string | undefined; className?: string }) {
  const l = LABELS[label ?? "UNVERIFIED"] ?? LABELS.UNVERIFIED;
  return (
    <span className={cn("inline-flex h-6 items-center gap-1.5 rounded-sm px-2 text-caption font-medium", l.tone, className)}>
      <l.Icon aria-hidden className="size-3.5" />
      {l.word}
    </span>
  );
}

const STATUS: Record<string, { word: string; Icon: LucideIcon; tone: string }> = {
  RESEARCHING: { word: "Researching the role", Icon: Hourglass, tone: "bg-surface-2 text-muted-foreground" },
  EXTRACTING: { word: "Reading the findings", Icon: Hourglass, tone: "bg-surface-2 text-muted-foreground" },
  READY: { word: "Skills ready", Icon: CircleCheck, tone: "bg-trust-supported-bg text-trust-supported" },
  FAILED: { word: "Needs a retry", Icon: CircleX, tone: "bg-danger-soft text-danger" },
};

export function TargetStatus({ status }: { status: string | undefined }) {
  const s = STATUS[status ?? "RESEARCHING"] ?? STATUS.RESEARCHING;
  return (
    <span className={cn("inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-caption font-medium", s.tone)}>
      <s.Icon aria-hidden className="size-3.5" />
      {s.word}
    </span>
  );
}

/** PRD K.3 step 4 gap categories: Strong ✅ / Developing 🟡 / Unverified ❓ / Missing ❌ — icon + word. */
export const GAP_STATUS: Record<string, { word: string; Icon: LucideIcon; tone: string }> = {
  STRONG: { word: "Strong", Icon: CircleCheck, tone: "bg-trust-supported-bg text-trust-supported" },
  DEVELOPING: { word: "Developing", Icon: CircleDot, tone: "bg-trust-weak-bg text-trust-weak" },
  UNVERIFIED: { word: "Unverified", Icon: CircleHelp, tone: "bg-trust-none-bg text-trust-none" },
  MISSING: { word: "Missing", Icon: CircleX, tone: "bg-trust-conflict-bg text-trust-conflict" },
};

export function GapStatusBadge({ status }: { status: string | undefined }) {
  const g = GAP_STATUS[status ?? "MISSING"] ?? GAP_STATUS.MISSING;
  return (
    <span className={cn("inline-flex h-6 items-center gap-1.5 rounded-sm px-2 text-caption font-medium", g.tone)}>
      <g.Icon aria-hidden className="size-3.5" />
      {g.word}
    </span>
  );
}

/** Level 1–5 as five pips plus the number in words (screen readers get "Level 3 of 5"). */
export function LevelPips({ level, label }: { level: number | undefined | null; label?: string }) {
  if (level == null) return <span className="text-body-sm text-subtle-foreground">—</span>;
  return (
    <span className="inline-flex items-center gap-2" aria-label={`${label ? `${label}: ` : ""}level ${level} of 5`}>
      <span aria-hidden className="flex gap-0.5">
        {[1, 2, 3, 4, 5].map((i) => (
          <span key={i} className={cn("h-2 w-3 rounded-sm", i <= level ? "bg-primary" : "bg-surface-2")} />
        ))}
      </span>
      <span aria-hidden className="tabular text-body-sm">{level}</span>
    </span>
  );
}
