import { deflateSync } from "node:zlib";

// Builds a small valid PDF of 6 pt Helvetica text, one entry per page, "\n" starting a new line. PDF.js drops text
// past the page edge, so long text needs short lines. Test-only: never import from app code.
// ASCII text only, so string length equals byte length in the cross-reference offsets.
export function buildPdf(
  pageTexts: readonly string[],
): Uint8Array<ArrayBuffer> {
  const bodies: string[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pageTexts.map((_, i) => `${4 + i * 2} 0 R`).join(" ")}] /Count ${pageTexts.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  for (const [i, text] of pageTexts.entries()) {
    const lines = text
      .split("\n")
      .map((line) => `(${line.replace(/[\\()]/g, (c) => `\\${c}`)}) Tj T*`);
    const content = `BT /F1 6 Tf 7 TL 36 770 Td ${lines.join(" ")} ET`;
    bodies.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`,
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    );
  }
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (const [i, body] of bodies.entries()) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  }
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${bodies.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${bodies.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}

/**
 * A one-page PDF whose content stream is `inflatedMegabytes` of text operators compressed with FlateDecode, so a
 * file of a few hundred kilobytes keeps PDF.js decoding for seconds.
 */
export function buildDeflateBombPdf(
  inflatedMegabytes: number,
): Uint8Array<ArrayBuffer> {
  const line = `(${"A".repeat(90)}) Tj T* `;
  const repeats = Math.ceil((inflatedMegabytes * 1024 * 1024) / line.length);
  const stream = deflateSync(
    `BT /F1 6 Tf 7 TL 36 770 Td ${line.repeat(repeats)} ET`,
    {
      level: 9,
    },
  );
  const bodies: (string | Uint8Array)[][] = [
    ["<< /Type /Catalog /Pages 2 0 R >>"],
    ["<< /Type /Pages /Kids [4 0 R] /Count 1 >>"],
    ["<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"],
    [
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents 5 0 R >>",
    ],
    [
      `<< /Length ${stream.length} /Filter /FlateDecode >>\nstream\n`,
      stream,
      "\nendstream",
    ],
  ];
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [encoder.encode("%PDF-1.4\n")];
  let length = parts[0]?.length ?? 0;
  const offsets: number[] = [];
  for (const [i, pieces] of bodies.entries()) {
    offsets.push(length);
    for (const piece of [`${i + 1} 0 obj\n`, ...pieces, "\nendobj\n"]) {
      const bytes = typeof piece === "string" ? encoder.encode(piece) : piece;
      parts.push(bytes);
      length += bytes.length;
    }
  }
  const xref = `xref\n0 ${bodies.length + 1}\n0000000000 65535 f \n${offsets
    .map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`)
    .join(
      "",
    )}trailer\n<< /Size ${bodies.length + 1} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF\n`;
  parts.push(encoder.encode(xref));
  return new Uint8Array(Buffer.concat(parts));
}
