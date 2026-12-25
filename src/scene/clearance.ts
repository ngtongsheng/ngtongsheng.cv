/** How high things stand on the island, from art/land/clearance.py, and how low the camera may be over them. */
import map from "../../public/scene/land/clearance.json";

/** The camera stays this far above the highest thing within this distance. */
const ROOM = 1.5;
const NEAR_BY = 1.5;
/** The allowed height falls off by at most this much per metre, so that turning never jerks. */
const SLOPE = 1;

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
