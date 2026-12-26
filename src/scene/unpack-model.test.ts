import { describe, expect, it } from "vitest";
import { modelIn, unpackModel } from "./unpack-model";

const AS_IS = 0;
const DIFFERENCE = 1;
const FRESH = 2;

interface Section {
  rows: number;
  columns: number;
  width: number;
  method: number;
  step?: number;
  bytes: number[];
}

/** A packed file with an empty glTF text, laid out as art/README.md says. */
function packedFile(sections: Section[], blobBytes: number, version = 1) {
  const text = new TextEncoder().encode("{}  ");
  const head = new DataView(new ArrayBuffer(20 + sections.length * 12));
  new Uint8Array(head.buffer).set(new TextEncoder().encode("PGLB"));
  head.setUint32(4, version, true);
  head.setUint32(8, text.length, true);
  head.setUint32(12, blobBytes, true);
  head.setUint32(16, sections.length, true);
  sections.forEach(({ rows, step = 1, method, width, columns }, i) => {
    const at = 20 + i * 12;
    head.setUint32(at, rows, true);
    head.setUint16(at + 4, step, true);
    head.setUint8(at + 6, method);
    head.setUint8(at + 7, width);
    head.setUint8(at + 8, columns);
  });
  const bodies = sections.flatMap(({ bytes }) => bytes);
  return new Uint8Array([...new Uint8Array(head.buffer), ...text, ...bodies])
    .buffer;
}

const blobOf = (glb: ArrayBuffer) => glb.slice(28 + 4);

describe("unpackModel", () => {
  it("writes a whole GLB around the numbers", () => {
    const glb = unpackModel(
      packedFile(
        [{ rows: 4, columns: 1, width: 1, method: AS_IS, bytes: [9, 8, 7, 6] }],
        4,
      ),
    );
    const view = new DataView(glb);
    const words = [0, 4, 8, 12, 16, 24, 28].map((at) =>
      view.getUint32(at, true),
    );
    expect(words).toEqual([0x46546c67, 2, 36, 4, 0x4e4f534a, 4, 0x004e4942]);
    expect([...new Uint8Array(blobOf(glb))]).toEqual([9, 8, 7, 6]);
  });

  it("puts split floats together again", () => {
    // 1.5 is 3f c0 00 00 and -2 is c0 00 00 00.
    const bytes = [0, 0, 0, 0, 0xc0, 0, 0x3f, 0xc0];
    const glb = unpackModel(
      packedFile([{ rows: 2, columns: 1, width: 4, method: AS_IS, bytes }], 8),
    );
    expect([...new Float32Array(blobOf(glb))]).toEqual([1.5, -2]);
  });

  it("adds up differences per column, over the edge of 16 bits and in steps", () => {
    // Columns 0, 3, 1 and 0, -1 (wraps to 65535), 1, all low bytes before all high ones.
    const plain = [0, 6, 3, 0, 1, 4, 0, 0, 0, 0, 0, 0];
    // 20000, then 1 more: three times that is 60003. The last one is capped.
    const stepped = [0x40, 2, 0x80, 0x9c, 0, 0x1a];
    const glb = unpackModel(
      packedFile(
        [
          { rows: 3, columns: 2, width: 2, method: DIFFERENCE, bytes: plain },
          {
            rows: 3,
            columns: 1,
            width: 2,
            method: DIFFERENCE,
            step: 3,
            bytes: stepped,
          },
        ],
        20,
      ),
    );
    const numbers = [...new Uint16Array(blobOf(glb))];
    expect(numbers.slice(0, 6)).toEqual([0, 0, 3, 65535, 1, 1]);
    expect(numbers.slice(6, 9)).toEqual([60000, 60003, 65535]);
  });

  it("counts triangle corners from the lowest point not used yet", () => {
    // Two triangles that share an edge: 0 1 2, 2 1 3.
    const bytes = [0, 0, 0, 1, 2, 0, 0, 0, 0, 0, 0, 0];
    const glb = unpackModel(
      packedFile([{ rows: 6, columns: 1, width: 2, method: FRESH, bytes }], 12),
    );
    expect([...new Uint16Array(blobOf(glb))]).toEqual([0, 1, 2, 2, 1, 3]);
  });

  it("refuses an ordinary GLB, another version and a file that was cut off", () => {
    const section = { rows: 4, columns: 1, width: 1, method: AS_IS };
    const whole = [{ ...section, bytes: [1, 2, 3, 4] }];
    const glb = unpackModel(packedFile(whole, 4));
    expect(() => unpackModel(glb)).toThrow("Not a packed model");
    expect(() => unpackModel(packedFile(whole, 4, 2))).toThrow("version 1");
    const cut = [{ ...section, bytes: [1, 2, 3] }];
    expect(() => unpackModel(packedFile(cut, 4))).toThrow("damaged");
  });
});

describe("modelIn", () => {
  it("fails on a file that is not packed", async () => {
    await expect(modelIn(new Response("glTF, but plain"))).rejects.toThrow(
      "Not a packed model",
    );
  });
});
