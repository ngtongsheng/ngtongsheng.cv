import { describe, expect, it } from "vitest";
import { WIND_DIRECTION, windAnswer } from "./wind";

describe("wind", () => {
  it.each([
    ["grass-0", false, "bend", 0.05],
    ["flowers-coral", false, "bend", 0.05],
    ["flowers-trailing", false, "bend", 0.05],
    ["reeds", true, "bend", 0.08],
    ["vine-green", true, "hang", 0.07],
    ["vine-cream", true, "hang", 0.07],
    ["vine-pink", true, "hang", 0.07],
    ["leaves", false, "flutter", 0.025],
    ["lily-pad", true, "float", 0.025],
    ["lily-pad-flower", true, "float", 0.025],
  ] as const)("moves %s", (node, still, manner, reach) => {
    expect(windAnswer(node, still)).toMatchObject({ manner, reach });
  });

  it.each(["fence-post", "paper-lantern", "flower-pot", "greenhouse-bush-400"])(
    "leaves %s still",
    (node) => {
      expect(windAnswer(node, true).manner).toBe("still");
    },
  );

  it("blows from the west, at unit strength", () => {
    const [x, z] = WIND_DIRECTION;
    expect(x).toBeGreaterThan(0.9);
    expect(Math.hypot(x, z)).toBeCloseTo(1, 2);
  });
});
