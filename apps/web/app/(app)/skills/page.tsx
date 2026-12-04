import type { Metadata } from "next";

import { SkillsView } from "./skills-view";

export const metadata: Metadata = { title: "Skill gap analysis" };

export default function SkillsPage() {
  return <SkillsView />;
}
