import {
  CanvasTexture,
  Group,
  MeshBasicMaterial,
  type Object3D,
  PlaneGeometry,
  SRGBColorSpace,
} from "three";
import type { Paint } from "./materials";
import { place, soft } from "./shapes";

export const CAFE_SIGN_LIMIT = 24;

/** Trims the text and caps it at 24 characters, counting emoji and accents as one. Empty means no sign. */
export function signText(text: string | null): string | null {
  if (text === null) return null;
  const trimmed = Array.from(text.trim())
    .slice(0, CAFE_SIGN_LIMIT)
    .join("")
    .trim();
  return trimmed || null;
}

const WIDTH = 1024;
const HEIGHT = 192;

/** A painted board over the cafe door that shows plain text, hidden until a name is set. */
export function createCafeSign(cafe: Object3D, paint: Paint) {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;

  const sign = new Group();
  sign.position.set(0, 2.62, 1.64);
  sign.visible = false;
  cafe.add(sign);
  place(soft(2.9, 0.62, 0.08, 0.04), paint.colours.darkWood, sign);
  place(
    new PlaneGeometry(2.7, 2.7 * (HEIGHT / WIDTH)),
    new MeshBasicMaterial({ map: texture }),
    sign,
    0,
    0,
    0.05,
    false,
  );

  return {
    set(text: string | null) {
      const shown = signText(text);
      const pen = canvas.getContext("2d");
      if (shown === null || !pen) {
        sign.visible = false;
        return;
      }
      pen.fillStyle = "#fff4e2";
      pen.fillRect(0, 0, WIDTH, HEIGHT);
      pen.fillStyle = "#4b3158";
      pen.textAlign = "center";
      pen.textBaseline = "middle";
      let size = 120;
      do {
        pen.font = `600 ${size}px "Trebuchet MS", system-ui, sans-serif`;
        size -= 6;
      } while (pen.measureText(shown).width > WIDTH - 80 && size > 24);
      pen.fillText(shown, WIDTH / 2, HEIGHT / 2 + 4);
      texture.needsUpdate = true;
      sign.visible = true;
    },
  };
}
