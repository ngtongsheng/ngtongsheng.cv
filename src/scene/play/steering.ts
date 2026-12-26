/** What is wanted of whoever is steered, by keys or anything else. */
export interface Steering {
  /** From -1, brake and then back up, to 1, full speed ahead. */
  ahead: number;
  /** From -1, all the way to the right, to 1, all the way to the left. */
  turn: number;
}

export const LET_GO: Readonly<Steering> = { ahead: 0, turn: 0 };

/** Here and not handed through the scene: the thumb is on the page before play is loaded. */
let thumb: Readonly<Steering> = LET_GO;

export function holdThumb(steering: Readonly<Steering>): void {
  thumb = steering;
}

/** What the keys and the thumb want together. */
export function withThumb(keys: Readonly<Steering>): Steering {
  const sum = (axis: keyof Steering) =>
    Math.max(-1, Math.min(1, keys[axis] + thumb[axis]));
  return { ahead: sum("ahead"), turn: sum("turn") };
}
