import { easeInOut, lerp, progress } from "./easing.ts";

export type Point = readonly [x: number, y: number];
export type Route = readonly Point[];
/** One leg of a journey. `scale` is the size at its end; without it the size stays. */
export type Leg = { at: number; seconds: number; route: Route; scale?: number };

/** The point after `share` of the way along straight pieces. */
export function pointOn(route: Route, share: number): { x: number; y: number } {
  const pieces = route.slice(1).map((to, index) => {
    const from = route[index] ?? to;
    return { from, to, length: Math.hypot(to[0] - from[0], to[1] - from[1]) };
  });
  let rest = share * pieces.reduce((sum, { length }) => sum + length, 0);
  for (const { from, to, length } of pieces) {
    if (rest <= length && length > 0) {
      return { x: lerp(from[0], to[0], rest / length), y: lerp(from[1], to[1], rest / length) };
    }
    rest -= length;
  }
  const [x, y] = route.at(-1) ?? [0, 0];
  return { x, y };
}

/** Where a traveller is at `time`: on a leg, or waiting at the end of the last one. */
export function travel(legs: readonly Leg[], time: number): { x: number; y: number; scale: number } {
  let scale = 1;
  let spot = pointOn(legs[0]?.route ?? [], 0);
  for (const leg of legs) {
    if (time < leg.at) break;
    const share = progress(time, leg.at, leg.seconds, easeInOut);
    spot = pointOn(leg.route, share);
    scale = lerp(scale, leg.scale ?? scale, share);
  }
  return { ...spot, scale };
}
