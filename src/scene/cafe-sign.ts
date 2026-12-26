/** The company name on the cafe's sign board, as live text. */
import {
  CanvasTexture,
  Color,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  PlaneGeometry,
  SRGBColorSpace,
} from "three";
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
  const trimmed = Array.from(text.trim())
    .slice(0, CAFE_SIGN_LIMIT)
    .join("")
    .trim();
  return trimmed || null;
}

/** The site's font, which next/font names in a CSS variable. */
function siteFont(size: number): string {
  const family = getComputedStyle(document.documentElement)
    .getPropertyValue("--font-ui")
    .trim();
  return `700 ${size}px ${family || "system-ui, sans-serif"}`;
}

export async function createCafeSign(node: Object3D) {
  const room = z
    .object({ width: z.number().positive(), height: z.number().positive() })
    .parse(node.userData);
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

  await document.fonts.load(siteFont(100));

  const set = (text: string | null) => {
    const shown = signText(text) ?? DEFAULT_SIGN;
    const pen = canvas.getContext("2d");
    if (!pen) return;
    pen.clearRect(0, 0, canvas.width, canvas.height);
    pen.fillStyle = "#fff";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    let size = Math.round(canvas.height * 0.72);
    pen.font = siteFont(size);
    const wide = pen.measureText(shown).width;
    const limit = canvas.width * 0.94;
    if (wide > limit) {
      size = Math.floor((size * limit) / wide);
      pen.font = siteFont(size);
    }
    pen.fillText(shown, canvas.width / 2, canvas.height / 2);
    texture.needsUpdate = true;
  };
  set(null);
  return { set };
}
