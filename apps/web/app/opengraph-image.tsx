import { ImageResponse } from "next/og";

import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";

export const alt = "Anveshan: ask a question, get an answer with proof";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The preview card shown when a link to Anveshan is shared (WhatsApp, LinkedIn, X, search results). */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "#0A0A0A",
          color: "#FAFAFA",
        }}
      >
        <div style={{ fontSize: 40, fontWeight: 700 }}>{SITE_NAME}</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.05 }}>Ask a question.</div>
          <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.05, color: "#86CF97" }}>Get an answer with proof.</div>
        </div>
        <div style={{ fontSize: 28, color: "#A1A1A1", maxWidth: 1000 }}>{`${SITE_DESCRIPTION.split(". ").slice(0, 2).join(". ")}.`}</div>
      </div>
    ),
    size,
  );
}
