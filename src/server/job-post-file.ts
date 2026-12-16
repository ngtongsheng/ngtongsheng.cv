import "server-only";
import { Worker } from "node:worker_threads";
import { z } from "zod";
import { cleanVisitorText } from "./clean-input";
import type {
  JobPostParseInput,
  JobPostParseReply,
} from "./job-post-parse-worker";

export const MAX_JOB_POST_BYTES = 2 * 1024 * 1024;
export const MAX_JOB_POST_PAGES = 5;
export const MAX_JOB_POST_CHARACTERS = 12_000;
export const PARSE_TIMEOUT_MS = 10_000;

export type JobPostFileFailure =
  | "too-large"
  | "not-pdf"
  | "too-many-pages"
  | "unreadable"
  | "no-text";

export type JobPostText =
  | { kind: "text"; text: string }
  | { kind: "refused"; reason: JobPostFileFailure };

const PDF_HEADER = new TextEncoder().encode("%PDF-");

/** Cheap checks before any parsing: size and the `%PDF-` header, whatever the file name or content type says. */
export function checkJobPostBytes(
  bytes: Uint8Array,
): JobPostFileFailure | null {
  if (bytes.byteLength > MAX_JOB_POST_BYTES) return "too-large";
  const startsWithHeader = PDF_HEADER.every((byte, i) => bytes[i] === byte);
  return startsWithHeader ? null : "not-pdf";
}

// The parser thread's own heap limit. Decoded stream bytes live outside the heap, so the time limit, which
// terminates the thread, is what bounds a decompression bomb.
const PARSER_HEAP_MB = 256;

const parseReply = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("text"), raw: z.string() }),
  z.object({ kind: z.literal("too-many-pages") }),
  z.object({ kind: z.literal("failed") }),
]);

/** Parses in a worker thread that is terminated at the time limit, however busy PDF.js is. */
function parseInWorker(
  bytes: Uint8Array,
  timeoutMs: number,
): Promise<JobPostParseReply> {
  const input: JobPostParseInput = {
    bytes,
    maxPages: MAX_JOB_POST_PAGES,
    // Room for hidden characters that cleaning removes before the real cap.
    maxCharacters: MAX_JOB_POST_CHARACTERS * 4,
  };
  const worker = new Worker(
    new URL("./job-post-parse-worker.ts", import.meta.url),
    {
      workerData: input,
      resourceLimits: { maxOldGenerationSizeMb: PARSER_HEAP_MB },
    },
  );
  const { promise, resolve, reject } =
    Promise.withResolvers<JobPostParseReply>();
  const timeout = setTimeout(
    () => reject(new Error("PDF parse timed out")),
    timeoutMs,
  );
  worker.once("message", (message: unknown) => {
    const reply = parseReply.safeParse(message);
    if (reply.success) resolve(reply.data);
    else reject(new Error("Unexpected parser reply"));
  });
  worker.once("error", reject);
  worker.once("exit", () => reject(new Error("PDF parser exited")));
  return promise.finally(() => {
    clearTimeout(timeout);
    void worker.terminate();
  });
}

function capText(text: string): string {
  const characters = Array.from(text);
  return characters.length > MAX_JOB_POST_CHARACTERS
    ? characters.slice(0, MAX_JOB_POST_CHARACTERS).join("")
    : text;
}

/**
 * Extracts the text of an uploaded job post in memory, within the size, page and time limits. The file itself is
 * never kept: only the cleaned text, capped at MAX_JOB_POST_CHARACTERS, goes on as a visitor message.
 */
export async function extractJobPostText(
  bytes: Uint8Array,
  timeoutMs = PARSE_TIMEOUT_MS,
): Promise<JobPostText> {
  const failure = checkJobPostBytes(bytes);
  if (failure !== null) return { kind: "refused", reason: failure };

  try {
    const parsed = await parseInWorker(bytes, timeoutMs);
    if (parsed.kind === "too-many-pages") {
      return { kind: "refused", reason: "too-many-pages" };
    }
    if (parsed.kind === "failed")
      return { kind: "refused", reason: "unreadable" };
    const text = capText(cleanVisitorText(parsed.raw).trim());
    return text === ""
      ? { kind: "refused", reason: "no-text" }
      : { kind: "text", text };
  } catch (error) {
    // Name only: parser messages can quote document content.
    console.error(
      "job post parse failed",
      error instanceof Error ? error.name : "unknown",
    );
    return { kind: "refused", reason: "unreadable" };
  }
}
