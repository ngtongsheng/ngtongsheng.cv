import { renderToBuffer } from "@react-pdf/renderer";
import { z } from "zod";
import { getEnv } from "@/config/env";
import { CvDocument } from "@/cv/cv-document";
import { type CvPlan, defaultPlan } from "@/cv/cv-plan";
import { tailorCv } from "@/cv/cv-tailor";
import { parseCompanyLink } from "@/server/company-link";
import {
  type CompanyPage,
  conversationBelongsTo,
  findCompanyPage,
} from "@/server/company-page";
import {
  type CvDefaultReason,
  type CvDownload,
  recordCvDownload,
} from "@/server/cv-download";
import { getDatabase } from "@/server/database";
import { getAnswerModel } from "@/server/deepseek";
import { readJsonPost, reply } from "@/server/request-guard";
import { readSessionCookie, verifySession } from "@/server/session";
import { visitorKeyFor } from "@/server/visitor";

export const runtime = "nodejs";

const MAX_BODY_BYTES = 1024;
// One filename for every CV, so a tailored CV looks the same as the default to the reader.
const FILENAME = "Tong-Sheng-Ng-CV.pdf";

// The route segments of the company link the visitor is on, checked against the database. The public page omits it.
const cvRequestSchema = z.strictObject({
  link: z
    .strictObject({ company: z.string().max(64), role: z.string().max(64) })
    .optional(),
});

function logFailure(what: string, error: unknown): void {
  // Name only: database and renderer messages can echo query values or CV text.
  console.error(what, error instanceof Error ? error.name : "unknown");
}

async function pdfResponse(plan: CvPlan): Promise<Response> {
  try {
    const pdf = await renderToBuffer(CvDocument(plan));
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${FILENAME}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    logFailure("cv render failed", error);
    return new Response("The CV could not be made. Please try again.", {
      status: 500,
    });
  }
}

// Default CV only: no model call, no session. The button falls back to it when the tailored request fails.
export function GET(): Promise<Response> {
  return pdfResponse(defaultPlan());
}

async function companyOnLink(
  link: { company: string; role: string } | undefined,
): Promise<CompanyPage | null> {
  const parsed = link ? parseCompanyLink(link.company, link.role) : null;
  if (parsed === null) return null;
  return findCompanyPage(getDatabase(), parsed);
}

// No conversation id: these outcomes never confirmed that one belongs to this page.
function unlinkedDefault(
  reason: CvDefaultReason,
  companyPageId: string | null,
): CvDownload {
  return {
    kind: "default",
    reason,
    plan: defaultPlan(),
    companyPageId,
    conversationId: null,
  };
}

/**
 * Tailored only with a valid session whose conversation belongs to the page the visitor is on. The job description
 * and messages come from the server-stored rows, never from the request.
 */
async function planFor(
  request: Request,
  company: CompanyPage | null,
): Promise<CvDownload> {
  const env = getEnv();
  const companyPageId = company?.id ?? null;
  const conversationId = verifySession(
    readSessionCookie(request),
    env.SESSION_SECRET,
  );
  const visitorKey = visitorKeyFor(request, env.VISITOR_KEY_SECRET);
  if (conversationId === null || visitorKey === null) {
    return unlinkedDefault("no-session", companyPageId);
  }
  const db = getDatabase();
  if (!(await conversationBelongsTo(db, conversationId, companyPageId))) {
    return unlinkedDefault("other-page", companyPageId);
  }
  const outcome = await tailorCv({
    db,
    model: getAnswerModel(),
    conversationId,
    visitorKey,
    jobDescription: company?.jobDescription ?? null,
    companyName: company?.companyName ?? null,
  });
  const ids = { companyPageId, conversationId };
  return outcome.kind === "tailored"
    ? { ...ids, ...outcome }
    : { ...ids, ...outcome, plan: defaultPlan() };
}

/**
 * Always a PDF for a well-formed request: any failure before rendering gives the default CV, and a failure to record
 * the download does not block it.
 */
export async function POST(request: Request): Promise<Response> {
  const body = await readJsonPost(request, MAX_BODY_BYTES);
  if ("refusal" in body) return body.refusal;
  const parsed = cvRequestSchema.safeParse(body.json);
  if (!parsed.success) return reply(400, "Invalid request");

  let company: CompanyPage | null = null;
  let download: CvDownload;
  try {
    company = await companyOnLink(parsed.data.link);
    download = await planFor(request, company);
  } catch (error) {
    logFailure("cv lookup failed", error);
    download = unlinkedDefault("lookup-failed", company?.id ?? null);
  }
  try {
    await recordCvDownload(getDatabase(), download);
  } catch (error) {
    logFailure("cv record failed", error);
  }
  return pdfResponse(download.plan);
}
