import { parseCompanyLink } from "@/server/company-link";
import { findCompanyLogo } from "@/server/company-page";
import { getDatabase } from "@/server/database";

export const runtime = "nodejs";

// One answer for every miss, so a visitor cannot tell a real link from a guess.
function notFound(): Response {
  return new Response("Not found", { status: 404 });
}

/** The logo for `/{company}/{role}-{code}`, served only to someone holding the full link. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ company: string; role: string }> },
): Promise<Response> {
  const { company, role } = await params;
  const link = parseCompanyLink(company, role);
  if (link === null) return notFound();
  try {
    const logo = await findCompanyLogo(getDatabase(), link);
    if (logo === null) return notFound();
    return new Response(new Uint8Array(logo.bytes), {
      headers: {
        "Content-Type": logo.type,
        "Cache-Control": "private, max-age=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error(
      "company logo lookup failed",
      error instanceof Error ? error.name : "unknown",
    );
    return notFound();
  }
}
