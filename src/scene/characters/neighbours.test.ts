import { describe, expect, it } from "vitest";
import { createClosedPath } from "./closed-path";
import { createGaze } from "./gaze";
import { walksInto } from "./strolls";

describe("a head", () => {
  const look = createGaze();
  const at = (x: number, z: number) => {
    let gaze = look(0, 0, 0, 0, null);
    for (let i = 0; i < 180; i++)
      gaze = look(1 / 60, 0, 0, 0, { x, z, heading: 0 });
    return gaze;
  };

  it("turns to him when he is near, never farther than 60 degrees", () => {
    expect(at(1, 2).yaw).toBeCloseTo(Math.atan2(1, 2), 2);
    expect(at(2, -1).yaw).toBeCloseTo(Math.PI / 3, 2);
    expect(at(2, -1).share).toBeCloseTo(1, 2);
    expect(at(0, 5).share).toBeCloseTo(0, 2);
  });

  it("turns softly", () => {
    const fresh = createGaze();
    const { share } = fresh(1 / 60, 0, 0, 0, { x: 1, z: 1, heading: 0 });
    expect(share).toBeGreaterThan(0);
    expect(share).toBeLessThan(0.1);
  });
});

describe("a walking cat", () => {
  const circle = createClosedPath(
    Array.from({ length: 12 }, (_, i) => {
      const turn = (i / 12) * 2 * Math.PI;
      return [Math.sin(turn) * 3, 0, Math.cos(turn) * 3] as const;
    }),
  );
  const { position } = circle.at(2);
  const him = { x: position.x, z: position.z, heading: 0 };

  it("stops before it would walk into him, and goes on away from him", () => {
    expect(walksInto(circle, 0.8, him)).toBe(true);
    expect(walksInto(circle, 3.2, him)).toBe(false);
    expect(walksInto(circle, 8, him)).toBe(false);
  });
});
