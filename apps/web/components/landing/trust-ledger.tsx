import type { ComponentType, SVGProps } from "react";

import { IconConflict, IconSupported, IconUnknown, IconWeak } from "@/components/landing/v2/icons";

import { Badge } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Row = { label: string; Icon: ComponentType<SVGProps<SVGSVGElement>>; tone: string; claim: string; reason: string };

/** The four trust labels (PRD §19.5) with one worked example each — in everyday words. */
const ROWS: Row[] = [
  {
    label: "Supported",
    Icon: IconSupported,
    tone: "bg-trust-supported-bg text-trust-supported",
    claim: "Water boils at 100 °C at sea level.",
    reason: "Many good sources agree. You can trust this line.",
  },
  {
    label: "Weak evidence",
    Icon: IconWeak,
    tone: "bg-trust-weak-bg text-trust-weak",
    claim: "Drinking cold water makes you smarter.",
    reason: "Only one weak source says so. Check it again.",
  },
  {
    label: "Conflicting",
    Icon: IconConflict,
    tone: "bg-trust-conflict-bg text-trust-conflict",
    claim: "Coffee is good for your heart.",
    reason: "Some sources say yes, some say no. Both are shown.",
  },
  {
    label: "No source found",
    Icon: IconUnknown,
    tone: "bg-trust-none-bg text-trust-none",
    claim: "Most students study better at night.",
    reason: "No source backs this, so it is clearly flagged.",
  },
];

const BAR: Record<string, string> = {
  Supported: "bg-trust-supported",
  "Weak evidence": "bg-trust-weak",
  Conflicting: "bg-trust-conflict",
  "No source found": "bg-trust-none",
};

export function TrustLedger() {
  return (
    <ol className="grid gap-4 sm:grid-cols-2">
      {ROWS.map(({ label, Icon, tone, claim, reason }) => (
        <li
          key={label}
          className="glass mi-card relative overflow-hidden rounded-[22px] p-7"
        >
          <span aria-hidden className={cn("absolute inset-x-0 top-0 h-[3px]", BAR[label])} />
          <Badge className={cn(tone, "h-8 px-3 fs-label")}>
            <Icon className="size-4" /> {label}
          </Badge>
          <p className="mt-4 fs-body font-semibold text-foreground">&ldquo;{claim}&rdquo;</p>
          <p className="mt-2 fs-body text-muted-foreground">{reason}</p>
        </li>
      ))}
    </ol>
  );
}
