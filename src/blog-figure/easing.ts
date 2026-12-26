/** All curves take and give a share of the way: 0 is the start, 1 is the end. */
export type Easing = (share: number) => number;

export const lerp = (from: number, to: number, share: number) => from + (to - from) * share;

export const linear: Easing = (share) => share;
export const easeInOut: Easing = (share) => (share < 0.5 ? 4 * share ** 3 : 1 - (2 - 2 * share) ** 3 / 2);
export const easeOut: Easing = (share) => 1 - (1 - share) ** 4;
/** Goes a little past the end and settles back. */
export const overshoot: Easing = (share) => 1 + 2.4 * (share - 1) ** 3 + 1.4 * (share - 1) ** 2;

let stepping = false;
export const isStepping = () => stepping;

/** Draws with every movement over as soon as it starts, for a reader who asks for less motion. */
export function inSteps(draw: () => void): void {
  stepping = true;
  try {
    draw();
  } finally {
    stepping = false;
  }
}

/** How far a movement is at `time`: 0 before it starts, 1 once it is over. */
export function progress(time: number, start: number, seconds: number, easing: Easing = linear): number {
  if (stepping) return time < start ? 0 : 1;
  return easing(Math.min(Math.max((time - start) / seconds, 0), 1));
}
