import { getEnv } from "@/config/env";
import { botCheckRequestSchema, passesBotCheck } from "@/server/bot-check";
import { parseCompanyLink } from "@/server/company-link";
import {
  type CompanyPage,
  conversationBelongsTo,
  findCompanyPage,
} from "@/server/company-page";
import { createConversation } from "@/server/conversation";
import { getDatabase } from "@/server/database";
import { recordBotCheck, takeSessionStart } from "@/server/limits";
import { readJsonPost, reply } from "@/server/request-guard";
import {
  readSessionCookie,
  sessionCookieHeader,
  signSession,
  verifySession,
} from "@/server/session";
import { visitorKeyFor } from "@/server/visitor";

const MAX_BODY_BYTES = 4 * 1024;

/**
 * Turns a passed Turnstile check into a signed session. A visitor with a valid session keeps their conversation
 * and gets the next batch of messages, unless the page asks for a new one; anyone else starts a new conversation.
 */
export async function POST(request: Request): Promise<Response> {
  const body = await readJsonPost(request, MAX_BODY_BYTES);
  if ("refusal" in body) return body.refusal;
  const parsed = botCheckRequestSchema.safeParse(body.json);
  if (!parsed.success) return reply(400, "Invalid check");

  try {
    const env = getEnv();
    const visitorKey = visitorKeyFor(request, env.VISITOR_KEY_SECRET);
    if (visitorKey === null) {
      return reply(
        403,
        "I could not check your connection. Please try again in a moment.",
      );
    }
    const db = getDatabase();
    // Counted before asking Cloudflare, so a flood of bad tokens is cut off too.
    if (!(await takeSessionStart(db, visitorKey))) {
      return reply(
        429,
        "Too many tries in a short time. Please come back in an hour.",
      );
    }
    const passed = await passesBotCheck({
      token: parsed.data.token,
      secret: env.TURNSTILE_SECRET_KEY,
      hostname: new URL(request.url).hostname,
    });
    if (!passed) {
      return reply(403, "That check did not work. Please try again.");
    }

    // A link that does not resolve gives the public conversation, so the reply never shows whether a link exists.
    const link = parsed.data.link
      ? parseCompanyLink(parsed.data.link.company, parsed.data.link.role)
      : null;
    const company: CompanyPage | null = link
      ? await findCompanyPage(db, link)
      : null;

    // A conversation keeps the company it started with; visiting another link starts a new one.
    const current = verifySession(
      readSessionCookie(request),
      env.SESSION_SECRET,
    );
    const conversationId =
      !parsed.data.newConversation &&
      current !== null &&
      (await conversationBelongsTo(db, current, company?.id ?? null)) &&
      (await recordBotCheck(db, current))
        ? current
        : await createConversation(db, visitorKey, company?.id ?? null);
    return new Response(null, {
      status: 204,
      headers: {
        "Set-Cookie": sessionCookieHeader(
          signSession(conversationId, env.SESSION_SECRET),
        ),
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error(
      "session failed",
      error instanceof Error ? error.name : "unknown",
    );
    return reply(500, "Something went wrong. Please try again in a moment.");
  }
}
