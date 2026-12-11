import { describe, expect, test } from "vitest";

import { CHAR, PHONE, WIDE, labelAt, layout } from "../source-map";

const node = (i: number) =>
  ({ id: `s${i}`, title: `A rather long source title number ${i} about phones`, claimCount: (i % 5) + 1, numbers: [i + 1] }) as never;

describe("Source web layout: nothing collides, whatever the number of sources", () => {
  for (const canvas of [WIDE, PHONE])
    for (const n of [2, 9, 14, 26, 40])
      test(`${n} sources · ${canvas === PHONE ? "phone" : "desktop"}`, () => {
        const { nodes, W, H } = layout(Array.from({ length: n }, (_, i) => node(i)), canvas);
        for (let i = 0; i < nodes.length; i++)
          for (let j = i + 1; j < nodes.length; j++) {
            const a = nodes[i]!;
            const b = nodes[j]!;
            expect(Math.hypot(a.x - b.x, a.y - b.y), `${i}↔${j}`).toBeGreaterThan(a.r + b.r + 4);
          }
        for (const p of nodes) {
          const at = labelAt(p);
          const w = canvas.label * CHAR;
          const left = at.anchor === "start" ? at.x : at.anchor === "end" ? at.x - w : at.x - w / 2;
          expect(left).toBeGreaterThanOrEqual(0);
          expect(left + w).toBeLessThanOrEqual(W);
          expect(at.y).toBeGreaterThan(8);
          expect(at.y).toBeLessThanOrEqual(H);
        }
      });
});
