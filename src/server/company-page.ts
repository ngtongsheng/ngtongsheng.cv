import "server-only";
import type { CompanyBrief } from "@/profile/instructions";
import { cleanVisitorText } from "./clean-input";
import type { CompanyLink } from "./company-link";
import type { Database } from "./database";
import type { CompanyLogo, LogoType } from "./logo-file";

export type CompanyPage = CompanyBrief & { id: string; hasLogo: boolean };

type CompanyRow = {
  id: string;
  company_name: string;
  role_title: string;
  job_description: string;
  company_context: string;
  has_logo: boolean;
};

// Owner-written, but cleaned like any other text that reaches the prompt.
function toCompanyPage(row: CompanyRow): CompanyPage {
  return {
    id: row.id,
    companyName: cleanVisitorText(row.company_name),
    roleTitle: cleanVisitorText(row.role_title),
    jobDescription: cleanVisitorText(row.job_description),
    companyNotes: cleanVisitorText(row.company_context),
    hasLogo: row.has_logo,
  };
}

const COLUMNS =
  "cp.id, cp.company_name, cp.role_title, cp.job_description, cp.company_context, cp.logo IS NOT NULL AS has_logo";

/** The active page behind a parsed link, or null. Unknown, wrong-code and switched-off links are not told apart. */
export async function findCompanyPage(
  db: Database,
  { companySlug, roleSlug, code }: CompanyLink,
): Promise<CompanyPage | null> {
  const [row] = await db.query<CompanyRow>(
    `SELECT ${COLUMNS} FROM company_page cp
     WHERE cp.company_slug = $1 AND cp.role_slug = $2 AND cp.code = $3 AND cp.active`,
    [companySlug, roleSlug, code],
  );
  return row === undefined ? null : toCompanyPage(row);
}

/** The logo of the active page behind a link. Null for unknown, wrong-code, switched-off and logo-less pages alike. */
export async function findCompanyLogo(
  db: Database,
  { companySlug, roleSlug, code }: CompanyLink,
): Promise<CompanyLogo | null> {
  const [row] = await db.query<{ logo: Uint8Array; logo_type: LogoType }>(
    `SELECT logo, logo_type FROM company_page
     WHERE company_slug = $1 AND role_slug = $2 AND code = $3 AND active AND logo IS NOT NULL`,
    [companySlug, roleSlug, code],
  );
  return row === undefined ? null : { type: row.logo_type, bytes: row.logo };
}

/** The company a conversation was started from. Only the server-stored row decides, never the request. */
export async function companyPageOfConversation(
  db: Database,
  conversationId: string,
): Promise<CompanyPage | null> {
  const [row] = await db.query<CompanyRow>(
    `SELECT ${COLUMNS} FROM conversation c
     JOIN company_page cp ON cp.id = c.company_page_id
     WHERE c.id = $1 AND cp.active`,
    [conversationId],
  );
  return row === undefined ? null : toCompanyPage(row);
}

/** True when the conversation belongs to exactly this company page (null means the public page). */
export async function conversationBelongsTo(
  db: Database,
  conversationId: string,
  companyPageId: string | null,
): Promise<boolean> {
  const rows = await db.query(
    "SELECT 1 FROM conversation WHERE id = $1 AND company_page_id IS NOT DISTINCT FROM $2::uuid",
    [conversationId, companyPageId],
  );
  return rows.length > 0;
}
