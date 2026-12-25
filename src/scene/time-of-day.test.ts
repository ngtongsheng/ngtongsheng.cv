import { describe, expect, it } from "vitest";
import { phaseFor, phaseScript } from "./time-of-day";

const quarters = Array.from({ length: 24 * 4 }, (_, i) => i / 4);

describe("phaseFor", () => {
  it("gives every quarter of an hour of the day its phase", () => {
    // 21 quarters of night, 12 of dawn, 35 of day, 14 of dusk, then night again from 20:30.
    const expected = [
      ...Array(21).fill("night"),
      ...Array(12).fill("dawn"),
      ...Array(35).fill("day"),
      ...Array(14).fill("dusk"),
      ...Array(14).fill("night"),
    ];
    expect(quarters.map(phaseFor)).toEqual(expected);
  });

  it("changes phase on the hour it names and wraps at midnight", () => {
    expect([5.25, 8.25, 17, 20.5].map(phaseFor)).toEqual([
      "dawn",
      "day",
      "dusk",
      "night",
    ]);
    expect(phaseFor(23.99)).toBe("night");
    expect(phaseFor(24)).toBe("night");
    expect(phaseFor(-12)).toBe("day");
  });
});

describe("phaseScript", () => {
  function run(source: string, hour: number, search = "") {
    const dataset: Record<string, string> = {};
    const date = class {
      getHours = () => Math.floor(hour);
      getMinutes = () => Math.round((hour % 1) * 60);
    };
    new Function("Date", "document", "location", source)(
      date,
      { documentElement: { dataset } },
      { search },
    );
    return dataset;
  }

  it("stamps the same phase as phaseFor, with the hour", () => {
    for (const hour of quarters) {
      const dataset = run(phaseScript(false), hour);
      expect(dataset.phase).toBe(phaseFor(hour));
      expect(Number(dataset.hour)).toBeCloseTo(hour);
    }
  });

  it("takes ?hour= only when the override is on", () => {
    expect(run(phaseScript(true), 12, "?hour=2").phase).toBe("night");
    expect(run(phaseScript(true), 12, "?hour=2").hour).toBe("2");
    expect(run(phaseScript(false), 12, "?hour=2").phase).toBe("day");
    expect(run(phaseScript(true), 12, "?hour=99").phase).toBe("day");
    expect(run(phaseScript(true), 12, "?hour=x").phase).toBe("day");
  });
});
