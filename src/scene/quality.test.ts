import { describe, expect, it } from "vitest";
import {
  createQualityGovernor,
  type DeviceHints,
  desktopTiers,
  fileKindFor,
  phoneTiers,
  qualityPlan,
} from "./quality";

const options = { sampleSize: 10, settleFrames: 5 };
const desktop = qualityPlan({ coarsePointer: false });
const phone = qualityPlan({ coarsePointer: true });

function feed(
  governor: ReturnType<typeof createQualityGovernor>,
  frames: number[],
) {
  return frames.map((frameMs) => governor.record(frameMs));
}

const repeat = (frameMs: number, count: number) =>
  Array.from({ length: count }, () => frameMs);

describe("qualityPlan", () => {
  const startOf = (hints: DeviceHints) =>
    createQualityGovernor(qualityPlan(hints)).tier;

  it("gives a capable desktop the top tier", () => {
    expect(
      startOf({
        coarsePointer: false,
        hardwareConcurrency: 8,
        deviceMemory: 8,
      }).name,
    ).toBe("high");
  });

  it("steps a low-memory desktop down one tier", () => {
    expect(startOf({ coarsePointer: false, deviceMemory: 4 }).name).toBe(
      "balanced",
    );
  });

  it("starts phones without lens blur, at 2 samples and a pixel ratio of at most 1.5", () => {
    const tier = startOf({ coarsePointer: true, hardwareConcurrency: 8 });
    expect(tier).toMatchObject({ miniature: false, samples: 2 });
    expect(tier.pixelRatio).toBeLessThanOrEqual(1.5);
  });

  it("starts modest phones one tier lower", () => {
    expect(startOf({ coarsePointer: true, hardwareConcurrency: 4 })).toBe(
      phoneTiers[1],
    );
  });
});

describe("fileKindFor", () => {
  it.each([
    [{ coarsePointer: false }, "desktop"],
    [{ coarsePointer: false, saveData: false, deviceMemory: 2 }, "desktop"],
    [{ coarsePointer: true, deviceMemory: 8 }, "phone"],
    [{ coarsePointer: false, saveData: true }, "phone"],
  ] as const)("%o gets the %s files", (hints, kind) => {
    expect(fileKindFor(hints)).toBe(kind);
  });
});

describe.each([
  ["desktop", desktopTiers],
  ["phone", phoneTiers],
])("%s tiers", (_, tiers) => {
  it("never add detail further down", () => {
    for (const [i, below] of tiers.slice(1).entries()) {
      const above = tiers[i];
      if (!above) throw new Error("missing tier");
      expect(below.foliage).toBeLessThanOrEqual(above.foliage);
      expect(below.pixelRatio).toBeLessThanOrEqual(above.pixelRatio);
    }
  });
});

describe("createQualityGovernor", () => {
  it("keeps the tier while frames are within budget", () => {
    const governor = createQualityGovernor(desktop, options);
    const results = feed(governor, repeat(16, 50));
    expect(results.every((result) => result === null)).toBe(true);
    expect(governor.tier).toBe(desktopTiers[0]);
  });

  it("steps down one tier after a slow sample window", () => {
    const governor = createQualityGovernor(desktop, options);
    const results = feed(governor, repeat(40, 15));
    expect(results.slice(0, 14).every((result) => result === null)).toBe(true);
    expect(results[14]).toBe(desktopTiers[1]);
    expect(governor.tier).toBe(desktopTiers[1]);
  });

  it("ignores frames while settling after start", () => {
    const governor = createQualityGovernor(desktop, options);
    feed(governor, repeat(200, 5));
    feed(governor, repeat(16, 10));
    expect(governor.tier).toBe(desktopTiers[0]);
  });

  it("uses the median so a few spikes do not step down", () => {
    const governor = createQualityGovernor(desktop, options);
    feed(governor, repeat(16, 5));
    feed(governor, [...repeat(16, 7), 120, 150, 300]);
    expect(governor.tier).toBe(desktopTiers[0]);
  });

  it("settles again after stepping before judging the next tier", () => {
    const governor = createQualityGovernor(desktop, options);
    feed(governor, repeat(40, 15));
    expect(feed(governor, repeat(40, 14)).every((r) => r === null)).toBe(true);
    expect(governor.record(40)).toBe(desktopTiers[2]);
  });

  it("stops at the lowest tier", () => {
    const governor = createQualityGovernor(desktop, options);
    feed(governor, repeat(100, 200));
    expect(governor.tier).toBe(desktopTiers.at(-1));
  });

  it("discards partial samples on reset", () => {
    const governor = createQualityGovernor(desktop, options);
    feed(governor, repeat(40, 12));
    governor.reset();
    feed(governor, repeat(16, 15));
    expect(governor.tier).toBe(desktopTiers[0]);
  });

  it("leaves a phone alone at a steady 30 fps", () => {
    const governor = createQualityGovernor(phone, options);
    feed(governor, repeat(33, 200));
    expect(governor.tier).toBe(phoneTiers[0]);
  });

  it("steps a phone down below 30 fps", () => {
    const governor = createQualityGovernor(phone, options);
    feed(governor, repeat(45, 15));
    expect(governor.tier).toBe(phoneTiers[1]);
  });

  it("steps a desktop down at 30 fps", () => {
    const governor = createQualityGovernor(desktop, options);
    feed(governor, repeat(33, 15));
    expect(governor.tier).toBe(desktopTiers[1]);
  });
});
