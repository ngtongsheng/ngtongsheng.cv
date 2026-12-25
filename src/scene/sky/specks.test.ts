import { Points } from "three";
import { describe, expect, it } from "vitest";
import { skyLooks } from "./sky-looks";
import { createSpecks, FIREFLIES, onIsland, POLLEN } from "./specks";

/** How many of one kind a look draws at a share of foliage. */
function drawn(
  strengths: { pollen: number; fireflies: number },
  name: "pollen" | "fireflies",
  share: number,
) {
  const specks = createSpecks(strengths, { value: 0 }, { value: 1080 });
  specks.setFoliage(share);
  const points = specks.group.getObjectByName(name);
  if (!(points instanceof Points)) throw new Error(`No ${name}`);
  return points.visible ? points.geometry.drawRange.count : 0;
}

describe("onIsland", () => {
  it("tells the ground from the sky beside it", () => {
    expect(onIsland(8, 11)).toBe(true);
    expect(onIsland(33, 25)).toBe(false);
    expect(onIsland(8, 60)).toBe(false);
  });
});

describe("createSpecks", () => {
  it("draws none of a kind whose strength is 0, at any share", () => {
    for (const share of [1, 0.25]) {
      expect(drawn({ pollen: 0, fireflies: 1 }, "pollen", share)).toBe(0);
      expect(drawn({ pollen: 1, fireflies: 0 }, "fireflies", share)).toBe(0);
    }
  });

  it("keeps the share of the quality tier", () => {
    const both = { pollen: 1, fireflies: 0.5 };
    expect(drawn(both, "pollen", 1)).toBe(POLLEN);
    expect(drawn(both, "pollen", 0.45)).toBe(Math.round(POLLEN * 0.45));
    expect(drawn(both, "fireflies", 0.25)).toBe(Math.round(FIREFLIES * 0.25));
  });

  it("has pollen by day only and fireflies by night only", () => {
    expect(drawn(skyLooks.day.specks, "fireflies", 1)).toBe(0);
    expect(drawn(skyLooks.night.specks, "pollen", 1)).toBe(0);
    expect(drawn(skyLooks.day.specks, "pollen", 1)).toBeGreaterThan(0);
    expect(drawn(skyLooks.night.specks, "fireflies", 1)).toBeGreaterThan(0);
  });
});
