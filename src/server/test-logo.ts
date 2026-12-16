// Test-only logo bytes: a real 1x1 PNG, and a RIFF/WEBP header that passes the signature check.
export const PNG_BYTES = Uint8Array.from(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
    "base64",
  ),
);

export const WEBP_BYTES = Uint8Array.from([
  ...Buffer.from("RIFF"),
  0x0c,
  0x00,
  0x00,
  0x00,
  ...Buffer.from("WEBPVP8 "),
]);
