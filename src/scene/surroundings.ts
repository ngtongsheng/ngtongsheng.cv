/** The baked view from the rider's place, decoded for reflections on the movers and the glass. */
import {
  DataTexture,
  DataUtils,
  EquirectangularReflectionMapping,
  HalfFloatType,
  LinearFilter,
  LinearSRGBColorSpace,
  PMREMGenerator,
  RGBAFormat,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from "three";

/** One table for the 256 stored values: the sRGB curve on top of light / (light + range). */
function lightTable(range: number): Uint16Array {
  return Uint16Array.from({ length: 256 }, (_, byte) => {
    const value = byte / 255;
    const share = Math.min(
      value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
      254.5 / 255,
    );
    return DataUtils.toHalfFloat((range * share) / (1 - share));
  });
}

export function reflections(
  renderer: WebGLRenderer,
  image: ImageBitmap,
  range: number,
): WebGLRenderTarget {
  const { width, height } = image;
  const pen = new OffscreenCanvas(width, height).getContext("2d");
  if (!pen) throw new Error("Cannot read the surroundings picture");
  pen.drawImage(image, 0, 0);
  const stored = pen.getImageData(0, 0, width, height).data;
  const table = lightTable(range);
  const one = DataUtils.toHalfFloat(1);
  const light = new Uint16Array(width * height * 4);
  // Data textures start at the bottom row, pictures at the top.
  for (let row = 0; row < height; row++)
    for (let column = 0; column < width; column++) {
      const from = (row * width + column) * 4;
      const to = ((height - 1 - row) * width + column) * 4;
      for (let channel = 0; channel < 3; channel++)
        light[to + channel] = table[stored[from + channel] ?? 0] ?? 0;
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
