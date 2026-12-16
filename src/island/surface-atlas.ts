import { cells, fbm, valueNoise } from "./noise";

/** Which channel of the atlas each painted surface reads. */
export const ATLAS_CHANNEL = {
  wood: 0,
  stone: 1,
  plaster: 2,
  leaf: 3,
} as const;

const TAU = Math.PI * 2;
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smoothstep = (a: number, b: number, x: number) => {
  const k = clamp((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};

/** Wood: wavy growth rings running along u, with fine fibre streaks. */
function wood(u: number, v: number, seed: number) {
  const warp = fbm(u * 3, v * 6, 3, 6, seed, 3);
  const rings = 0.5 + 0.5 * Math.sin(TAU * (v * 14 + warp * 2.2));
  const fibre = valueNoise(u * 2, v * 64, 2, 64, seed + 11);
  return 0.5 + 0.34 * (rings ** 2 - 0.4) + 0.22 * (fibre - 0.5);
}

/** Stone: rounded cobbles with dark seams and a soft mottle. */
function stone(u: number, v: number, seed: number) {
  const { near, second } = cells(u * 5, v * 5, 5, seed + 20);
  const seam = smoothstep(0.02, 0.16, second - near);
  const mottle = fbm(u * 8, v * 8, 8, 8, seed + 30, 3);
  return 0.18 + 0.5 * seam * (1 - near * 0.5) + 0.3 * mottle;
}

/** Plaster and paint: broad brush wash with a fine speckle. */
function plaster(u: number, v: number, seed: number) {
  // The diagonal shear moves a whole period per tile, so the strokes still wrap.
  const wash = fbm(u * 4 + v * 4, v * 4, 4, 4, seed + 40, 4);
  const speckle = valueNoise(u * 48, v * 48, 48, 48, seed + 50);
  return 0.5 + 0.7 * (wash - 0.5) + 0.12 * (speckle - 0.5);
}

/** Leaves and grass: small rounded clumps that catch light on top. */
function leaf(u: number, v: number, seed: number) {
  const { near } = cells(u * 9, v * 9, 9, seed + 60);
  const clump = 1 - smoothstep(0.05, 0.7, near);
  const drift = fbm(u * 6, v * 6, 6, 6, seed + 70, 3);
  return 0.22 + 0.58 * clump + 0.25 * (drift - 0.5);
}

/**
 * One RGBA texture that every painted surface shares: wood grain, stone, plaster and leaf clumps,
 * one per channel. Tiles on both axes. Each value doubles as tone and bump height in the shader.
 */
export function paintSurfaceAtlas(size: number, seed: number): Uint8Array {
  const painters = [wood, stone, plaster, leaf];
  const raw = painters.map((painter) => {
    const values = new Float32Array(size * size);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++)
        values[y * size + x] = painter(x / size, y / size, seed);
    return values;
  });
  // Centre every channel on mid grey, so the paint shifts tone without brightening the surface.
  const pixels = new Uint8Array(size * size * 4);
  raw.forEach((values, channel) => {
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    values.forEach((value, i) => {
      pixels[i * 4 + channel] = Math.round(clamp(value - mean + 0.5) * 255);
    });
  });
  return pixels;
}
