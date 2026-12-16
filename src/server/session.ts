import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const COOKIE_NAME = "session";
export const SESSION_SECONDS = 24 * 60 * 60;
// Tolerates a little clock drift between serverless instances.
const CLOCK_SKEW_SECONDS = 60;

function signature(payload: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(payload).digest();
}

/** Cookie value: conversation id and issue time, signed with HMAC-SHA256 so the visitor cannot change either. */
export function signSession(
  conversationId: string,
  secret: string,
  nowMs = Date.now(),
): string {
  const payload = `${conversationId}.${Math.floor(nowMs / 1000)}`;
  return `${payload}.${signature(payload, secret).toString("base64url")}`;
}

const sessionValue = z
  .string()
  .regex(/^[0-9a-f-]{36}\.\d{1,12}\.[A-Za-z0-9_-]{43}$/)
  .transform((value) => {
    const [conversationId = "", issuedAt = "", mac = ""] = value.split(".");
    return { conversationId, issuedAt: Number(issuedAt), mac };
  })
  .pipe(
    z.object({
      conversationId: z.uuid(),
      issuedAt: z.number().int(),
      mac: z.string(),
    }),
  );

/** The conversation id from a valid, unexpired session, or null. */
export function verifySession(
  value: string | undefined,
  secret: string,
  nowMs = Date.now(),
): string | null {
  const parsed = sessionValue.safeParse(value);
  if (!parsed.success) return null;
  const { conversationId, issuedAt, mac } = parsed.data;

  const expected = signature(`${conversationId}.${issuedAt}`, secret);
  const given = Buffer.from(mac, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return null;
  }
  const ageSeconds = nowMs / 1000 - issuedAt;
  if (ageSeconds > SESSION_SECONDS || ageSeconds < -CLOCK_SKEW_SECONDS) {
    return null;
  }
  return conversationId;
}

export function readSessionCookie(request: Request): string | undefined {
  for (const part of request.headers.get("cookie")?.split(";") ?? []) {
    const [name, ...rest] = part.trim().split("=");
    if (name === COOKIE_NAME) return rest.join("=");
  }
  return undefined;
}

export function sessionCookieHeader(value: string): string {
  return `${COOKIE_NAME}=${value}; HttpOnly; Secure; SameSite=Strict; Path=/api; Max-Age=${SESSION_SECONDS}`;
}
