import { describe, expect, it } from "vitest";
import { visitorKeyFor } from "./visitor";

const secret = "v".repeat(32);

function request(headers: Record<string, string>): Request {
  return new Request("https://example.test/api/conversation", { headers });
}

describe("visitorKeyFor", () => {
  it("hashes x-real-ip and never returns the raw IP", () => {
    const key = visitorKeyFor(
      request({ "x-real-ip": "203.0.113.7" }),
      secret,
      true,
    );
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(key).not.toContain("203.0.113.7");
    expect(
      visitorKeyFor(request({ "x-real-ip": "203.0.113.8" }), secret, true),
    ).not.toBe(key);
  });

  it("ignores x-forwarded-for, which the visitor controls", () => {
    const real = visitorKeyFor(
      request({ "x-real-ip": "203.0.113.7" }),
      secret,
      true,
    );
    const spoofed = visitorKeyFor(
      request({
        "x-real-ip": "203.0.113.7",
        "x-forwarded-for": "198.51.100.1",
      }),
      secret,
      true,
    );
    expect(spoofed).toBe(real);
  });

  it("fails closed in production without a usable IP", () => {
    expect(visitorKeyFor(request({}), secret, true)).toBeNull();
    expect(
      visitorKeyFor(
        request({ "x-forwarded-for": "198.51.100.1" }),
        secret,
        true,
      ),
    ).toBeNull();
    expect(
      visitorKeyFor(request({ "x-real-ip": "not an ip" }), secret, true),
    ).toBeNull();
  });

  it("uses one shared key in local development", () => {
    expect(visitorKeyFor(request({}), secret, false)).toMatch(/^[0-9a-f]{64}$/);
  });
});
