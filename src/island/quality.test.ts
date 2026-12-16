import { describe, expect, it } from "vitest";
import {
  createQualityGovernor,
  qualityTiers,
  startingTierIndex,
} from "./quality";

const options = { budgetMs: 22, sampleSize: 10, settleFrames: 5 };

function feed(
  governor: ReturnType<typeof createQualityGovernor>,
  frames: number[],
) {
  return frames.map((frameMs) => governor.record(frameMs));
}

const repeat = (frameMs: number, count: number) =>
  Array.from({ length: count }, () => frameMs);

describe("startingTierIndex", () => {
  it("gives a capable desktop the top tier", () => {
    expect(
      startingTierIndex({
        coarsePointer: false,
        hardwareConcurrency: 8,
        deviceMemory: 8,
      }),
    ).toBe(0);
  });

  it("starts phones on a lighter tier than desktops", () => {
    const desktop = startingTierIndex({ coarsePointer: false });
    const phone = startingTierIndex({ coarsePointer: true });
    expect(phone).toBeGreaterThan(desktop);
  });

  it("starts modest phones lighter still", () => {
    expect(
      startingTierIndex({ coarsePointer: true, hardwareConcurrency: 4 }),
    ).toBeGreaterThan(startingTierIndex({ coarsePointer: true }));
  });

  it("steps a low-memory desktop down one tier", () => {
    expect(startingTierIndex({ coarsePointer: false, deviceMemory: 4 })).toBe(
      1,
    );
  });
});

describe("qualityTiers", () => {
  const pairs = qualityTiers.slice(1).map((tier, i) => {
    const above = qualityTiers[i];
    if (!above) throw new Error("missing tier");
    return [above, tier] as const;
  });

  it("never adds detail on a lower tier", () => {
    for (const [above, below] of pairs) {
      expect(below.textureSize).toBeLessThanOrEqual(above.textureSize);
      expect(below.foliage).toBeLessThanOrEqual(above.foliage);
      if (!above.fineDetail) expect(below.fineDetail).toBe(false);
      if (!above.surfaceDetail) expect(below.surfaceDetail).toBe(false);
    }
  });

  it("drops fine pieces before the lowest resolution", () => {
    const firstWithoutFine = qualityTiers.findIndex((tier) => !tier.fineDetail);
    expect(firstWithoutFine).toBeGreaterThan(0);
    expect(firstWithoutFine).toBeLessThan(qualityTiers.length - 1);
  });

  it("keeps painted textures power-of-two sized", () => {
    for (const { textureSize } of qualityTiers)
      expect(Math.log2(textureSize) % 1).toBe(0);
  });
});

describe("createQualityGovernor", () => {
  it("keeps the tier while frames are within budget", () => {
    const governor = createQualityGovernor(0, options);
    const results = feed(governor, repeat(16, 50));
    expect(results.every((result) => result === null)).toBe(true);
    expect(governor.tier).toBe(qualityTiers[0]);
  });

  it("steps down one tier after a slow sample window", () => {
    const governor = createQualityGovernor(0, options);
    const results = feed(governor, repeat(40, 15));
    expect(results.slice(0, 14).every((result) => result === null)).toBe(true);
    expect(results[14]).toBe(qualityTiers[1]);
    expect(governor.tier).toBe(qualityTiers[1]);
  });

  it("ignores frames while settling after start", () => {
    const governor = createQualityGovernor(0, options);
    feed(governor, repeat(200, 5));
    feed(governor, repeat(16, 10));
    expect(governor.tier).toBe(qualityTiers[0]);
  });

  it("uses the median so a few spikes do not step down", () => {
    const governor = createQualityGovernor(0, options);
    feed(governor, repeat(16, 5));
    feed(governor, [...repeat(16, 7), 120, 150, 300]);
    expect(governor.tier).toBe(qualityTiers[0]);
  });

  it("settles again after stepping before judging the next tier", () => {
    const governor = createQualityGovernor(0, options);
    feed(governor, repeat(40, 15));
    expect(feed(governor, repeat(40, 14)).every((r) => r === null)).toBe(true);
    expect(governor.record(40)).toBe(qualityTiers[2]);
  });

  it("stops at the lowest tier", () => {
    const governor = createQualityGovernor(0, options);
    feed(governor, repeat(100, 200));
    expect(governor.tier).toBe(qualityTiers.at(-1));
  });

  it("discards partial samples on reset", () => {
    const governor = createQualityGovernor(0, options);
    feed(governor, repeat(40, 12));
    governor.reset();
    feed(governor, repeat(16, 15));
    expect(governor.tier).toBe(qualityTiers[0]);
  });

  it("clamps an out-of-range start to the lowest tier", () => {
    expect(createQualityGovernor(99, options).tier).toBe(qualityTiers.at(-1));
  });
});
