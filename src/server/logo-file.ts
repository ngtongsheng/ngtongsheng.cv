// Shared by the server and the `company:add` script, so it stays free of server-only imports.
// Only raster types the browser can show inside an <img> are accepted; SVG can carry script and is refused.
export const LOGO_MAX_BYTES = 100 * 1024;

export type LogoType = "image/png" | "image/webp";

export type CompanyLogo = { type: LogoType; bytes: Uint8Array };

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47];
const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP = [0x57, 0x45, 0x42, 0x50];

function startsWith(
  bytes: Uint8Array,
  signature: number[],
  offset = 0,
): boolean {
  return signature.every((byte, index) => bytes[offset + index] === byte);
}

/** The logo with its type decided by the file's own bytes, never its name. Throws a message the owner can act on. */
export function checkLogo(bytes: Uint8Array): CompanyLogo {
  if (bytes.byteLength === 0) throw new Error("The logo file is empty.");
  if (bytes.byteLength > LOGO_MAX_BYTES) {
    throw new Error(
      `The logo is ${Math.ceil(bytes.byteLength / 1024)} KB; the limit is ${LOGO_MAX_BYTES / 1024} KB.`,
    );
  }
  if (startsWith(bytes, PNG_SIGNATURE)) return { type: "image/png", bytes };
  if (startsWith(bytes, RIFF) && startsWith(bytes, WEBP, 8)) {
    return { type: "image/webp", bytes };
  }
  throw new Error("The logo must be a PNG or WebP file.");
}
