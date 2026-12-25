import { describe, expect, it } from "vitest";
import layout from "../../../public/scene/land/layout.json";
import { PUFFS, plumeGeometry } from "./smoke";

function starts(mouths: Record<string, readonly number[]>) {
  const geometry = plumeGeometry(mouths);
  const mouth = geometry.getAttribute("mouth");
  return Array.from({ length: geometry.instanceCount }, (_, i) =>
    [mouth.getX(i), mouth.getY(i), mouth.getZ(i)].map((v) => v.toFixed(3)),
  );
}

describe("plumeGeometry", () => {
  it.each(Object.entries(layout.smoke))(
    "starts a plume at the mouth of %s",
    (_, at) => {
      const mouth = at.map((v) => v.toFixed(3)).join();
      const own = starts(layout.smoke).filter((from) => from.join() === mouth);
      expect(own).toHaveLength(PUFFS);
    },
  );

  it("takes its plumes from the layout alone", () => {
    expect(starts({ forge: [1, 2, 3] })).toEqual(
      Array.from({ length: PUFFS }, () => ["1.000", "2.000", "3.000"]),
    );
  });
});
