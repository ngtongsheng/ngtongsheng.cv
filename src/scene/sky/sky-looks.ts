/** Every value of the sky that differs between looks. Dawn's and dusk's stops are those of LOOKS in art/scenes/cafe-corner.py. */
import type { LookName } from "../load-scene";

/** Sine of the elevation, then linear red, green and blue, before the tone pass. */
export type SkyStop = readonly [number, number, number, number];

type Rgb = readonly [number, number, number];

export interface SkyLook {
  /** Two to eight, lowest first. */
  stops: readonly SkyStop[];
  /**
   * Light round the low sun, mixed into the stops. `width` 1 reaches the far side of the sky, less keeps to the sun;
   * `strength` is its share right at the sun, from 0 to 1.
   */
  glow: { colour: Rgb; width: number; strength: number };
  stars: {
    /** 0 by day, 1 on a full night. */
    bright: number;
    /** Brightness of the sky from which stars start to drown, and where only a few are left. */
    haze: readonly [number, number];
  };
  clouds: {
    /** Linear colours of the side toward the sun or moon and of the side away from it. */
    lit: Rgb;
    shade: Rgb;
    /** How much the thickest part hides: 1 is all. */
    cover: number;
    /** Colours the haze takes in each direction, if they are not those of the sky. */
    haze?: readonly SkyStop[];
    /** Metres without haze, and how many more until it takes two thirds of the colour. */
    clear: number;
    reach: number;
    /** Metres from the camera at which a cloud is gone, and from which it is whole again. */
    fade: readonly [number, number];
    /** Light on the edge toward the sun, on clouds at the sun's side of the sky. */
    rim: Rgb;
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
    /** The rings behind the ducks and round the leaping fish. */
    ring: Rgb;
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

const NO_GLOW: SkyLook["glow"] = { colour: [0, 0, 0], width: 1, strength: 0 };
const STAR_HAZE = [0.02, 0.12] as const;
const FADE = [6, 18] as const;

export const skyLooks: Record<LookName, SkyLook> = {
  dawn: {
    stops: [
      [-0.64, 0.17, 0.33, 0.74],
      [-0.48, 0.36, 0.46, 0.8],
      [-0.34, 0.84, 0.56, 0.58],
      [-0.22, 1.05, 0.64, 0.28],
      [-0.1, 1, 0.64, 0.36],
      [-0.02, 0.8, 0.62, 0.62],
      [0.08, 0.36, 0.54, 0.88],
    ],
    glow: { colour: [2.6, 1.45, 0.4], width: 0.15, strength: 0.9 },
    stars: { bright: 0, haze: STAR_HAZE },
    clouds: {
      lit: [1.95, 1.5, 1.1],
      shade: [0.5, 0.48, 0.76],
      cover: 1,
      clear: 120,
      reach: 260,
      fade: FADE,
      rim: [2.2, 1.4, 0.6],
    },
    smoke: { colour: [1.3, 1.08, 1.0], ember: [0.25, 0.07, 0.01] },
    specks: { pollen: 0.8, fireflies: 0 },
    water: {
      shallow: [0.05, 0.31, 0.32],
      deep: [0.014, 0.15, 0.21],
      clear: 0.21,
      line: [1.0, 0.92, 0.82],
      ring: [1.05, 0.98, 0.9],
      glint: [2.9, 2.1, 1.1],
      lamps: [0, 0, 0],
    },
    falls: { lit: [1.65, 1.35, 1.05], shade: [0.36, 0.46, 0.78] },
  },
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
    glow: NO_GLOW,
    stars: { bright: 0, haze: STAR_HAZE },
    clouds: {
      lit: [1.75, 1.5, 1.3],
      shade: [0.4, 0.5, 0.78],
      cover: 1,
      // The pale sky from -0.25 to -0.15 would turn the clouds at the top of the wide view grey.
      haze: [
        [-0.64, 0.085, 0.21, 0.61],
        [-0.5, 0.095, 0.34, 0.82],
        [-0.36, 0.18, 0.56, 1.02],
        [-0.28, 1.85, 1.65, 1.45],
        [-0.16, 1.85, 1.65, 1.45],
        [-0.12, 0.665, 0.83, 0.965],
        [-0.03, 0.26, 0.62, 0.98],
        [0.3, 0.06, 0.34, 0.9],
      ],
      clear: 90,
      reach: 170,
      fade: FADE,
      rim: [0, 0, 0],
    },
    smoke: { colour: [1.3, 1.24, 1.3], ember: [0, 0, 0] },
    specks: { pollen: 1, fireflies: 0 },
    water: {
      shallow: [0.05, 0.36, 0.34],
      deep: [0.012, 0.185, 0.225],
      clear: 0.21,
      line: [0.95, 1.05, 1.0],
      ring: [0.95, 1.1, 1.15],
      glint: [1.9, 2.4, 2.7],
      lamps: [0, 0, 0],
    },
    falls: { lit: [1.6, 1.58, 1.52], shade: [0.3, 0.52, 0.84] },
  },
  dusk: {
    stops: [
      [-0.64, 0.1, 0.07, 0.28],
      [-0.5, 0.24, 0.11, 0.38],
      [-0.34, 0.75, 0.25, 0.32],
      [-0.22, 1.2, 0.5, 0.2],
      [-0.12, 1, 0.36, 0.26],
      [-0.03, 0.5, 0.22, 0.42],
      [0.08, 0.2, 0.14, 0.42],
    ],
    glow: { colour: [4, 1.15, 0.1], width: 0.12, strength: 1 },
    stars: { bright: 0.35, haze: [0.1, 0.3] },
    clouds: {
      lit: [2.0, 0.9, 0.56],
      shade: [0.3, 0.18, 0.44],
      cover: 1,
      clear: 120,
      reach: 260,
      fade: FADE,
      rim: [2.6, 1.0, 0.35],
    },
    smoke: { colour: [0.95, 0.62, 0.66], ember: [1.1, 0.33, 0.05] },
    specks: { pollen: 0.3, fireflies: 0.5 },
    water: {
      shallow: [0.045, 0.17, 0.22],
      deep: [0.014, 0.07, 0.15],
      clear: 0.21,
      line: [0.62, 0.45, 0.52],
      ring: [0.7, 0.5, 0.6],
      glint: [2.8, 1.3, 0.6],
      lamps: [0.9, 0.36, 0.08],
    },
    falls: { lit: [1.3, 0.76, 0.62], shade: [0.27, 0.22, 0.48] },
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
    glow: NO_GLOW,
    stars: { bright: 1, haze: STAR_HAZE },
    clouds: {
      lit: [0.075, 0.09, 0.19],
      shade: [0.024, 0.026, 0.076],
      cover: 0.85,
      clear: 90,
      reach: 170,
      fade: FADE,
      rim: [0, 0, 0],
    },
    smoke: { colour: [0.1, 0.11, 0.2], ember: [2.2, 0.65, 0.1] },
    specks: { pollen: 0, fireflies: 1 },
    water: {
      shallow: [0.02, 0.05, 0.065],
      deep: [0.004, 0.016, 0.04],
      clear: 0.21,
      line: [0.07, 0.09, 0.13],
      ring: [0.09, 0.14, 0.24],
      glint: [0.16, 0.21, 0.32],
      lamps: [2.4, 0.95, 0.22],
    },
    falls: { lit: [0.1, 0.15, 0.27], shade: [0.028, 0.048, 0.11] },
  },
};
