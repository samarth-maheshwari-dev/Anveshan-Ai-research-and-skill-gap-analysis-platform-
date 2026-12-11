import type { Metadata, Viewport } from "next";

import { Providers } from "@/components/providers";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";

import { displayFace, geistMono, geistSans } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: `%s · ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    "AI research assistant",
    "research report generator",
    "cited answers",
    "fact checking",
    "literature review",
    "skill gap analysis",
    "student research tool",
  ],
  openGraph: { type: "website", siteName: SITE_NAME, title: SITE_TITLE, description: SITE_DESCRIPTION, url: "/", locale: "en_IN" },
  twitter: { card: "summary_large_image", title: SITE_TITLE, description: SITE_DESCRIPTION },
  formatDetection: { telephone: false },
};

// Browser chrome color = --background of each theme (globals.css). Dark is the default theme.
export const viewport: Viewport = {
  // Light is the default theme, so the browser bar matches it.
  themeColor: "#0A0A0A",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable} ${displayFace.variable} h-full`}>
      {/* Browser extensions (e.g. Kapture adds "kapture-loaded") change <body> attributes before React
          hydrates. This only silences attribute mismatches on <body> itself, not on its children. */}
      <body className="min-h-full" suppressHydrationWarning>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
