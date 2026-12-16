import PublicPage from "@/app/page";
import { Conversation } from "@/conversation/conversation";
import { IdentityMarks } from "@/identity/identity-marks";
import { parseCompanyLink } from "@/server/company-link";
import { type CompanyPage, findCompanyPage } from "@/server/company-page";
import { getDatabase } from "@/server/database";

// Looked up on every request: a link can be switched off at any time.
export const dynamic = "force-dynamic";

async function pageForLink(
  company: string,
  role: string,
): Promise<CompanyPage | null> {
  const link = parseCompanyLink(company, role);
  if (link === null) return null;
  try {
    return await findCompanyPage(getDatabase(), link);
  } catch (error) {
    // Name only: database messages can echo query values. The visitor still gets the public page.
    console.error(
      "company page lookup failed",
      error instanceof Error ? error.name : "unknown",
    );
    return null;
  }
}

/**
 * `/{company}/{role}-{code}`. A valid active link tailors the page; anything else renders the public page with the
 * same status, so a visitor cannot tell a real link from a guess. Only the names reach the browser.
 */
export default async function CompanyLinkPage({
  params,
}: {
  params: Promise<{ company: string; role: string }>;
}) {
  const { company, role } = await params;
  const page = await pageForLink(company, role);
  if (page === null) return <PublicPage />;

  return (
    <main>
      <Conversation
        company={{
          company: page.companyName,
          role: page.roleTitle,
          link: { company, role },
        }}
      />
      <IdentityMarks cvLink={{ company, role }} />
    </main>
  );
}
