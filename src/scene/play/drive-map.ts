/**
 * Where the scooter and the camera of play may go, read from the map of art/land/drive-map.py. All places are in metres in
 * the browser's axes: x east, y up, z south.
 */
import { z } from "zod";
import type { Manifest } from "../load-scene";

const rows = z.array(z.string().min(1)).min(2);
const mapSchema = z.object({
  x: z.number(),
  z: z.number(),
  cell: z.number().positive(),
  step: z.number().positive(),
  middle: z.number().int(),
  none: z.number().int(),
  sun: z.number().int().positive(),
  layers: z.array(z.number()).min(2),
  ground: rows,
  taken: rows,
  closed: rows,
  shade: z.object({ dawn: rows, day: rows, dusk: rows, night: rows }),
});

/** Round things that the ways keep off, like the walls. */
export interface Round {
  x: number;
  z: number;
  radius: number;
}

/** Farther from anything closed than this is not told apart. */
const MOST_ROOM = 3;
/**
 * The way to the road keeps this far off closed places where it can, at this many times the length for each metre less. The
 * scooter with its sidecar needs almost that much: a gap that is narrower is worth a long way round.
 */
const KEEP_OFF = { metres: 0.9, cost: 40 };

export interface Direction {
  x: number;
  z: number;
}

export interface DriveMap {
  /** Height of the ground, and how much it rises per metre to the east and to the south. */
  groundAt(x: number, z: number): { y: number; dx: number; dz: number };
  closedAt(x: number, z: number): boolean;
  /**
   * Metres to the nearest closed place, negative inside one, and the direction that leads away from it. `out` is zero where
   * no direction does.
   */
  roomAt(x: number, z: number): { metres: number; out: Direction };
  /** Whether something that stands on the island takes this point. */
  takenAt(x: number, y: number, z: number): boolean;
  /** The next direction along the shortest open way to the road; nothing on the road, and where no way leads there. */
  wayToRoad(x: number, z: number): Direction | undefined;
  /** The same ways, led round these as well. */
  keepingOff(things: readonly Round[]): Pick<DriveMap, "wayToRoad">;
  /** How much of a look's sun reaches the rider at a place, from 0 to 1. */
  sunAt(look: Manifest["look"], x: number, z: number): number;
}

function unit(x: number, z: number): Direction {
  const length = Math.hypot(x, z);
  return length > 0 ? { x: x / length, z: z / length } : { x: 0, z: 0 };
}

export function createDriveMap(
  json: unknown,
  road: readonly (readonly [number, number, number])[],
): DriveMap {
  const map = mapSchema.parse(json);
  const { cell } = map;
  const wide = map.closed[0]?.length ?? 0;
  const deep = map.closed.length;
  const codes = (lines: string[]) =>
    Uint16Array.from(lines.join(""), (mark) => mark.charCodeAt(0));
  const taken = codes(map.taken).map((code) => code - map.none);
  const closed = codes(map.closed).map((code) => code - map.none);

  const nodesWide = map.ground[0]?.length ?? 0;
  const nodesDeep = map.ground.length;
  const ground = new Float32Array(nodesWide * nodesDeep);
  const steps = new Int32Array(ground.length);
  for (const [n, code] of codes(map.ground).entries()) {
    const west = n % nodesWide > 0;
    const north = n >= nodesWide;
    const height =
      code -
      map.middle +
      (west ? (steps[n - 1] ?? 0) : 0) +
      (north ? (steps[n - nodesWide] ?? 0) : 0) -
      (west && north ? (steps[n - nodesWide - 1] ?? 0) : 0);
    steps[n] = height;
    ground[n] = height * map.step;
  }

  /** A grid's value at a place, blended between the four points around it, and its rise per point east and south. */
  function blend(values: Float32Array, width: number, u: number, v: number) {
    const height = values.length / width;
    const east = Math.min(Math.max(u, 0), width - 1);
    const south = Math.min(Math.max(v, 0), height - 1);
    const i = Math.min(Math.floor(east), width - 2);
    const j = Math.min(Math.floor(south), height - 2);
    const [right, down] = [east - i, south - j];
    const at = j * width + i;
    const [a = 0, b = 0] = [values[at], values[at + 1]];
    const [c = 0, d = 0] = [values[at + width], values[at + width + 1]];
    const top = a + (b - a) * right;
    const bottom = c + (d - c) * right;
    return {
      value: top + (bottom - top) * down,
      across: (b - a) * (1 - down) + (d - c) * down,
      down: bottom - top,
    };
  }

  function groundAt(x: number, z: number) {
    const spacing = cell * 2;
    const { value, across, down } = blend(
      ground,
      nodesWide,
      (x - map.x) / spacing,
      (z - map.z) / spacing,
    );
    return { y: value, dx: across / spacing, dz: down / spacing };
  }

  /** The cell of a place, -1 off the map. */
  function cellOf(x: number, z: number): number {
    const column = Math.floor((x - map.x) / cell);
    const row = Math.floor((z - map.z) / cell);
    return column < 0 || row < 0 || column >= wide || row >= deep
      ? -1
      : row * wide + column;
  }
  const isClosed = (at: number) => at < 0 || closed[at] !== 0;

  /** Signed metres from the middle of each cell to the border between open and closed. */
  function distances(): Float32Array {
    const out = new Float32Array(closed.length);
    for (let at = 0; at < out.length; at++)
      out[at] = closed[at] ? -MOST_ROOM : MOST_ROOM;
    const reach = Math.ceil(MOST_ROOM / cell);
    for (let row = 0; row < deep; row++)
      for (let column = 0; column < wide; column++) {
        const at = row * wide + column;
        const own = closed[at];
        // Only cells at a border can be the nearest of their kind to a cell of the other.
        const atBorder = [
          column > 0 ? closed[at - 1] : 1,
          column < wide - 1 ? closed[at + 1] : 1,
          row > 0 ? closed[at - wide] : 1,
          row < deep - 1 ? closed[at + wide] : 1,
        ].some((other) => other !== own);
        if (!atBorder) continue;
        for (let j = -reach; j <= reach; j++)
          for (let i = -reach; i <= reach; i++) {
            const [x, y] = [column + i, row + j];
            if (x < 0 || y < 0 || x >= wide || y >= deep) continue;
            const other = y * wide + x;
            if (closed[other] === own) continue;
            const metres = (Math.hypot(i, j) - 0.5) * cell;
            out[other] = own
              ? Math.min(out[other] ?? 0, metres)
              : Math.max(out[other] ?? 0, -metres);
          }
      }
    return out;
  }
  const room = distances();

  function roomAt(x: number, z: number) {
    const { value, across, down } = blend(
      room,
      wide,
      (x - map.x) / cell - 0.5,
      (z - map.z) / cell - 0.5,
    );
    return { metres: value, out: unit(across, down) };
  }

  /** For every cell that leads to the road, the next cell on the way; itself on the road, -1 without a way. */
  function ways(room: Float32Array): Int32Array {
    const next = new Int32Array(closed.length).fill(-1);
    const length = new Float64Array(closed.length).fill(Infinity);
    const queue: number[] = [];
    const waiting = new Uint8Array(closed.length);
    const offer = (at: number, from: number, metres: number) => {
      if (metres >= (length[at] ?? 0)) return;
      length[at] = metres;
      next[at] = from;
      if (!waiting[at]) queue.push(at);
      waiting[at] = 1;
    };

    for (const [i, [x, , south]] of road.entries()) {
      const [toX, , toZ] = road[(i + 1) % road.length] ?? [x, 0, south];
      const parts = Math.ceil((Math.hypot(toX - x, toZ - south) / cell) * 2);
      for (let part = 0; part < parts; part++) {
        const share = part / parts;
        const at = cellOf(x + (toX - x) * share, south + (toZ - south) * share);
        if (!isClosed(at)) offer(at, at, 0);
      }
    }

    const around = [-1, 0, 1].flatMap((j) =>
      [-1, 0, 1].flatMap((i) => (i || j ? [[i, j] as const] : [])),
    );
    // Grows while it is walked: a cell comes again when a shorter way to it turns up.
    for (const from of queue) {
      waiting[from] = 0;
      const [column, row] = [from % wide, Math.floor(from / wide)];
      for (const [i, j] of around) {
        const [x, y] = [column + i, row + j];
        if (x < 0 || y < 0 || x >= wide || y >= deep) continue;
        const at = y * wide + x;
        // No cutting of corners.
        if (closed[at] || closed[row * wide + x] || closed[y * wide + column])
          continue;
        const near = Math.max(0, KEEP_OFF.metres - (room[at] ?? 0));
        const metres = Math.hypot(i, j) * cell * (1 + KEEP_OFF.cost * near);
        offer(at, from, (length[from] ?? 0) + metres);
      }
    }
    return next;
  }
  /** The room of each cell, with these things in the way too. */
  function roomBeside(things: readonly Round[]): Float32Array {
    const out = room.slice();
    for (const { x, z, radius } of things) {
      const reach = radius + KEEP_OFF.metres;
      for (let south = z - reach; south <= z + reach; south += cell)
        for (let east = x - reach; east <= x + reach; east += cell) {
          const at = cellOf(east, south);
          if (at < 0) continue;
          const middle = map.x + ((at % wide) + 0.5) * cell;
          const across = map.z + (Math.floor(at / wide) + 0.5) * cell;
          const gap = Math.hypot(middle - x, across - z) - radius;
          out[at] = Math.min(out[at] ?? 0, gap);
        }
    }
    return out;
  }

  function wayAlong(next: Int32Array) {
    return (x: number, z: number): Direction | undefined => {
      const at = cellOf(x, z);
      if (isClosed(at)) return roomAt(x, z).out;
      const to = next[at] ?? -1;
      if (to < 0 || to === at) return undefined;
      return unit(
        map.x + ((to % wide) + 0.5) * cell - x,
        map.z + (Math.floor(to / wide) + 0.5) * cell - z,
      );
    };
  }

  const shades = new Map<Manifest["look"], Float32Array>();
  function sunAt(look: Manifest["look"], x: number, z: number) {
    let shares = shades.get(look);
    if (!shares) {
      shares = Float32Array.from(
        codes(map.shade[look]),
        (code) => (code - map.none) / map.sun,
      );
      shades.set(look, shares);
    }
    const spacing = cell * 2;
    return blend(
      shares,
      map.shade[look][0]?.length ?? 0,
      (x - map.x) / spacing - 0.5,
      (z - map.z) / spacing - 0.5,
    ).value;
  }

  return {
    groundAt,
    closedAt: (x, z) => isClosed(cellOf(x, z)),
    roomAt,
    takenAt(x, y, z) {
      const at = cellOf(x, z);
      if (at < 0) return false;
      const above = y - groundAt(x, z).y;
      const layer = map.layers.findIndex((edge) => above < edge) - 1;
      return layer >= 0 && ((taken[at] ?? 0) & (1 << layer)) !== 0;
    },
    wayToRoad: wayAlong(ways(room)),
    keepingOff: (things) => ({
      wayToRoad: wayAlong(ways(roomBeside(things))),
    }),
    sunAt,
  };
}
