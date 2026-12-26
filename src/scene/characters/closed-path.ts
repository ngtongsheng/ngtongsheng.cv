/** A closed line to travel along: roads, walks and flights. Distances are metres, axes are the browser's, y is up. */
import { CatmullRomCurve3, Vector3 } from "three";

/** Directions are read this far ahead and behind, which hides the rounding of the stored points. */
const REACH = 0.75;
/** Pieces the length is measured in, between two stored points. */
const PIECES = 20;
/** Distance between the points of a line that runs beside another. */
const BESIDE_STEP = 0.5;

export type PathPoint = readonly [x: number, y: number, z: number];

export interface PathPlace {
  position: Vector3;
  /** Spin around the up axis of something that looks along the line; 0 looks along +Z. */
  heading: number;
  /** Metres up per metre forward. */
  slope: number;
  /** Radians of turning per metre, positive to the left. */
  bend: number;
}

export interface ClosedPath {
  length: number;
  /** Any distance: the line repeats after `length`. */
  at(distance: number): PathPlace;
}

/** The same angle between -PI and PI. */
export function shortTurn(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

export function createClosedPath(points: readonly PathPoint[]): ClosedPath {
  const curve = new CatmullRomCurve3(
    points.map((point) => new Vector3(...point)),
    true,
  );
  curve.arcLengthDivisions = points.length * PIECES;
  const length = curve.getLength();
  const spot = (distance: number) =>
    curve.getPointAt((((distance / length) % 1) + 1) % 1);
  return {
    length,
    at(distance) {
      const position = spot(distance);
      const behind = spot(distance - REACH);
      const ahead = spot(distance + REACH);
      const x = ahead.x - behind.x;
      const z = ahead.z - behind.z;
      const arriving = Math.atan2(position.x - behind.x, position.z - behind.z);
      const leaving = Math.atan2(ahead.x - position.x, ahead.z - position.z);
      return {
        position,
        heading: Math.atan2(x, z),
        slope: (ahead.y - behind.y) / Math.hypot(x, z),
        bend: shortTurn(leaving - arriving) / REACH,
      };
    },
  };
}

/** The line that keeps `left` metres to the left of another one, with its own length. */
export function besidePath(path: ClosedPath, left: number): ClosedPath {
  const count = Math.ceil(path.length / BESIDE_STEP);
  return createClosedPath(
    Array.from({ length: count }, (_, i) => {
      const { position, heading } = path.at((i / count) * path.length);
      return [
        position.x + Math.cos(heading) * left,
        position.y,
        position.z - Math.sin(heading) * left,
      ] as const;
    }),
  );
}

/** How far along the line the point closest to `to` is, seen from above. */
export function closestDistance(path: ClosedPath, to: Vector3): number {
  const step = 0.05;
  let best = 0;
  let nearest = Number.POSITIVE_INFINITY;
  for (let along = 0; along < path.length; along += step) {
    const { position } = path.at(along);
    const gap = Math.hypot(position.x - to.x, position.z - to.z);
    if (gap >= nearest) continue;
    nearest = gap;
    best = along;
  }
  return best;
}
