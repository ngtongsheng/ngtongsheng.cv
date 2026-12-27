import { expect, it } from "vitest";
import { easeInOut, easeOut, linear, overshoot, progress } from "./easing";

it.each(Object.entries({ linear, easeInOut, easeOut, overshoot }))("%s starts at 0 and ends at 1", (_, easing) => {
  expect(easing(0)).toBeCloseTo(0);
  expect(easing(1)).toBe(1);
});

it("holds 0 before a movement and 1 after it", () => {
  expect(progress(1, 2, 4)).toBe(0);
  expect(progress(4, 2, 4)).toBe(0.5);
  expect(progress(7, 2, 4)).toBe(1);
});
