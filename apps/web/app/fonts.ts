import { IBM_Plex_Mono, Newsreader, Schibsted_Grotesk } from "next/font/google";

// Schibsted Grotesk (a newsroom grotesk) for UI text, Newsreader (an editorial serif with optical sizes) for
// headings, IBM Plex Mono for numbers and IDs. Self-hosted at build time by next/font — no runtime request to Google.
// The CSS variable names stay as before so every `font-sans` / `font-display` / `font-mono` keeps working.
export const geistSans = Schibsted_Grotesk({ subsets: ["latin"], variable: "--font-geist-sans", display: "swap" });

export const geistMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-geist-mono",
  display: "swap",
});

export const displayFace = Newsreader({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  variable: "--font-display-face",
  display: "swap",
});
