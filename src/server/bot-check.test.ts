import { describe, expect, it } from "vitest";
import { passesBotCheck } from "./bot-check";
import {
  FAILING_SECRET,
  fakeSiteverify,
  PASSING_SECRET,
} from "./fake-turnstile";

const hostname = "example.test";

describe("passesBotCheck", () => {
  it("passes with Cloudflare's always-pass secret and fails with always-fail", async () => {
    const fetch = fakeSiteverify(hostname);
    expect(
      await passesBotCheck({
        token: "a",
        secret: PASSING_SECRET,
        hostname,
        fetch,
      }),
    ).toBe(true);
    expect(
      await passesBotCheck({
        token: "b",
        secret: FAILING_SECRET,
        hostname,
        fetch,
      }),
    ).toBe(false);
  });

  it("refuses a replayed token", async () => {
    const fetch = fakeSiteverify(hostname);
    const check = { token: "once", secret: PASSING_SECRET, hostname, fetch };
    expect(await passesBotCheck(check)).toBe(true);
    expect(await passesBotCheck(check)).toBe(false);
  });

  it("refuses a token solved on another hostname", async () => {
    expect(
      await passesBotCheck({
        token: "a",
        secret: PASSING_SECRET,
        hostname,
        fetch: fakeSiteverify("evil.test"),
      }),
    ).toBe(false);
  });

  it("fails closed on a network error or an odd reply", async () => {
    const down: typeof fetch = async () => {
      throw new TypeError("network down");
    };
    const odd: typeof fetch = async () => Response.json({ success: "yes" });
    const base = { token: "a", secret: PASSING_SECRET, hostname };
    expect(await passesBotCheck({ ...base, fetch: down })).toBe(false);
    expect(await passesBotCheck({ ...base, fetch: odd })).toBe(false);
  });
});
