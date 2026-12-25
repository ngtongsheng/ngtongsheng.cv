/** Takes the camera from view to view: which way, how fast and in which order. */
import { CubicBezierCurve3, MathUtils, Vector3 } from "three";
import layout from "../../public/scene/land/layout.json";
import {
  mixed,
  restingShot,
  type Shot,
  shotOf,
  uprightShare,
  type ViewName,
} from "./camera";

/** Seconds a glide takes, by the metres it covers. */
const PACE = { near: 10, far: 60, quickest: 2.5, slowest: 4.5 };
/** Seconds the opening rests on the wide view, and then glides. */
export const OPENING = { rest: 2.5, glide: 6 };
/** Seconds to fade the picture out, and as long to fade it in, where nothing may glide. */
export const FADE = 0.25;
/** The share of a glide at each end over which the lean toward the pointer goes and comes back. */
const LEANING = 0.2;

export interface Glide {
  /** How long the way takes at the usual pace. */
  seconds: number;
  /** `time` runs from 0 at the first view to 1 at the second. */
  at(time: number, aspect: number): Shot;
}

function curveOf(set: keyof typeof layout.glides, from: string, to: string) {
  const found = layout.glides[set].find(
    (glide) => glide.from === from && glide.to === to,
  );
  if (!found) return null;
  const [a, b, c, d] = found.eye.map((point) => new Vector3().fromArray(point));
  if (!(a && b && c && d))
    throw new Error(`The glide ${from} to ${to} is not a curve of four points`);
  return new CubicBezierCurve3(a, b, c, d);
}

/** The layout holds each pair once; the way back is the same curve. */
export function glideBetween(from: ViewName, to: ViewName): Glide {
  const usual = curveOf("landscape", from, to);
  const upright = curveOf("portrait", from, to);
  if (!usual || !upright) {
    if (!curveOf("landscape", to, from))
      throw new Error(`The layout has no glide between ${from} and ${to}`);
    const back = glideBetween(to, from);
    return {
      seconds: back.seconds,
      at: (time, aspect) => back.at(1 - time, aspect),
    };
  }
  return {
    seconds: MathUtils.clamp(
      MathUtils.mapLinear(
        usual.getLength(),
        PACE.near,
        PACE.far,
        PACE.quickest,
        PACE.slowest,
      ),
      PACE.quickest,
      PACE.slowest,
    ),
    at(time, aspect) {
      const share = MathUtils.smoothstep(time, 0, 1);
      const along = (curve: CubicBezierCurve3, isUpright: boolean) =>
        mixed(
          shotOf(from, isUpright, aspect),
          shotOf(to, isUpright, aspect),
          share,
          curve.getPoint(share),
        );
      return mixed(
        along(usual, false),
        along(upright, true),
        uprightShare(aspect),
      );
    },
  };
}

export interface Tour {
  /** A running glide ends first; then only the latest wish counts. */
  show(view: ViewName): void;
  advance(seconds: number): void;
  shot(aspect: number): Shot;
  /** How far the camera may lean toward the pointer, from 0 to 1. */
  lean(): number;
  /** True while the picture has to fade out or stay away, before a cut. */
  leaving(): boolean;
}

/** Starts at rest on `start`. With `opening` it goes on to that view by itself, unless another one is wished for meanwhile. */
export function createTour(
  start: ViewName,
  {
    opening = null,
    reducedMotion,
  }: { opening?: ViewName | null; reducedMotion: boolean },
): Tour {
  /** Where the camera rests, or where the running glide ends. */
  let goal = start;
  let wish = opening;
  let rest = opening ? OPENING.rest : 0;
  let glideSeconds = opening ? OPENING.glide : null;
  let trip: {
    from: ViewName;
    glide: Glide;
    seconds: number;
    gone: number;
  } | null = null;

  return {
    show(view) {
      wish = view === goal ? null : view;
    },
    advance(seconds) {
      if (trip) {
        trip.gone += seconds;
        if (trip.gone >= trip.seconds) trip = null;
        return;
      }
      rest -= seconds;
      if (rest > 0 || !wish) return;
      const glide = glideBetween(goal, wish);
      trip = {
        from: goal,
        glide,
        seconds: reducedMotion ? 2 * FADE : (glideSeconds ?? glide.seconds),
        gone: 0,
      };
      goal = wish;
      wish = null;
      glideSeconds = null;
    },
    shot(aspect) {
      if (!trip) return restingShot(goal, aspect);
      if (reducedMotion)
        return restingShot(trip.gone < FADE ? trip.from : goal, aspect);
      return trip.glide.at(trip.gone / trip.seconds, aspect);
    },
    lean() {
      if (!trip) return 1;
      const time = trip.gone / trip.seconds;
      return (
        1 -
        MathUtils.smoothstep(time, 0, LEANING) +
        MathUtils.smoothstep(time, 1 - LEANING, 1)
      );
    },
    leaving() {
      return reducedMotion && trip !== null && trip.gone < FADE;
    },
  };
}
