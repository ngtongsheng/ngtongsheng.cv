/** Every value of the sky that differs between looks, so that dawn and dusk are two more records (D4). */
import type { LookName } from "../load-scene";

/** Sine of the elevation, then linear red, green and blue, before the tone pass. */
export type SkyStop = readonly [number, number, number, number];

export interface SkyLook {
  /** Two to eight, lowest first. */
  stops: readonly SkyStop[];
  /** How bright the stars are: 0 by day, 1 on a full night. */
  stars: number;
}

export const skyLooks: Record<LookName, SkyLook> = {
  day: {
    // The cafe's still was approved with the colours from -0.19 up; only the wide view and the pond see below.
    stops: [
      [-0.64, 0.085, 0.21, 0.61],
      [-0.5, 0.095, 0.34, 0.82],
      [-0.36, 0.18, 0.56, 1.02],
      [-0.25, 0.42, 0.78, 1.02],
      [-0.19, 0.83, 0.9, 0.936],
      [-0.15, 0.8, 0.9, 0.96],
      [-0.03, 0.26, 0.62, 0.98],
      [0.3, 0.06, 0.34, 0.9],
    ],
    stars: 0,
  },
  night: {
    stops: [
      [-0.66, 0.019, 0.019, 0.066],
      [-0.52, 0.029, 0.025, 0.08],
      [-0.35, 0.05, 0.035, 0.11],
      [-0.14, 0.03, 0.03, 0.105],
      [0.05, 0.009, 0.014, 0.062],
      [0.4, 0.004, 0.006, 0.03],
    ],
    stars: 1,
  },
};
