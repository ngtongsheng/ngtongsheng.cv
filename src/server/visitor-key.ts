import { createHmac } from "node:crypto";

// Shared by the server and the `chats:export` script, so it stays free of server-only imports.
/** The stored stand-in for a client IP: no raw IP is ever written. */
export function visitorKeyOfIp(ip: string, secret: string): string {
  return createHmac("sha256", secret).update(ip).digest("hex");
}
