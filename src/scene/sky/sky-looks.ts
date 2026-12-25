/** Every value of the sky that differs between looks, so that dawn and dusk are two more records (D4). */
import type { LookName } from "../load-scene";

/** Sine of the elevation, then linear red, green and blue, before the tone pass. */
export type SkyStop = readonly [number, number, number, number];

type Rgb = readonly [number, number, number];

export interface SkyLook {
  /** Two to eight, lowest first. */
  stops: readonly SkyStop[];
  /** How bright the stars are: 0 by day, 1 on a full night. */
  stars: number;
  clouds: {
    /** Linear colours of the side toward the sun or moon and of the side away from it. */
    lit: Rgb;
    shade: Rgb;
    /** How much the thickest part hides: 1 is all. */
    cover: number;
    /** Metres without haze, and how many more until it takes two thirds of the colour. */
    clear: number;
    reach: number;
  };
  smoke: {
    /** Linear colour of the smoke over the chimneys; the camp fire's is greyer. */
    colour: Rgb;
    /** Light of the camp fire on the foot of its smoke; black while daylight drowns it. */
    ember: Rgb;
  };
  /** How bright the specks in the air are, from 0 for none to 1. */
  specks: { pollen: number; fireflies: number };
  water: {
    /** Linear colours of the water itself, over a hand of depth and over the deepest bed. */
    shallow: Rgb;
    deep: Rgb;
    /** Metres of depth that hide two thirds of the bed. */
    clear: number;
    /** The thin line where it touches the shore, posts and the boat. */
    line: Rgb;
    /** Light of the sun or moon on the ripples. */
    glint: Rgb;
    /** Light of the lamps on the ripples; black while they are off. */
    lamps: Rgb;
  };
  falls: {
    /** Linear colours of the white water and its mist where the sun or moon reaches them, and where they do not. */
    lit: Rgb;
    shade: Rgb;
  };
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
    clouds: {
      lit: [1.75, 1.5, 1.3],
      shade: [0.4, 0.5, 0.78],
      cover: 1,
      clear: 90,
      reach: 170,
    },
    smoke: { colour: [1.3, 1.24, 1.3], ember: [0, 0, 0] },
    specks: { pollen: 1, fireflies: 0 },
    water: {
      shallow: [0.05, 0.36, 0.34],
      deep: [0.012, 0.185, 0.225],
      clear: 0.21,
      line: [0.95, 1.05, 1.0],
      glint: [1.9, 2.4, 2.7],
      lamps: [0, 0, 0],
    },
    falls: { lit: [1.6, 1.58, 1.52], shade: [0.3, 0.52, 0.84] },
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
    clouds: {
      lit: [0.075, 0.09, 0.19],
      shade: [0.024, 0.026, 0.076],
      cover: 0.85,
      clear: 90,
      reach: 170,
    },
    smoke: { colour: [0.1, 0.11, 0.2], ember: [2.2, 0.65, 0.1] },
    specks: { pollen: 0, fireflies: 1 },
    water: {
      shallow: [0.02, 0.05, 0.065],
      deep: [0.004, 0.016, 0.04],
      clear: 0.21,
      line: [0.07, 0.09, 0.13],
      glint: [0.16, 0.21, 0.32],
      lamps: [2.4, 0.95, 0.22],
    },
    falls: { lit: [0.1, 0.15, 0.27], shade: [0.028, 0.048, 0.11] },
  },
};
