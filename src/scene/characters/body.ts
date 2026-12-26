/** How much room the island's people and animals take, seen from above. */

/** Metres from the middle: a person is 45 cm wide, a cat 30, a sheep 60. */
export const BODY = { person: 0.225, cat: 0.15, sheep: 0.3 } as const;

export interface Body {
  /** Where it is now; y is the floor it is on. */
  x: number;
  y: number;
  z: number;
  radius: number;
  /** The circle it never leaves. Absent for one that walks about. */
  keeps?: { x: number; z: number; radius: number };
}

/** Where the rider is, for those who look at him or make way. */
export interface Visitor {
  x: number;
  z: number;
  /** Spin around the up axis; 0 looks along +Z. */
  heading: number;
}

export function stillBody(
  [x, y, z]: readonly [number, number, number],
  radius: number,
): Body {
  return { x, y, z, radius, keeps: { x, z, radius } };
}
