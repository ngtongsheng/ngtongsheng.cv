import "server-only";
import type { CvPlan } from "@/cv/cv-plan";
import type { CvFallback } from "@/cv/cv-tailor";
import type { Database } from "@/server/database";

export type CvDefaultReason =
  | CvFallback
  | "no-session"
  | "other-page"
  | "lookup-failed";

export type CvDownload = {
  companyPageId: string | null;
  /** Null unless the conversation is known to belong to the page the CV was downloaded from. */
  conversationId: string | null;
  plan: CvPlan;
} & ({ kind: "tailored" } | { kind: "default"; reason: CvDefaultReason });

export async function recordCvDownload(
  db: Database,
  download: CvDownload,
): Promise<void> {
  await db.query(
    `INSERT INTO cv_download (company_page_id, conversation_id, kind, reason, summary, line_ids)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      download.companyPageId,
      download.conversationId,
      download.kind,
      download.kind === "default" ? download.reason : null,
      download.plan.summary,
      download.plan.lineIds,
    ],
  );
}
