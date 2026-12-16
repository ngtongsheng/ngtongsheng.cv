import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

const valid = {
  DATABASE_URL: "postgres://user:pw@localhost:5432/db",
  DEEPSEEK_API_KEY: "key",
  TURNSTILE_SECRET_KEY: "secret",
  SESSION_SECRET: "s".repeat(32),
  VISITOR_KEY_SECRET: "v".repeat(32),
  CRON_SECRET: "c".repeat(32),
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "site",
};

describe("parseEnv", () => {
  it("accepts a complete environment", () => {
    expect(parseEnv(valid).DATABASE_URL).toBe(valid.DATABASE_URL);
  });

  it("names every missing or invalid variable without echoing values", () => {
    const { CRON_SECRET: _omitted, ...rest } = valid;
    const attempt = () => parseEnv({ ...rest, SESSION_SECRET: "short" });
    expect(attempt).toThrow("CRON_SECRET");
    expect(attempt).toThrow("SESSION_SECRET");
    expect(attempt).not.toThrow("short");
  });
});
