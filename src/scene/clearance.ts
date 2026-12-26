/** How high things stand on the island, from art/land/clearance.py, and how low the camera may be over them. */
import map from "../../public/scene/land/clearance.json";

/** The camera stays this far above the highest thing within this distance. */
const ROOM = 1.5;
const NEAR_BY = 1.5;
/** The allowed height falls off by at most this much per metre, so that turning never jerks. */
const SLOPE = 1;
/** What stands on this last share of the way from the target to the eye would fill the picture. */
const IN_FRONT = { from: 0.6, step: 0.05 };
/** The line of sight may pass this much lower than the camera itself: just over the highest thing. */
const LOWER = ROOM;
/** Never looks down more steeply than this for it, as a tangent: a roof from above says less than half a wall. */
const STEEPEST = Math.tan(Math.PI / 3);

const { cell, step, base, rows } = map;
const WIDE = rows[0]?.length ?? 0;
const tops = rows.map((row) =>
  Array.from(row, (mark) => (mark.charCodeAt(0) - base) * step),
);

/** Metres to the highest thing in the cell of a place, 0 off the island. */
export function thingHeight(x: number, z: number): number {
  return (
    tops[Math.floor((z - map.z) / cell)]?.[Math.floor((x - map.x) / cell)] ?? 0
  );
}

/** Cells around the island in which the allowed height comes down to nothing. */
const AROUND = Math.ceil(
  (Math.max(0, ...tops.map((row) => Math.max(...row))) + ROOM) / SLOPE / cell,
);
const COLUMNS = WIDE + 2 * AROUND;
const ROWS = rows.length + 2 * AROUND;

/** Allowed heights at the middles of the cells; what lies between them is blended. */
function lowest(): Float32Array {
  const out = new Float32Array(COLUMNS * ROWS);
  // Every cell that can be within reach of a place which this middle has a part in: less than one cell away both ways.
  const reach = NEAR_BY / cell;
  const far = Math.ceil(reach + 1.5);
  const gap = (cells: number) => Math.max(0, Math.abs(cells) - 1.5);
  for (const [row, line] of tops.entries())
    for (const [column, top] of line.entries()) {
      if (top === 0) continue;
      for (let j = -far; j <= far; j++)
        for (let i = -far; i <= far; i++) {
          if (Math.hypot(gap(i), gap(j)) > reach) continue;
          const at = (row + j + AROUND) * COLUMNS + column + i + AROUND;
          out[at] = Math.max(out[at] ?? 0, top + ROOM);
        }
    }
  // Once down and right, once up and left: each middle takes over from its neighbours, less by the way to them.
  for (const way of [1, -1])
    for (let n = 0; n < out.length; n++) {
      const at = way > 0 ? n : out.length - 1 - n;
      for (const [back, metres] of [
        [1, cell],
        [COLUMNS - 1, cell * Math.SQRT2],
        [COLUMNS, cell],
        [COLUMNS + 1, cell * Math.SQRT2],
      ] as const) {
        const from = out[at - way * back];
        if (from !== undefined)
          out[at] = Math.max(out[at] ?? 0, from - SLOPE * metres);
      }
    }
  return out;
}

const allowed = lowest();

/** The lowest height that the camera may have at a place. */
export function lowestEye(x: number, z: number): number {
  const u = (x - map.x) / cell - 0.5 + AROUND;
  const v = (z - map.z) / cell - 0.5 + AROUND;
  const [i, j] = [Math.floor(u), Math.floor(v)];
  if (i < 0 || j < 0 || i >= COLUMNS - 1 || j >= ROWS - 1) return 0;
  const [right, down] = [u - i, v - j];
  const at = (column: number, row: number) =>
    allowed[row * COLUMNS + column] ?? 0;
  const north = at(i, j) * (1 - right) + at(i + 1, j) * right;
  const south = at(i, j + 1) * (1 - right) + at(i + 1, j + 1) * right;
  return north * (1 - down) + south * down;
}

/** The lowest height at a place from which the eye also sees the target over what stands close in front of the eye. */
export function lowestEyeSeeing(
  eye: { x: number; z: number },
  target: { x: number; y: number; z: number },
): number {
  const [east, south] = [eye.x - target.x, eye.z - target.z];
  let above = 0;
  for (let share = IN_FRONT.from; share < 1; share += IN_FRONT.step) {
    const pass =
      lowestEye(target.x + east * share, target.z + south * share) - LOWER;
    above = Math.max(above, (pass - target.y) / share);
  }
  return Math.max(
    lowestEye(eye.x, eye.z),
    target.y + Math.min(above, Math.hypot(east, south) * STEEPEST),
  );
}
