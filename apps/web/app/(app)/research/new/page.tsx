import { Target } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { NewResearchForm } from "./new-research-form";

export const metadata: Metadata = { title: "New research" };

export default function NewResearchPage() {
  return (
    <>
      {/* Skill mode (PRD Module C → K): a job role goes to the skill gap flow, which runs the research itself */}
      <Link
        href="/skills"
        className="mb-6 flex min-h-11 items-center gap-2 rounded-xl border border-border bg-surface px-4 py-3 text-body-sm transition-colors hover:border-primary hover:text-primary"
      >
        <Target aria-hidden className="size-4" />
        Checking your skills for a job role? Use skill gap analysis instead →
      </Link>
      <NewResearchForm />
    </>
  );
}
