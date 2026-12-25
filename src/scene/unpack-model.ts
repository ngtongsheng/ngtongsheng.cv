/** Reads the model files of public/scene/. art/README.md, "Packed models", is the contract; art/kit/gltf.py writes them. */
import type { Group } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { yieldToMain } from "./yield-to-main";

/** "PGLB", read as a little-endian number. */
const MARK = 0x424c4750;
const VERSION = 1;
const HEAD_BYTES = 20;
const SECTION_BYTES = 12;
const GLB_HEAD_BYTES = 28;
const AS_IS = 0;
const DIFFERENCE = 1;
const FRESH = 2;
const TOP = 65535;

const aligned = (offset: number) => (offset + 3) & ~3;

function numbersAt(
  buffer: ArrayBuffer,
  offset: number,
  count: number,
  width: number,
) {
  if (width === 1) return new Uint8Array(buffer, offset, count);
  if (width === 2) return new Uint16Array(buffer, offset, count);
  if (width === 4) return new Uint32Array(buffer, offset, count);
  throw new Error(`A packed model has numbers of ${width} bytes`);
}

/** Turns a packed model back into the GLB it was made from, byte for byte. Throws on anything else. */
export function unpackModel(packed: ArrayBuffer): ArrayBuffer {
  const head = new DataView(packed);
  if (
    packed.byteLength < HEAD_BYTES ||
    head.getUint32(0, true) !== MARK ||
    head.getUint32(4, true) !== VERSION
  )
    throw new Error(`Not a packed model of version ${VERSION}`);
  const textBytes = head.getUint32(8, true);
  const blobBytes = head.getUint32(12, true);
  const sections = head.getUint32(16, true);
  const bytes = new Uint8Array(packed);
  const text = HEAD_BYTES + sections * SECTION_BYTES;

  const glb = new ArrayBuffer(GLB_HEAD_BYTES + textBytes + blobBytes);
  const out = new DataView(glb);
  out.setUint32(0, 0x46546c67, true);
  out.setUint32(4, 2, true);
  out.setUint32(8, glb.byteLength, true);
  out.setUint32(12, textBytes, true);
  out.setUint32(16, 0x4e4f534a, true);
  new Uint8Array(glb).set(bytes.subarray(text, text + textBytes), 20);
  out.setUint32(20 + textBytes, blobBytes, true);
  out.setUint32(24 + textBytes, 0x004e4942, true);

  let from = text + textBytes;
  let to = GLB_HEAD_BYTES + textBytes;
  for (let section = 0; section < sections; section++) {
    const at = HEAD_BYTES + section * SECTION_BYTES;
    const rows = head.getUint32(at, true);
    const step = head.getUint16(at + 4, true);
    const method = head.getUint8(at + 6);
    const width = head.getUint8(at + 7);
    const columns = head.getUint8(at + 8);
    if (method !== AS_IS && method !== DIFFERENCE && method !== FRESH)
      throw new Error(`A packed model uses the unknown method ${method}`);
    to = aligned(to);
    const numbers = numbersAt(glb, to, rows * columns, width);
    const wrap = width === 4 ? -1 : (1 << (8 * width)) - 1;
    for (let column = 0; column < columns; column++) {
      // The number before this one, or the lowest one not used yet.
      let known = 0;
      for (let row = 0; row < rows; row++) {
        let number = 0;
        for (let byte = 0; byte < width; byte++)
          number |=
            (bytes[from + (byte * columns + column) * rows + row] ?? 0) <<
            (8 * byte);
        if (method === DIFFERENCE) {
          known = (known + ((number >>> 1) ^ -(number & 1))) & wrap;
          number = known;
        } else if (method === FRESH) {
          number = known - number;
          if (number === known) known++;
        }
        numbers[row * columns + column] =
          step > 1 ? Math.min(number * step, TOP) : number;
      }
    }
    from += rows * columns * width;
    to += rows * columns * width;
  }
  if (from !== packed.byteLength || aligned(to) !== glb.byteLength)
    throw new Error("The packed model is damaged");
  return glb;
}

/** A server that sends the file with Content-Encoding has already gunzipped it. */
async function gunzipped(response: Response): Promise<ArrayBuffer> {
  const raw = await response.arrayBuffer();
  const [first, second] = new Uint8Array(raw, 0, 2);
  if (first !== 0x1f || second !== 0x8b) return raw;
  const unzipped = new Blob([raw])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  return new Response(unzipped).arrayBuffer();
}

/** The model in a downloaded file. Unpacking and parsing are tasks of their own, so that neither holds up a frame. */
export async function modelIn(
  response: Response,
  signal?: AbortSignal,
): Promise<Group> {
  const packed = await gunzipped(response);
  await yieldToMain(signal);
  const glb = unpackModel(packed);
  await yieldToMain(signal);
  return (await new GLTFLoader().parseAsync(glb, "")).scene;
}
