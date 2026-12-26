export interface QualityTier {
  readonly name: string;
  /** Upper bound for the renderer pixel ratio; the device ratio is used when lower. */
  readonly pixelRatio: number;
  readonly shadowMapSize: number;
  /** MSAA samples on the post-processing target. */
  readonly samples: number;
  /** Share of the pollen and the fireflies that stays. */
  readonly foliage: number;
  /** The soft light round lamps. */
  readonly bloom: boolean;
  /** The lens blur. It reads the picture and its depth about ten times for every pixel. */
  readonly miniature: boolean;
}

export const desktopTiers: readonly QualityTier[] = [
  {
    name: "high",
    pixelRatio: 2,
    shadowMapSize: 2048,
    samples: 4,
    foliage: 1,
    bloom: true,
    miniature: true,
  },
  {
    name: "balanced",
    pixelRatio: 1.5,
    shadowMapSize: 1024,
    samples: 2,
    foliage: 0.7,
    bloom: true,
    miniature: false,
  },
  {
    name: "light",
    pixelRatio: 1.25,
    shadowMapSize: 1024,
    samples: 0,
    foliage: 0.45,
    bloom: true,
    miniature: false,
  },
  {
    name: "minimal",
    pixelRatio: 1,
    shadowMapSize: 512,
    samples: 0,
    foliage: 0.25,
    bloom: false,
    miniature: false,
  },
];

/**
 * Phones never blur, the dearest thing for them. They always smooth edges: that costs their chips little, and the thin
 * baked geometry crawls without it.
 */
export const phoneTiers: readonly QualityTier[] = desktopTiers
  .slice(1)
  .map((tier) => ({ ...tier, miniature: false, samples: 2 }));

export interface DeviceHints {
  coarsePointer: boolean;
  hardwareConcurrency?: number;
  /** Navigator.deviceMemory in GB; only Chromium reports it. */
  deviceMemory?: number;
  /** The visitor asks to save data; only Chromium reports it. */
  saveData?: boolean;
}

/** Phones get the same scene with pictures of half the size. */
export type SceneFileKind = "phone" | "desktop";

/** Tablets count as phones: a touch screen is all that tells them apart from computers. */
export function fileKindFor(hints: DeviceHints): SceneFileKind {
  return hints.coarsePointer || hints.saveData ? "phone" : "desktop";
}

function isModest(hints: DeviceHints): boolean {
  return (
    (hints.hardwareConcurrency !== undefined &&
      hints.hardwareConcurrency <= 4) ||
    (hints.deviceMemory !== undefined && hints.deviceMemory <= 4)
  );
}

/** What a device starts with and may fall back to. */
export interface QualityPlan {
  /** The best first. */
  tiers: readonly QualityTier[];
  start: number;
  /** Median frame time above this steps quality down. */
  budgetMs: number;
}

/**
 * A desktop has to hold about 45 fps. A phone may draw 30, which is all that iOS allows in low-power mode: a lighter
 * tier would not make it any faster there.
 */
export function qualityPlan(hints: DeviceHints): QualityPlan {
  const start = isModest(hints) ? 1 : 0;
  return hints.coarsePointer
    ? { tiers: phoneTiers, start, budgetMs: 36 }
    : { tiers: desktopTiers, start, budgetMs: 22 };
}

export interface GovernorOptions {
  /** Frames measured before each decision. */
  sampleSize: number;
  /** Frames ignored after a start, resume or step, while shaders compile and buffers resize. */
  settleFrames: number;
}

const defaultOptions: GovernorOptions = {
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
  { tiers, start, budgetMs }: QualityPlan,
  options: Partial<GovernorOptions> = {},
): QualityGovernor {
  const { sampleSize, settleFrames } = { ...defaultOptions, ...options };
  const lowest = tiers.length - 1;
  const tierAt = (at: number) => {
    const tier = tiers[at];
    if (!tier) throw new Error(`No quality tier ${at}`);
    return tier;
  };
  let index = start;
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
      if (index === lowest) return null;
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
