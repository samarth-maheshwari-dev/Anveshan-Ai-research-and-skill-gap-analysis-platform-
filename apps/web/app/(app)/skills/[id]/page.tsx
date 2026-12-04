import type { Metadata } from "next";

import { TargetDetail } from "./target-detail";

export const metadata: Metadata = { title: "Target role" };

export default async function TargetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TargetDetail id={id} />;
}
