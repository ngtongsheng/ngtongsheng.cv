import { Matrix4, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { footStep, legFrame } from "./legs";
import { grazeAt, roamingPlace, SHEEP_STRIDE } from "./sheep";
import { STRIDE, strollAt } from "./strolls";

const legs = [0, 1, 2, 3];
const stroll = { speed: 0.32, walk: 2.4, rest: 5 };
const frames = (seconds: number) =>
  Array.from({ length: seconds * 60 }, (_, i) => i / 60);

describe("walking", () => {
  it("keeps a planted foot where it is while the body moves on", () => {
    for (const leg of legs)
      for (let along = 0; along < 1; along += 0.01) {
        const before = footStep(leg, along, STRIDE, 0.04);
        const after = footStep(leg, along + 0.005, STRIDE, 0.04);
        if (before.lift > 0 || after.lift > 0) continue;
        // Touching down moves the foot's place forward; that is not a slide.
        if (after.ahead > before.ahead) continue;
        expect(along + 0.005 + after.ahead).toBeCloseTo(along + before.ahead);
      }
  });

  it("has all four feet down after whole strides", () => {
    for (const leg of legs)
      for (const strides of [0, 1, 7])
        expect(footStep(leg, strides * STRIDE, STRIDE, 0.04).lift).toBeCloseTo(
          0,
        );
  });

  it("stretches a leg from its hip to its foot", () => {
    const hip = new Vector3(0.1, 0.2, 0);
    const foot = new Vector3(0.1, 0, 0.1);
    const frame = legFrame(new Matrix4(), hip, foot, 0.2);
    const end = new Vector3(0, -0.2, 0).applyMatrix4(frame);
    expect(end.distanceTo(foot)).toBeCloseTo(0);
  });
});

describe("a stroll", () => {
  it("never jumps, only goes forward and sits while it stands", () => {
    let last = strollAt(0, stroll);
    let sat = 0;
    for (const time of frames(60)) {
      const now = strollAt(time, stroll);
      expect(now.distance - last.distance).toBeGreaterThanOrEqual(-1e-9);
      expect(now.distance - last.distance).toBeLessThan(0.32 / 50);
      expect(Math.abs(now.sit - last.sit)).toBeLessThan(0.05);
      if (now.sit > 0) expect(now.pace).toBe(0);
      sat = Math.max(sat, now.sit);
      last = now;
    }
    expect(sat).toBe(1);
  });
});

describe("a grazing sheep", () => {
  it("steps one stride at a time with its head up", () => {
    let last = grazeAt(0, 2);
    for (const time of frames(60)) {
      const now = grazeAt(time, 2);
      const moved = now.distance - last.distance;
      expect(moved).toBeGreaterThanOrEqual(0);
      expect(moved).toBeLessThan(SHEEP_STRIDE / 40);
      if (moved > 1e-6) expect(now.down).toBeLessThan(0.05);
      expect(Math.abs(now.down - last.down)).toBeLessThan(0.05);
      last = now;
    }
  });

  it("goes round a circle through its seat, the way it looks", () => {
    const seat = { at: [1, 0, 2], turn: 0.7 } as const;
    const at = new Vector3();
    roamingPlace({ ...seat, at: [1, 0, 2] }, 0.6, 0, at);
    expect(at.toArray()).toEqual([1, 0, 2]);
    const next = new Vector3();
    const { heading } = roamingPlace(
      { ...seat, at: [1, 0, 2] },
      -0.6,
      0.01,
      next,
    );
    expect(next.x - 1).toBeCloseTo(Math.sin(heading) * 0.01, 3);
    expect(next.z - 2).toBeCloseTo(Math.cos(heading) * 0.01, 3);
  });
});
