import { expect, test } from "@playwright/test";
import { fakeRun, installFakeApi } from "./fake-api";

const SCREENS: { name: string; path: string; signedIn: boolean; runs?: ReturnType<typeof fakeRun>[] }[] = [
  { name: "landing", path: "/", signedIn: false },
  { name: "login", path: "/login", signedIn: false },
  { name: "dashboard", path: "/dashboard", signedIn: true },
  { name: "settings", path: "/settings", signedIn: true },
  { name: "new", path: "/research/new", signedIn: true },
  { name: "plan", path: "/research/r-plan/plan", signedIn: true, runs: [fakeRun({ id: "r-plan" })] },
  { name: "live", path: "/research/r-live/live", signedIn: true, runs: [fakeRun({ id: "r-live", status: "RUNNING" })] },
  { name: "report", path: "/research/r-done/report", signedIn: true, runs: [fakeRun({ id: "r-done", status: "COMPLETED", reportId: "rep-1" })] },
  { name: "cards", path: "/research/r-done/report?view=cards", signedIn: true, runs: [fakeRun({ id: "r-done", status: "COMPLETED", reportId: "rep-1" })] },
  { name: "graph", path: "/research/r-done/report?view=graph", signedIn: true, runs: [fakeRun({ id: "r-done", status: "COMPLETED", reportId: "rep-1" })] },
  { name: "web", path: "/research/r-done/report?view=web", signedIn: true, runs: [fakeRun({ id: "r-done", status: "COMPLETED", reportId: "rep-1" })] },
];

for (const s of SCREENS) {
  test(`mobile 360px: ${s.name} has no sideways scroll`, async ({ page, context }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await installFakeApi(page, context, { signedIn: s.signedIn, runs: s.runs ?? [] });
    await page.goto(s.path);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(800);
    const res = await page.evaluate(() => {
      const w = window.innerWidth;
      const out: string[] = [];
      for (const el of Array.from(document.querySelectorAll("body *"))) {
        const r = el.getBoundingClientRect();
        if (r.width === 0) continue;
        if (r.right > w + 1 || r.left < -1) {
          // skip if an ancestor clips horizontally
          let p = el.parentElement, clipped = false;
          while (p && p !== document.body) {
            const ox = getComputedStyle(p).overflowX;
            if (ox !== "visible") { clipped = true; break; }
            p = p.parentElement;
          }
          if (!clipped) out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 90)} L${Math.round(r.left)} R${Math.round(r.right)} "${(el.textContent ?? "").trim().slice(0, 30)}"`);
        }
      }
      // Boxes that scroll sideways inside the page count too (graphs must fit the phone).
      for (const el of Array.from(document.querySelectorAll<HTMLElement>("main *"))) {
        const ox = getComputedStyle(el).overflowX;
        if ((ox === "auto" || ox === "scroll") && el.scrollWidth > el.clientWidth + 1) out.push(`scrolls sideways: ${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)}`);
      }
      const inner = out.some((o) => o.startsWith("scrolls sideways"));
      return { overflow: Math.max(document.documentElement.scrollWidth - w, inner ? 1 : 0), out: out.slice(0, 12) };
    });
    expect(res.overflow, res.out.join(" | ")).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `test-results/mobile/${s.name}.png`, fullPage: true });
  });
}
