export interface QualityTier {
  readonly name: string;
  /** Upper bound for the renderer pixel ratio; the device ratio is used when lower. */
  readonly pixelRatio: number;
  readonly shadowMapSize: number;
  /** MSAA samples on the post-processing target. */
  readonly samples: number;
  /** Share of grass, flowers, vines and pollen that stays visible. */
  readonly foliage: number;
  /** Size of the painted surface atlas. Only the starting tier's size is used; it is built once. */
  readonly textureSize: number;
  /** Painted grain and bump on wood, stone, plaster and leaves. */
  readonly surfaceDetail: boolean;
  /** Roof shingles, extra leaf clumps and other small pieces. */
  readonly fineDetail: boolean;
  readonly bloom: boolean;
  readonly miniature: boolean;
}

export const qualityTiers: readonly QualityTier[] = [
  {
    name: "high",
    pixelRatio: 2,
    shadowMapSize: 2048,
    samples: 4,
    foliage: 1,
    textureSize: 256,
    surfaceDetail: true,
    fineDetail: true,
    bloom: true,
    miniature: true,
  },
  {
    name: "balanced",
    pixelRatio: 1.5,
    shadowMapSize: 1024,
    samples: 2,
    foliage: 0.7,
    textureSize: 256,
    surfaceDetail: true,
    fineDetail: true,
    bloom: true,
    miniature: true,
  },
  {
    name: "light",
    pixelRatio: 1.25,
    shadowMapSize: 1024,
    samples: 0,
    foliage: 0.45,
    textureSize: 128,
    surfaceDetail: true,
    fineDetail: false,
    bloom: true,
    miniature: false,
  },
  {
    name: "minimal",
    pixelRatio: 1,
    shadowMapSize: 512,
    samples: 0,
    foliage: 0.25,
    textureSize: 64,
    surfaceDetail: false,
    fineDetail: false,
    bloom: false,
    miniature: false,
  },
];

const lowestTier = qualityTiers.length - 1;

export interface DeviceHints {
  coarsePointer: boolean;
  hardwareConcurrency?: number;
  /** Navigator.deviceMemory in GB; only Chromium reports it. */
  deviceMemory?: number;
}

function isModest(hints: DeviceHints): boolean {
  return (
    (hints.hardwareConcurrency !== undefined &&
      hints.hardwareConcurrency <= 4) ||
    (hints.deviceMemory !== undefined && hints.deviceMemory <= 4)
  );
}

export function startingTierIndex(hints: DeviceHints): number {
  if (hints.coarsePointer) return isModest(hints) ? 2 : 1;
  return isModest(hints) ? 1 : 0;
}

export function tierAt(index: number): QualityTier {
  const tier = qualityTiers[Math.min(Math.max(index, 0), lowestTier)];
  if (!tier) throw new Error("No quality tiers defined");
  return tier;
}

export interface GovernorOptions {
  /** Median frame time above this steps quality down. 22 ms is about 45 fps. */
  budgetMs: number;
  /** Frames measured before each decision. */
  sampleSize: number;
  /** Frames ignored after a start, resume or step, while shaders compile and buffers resize. */
  settleFrames: number;
}

const defaultOptions: GovernorOptions = {
  budgetMs: 22,
  sampleSize: 60,
  settleFrames: 30,
};

export interface QualityGovernor {
  readonly tier: QualityTier;
  /** Records one frame; returns the new tier when it stepped down, otherwise null. */
  record(frameMs: number): QualityTier | null;
  /** Drops collected samples, e.g. after the tab was hidden. */
  reset(): void;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle] ?? 0;
  if (sorted.length % 2) return upper;
  return ((sorted[middle - 1] ?? upper) + upper) / 2;
}

export function createQualityGovernor(
  startIndex: number,
  options: Partial<GovernorOptions> = {},
): QualityGovernor {
  const { budgetMs, sampleSize, settleFrames } = {
    ...defaultOptions,
    ...options,
  };
  let index = Math.min(Math.max(startIndex, 0), lowestTier);
  let settling = settleFrames;
  let samples: number[] = [];

  const reset = () => {
    settling = settleFrames;
    samples = [];
  };

  return {
    get tier() {
      return tierAt(index);
    },
    reset,
    record(frameMs) {
      if (index === lowestTier) return null;
      if (settling > 0) {
        settling -= 1;
        return null;
      }
      samples.push(frameMs);
      if (samples.length < sampleSize) return null;
      const slow = median(samples) > budgetMs;
      reset();
      if (!slow) return null;
      index += 1;
      return tierAt(index);
    },
  };
}
