import "server-only";
import { isIP } from "node:net";
import { visitorKeyOfIp } from "@/server/visitor-key";

// Stands in for the IP during local development only, so every local request shares one set of limits.
const LOCAL_VISITOR = "local";

/**
 * HMAC of the client IP that Vercel sets in `x-real-ip`, so no raw IP is ever stored.
 * `x-forwarded-for` is never read: its first value is whatever the visitor sent.
 * Returns null when production has no usable IP; callers refuse the request.
 */
export function visitorKeyFor(
  request: Request,
  secret: string,
  production = process.env.NODE_ENV === "production",
): string | null {
  const header = request.headers.get("x-real-ip")?.trim() ?? "";
  const ip = isIP(header) ? header : production ? null : LOCAL_VISITOR;
  if (ip === null) return null;
  return visitorKeyOfIp(ip, secret);
}
