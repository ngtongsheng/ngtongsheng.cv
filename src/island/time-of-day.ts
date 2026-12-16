/** The island's look for the visitor's local hour, fixed when the page loads. */

export type Phase = "dawn" | "day" | "dusk" | "night";

export interface Look {
  /** Sky dome gradient, zenith to horizon to below the horizon. */
  skyTop: number;
  skyMid: number;
  skyLow: number;
  fog: number;
  hemisphereSky: number;
  hemisphereGround: number;
  hemisphereIntensity: number;
  /** The sun by day, the moon at night: one shadow-casting light. */
  sun: number;
  sunIntensity: number;
  sunPosition: readonly [number, number, number];
  /** Multiplier on window and lantern emissives; above 1 pushes more of them past bloom. */
  glow: number;
  /** Star opacity, 0 hides them. */
  stars: number;
}

interface Keyframe {
  phase: Phase;
  /** The look holds unblended from `from` to `to`, in hours; night wraps past midnight. */
  from: number;
  to: number;
  look: Look;
}

// In clock order; the last one blends back into the first.
const KEYFRAMES: readonly [Keyframe, Keyframe, Keyframe, Keyframe] = [
  {
    phase: "dawn",
    from: 6,
    to: 7,
    look: {
      skyTop: 0x8fb4e6,
      skyMid: 0xffe2b0,
      skyLow: 0xbcc8e8,
      fog: 0xeadfd0,
      hemisphereSky: 0xf2f0ff,
      hemisphereGround: 0x8a98c8,
      hemisphereIntensity: 1.4,
      sun: 0xffe2b8,
      sunIntensity: 2.2,
      sunPosition: [24, 16, 20],
      glow: 0.9,
      stars: 0,
    },
  },
  {
    phase: "day",
    from: 9.5,
    to: 16,
    look: {
      skyTop: 0x5fa8ea,
      skyMid: 0xbfe0f2,
      skyLow: 0x94c4dc,
      fog: 0xbcd8e8,
      hemisphereSky: 0xe8f2ff,
      hemisphereGround: 0x86a08c,
      hemisphereIntensity: 1.3,
      sun: 0xfff1dc,
      sunIntensity: 2.1,
      sunPosition: [-10, 40, 14],
      glow: 0.7,
      stars: 0,
    },
  },
  {
    // The original fixed sunset.
    phase: "dusk",
    from: 18,
    to: 19.5,
    look: {
      skyTop: 0x8ea0dc,
      skyMid: 0xf9c9a8,
      skyLow: 0xd9a6c4,
      fog: 0xf2c2ac,
      hemisphereSky: 0xfff2e0,
      hemisphereGround: 0x8f78c0,
      hemisphereIntensity: 1.6,
      sun: 0xffd2a0,
      sunIntensity: 2.7,
      sunPosition: [-20, 30, 18],
      glow: 1,
      stars: 0,
    },
  },
  {
    phase: "night",
    from: 21.5,
    to: 4.5,
    look: {
      skyTop: 0x0a1030,
      skyMid: 0x2a3470,
      skyLow: 0x1a1f4a,
      fog: 0x1e2656,
      hemisphereSky: 0x8a9ae0,
      hemisphereGround: 0x1c1634,
      hemisphereIntensity: 0.6,
      sun: 0xb8ccff,
      sunIntensity: 1,
      sunPosition: [16, 34, 20],
      glow: 1.8,
      stars: 1,
    },
  },
];

const DAY = 24;

/** Hours from `start` forward to `hour`, around the clock. */
const since = (start: number, hour: number) =>
  (((hour - start) % DAY) + DAY) % DAY;

const smoothstep = (t: number) => t * t * (3 - 2 * t);

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function mixColour(a: number, b: number, t: number): number {
  let colour = 0;
  for (const shift of [16, 8, 0]) {
    const channel = Math.round(
      mix((a >> shift) & 0xff, (b >> shift) & 0xff, t),
    );
    colour |= channel << shift;
  }
  return colour;
}

function mixLook(a: Look, b: Look, t: number): Look {
  return {
    skyTop: mixColour(a.skyTop, b.skyTop, t),
    skyMid: mixColour(a.skyMid, b.skyMid, t),
    skyLow: mixColour(a.skyLow, b.skyLow, t),
    fog: mixColour(a.fog, b.fog, t),
    hemisphereSky: mixColour(a.hemisphereSky, b.hemisphereSky, t),
    hemisphereGround: mixColour(a.hemisphereGround, b.hemisphereGround, t),
    hemisphereIntensity: mix(a.hemisphereIntensity, b.hemisphereIntensity, t),
    sun: mixColour(a.sun, b.sun, t),
    sunIntensity: mix(a.sunIntensity, b.sunIntensity, t),
    sunPosition: [
      mix(a.sunPosition[0], b.sunPosition[0], t),
      mix(a.sunPosition[1], b.sunPosition[1], t),
      mix(a.sunPosition[2], b.sunPosition[2], t),
    ],
    glow: mix(a.glow, b.glow, t),
    stars: mix(a.stars, b.stars, t),
  };
}

/** The keyframe before the one at `index`, around the clock. */
const before = (index: number): Keyframe =>
  KEYFRAMES[(index + KEYFRAMES.length - 1) % KEYFRAMES.length] ?? KEYFRAMES[0];

export function lookFor(hour: number): Look {
  for (const [i, keyframe] of KEYFRAMES.entries()) {
    const previous = before(i);
    if (since(keyframe.from, hour) <= since(keyframe.from, keyframe.to))
      return keyframe.look;
    const blend = since(previous.to, keyframe.from);
    const into = since(previous.to, hour);
    if (into < blend)
      return mixLook(previous.look, keyframe.look, smoothstep(into / blend));
  }
  throw new Error("The keyframes do not cover the whole day");
}

/**
 * The hour each phase name takes over, halfway through the blend into it, so the plain backdrop
 * switches where the island's look is closer to the next keyframe.
 */
const PHASE_STARTS = KEYFRAMES.map((keyframe, i) => {
  const previous = before(i);
  const start = previous.to + since(previous.to, keyframe.from) / 2;
  return [start % DAY, keyframe.phase] as const;
}).sort((a, b) => a[0] - b[0]);

/** The phase name for `data-phase`: whichever keyframe the look is closest to. */
export function phaseFor(hour: number): Phase {
  // The phase whose start the clock passed most recently, around midnight too.
  return PHASE_STARTS.reduce((latest, entry) =>
    since(entry[0], hour) < since(latest[0], hour) ? entry : latest,
  )[1];
}

/**
 * Source of the inline script that runs before first paint. It stamps `data-phase` (for the CSS
 * backdrop) and `data-hour` (read by the island, so both agree) on <html>. It mirrors `phaseFor`
 * on the same table. With `hourOverride`, `?hour=NN` replaces the clock so each look can be checked.
 */
export function phaseScript(hourOverride: boolean): string {
  const override = hourOverride
    ? `var q=new URLSearchParams(location.search).get("hour");if(q!==null&&/^[0-9]{1,2}([.][0-9]+)?$/.test(q)&&+q<24)h=+q;`
    : "";
  return `(function(){var d=new Date(),h=d.getHours()+d.getMinutes()/60;${override}var s=${JSON.stringify(PHASE_STARTS)},p=s[s.length-1][1];for(var i=0;i<s.length;i++)if(h>=s[i][0])p=s[i][1];var e=document.documentElement;e.dataset.phase=p;e.dataset.hour=String(h);})();`;
}
