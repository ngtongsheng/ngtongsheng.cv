import { readFile } from "node:fs/promises";
import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import castList from "./cast.json" with { type: "json" };
import { createClosedPath } from "./closed-path";
import { parseCast, parseLayout } from "./load-characters";
import { LEAP, leapStart, sinceLeap } from "./pond-life";

/** Half the length of a duck. */
const DUCK = 0.25;

describe("the pond", () => {
  it("keeps the ducks and the fish in the water, clear of the dock, the boat and the fishing cat", async () => {
    const layout = JSON.parse(
      await readFile("public/scene/land/layout.json", "utf8"),
    );
    const { pond, seats } = parseLayout(layout);
    const cat = seats.get("fishing-cat");
    if (!pond || !cat) throw new Error("The layout has no pond to check");
    const [x, level, z] = pond.at;
    const { ducks, fish } = parseCast(castList).pond;
    const taken = [
      ...["dock", "boat"].map((name) => {
        const { at, radius } = layout.places[name];
        return { at: new Vector3(at[0], level, at[2]), radius: radius + DUCK };
      }),
      { at: new Vector3(cat.at[0], level, cat.at[2]), radius: 0.3 + DUCK },
    ];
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
      for (const { at, radius } of taken)
        expect(spot.distanceTo(at)).toBeGreaterThan(radius);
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
