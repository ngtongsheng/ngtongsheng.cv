import { describe, expect, it } from "vitest";
import layout from "../../public/scene/land/layout.json" with { type: "json" };
import { lowestEye, thingHeight } from "./clearance";

describe("clearance", () => {
  it("knows the trees and roofs, not only the layout's footprints", () => {
    for (const name of ["cafe", "windmill", "great-tree"] as const) {
      const { at, height, radius } = layout.places[name];
      const [x = 0, y = 0, z = 0] = at;
      let highest = 0;
      for (let east = -radius; east <= radius; east += 0.5)
        for (let south = -radius; south <= radius; south += 0.5)
          highest = Math.max(highest, thingHeight(x + east, z + south));
      expect(highest).toBeGreaterThan(y + height - 1.5);
    }
    expect(thingHeight(200, 200)).toBe(0);
  });

  it("allows the eye nowhere lower than 1.5 m over the highest thing within 1.5 m", () => {
    for (let x = -20; x < 37; x += 0.7)
      for (let z = -15; z < 39; z += 0.7)
        for (const [east, south] of [
          [0, 0],
          [1.5, 0],
          [-1.5, 0],
          [0, 1.5],
          [0, -1.5],
          [1, 1],
          [-1, -1],
        ] as const) {
          const top = thingHeight(x + east, z + south);
          if (top > 0)
            expect(lowestEye(x, z)).toBeGreaterThanOrEqual(top + 1.5);
        }
  });
});
