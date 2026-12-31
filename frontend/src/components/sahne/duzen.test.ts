import { describe, expect, it } from "vitest";
import { HOME_TURN, mixPose, poseFor, project, type Box, type View } from "./duzen";

const box: Box = { width: 1440, height: 900, top: 90, right: 460, bottom: 90, left: 20 };
const narrow: Box = { width: 390, height: 520, top: 80, right: 12, bottom: 12, left: 12 };
const opts = { count: 3, score: 90, pair: [2, 1] as [number, number], shown: [0, 1, 2], split: 40, second: false, turn: HOME_TURN, solo: null };
const corners = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 0, y: 100 },
  { x: 100, y: 100 },
];

describe("sahne düzeni", () => {
  for (const [name, b] of [["geniş", box], ["dar", narrow]] as const)
    for (const view of ["istif", "yan", "perde", "fark", "degistir"] as View[])
      for (const count of [2, 3])
        it(`${name} ${view} ${count}: görünen yapraklar kendi alanında kalır`, () => {
          const shown = b === narrow ? [0, 1] : Array.from({ length: count }, (_, i) => i);
          for (const score of [0, 50, 100]) {
            const pose = poseFor(view, b, { ...opts, count, score, shown, pair: [1, 0] });
            for (const leaf of pose.leaves.filter((l) => l.o > 0))
              for (const c of corners) {
                const p = project(pose, leaf, c, b.height);
                expect(p.x).toBeGreaterThanOrEqual(b.left - 1);
                expect(p.x).toBeLessThanOrEqual(b.width - b.right + 1);
                expect(p.y).toBeGreaterThanOrEqual(b.top - 1);
                expect(p.y).toBeLessThanOrEqual(b.height - b.bottom + 1);
              }
          }
        });

  it("yan yana karolar çakışmaz", () => {
    const { leaves } = poseFor("yan", box, opts);
    expect(leaves[1].x - leaves[0].x).toBeGreaterThan(leaves[0].s);
  });

  it("perdede yalnız ikinci kaynak kırpılır, seçili olmayan kaybolur", () => {
    const { leaves } = poseFor("perde", box, opts);
    expect(leaves.map((l) => l.c)).toEqual([0, 40, 0]);
    expect(leaves.map((l) => l.o)).toEqual([0, 1, 1]);
  });

  it("geçiş iki uçta bakışların kendisidir", () => {
    const [a, b] = [poseFor("istif", box, opts), poseFor("yan", box, opts)];
    expect(mixPose(a, b, 1)).toBe(b);
    expect(mixPose(a, b, 0)).toEqual(a);
  });
});
