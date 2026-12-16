import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Env } from "@/config/env";
import { createConversation } from "@/server/conversation";
import { signSession } from "@/server/session";
import { createTestDatabase, type TestDatabase } from "@/server/test-database";
import { POST } from "./route";

let database: TestDatabase;
let model: MockLanguageModelV4;
const env: Env = {
  DATABASE_URL: "postgres://u:p@localhost:5432/db",
  DEEPSEEK_API_KEY: "key",
  TURNSTILE_SECRET_KEY: "key",
  SESSION_SECRET: "a".repeat(32),
  VISITOR_KEY_SECRET: "b".repeat(32),
  CRON_SECRET: "c".repeat(32),
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "key",
};

vi.mock("@/server/database", () => ({ getDatabase: () => database.db }));
vi.mock("@/config/env", () => ({ getEnv: () => env }));
vi.mock("@/server/deepseek", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/deepseek")>()),
  getAnswerModel: () => model,
}));
// Outside a Next request there is no after(); the test awaits the work itself.
const pending: Promise<unknown>[] = [];
vi.mock("next/server", () => ({
  after: (task: () => Promise<unknown>) => {
    pending.push(task());
  },
}));

beforeEach(async () => {
  database = await createTestDatabase();
  model = new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: "text-start" as const, id: "t" },
          { type: "text-delta" as const, id: "t", delta: "Hello." },
          { type: "text-end" as const, id: "t" },
          {
            type: "finish" as const,
            finishReason: { unified: "stop" as const, raw: undefined },
            usage: {
              inputTokens: {
                total: 3,
                noCache: 3,
                cacheRead: undefined,
                cacheWrite: undefined,
              },
              outputTokens: { total: 5, text: 5, reasoning: undefined },
            },
          },
        ],
      }),
    }),
  });
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(pending.splice(0));
  await database.pglite.close();
});

function request(
  cookie?: string,
  headers: Record<string, string> = { "x-real-ip": "203.0.113.7" },
): Request {
  return new Request("https://example.test/api/conversation", {
    method: "POST",
    headers: {
      origin: "https://example.test",
      "content-type": "application/json",
      ...headers,
      ...(cookie ? { cookie: `session=${cookie}` } : {}),
    },
    body: JSON.stringify({ message: "What does he do?" }),
  });
}

async function session(): Promise<string> {
  const id = await createConversation(database.db, "visitor");
  return signSession(id, env.SESSION_SECRET);
}

describe("POST /api/conversation", () => {
  it("answers with a valid session", async () => {
    const response = await POST(request(await session()));
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("Hello.");
  });

  it("asks for the bot check without a session", async () => {
    const response = await POST(request());
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ verify: true });
    expect(model.doStreamCalls).toHaveLength(0);
  });

  it("refuses a tampered cookie", async () => {
    const value = await session();
    const [id, issuedAt, mac] = value.split(".");
    const forged = `${id}.${Number(issuedAt) - 1}.${mac}`;
    const response = await POST(request(forged));
    expect(response.status).toBe(401);
    expect(model.doStreamCalls).toHaveLength(0);
  });

  it("asks for a fresh bot check after 10 messages", async () => {
    const cookie = await session();
    for (let i = 0; i < 10; i++) {
      const response = await POST(request(cookie));
      expect(response.status).toBe(200);
      await response.text();
      await Promise.all(pending.splice(0));
    }
    const eleventh = await POST(request(cookie));
    expect(eleventh.status).toBe(401);
    expect(await eleventh.json()).toMatchObject({ verify: true });
  });

  it("fails closed in production without a client IP", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const response = await POST(request(await session(), {}));
    expect(response.status).toBe(403);
    expect(model.doStreamCalls).toHaveLength(0);
  });

  it("refuses with a plain message when the database fails", async () => {
    const cookie = await session();
    await database.pglite.close();
    const response = await POST(request(cookie));
    expect(response.status).toBe(500);
    expect((await response.json()).error).toContain("Please try again");
    expect(model.doStreamCalls).toHaveLength(0);
    database = await createTestDatabase();
  });
});
