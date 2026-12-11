import type { Metadata } from "next";

import { AppShell } from "@/components/shell/app-shell";

/** The signed-in area is private: keep it out of search results. */
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AppLayout({ children }: LayoutProps<"/">) {
  return <AppShell>{children}</AppShell>;
}
