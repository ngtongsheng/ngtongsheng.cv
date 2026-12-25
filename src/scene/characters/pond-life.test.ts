import { readFile } from "node:fs/promises";
import { Line3, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import castList from "./cast.json" with { type: "json" };
import { createClosedPath } from "./closed-path";
import { parseCast, parseLayout } from "./load-characters";
import { LEAP, leapStart, sinceLeap } from "./pond-life";

/** Half the length of a duck. */
const DUCK = 0.25;
/** The dock reaches this far from its place into the pond, and to each side (art/props/lakeside.py). */
const DOCK = { from: -1.45, to: 3.55, half: 0.75 };

describe("the pond", () => {
  it("keeps the ducks and the fish in the water, clear of the dock and the boat", async () => {
    const layout = JSON.parse(
      await readFile("public/scene/land/layout.json", "utf8"),
    );
    const { pond } = parseLayout(layout);
    if (!pond) throw new Error("The layout has no pond to check");
    const [x, level, z] = pond.at;
    const { ducks, fish } = parseCast(castList).pond;
    const { dock, boat } = layout.places;
    const along = (metres: number) =>
      new Vector3(Math.sin(dock.turn), 0, Math.cos(dock.turn))
        .multiplyScalar(metres)
        .add(new Vector3(dock.at[0], level, dock.at[2]));
    const planks = new Line3(along(DOCK.from), along(DOCK.to));
    const hull = new Vector3(boat.at[0], level, boat.at[2]);
    const nearest = new Vector3();
    const route = createClosedPath(
      ducks.loop.map(([right, front]) => [x + right, level, z + front]),
    );
    const swum = Array.from(
      { length: Math.ceil(route.length / 0.1) },
      (_, i) => route.at(i * 0.1).position,
    );
    for (const [right, front] of [fish.from, fish.to])
      swum.push(new Vector3(x + right, level, z + front));
    for (const spot of swum) {
      expect(Math.hypot(spot.x - x, spot.z - z)).toBeLessThan(
        pond.radius - DUCK,
      );
      planks.closestPointToPoint(spot, true, nearest);
      expect(spot.distanceTo(nearest)).toBeGreaterThan(DOCK.half + DUCK);
      expect(spot.distanceTo(hull)).toBeGreaterThan(boat.radius + DUCK);
    }
  });
});

describe("the fish", () => {
  it("leaps every 5 to 9 seconds", () => {
    for (let n = 0; n < 500; n++) {
      const gap = leapStart(n + 1) - leapStart(n);
      expect(gap).toBeGreaterThanOrEqual(5);
      expect(gap).toBeLessThanOrEqual(9);
    }
  });

  it("is in the air from each start for as long as a leap lasts", () => {
    for (let n = 1; n < 50; n++) {
      expect(sinceLeap(leapStart(n) + 0.01)).toBeCloseTo(0.01);
      expect(sinceLeap(leapStart(n) - 0.01)).toBeGreaterThan(LEAP);
    }
  });
});
