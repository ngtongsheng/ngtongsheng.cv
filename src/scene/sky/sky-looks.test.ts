import { describe, expect, it } from "vitest";
import { skyLooks } from "./sky-looks";

describe("skyLooks", () => {
  it.each(Object.entries(skyLooks))(
    "%s has 2 to 8 stops, lowest first",
    (_, { stops }) => {
      expect(stops.length).toBeGreaterThanOrEqual(2);
      expect(stops.length).toBeLessThanOrEqual(8);
      // The shader divides by the gap between neighbours.
      for (const [i, [height]] of stops.entries())
        if (i > 0) expect(height).toBeGreaterThan(stops[i - 1]?.[0] ?? height);
    },
  );
});
