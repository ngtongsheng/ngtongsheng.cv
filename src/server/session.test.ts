import { describe, expect, it } from "vitest";
import {
  readSessionCookie,
  SESSION_SECONDS,
  sessionCookieHeader,
  signSession,
  verifySession,
} from "./session";

const secret = "s".repeat(32);
const id = "6f1c2b8e-3d4a-4f5b-9c6d-7e8f9a0b1c2d";
const now = Date.UTC(2026, 10, 9, 12);

describe("signed session", () => {
  it("round-trips the conversation id", () => {
    expect(verifySession(signSession(id, secret, now), secret, now)).toBe(id);
  });

  it("refuses a tampered id, time or signature", () => {
    const value = signSession(id, secret, now);
    const [, issuedAt, mac] = value.split(".");
    const otherId = "6f1c2b8e-3d4a-4f5b-9c6d-7e8f9a0b1c2e";
    expect(
      verifySession(`${otherId}.${issuedAt}.${mac}`, secret, now),
    ).toBeNull();
    expect(
      verifySession(`${id}.${Number(issuedAt) + 1}.${mac}`, secret, now),
    ).toBeNull();
    const flipped = `${mac?.[0] === "A" ? "B" : "A"}${mac?.slice(1)}`;
    expect(
      verifySession(`${id}.${issuedAt}.${flipped}`, secret, now),
    ).toBeNull();
    expect(verifySession(value, "x".repeat(32), now)).toBeNull();
    expect(verifySession(id, secret, now)).toBeNull();
    expect(verifySession(undefined, secret, now)).toBeNull();
  });

  it("expires after 24 hours", () => {
    const value = signSession(id, secret, now);
    expect(verifySession(value, secret, now + SESSION_SECONDS * 1000)).toBe(id);
    expect(
      verifySession(value, secret, now + (SESSION_SECONDS + 1) * 1000),
    ).toBeNull();
  });

  it("sets an HttpOnly, Secure, SameSite=Strict cookie and reads it back", () => {
    const value = signSession(id, secret, now);
    const header = sessionCookieHeader(value);
    expect(header).toContain("HttpOnly");
    expect(header).toContain("Secure");
    expect(header).toContain("SameSite=Strict");
    expect(header).toContain(`Max-Age=${SESSION_SECONDS}`);
    const request = new Request("https://example.test/api/conversation", {
      headers: { cookie: `other=1; session=${value}` },
    });
    expect(readSessionCookie(request)).toBe(value);
  });
});
