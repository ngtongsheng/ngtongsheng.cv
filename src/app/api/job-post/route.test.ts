import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Env } from "@/config/env";
import { createConversation } from "@/server/conversation";
import { MAX_JOB_POST_BYTES } from "@/server/job-post-file";
import { signSession } from "@/server/session";
import { createTestDatabase, type TestDatabase } from "@/server/test-database";
import { buildPdf } from "@/server/test-pdf";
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
          { type: "text-delta" as const, id: "t", delta: "A good fit." },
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
  vi.restoreAllMocks();
  await Promise.all(pending.splice(0));
  await database.pglite.close();
});

function upload(
  cookie: string | undefined,
  body: Uint8Array<ArrayBuffer>,
): Request {
  return new Request("https://example.test/api/job-post", {
    method: "POST",
    headers: {
      origin: "https://example.test",
      "content-type": "application/pdf",
      "x-real-ip": "203.0.113.7",
      ...(cookie ? { cookie: `session=${cookie}` } : {}),
    },
    body,
  });
}

async function session(companyPageId?: string): Promise<string> {
  const id = await createConversation(database.db, "visitor");
  if (companyPageId) {
    await database.db.query(
      "UPDATE conversation SET company_page_id = $1 WHERE id = $2",
      [companyPageId, id],
    );
  }
  return signSession(id, env.SESSION_SECRET);
}

const jobPost = buildPdf(["Staff Engineer at Example Co"]);

function lastPrompt(): string {
  return JSON.stringify(model.doStreamCalls.at(-1)?.prompt);
}

describe("POST /api/job-post", () => {
  it("answers about the job post inside the visitor data block", async () => {
    const response = await POST(upload(await session(), jobPost));
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("A good fit.");
    expect(lastPrompt()).toMatch(
      /<visitor_message>.*Staff Engineer at Example Co.*<\/visitor_message>/,
    );
  });

  it("refuses a file over 2 MB before reading it", async () => {
    const large = new Uint8Array(MAX_JOB_POST_BYTES + 1);
    large.set(jobPost);
    const response = await POST(upload(await session(), large));
    expect(response.status).toBe(413);
    expect((await response.json()).error).toContain("over 2 MB");
    expect(model.doStreamCalls).toHaveLength(0);
  });

  it("refuses non-PDF content sent as a PDF", async () => {
    const html = new TextEncoder().encode("<html>job.pdf</html>");
    const response = await POST(upload(await session(), html));
    expect(response.status).toBe(415);
    expect(model.doStreamCalls).toHaveLength(0);
  });

  it("gives a plain message for a corrupt PDF", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const corrupt = new TextEncoder().encode("%PDF-1.7\ngarbage");
    const response = await POST(upload(await session(), corrupt));
    expect(response.status).toBe(422);
    expect((await response.json()).error).toContain("could not read");
    expect(model.doStreamCalls).toHaveLength(0);
  });

  it("asks for the bot check without a session", async () => {
    const response = await POST(upload(undefined, jobPost));
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ verify: true });
  });

  it("refuses a sixth upload in a day", async () => {
    const cookie = await session();
    for (let i = 0; i < 5; i++) {
      const response = await POST(upload(cookie, jobPost));
      expect(response.status).toBe(200);
      await response.text();
      await Promise.all(pending.splice(0));
    }
    const sixth = await POST(upload(cookie, jobPost));
    expect(sixth.status).toBe(429);
    expect((await sixth.json()).error).toContain("PDFs");
    expect(model.doStreamCalls).toHaveLength(5);
  });

  it("refuses uploads in a company conversation", async () => {
    const [page] = await database.db.query<{ id: string }>(
      `INSERT INTO company_page
         (company_slug, role_slug, code, company_name, role_title, job_description, company_context)
       VALUES ('acme', 'staff', 'code', 'Acme', 'Staff Engineer', 'JD', 'Context')
       RETURNING id`,
    );
    const response = await POST(upload(await session(page?.id), jobPost));
    expect(response.status).toBe(403);
    expect(model.doStreamCalls).toHaveLength(0);
  });
});
