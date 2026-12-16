import { getEnv } from "@/config/env";
import {
  answerResponse,
  FAILURE_TEXT,
  NO_IP_TEXT,
  VERIFY_TEXT,
} from "@/server/answer-response";
import { answerMessage, messageRequestSchema } from "@/server/conversation";
import { getDatabase } from "@/server/database";
import { getAnswerModel } from "@/server/deepseek";
import { readJsonPost, reply } from "@/server/request-guard";
import { readSessionCookie, verifySession } from "@/server/session";
import { visitorKeyFor } from "@/server/visitor";

const MAX_BODY_BYTES = 16 * 1024;

export async function POST(request: Request): Promise<Response> {
  const body = await readJsonPost(request, MAX_BODY_BYTES);
  if ("refusal" in body) return body.refusal;
  const parsed = messageRequestSchema.safeParse(body.json);
  if (!parsed.success) return reply(400, "Invalid message");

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

    return answerResponse(
      await answerMessage({
        db: getDatabase(),
        model: getAnswerModel(),
        conversationId,
        visitorKey,
        message: parsed.data.message,
      }),
    );
  } catch (error) {
    // Name only: provider and database messages can echo prompt text or query values.
    console.error(
      "conversation failed",
      error instanceof Error ? error.name : "unknown",
    );
    return reply(500, FAILURE_TEXT);
  }
}
