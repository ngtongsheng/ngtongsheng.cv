/** Seeded, tileable 2D noise for painted textures. Lattice coordinates wrap at `px` and `py`. */

const wrap = (value: number, period: number) =>
  ((value % period) + period) % period;

/** A stable pseudo-random value in [0, 1) for an integer lattice point. */
export function hash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ seed;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const ease = (t: number) => t * t * (3 - 2 * t);

/** Smooth value noise in [0, 1) that repeats every `px` units across and `py` units down. */
export function valueNoise(
  x: number,
  y: number,
  px: number,
  py: number,
  seed: number,
): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = ease(x - x0);
  const fy = ease(y - y0);
  const corner = (dx: number, dy: number) =>
    hash2(wrap(x0 + dx, px), wrap(y0 + dy, py), seed);
  const top = corner(0, 0) + (corner(1, 0) - corner(0, 0)) * fx;
  const bottom = corner(0, 1) + (corner(1, 1) - corner(0, 1)) * fx;
  return top + (bottom - top) * fy;
}

/** Layered value noise in [0, 1). Each octave doubles the frequency and the period, so it still tiles. */
export function fbm(
  x: number,
  y: number,
  px: number,
  py: number,
  seed: number,
  octaves = 4,
): number {
  let sum = 0;
  let weight = 0.5;
  let total = 0;
  let scale = 1;
  for (let i = 0; i < octaves; i++) {
    sum +=
      valueNoise(x * scale, y * scale, px * scale, py * scale, seed + i) *
      weight;
    total += weight;
    weight *= 0.5;
    scale *= 2;
  }
  return sum / total;
}

/** Distances to the nearest and second nearest scattered cell point, for cobbles and clumps. */
export function cells(
  x: number,
  y: number,
  period: number,
  seed: number,
): { near: number; second: number } {
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  let near = 9;
  let second = 9;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const gx = wrap(cx + dx, period);
      const gy = wrap(cy + dy, period);
      const distance = Math.hypot(
        x - (cx + dx + hash2(gx, gy, seed)),
        y - (cy + dy + hash2(gx, gy, seed + 7)),
      );
      if (distance < near) {
        second = near;
        near = distance;
      } else if (distance < second) second = distance;
    }
  }
  return { near, second };
}
