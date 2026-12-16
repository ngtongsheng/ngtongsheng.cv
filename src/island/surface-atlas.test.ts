import { describe, expect, it } from "vitest";
import { cells, fbm, valueNoise } from "./noise";
import { ATLAS_CHANNEL, paintSurfaceAtlas } from "./surface-atlas";

describe("noise", () => {
  it("repeats at its period on both axes", () => {
    for (const [x, y] of [
      [0.3, 0.7],
      [2.6, 1.1],
      [3.9, 0.05],
    ] as const) {
      expect(valueNoise(x + 4, y, 4, 6, 9)).toBeCloseTo(
        valueNoise(x, y, 4, 6, 9),
      );
      expect(fbm(x, y + 6, 4, 6, 9)).toBeCloseTo(fbm(x, y, 4, 6, 9));
      expect(cells(x + 5, y - 5, 5, 9).near).toBeCloseTo(
        cells(x, y, 5, 9).near,
      );
    }
  });

  it("stays in [0, 1) and changes with the seed", () => {
    const samples = Array.from({ length: 200 }, (_, i) =>
      fbm(i * 0.37, i * 0.61, 8, 8, 3),
    );
    expect(Math.min(...samples)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...samples)).toBeLessThan(1);
    expect(fbm(1.3, 2.7, 8, 8, 3)).not.toBeCloseTo(fbm(1.3, 2.7, 8, 8, 4));
  });
});

describe("paintSurfaceAtlas", () => {
  const size = 64;
  const atlas = paintSurfaceAtlas(size, 7);
  const read = (x: number, y: number, channel: number) =>
    atlas[(y * size + x) * 4 + channel] ?? Number.NaN;

  it("paints the same atlas for the same seed", () => {
    expect(paintSurfaceAtlas(size, 7)).toEqual(atlas);
    expect(paintSurfaceAtlas(size, 8)).not.toEqual(atlas);
  });

  it("gives every surface a usable spread of tones centred on mid grey", () => {
    for (const channel of Object.values(ATLAS_CHANNEL)) {
      const values = Array.from({ length: size * size }, (_, i) =>
        read(i % size, Math.floor(i / size), channel),
      );
      const mean =
        values.reduce((sum, value) => sum + value, 0) / values.length;
      expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(90);
      expect(mean).toBeGreaterThan(120);
      expect(mean).toBeLessThan(136);
    }
  });

  it("tiles without a visible seam at the edges", () => {
    for (const channel of Object.values(ATLAS_CHANNEL)) {
      let seam = 0;
      let inside = 0;
      for (let i = 0; i < size; i++) {
        seam += Math.abs(read(size - 1, i, channel) - read(0, i, channel));
        seam += Math.abs(read(i, size - 1, channel) - read(i, 0, channel));
        inside += Math.abs(read(1, i, channel) - read(0, i, channel));
        inside += Math.abs(read(i, 1, channel) - read(i, 0, channel));
      }
      expect(seam).toBeLessThan(inside * 2 + size);
    }
  });
});
