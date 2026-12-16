import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Env } from "@/config/env";
import {
  FAILING_SECRET,
  fakeSiteverify,
  PASSING_SECRET,
} from "@/server/fake-turnstile";
import { signSession, verifySession } from "@/server/session";
import { createTestDatabase, type TestDatabase } from "@/server/test-database";
import { POST } from "./route";

let database: TestDatabase;
const env: Env = {
  DATABASE_URL: "postgres://u:p@localhost:5432/db",
  DEEPSEEK_API_KEY: "key",
  TURNSTILE_SECRET_KEY: PASSING_SECRET,
  SESSION_SECRET: "a".repeat(32),
  VISITOR_KEY_SECRET: "b".repeat(32),
  CRON_SECRET: "c".repeat(32),
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "key",
};

vi.mock("@/server/database", () => ({ getDatabase: () => database.db }));
vi.mock("@/config/env", () => ({ getEnv: () => env }));

beforeEach(async () => {
  database = await createTestDatabase();
  env.TURNSTILE_SECRET_KEY = PASSING_SECRET;
  vi.stubGlobal("fetch", fakeSiteverify("example.test"));
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await database.pglite.close();
});

let tokens = 0;
function request(cookie?: string, newConversation?: boolean): Request {
  tokens += 1;
  return new Request("https://example.test/api/session", {
    method: "POST",
    headers: {
      origin: "https://example.test",
      "content-type": "application/json",
      "x-real-ip": "203.0.113.7",
      ...(cookie ? { cookie: `session=${cookie}` } : {}),
    },
    body: JSON.stringify({ token: `token-${tokens}`, newConversation }),
  });
}

function sessionFrom(response: Response): string | null {
  const value = response.headers
    .get("set-cookie")
    ?.match(/^session=([^;]+)/)?.[1];
  return verifySession(value, env.SESSION_SECRET);
}

async function conversations(): Promise<number> {
  const [row] = await database.db.query<{ n: number }>(
    "SELECT count(*)::int AS n FROM conversation",
  );
  return row?.n ?? 0;
}

describe("POST /api/session", () => {
  it("creates a conversation and a signed session after a passed check", async () => {
    const response = await POST(request());
    expect(response.status).toBe(204);
    expect(sessionFrom(response)).toMatch(/^[0-9a-f-]{36}$/);
    expect(await conversations()).toBe(1);
  });

  it("creates no session for a bad bot-check token", async () => {
    env.TURNSTILE_SECRET_KEY = FAILING_SECRET;
    const response = await POST(request());
    expect(response.status).toBe(403);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(await conversations()).toBe(0);
  });

  it("keeps the conversation and resets the count on a fresh check", async () => {
    const first = sessionFrom(await POST(request()));
    if (first === null) throw new Error("expected a session");
    await database.db.query(
      "UPDATE conversation SET messages_since_check = 10 WHERE id = $1",
      [first],
    );

    const again = await POST(request(signSession(first, env.SESSION_SECRET)));

    expect(sessionFrom(again)).toBe(first);
    const [row] = await database.db.query<{ messages_since_check: number }>(
      "SELECT messages_since_check FROM conversation WHERE id = $1",
      [first],
    );
    expect(row?.messages_since_check).toBe(0);
    expect(await conversations()).toBe(1);
  });

  it("starts a new conversation for a new page even with a valid session", async () => {
    const first = sessionFrom(await POST(request()));
    if (first === null) throw new Error("expected a session");

    const next = await POST(
      request(signSession(first, env.SESSION_SECRET), true),
    );

    expect(sessionFrom(next)).not.toBe(first);
    expect(await conversations()).toBe(2);
  });

  it("starts a new conversation when the old session was tampered with", async () => {
    const first = sessionFrom(await POST(request()));
    const second = sessionFrom(await POST(request(`${first}.0.forged`)));
    expect(second).not.toBe(first);
    expect(await conversations()).toBe(2);
  });

  it("allows 10 sessions per visitor per hour", async () => {
    for (let i = 0; i < 10; i++)
      expect((await POST(request())).status).toBe(204);
    expect((await POST(request())).status).toBe(429);
  });

  it("refuses when the database fails", async () => {
    await database.pglite.close();
    const response = await POST(request());
    expect(response.status).toBe(500);
    expect(response.headers.get("set-cookie")).toBeNull();
    database = await createTestDatabase();
  });

  it("refuses another origin before anything else", async () => {
    const response = await POST(
      new Request("https://example.test/api/session", {
        method: "POST",
        headers: {
          origin: "https://evil.test",
          "content-type": "application/json",
        },
        body: JSON.stringify({ token: "x" }),
      }),
    );
    expect(response.status).toBe(403);
    expect(await conversations()).toBe(0);
  });
});
