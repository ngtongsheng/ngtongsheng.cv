import { getEnv } from "@/config/env";
import { siteConfig } from "@/config/site";
import {
  answerResponse,
  FAILURE_TEXT,
  NO_IP_TEXT,
  VERIFY_TEXT,
} from "@/server/answer-response";
import { answerMessage, isCompanyConversation } from "@/server/conversation";
import { getDatabase } from "@/server/database";
import { getAnswerModel } from "@/server/deepseek";
import {
  checkJobPostBytes,
  extractJobPostText,
  type JobPostFileFailure,
  MAX_JOB_POST_BYTES,
} from "@/server/job-post-file";
import { takeVisitorPdf } from "@/server/limits";
import { readPostBody, reply } from "@/server/request-guard";
import { readSessionCookie, verifySession } from "@/server/session";
import { visitorKeyFor } from "@/server/visitor";

const NOT_PDF_TEXT = "That file is not a PDF. Please choose a PDF job post.";

const fileRefusals: Record<
  JobPostFileFailure,
  { status: number; text: string }
> = {
  "too-large": {
    status: 413,
    text: "That PDF is over 2 MB. Please choose a smaller file or paste the job post instead.",
  },
  "not-pdf": { status: 415, text: NOT_PDF_TEXT },
  "too-many-pages": {
    status: 422,
    text: "That PDF is over 5 pages. Please paste the job post instead.",
  },
  unreadable: {
    status: 422,
    text: "I could not read that PDF. Please paste the job post instead.",
  },
  "no-text": {
    status: 422,
    text: "I could not find any text in that PDF. If it is a scanned image, please paste the job post instead.",
  },
};

function refuseFile(reason: JobPostFileFailure): Response {
  const { status, text } = fileRefusals[reason];
  return reply(status, text);
}

// Tells the model what the data block holds; the text itself stays inside the visitor block like a paste.
const JOB_POST_INTRO = "Here is a job post from a PDF I uploaded:\n\n";

/**
 * A PDF job post from the public site: same origin, size, header, session and limit checks as a message, then the
 * extracted text goes through the conversation flow like a pasted job post. The file is never stored or echoed.
 */
export async function POST(request: Request): Promise<Response> {
  const body = await readPostBody(request, {
    contentType: "application/pdf",
    maxBytes: MAX_JOB_POST_BYTES,
    wrongTypeText: NOT_PDF_TEXT,
    tooLargeText: fileRefusals["too-large"].text,
  });
  if ("refusal" in body) return body.refusal;
  const bytes = body.bytes;
  const failure = checkJobPostBytes(bytes);
  if (failure !== null) return refuseFile(failure);

  try {
    const env = getEnv();
    const conversationId = verifySession(
      readSessionCookie(request),
      env.SESSION_SECRET,
    );
    if (conversationId === null) {
      return reply(401, VERIFY_TEXT, { verify: true });
    }
    const visitorKey = visitorKeyFor(request, env.VISITOR_KEY_SECRET);
    if (visitorKey === null) return reply(403, NO_IP_TEXT);

    const db = getDatabase();
    // Decided from the signed session, whatever the page showed: company links already have the job post.
    const company = await isCompanyConversation(db, conversationId);
    if (company === null) return reply(401, VERIFY_TEXT, { verify: true });
    if (company) return reply(403, "Uploads are not available on this page.");

    if (!(await takeVisitorPdf(db, visitorKey))) {
      return reply(
        429,
        `That is all the PDFs I can read from you today. Please paste the job post instead, or write to ${siteConfig.contactEmail}.`,
      );
    }
    const extracted = await extractJobPostText(bytes);
    if (extracted.kind === "refused") return refuseFile(extracted.reason);

    return answerResponse(
      await answerMessage({
        db,
        model: getAnswerModel(),
        conversationId,
        visitorKey,
        message: `${JOB_POST_INTRO}${extracted.text}`,
      }),
    );
  } catch (error) {
    // Name only: provider and database messages can echo prompt text or query values.
    console.error(
      "job post failed",
      error instanceof Error ? error.name : "unknown",
    );
    return reply(500, FAILURE_TEXT);
  }
}
