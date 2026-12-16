import { parentPort, workerData } from "node:worker_threads";
import { extractText, getDocumentProxy } from "unpdf";
import { z } from "zod";

// Runs in its own thread so the parent can terminate it: PDF.js decodes streams synchronously, so a timer in the
// request's thread never fires while a small compressed file inflates to hundreds of megabytes.
// No server-only or `@/` imports: the worker starts outside the app's module graph.

const jobPostParseInput = z.object({
  bytes: z.custom<Uint8Array>((value) => value instanceof Uint8Array),
  maxPages: z.number().int().positive(),
  maxCharacters: z.number().int().positive(),
});

export type JobPostParseInput = z.infer<typeof jobPostParseInput>;

// PDF.js 6 (bundled in unpdf 1.9) has no eval code path; its isEvalSupported option was removed. Errors-only
// logging keeps document content out of the server log.
const PARSE_OPTIONS = { verbosity: 0 } as const;

export type JobPostParseReply =
  | { kind: "text"; raw: string }
  | { kind: "too-many-pages" }
  | { kind: "failed" };

async function parse({ bytes, maxPages, maxCharacters }: JobPostParseInput) {
  const pdf = await getDocumentProxy(bytes, PARSE_OPTIONS);
  // Checked before any page is read, so a 500-page file costs one header parse.
  if (pdf.numPages > maxPages) return { kind: "too-many-pages" } as const;
  const { text } = await extractText(pdf, { mergePages: true });
  // Cut before crossing threads, so a huge extracted text is never copied whole.
  return { kind: "text", raw: text.slice(0, maxCharacters) } as const;
}

// Only the outcome crosses back: parser errors can quote document content.
parse(jobPostParseInput.parse(workerData)).then(
  (reply: JobPostParseReply) => parentPort?.postMessage(reply),
  () => parentPort?.postMessage({ kind: "failed" } satisfies JobPostParseReply),
);
