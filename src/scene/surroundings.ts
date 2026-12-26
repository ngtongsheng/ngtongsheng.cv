/** The baked view from the rider's place, decoded for reflections on the movers and the glass. */
import {
  DataTexture,
  DataUtils,
  EquirectangularReflectionMapping,
  HalfFloatType,
  LinearFilter,
  LinearSRGBColorSpace,
  MathUtils,
  PMREMGenerator,
  RGBAFormat,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from "three";

/** One table for the 256 stored values: the sRGB curve on top of light / (light + range). */
function lightTable(range: number): Float32Array {
  return Float32Array.from({ length: 256 }, (_, byte) => {
    const value = byte / 255;
    const share = Math.min(
      value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
      254.5 / 255,
    );
    return (range * share) / (1 - share);
  });
}

/** Lamp light all round turns white things pink by moonlight, so there this much of its colour is swapped for a cool grey. */
const PALED = 0.35;
const COOL_GREY = [0.86, 0.97, 1.42] as const;

export function reflections(
  renderer: WebGLRenderer,
  image: ImageBitmap,
  range: number,
  moonlit: boolean,
): WebGLRenderTarget {
  const { width, height } = image;
  // Safari before 16.4 has no OffscreenCanvas.
  const board = document.createElement("canvas");
  board.width = width;
  board.height = height;
  const pen = board.getContext("2d");
  if (!pen) throw new Error("Cannot read the surroundings picture");
  pen.drawImage(image, 0, 0);
  const stored = pen.getImageData(0, 0, width, height).data;
  const table = lightTable(range);
  const one = DataUtils.toHalfFloat(1);
  const light = new Uint16Array(width * height * 4);
  const paled = moonlit ? PALED : 0;
  // Data textures start at the bottom row, pictures at the top.
  for (let row = 0; row < height; row++)
    for (let column = 0; column < width; column++) {
      const from = (row * width + column) * 4;
      const to = ((height - 1 - row) * width + column) * 4;
      const seen = COOL_GREY.map(
        (_, channel) => table[stored[from + channel] ?? 0] ?? 0,
      );
      const [red = 0, green = 0, blue = 0] = seen;
      const bright = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
      for (const [channel, grey] of COOL_GREY.entries())
        light[to + channel] = DataUtils.toHalfFloat(
          MathUtils.lerp(seen[channel] ?? 0, bright * grey, paled),
        );
      light[to + 3] = one;
    }
  const round = new DataTexture(
    light,
    width,
    height,
    RGBAFormat,
    HalfFloatType,
  );
  round.mapping = EquirectangularReflectionMapping;
  round.colorSpace = LinearSRGBColorSpace;
  round.minFilter = round.magFilter = LinearFilter;
  round.needsUpdate = true;
  const generator = new PMREMGenerator(renderer);
  const filtered = generator.fromEquirectangular(round);
  generator.dispose();
  round.dispose();
  return filtered;
}
