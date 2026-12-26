import { describe, expect, it } from "vitest";
import { skyLooks } from "./sky-looks";

const gradients = Object.entries(skyLooks).flatMap(
  ([look, { stops, clouds }]) => [
    { name: `${look} sky`, stops },
    ...(clouds.haze
      ? [{ name: `${look} haze on clouds`, stops: clouds.haze }]
      : []),
  ],
);

describe("skyLooks", () => {
  it.each(gradients)("$name has 2 to 8 stops, lowest first", ({ stops }) => {
    expect(stops.length).toBeGreaterThanOrEqual(2);
    expect(stops.length).toBeLessThanOrEqual(8);
    // The shader divides by the gap between neighbours.
    for (const [i, [height]] of stops.entries())
      if (i > 0) expect(height).toBeGreaterThan(stops[i - 1]?.[0] ?? height);
  });
});
