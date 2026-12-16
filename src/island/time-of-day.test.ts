import { describe, expect, it } from "vitest";
import { lookFor, phaseFor, phaseScript } from "./time-of-day";

const channels = (colour: number) => [
  (colour >> 16) & 0xff,
  (colour >> 8) & 0xff,
  colour & 0xff,
];

describe("lookFor", () => {
  it("keeps the original sunset at dusk", () => {
    const dusk = lookFor(18.5);
    expect(dusk.skyTop).toBe(0x8ea0dc);
    expect(dusk.skyMid).toBe(0xf9c9a8);
    expect(dusk.fog).toBe(0xf2c2ac);
    expect(dusk.sun).toBe(0xffd2a0);
    expect(dusk.stars).toBe(0);
  });

  it("gives each keyframe its own look", () => {
    const skies = [6.5, 12, 18.5, 1].map((hour) => lookFor(hour).skyTop);
    expect(new Set(skies).size).toBe(4);
  });

  it("shows stars and brighter windows only at night", () => {
    expect(lookFor(1).stars).toBe(1);
    expect(lookFor(1).glow).toBeGreaterThan(lookFor(18.5).glow);
    for (const hour of [6.5, 12, 18.5]) expect(lookFor(hour).stars).toBe(0);
  });

  it("holds a keyframe unblended across its span", () => {
    expect(lookFor(9.5)).toEqual(lookFor(16));
  });

  it("is halfway between two keyframes in the middle of a blend", () => {
    // Dusk holds until 19.5 and night starts at 21.5.
    const dusk = lookFor(19.5);
    const night = lookFor(21.5);
    const middle = lookFor(20.5);
    expect(middle.sunIntensity).toBeCloseTo(
      (dusk.sunIntensity + night.sunIntensity) / 2,
    );
    expect(middle.stars).toBeCloseTo(0.5);
    const expected = channels(dusk.skyTop).map((channel, i) =>
      Math.round((channel + (channels(night.skyTop)[i] ?? 0)) / 2),
    );
    expect(channels(middle.skyTop)).toEqual(expected);
  });

  it("eases out of a keyframe rather than jumping", () => {
    const early = lookFor(19.6).stars;
    expect(early).toBeGreaterThan(0);
    expect(early).toBeLessThan(0.05);
  });

  it("wraps at midnight", () => {
    expect(lookFor(0)).toEqual(lookFor(24));
    expect(lookFor(23.9)).toEqual(lookFor(0.5));
    expect(lookFor(-1)).toEqual(lookFor(23));
  });
});

describe("phaseFor", () => {
  it("names the keyframe the look is closest to", () => {
    expect(phaseFor(0)).toBe("night");
    expect(phaseFor(5)).toBe("night");
    expect(phaseFor(5.5)).toBe("dawn");
    expect(phaseFor(8)).toBe("dawn");
    expect(phaseFor(12)).toBe("day");
    expect(phaseFor(17.5)).toBe("dusk");
    expect(phaseFor(20.4)).toBe("dusk");
    expect(phaseFor(20.6)).toBe("night");
    expect(phaseFor(23.99)).toBe("night");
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
    for (const hour of [0, 5.5, 8, 12, 17.5, 20.5, 23]) {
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
