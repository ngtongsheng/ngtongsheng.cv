import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import {
  besidePath,
  closestDistance,
  createClosedPath,
  type PathPoint,
  shortTurn,
} from "./closed-path";

/** A circle whose stored points are bunched on one side. */
const uneven = Array.from({ length: 24 }, (_, i): PathPoint => {
  const u = i / 24;
  const angle = 2 * Math.PI * (u + 0.1 * Math.sin(2 * Math.PI * u));
  return [10 * Math.sin(angle), 0, 10 * Math.cos(angle)];
});

describe("createClosedPath", () => {
  const path = createClosedPath(uneven);

  it("moves the same distance for every metre asked, over the join too", () => {
    expect(path.length).toBeCloseTo(2 * Math.PI * 10, 0);
    const step = 0.1;
    for (let along = -5; along < path.length + 5; along += step) {
      const moved = path
        .at(along)
        .position.distanceTo(path.at(along + step).position);
      expect(moved / step).toBeGreaterThan(0.98);
      expect(moved / step).toBeLessThan(1.02);
    }
  });

  it("turns without a jump, over the join too", () => {
    for (let along = -5; along < path.length + 5; along += 0.1) {
      const turned = shortTurn(
        path.at(along + 0.1).heading - path.at(along).heading,
      );
      expect(Math.abs(turned)).toBeLessThan(0.02);
    }
  });

  it("repeats after its length", () => {
    const { position } = path.at(3);
    expect(path.at(3 + path.length).position.distanceTo(position)).toBeLessThan(
      1e-6,
    );
  });

  it("reads heading and bend: this circle turns left by a tenth per metre", () => {
    const start = path.at(0);
    expect(start.heading).toBeCloseTo(Math.PI / 2, 1);
    expect(start.bend).toBeCloseTo(0.1, 1);
    expect(start.slope).toBeCloseTo(0);
  });

  it("reads the slope", () => {
    const climbing = createClosedPath([
      [0, 0, 0],
      [0, 1, 10],
      [0, 2, 20],
      [20, 2, 20],
      [20, 0, 0],
    ]);
    expect(climbing.at(10).slope).toBeCloseTo(0.1, 1);
  });
});

describe("besidePath", () => {
  it("runs inside a circle that turns left", () => {
    const path = createClosedPath(uneven);
    const inner = besidePath(path, 2);
    expect(inner.length).toBeCloseTo(2 * Math.PI * 8, 0);
    expect(inner.at(17).position.length()).toBeCloseTo(8, 1);
  });
});

describe("closestDistance", () => {
  it("finds where a point lies along the line", () => {
    const path = createClosedPath(uneven);
    const along = closestDistance(path, new Vector3(12, 5, 0));
    expect(
      path.at(along).position.distanceTo(new Vector3(10, 0, 0)),
    ).toBeLessThan(0.05);
  });
});
