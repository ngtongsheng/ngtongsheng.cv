import { type BufferGeometry, Vector3 } from "three";
import { convexSolid } from "./convex-solid";
import type { Random } from "./shapes";

/**
 * A shingle in face space: x across the slope, y out of the roof, -z up the slope, with the middle
 * of its butt on the origin. Corners are x offsets from that middle.
 */
export interface ShingleShape {
  bottom: readonly [left: number, right: number];
  /** Narrower than the bottom where a hip or a cone closes in. */
  top: readonly [left: number, right: number];
  length: number;
  /** At the butt; the shingle thins to a third of it at the top. */
  thickness: number;
}

/** How dark a shingle is this far up its length: the next course shades its upper part. */
export const shingleShade = (along: number) => 1 - 0.42 * along;

/**
 * One hand-cut shingle: rounded butt corners, a slightly bellied butt edge, a taper in thickness,
 * and baked shading that darkens up the slope so each course reads as a lit edge over a dark gap.
 * 32 triangles, fewer than a bevelled box.
 */
export function shingle({
  bottom: [lb, rb],
  top: [lt, rt],
  length,
  thickness,
}: ShingleShape): BufferGeometry {
  const r = Math.min(0.05, (rb - lb) * 0.3, length * 0.3);
  const left = (s: number) => lb + ((lt - lb) * s) / length;
  const right = (s: number) => rb + ((rt - rb) * s) / length;
  const corner = 0.29 * r;
  const outline: [number, number][] = [
    [left(r), r],
    [lb + corner, corner],
    [lb + r, 0],
    [(lb + rb) / 2, -r * 0.3],
    [rb - r, 0],
    [rb - corner, corner],
    [right(r), r],
    [Math.max(rt, lt + 0.01), length],
    [lt, length],
  ];
  const thick = (s: number) => thickness * (1 - (0.65 * s) / length);
  const upper = outline.map(([x, s]) => new Vector3(x, thick(s), -s));
  const lower = outline.map(([x, s]) => new Vector3(x, 0, -s));
  const faces = [upper, lower];
  outline.forEach((_, i) => {
    const next = (i + 1) % outline.length;
    const [a, b, c, d] = [lower[i], lower[next], upper[next], upper[i]];
    if (a && b && c && d) faces.push([a, b, c, d]);
  });
  return convexSolid(faces, (p) =>
    p.y === 0 ? 0.62 : shingleShade(Math.min(1, Math.max(0, -p.z / length))),
  );
}

/** One sloped face of a roof, measured along its surface. */
export interface RoofFace {
  /** Half the eave's length. */
  half: number;
  /** From eave to ridge or apex. */
  slope: number;
  /** Half width lost per unit up the slope; a hip face narrows toward its ridge. */
  closing: number;
}

export interface LaidShingle {
  course: number;
  /** Across the face, from its centre line. */
  across: number;
  /** Up the slope, from the eave, to the butt. */
  up: number;
  shape: ShingleShape;
}

export interface Coursing {
  /** Slope covered by each course; the rest of a shingle hides under the course above. */
  exposure: number;
  width: number;
  thickness: number;
}

/**
 * Courses of shingles over a face, from a first course just past the eave to the ridge. Each
 * course is offset by half a shingle from the one below, widths vary a little, and the shingles at
 * a hip are cut to its line, as a roofer trims them.
 */
export function layCourses(
  face: RoofFace,
  random: Random,
  { exposure, width, thickness }: Coursing,
): LaidShingle[] {
  const laid: LaidShingle[] = [];
  const halfAt = (s: number) =>
    Math.max(0, face.half - face.closing * Math.max(s, 0));
  const courses = Math.ceil(face.slope / exposure);
  for (let course = 0; course < courses; course++) {
    const up = course === 0 ? -0.05 : course * exposure;
    const length = Math.min(exposure * 1.8, face.slope - up + 0.03);
    const bottom = halfAt(up);
    const top = halfAt(up + length);
    let from = -bottom - (course % 2 ? width / 2 : 0);
    while (from < bottom) {
      const to = from + width * (0.9 + random.next() * 0.2);
      const a = Math.max(from, -bottom);
      const b = Math.min(to, bottom);
      from = to;
      if (b - a < 0.06) continue;
      const middle = (a + b) / 2;
      const gap = 0.008;
      // Past the hip line the top is cut away; a shingle wholly past it narrows to a point.
      const lo = Math.max(a, -top);
      const hi = Math.min(b, top);
      const point = Math.min(Math.max(middle, -top), top);
      const [topLeft, topRight] =
        hi - lo >= 0.01 ? [lo, hi] : [point - 0.005, point + 0.005];
      laid.push({
        course,
        across: middle,
        up,
        shape: {
          bottom: [a - middle + gap, b - middle - gap],
          top: [
            topLeft - middle + Math.min(gap, (topRight - topLeft) / 4),
            topRight - middle - Math.min(gap, (topRight - topLeft) / 4),
          ],
          length,
          thickness,
        },
      });
    }
  }
  return laid;
}
