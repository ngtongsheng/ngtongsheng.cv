/** The company name on the cafe's sign board, as live text. */
import { CanvasTexture, Color, Mesh, MeshBasicMaterial, type Object3D, PlaneGeometry, SRGBColorSpace } from "three";
import { z } from "zod";
import { multiplied } from "./baked-materials";

export const DEFAULT_SIGN = "The Corner Cafe";
export const CAFE_SIGN_LIMIT = 24;

const INK = 0x4b3158;
/** The painted board under the words (art/buildings/cafe.py). */
const BOARD = 0xfff4e2;
const PIXELS_PER_METRE = 512;

/** Trims the text and caps it at 24 characters, counting emoji and accents as one. Empty means no sign. */
export function signText(text: string | null): string | null {
  if (text === null) return null;
  const trimmed = Array.from(text.trim()).slice(0, CAFE_SIGN_LIMIT).join("").trim();
  return trimmed || null;
}

/** The site's fonts, which next/font names in a CSS variable. */
function siteFamilies(): string {
  return getComputedStyle(document.documentElement).getPropertyValue("--font-ui").trim() || "system-ui, sans-serif";
}

const signFont = (size: number, families: string) => `700 ${size}px ${families}`;

/**
 * Asks for each font by itself and goes on without those that the device lacks: asked for as a list, one missing font
 * fails them all. next/font adds a fallback made of the device's own Arial, and Android has none.
 */
export async function loadFonts(fonts: { load(font: string): Promise<unknown> }, families: string): Promise<void> {
  await Promise.allSettled(families.split(",").map((family) => fonts.load(signFont(100, family.trim()))));
}

export async function createCafeSign(node: Object3D) {
  const room = z.object({ width: z.number().positive(), height: z.number().positive() }).parse(node.userData);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(room.width * PIXELS_PER_METRE);
  canvas.height = Math.round(room.height * PIXELS_PER_METRE);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;

  // The board's light is already baked, so the words only multiply it down to ink on paint.
  const ink = new Color(INK);
  const board = new Color(BOARD);
  const material = new MeshBasicMaterial({
    ...multiplied,
    color: new Color(ink.r / board.r, ink.g / board.g, ink.b / board.b),
    map: texture,
  });
  const words = new Mesh(new PlaneGeometry(room.width, room.height), material);
  // In the node's frame +Y faces the reader and -Z is up.
  words.rotation.x = -Math.PI / 2;
  words.position.y = 0.01;
  words.renderOrder = 1;
  node.add(words);

  const families = siteFamilies();
  await loadFonts(document.fonts, families);

  const set = (text: string | null) => {
    const shown = signText(text) ?? DEFAULT_SIGN;
    const pen = canvas.getContext("2d");
    if (!pen) return;
    pen.clearRect(0, 0, canvas.width, canvas.height);
    pen.fillStyle = "#fff";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    let size = Math.round(canvas.height * 0.72);
    pen.font = signFont(size, families);
    const wide = pen.measureText(shown).width;
    const limit = canvas.width * 0.94;
    if (wide > limit) {
      size = Math.floor((size * limit) / wide);
      pen.font = signFont(size, families);
    }
    pen.fillText(shown, canvas.width / 2, canvas.height / 2);
    texture.needsUpdate = true;
  };
  set(null);
  return { set };
}
