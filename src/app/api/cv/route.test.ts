import { MockLanguageModelV4 } from "ai/test";
import { extractText, getDocumentProxy } from "unpdf";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Env } from "@/config/env";
import { createConversation } from "@/server/conversation";
import { signSession } from "@/server/session";
import { createTestDatabase, type TestDatabase } from "@/server/test-database";
import { PNG_BYTES } from "@/server/test-logo";
import { GET, POST } from "./route";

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

const TAILORED_SUMMARY = "I build automation for regulated teams.";
const HOURS_LINE = "Three shipped automations handle about 660 cases";
const LEAD_LINE = "Lead the internal automation team";
const N8N_LINE = "official n8n skill";

beforeEach(async () => {
  database = await createTestDatabase();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  model = new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [
        {
          type: "text",
          text: JSON.stringify({
            summary: TAILORED_SUMMARY,
            lineIds: ["sa-hours", "sa-lead-team"],
          }),
        },
      ],
      finishReason: { unified: "stop", raw: undefined },
      usage: {
        inputTokens: {
          total: 10,
          noCache: 10,
          cacheRead: undefined,
          cacheWrite: undefined,
        },
        outputTokens: { total: 10, text: 10, reasoning: undefined },
      },
      warnings: [],
    }),
  });
});
afterEach(async () => {
  vi.restoreAllMocks();
  await database.pglite.close();
});

function request(
  cookie?: string,
  body: unknown = {},
  headers: Record<string, string> = { "x-real-ip": "203.0.113.7" },
): Request {
  return new Request("https://example.test/api/cv", {
    method: "POST",
    headers: {
      origin: "https://example.test",
      "content-type": "application/json",
      ...headers,
      ...(cookie ? { cookie: `session=${cookie}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

async function sessionFor(
  companyPageId: string | null = null,
  messages: readonly string[] = ["Does he lead automation teams?"],
): Promise<string> {
  const id = await createConversation(database.db, "visitor", companyPageId);
  for (const content of messages) {
    await database.db.query(
      "INSERT INTO message (conversation_id, role, content) VALUES ($1, 'user', $2)",
      [id, content],
    );
  }
  return signSession(id, env.SESSION_SECRET);
}

async function addCompanyPage(logo?: {
  bytes: Uint8Array;
  type: string;
}): Promise<string> {
  const [row] = await database.db.query<{ id: string }>(
    `INSERT INTO company_page (company_slug, role_slug, code, company_name, role_title, job_description, company_context, logo, logo_type)
     VALUES ('acme', 'platform-lead', 'ab12', 'Acme', 'Platform Lead', 'Lead our automation platform.', '', $1, $2)
     RETURNING id`,
    [logo?.bytes ?? null, logo?.type ?? null],
  );
  if (!row) throw new Error("company page not created");
  return row.id;
}

const acmeLink = { link: { company: "acme", role: "platform-lead-ab12" } };

function recorded() {
  return database.db.query(
    `SELECT kind, reason, company_page_id, conversation_id IS NOT NULL AS has_conversation, summary, line_ids
     FROM cv_download`,
  );
}

async function pdfText(response: Response): Promise<string> {
  const bytes = new Uint8Array(await response.arrayBuffer());
  const { text } = await extractText(await getDocumentProxy(bytes), {
    mergePages: true,
  });
  return text.replace(/\s+/g, " ");
}

// Image XObjects are written as plain dictionaries, so counting them shows whether a logo was drawn.
async function imageCount(response: Response): Promise<number> {
  const raw = Buffer.from(await response.clone().arrayBuffer()).toString(
    "latin1",
  );
  return raw.match(/\/Subtype \/Image/g)?.length ?? 0;
}

function filenameOf(response: Response): string | undefined {
  return /filename="([^"]+)"/.exec(
    response.headers.get("content-disposition") ?? "",
  )?.[1];
}

describe("POST /api/cv", () => {
  it("prints the chosen lines in the chosen order", async () => {
    const response = await POST(request(await sessionFor()));
    expect(response.status).toBe(200);
    expect(filenameOf(response)).toBe("Tong-Sheng-Ng-CV.pdf");
    const text = await pdfText(response);
    expect(text).toContain(TAILORED_SUMMARY);
    expect(text.indexOf(HOURS_LINE)).toBeGreaterThan(-1);
    expect(text.indexOf(HOURS_LINE)).toBeLessThan(text.indexOf(LEAD_LINE));
    expect(text).not.toContain(N8N_LINE);
  });

  it("gives the default CV with no model call when the conversation is empty", async () => {
    const response = await POST(request(await sessionFor(null, [])));
    expect(response.status).toBe(200);
    expect(await pdfText(response)).toContain(N8N_LINE);
    expect(model.doGenerateCalls).toHaveLength(0);
  });

  it("gives the default CV with no model call without a session", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await pdfText(response)).toContain(N8N_LINE);
    expect(model.doGenerateCalls).toHaveLength(0);
  });

  it("tailors to the company page without naming the company", async () => {
    const pageId = await addCompanyPage();
    const response = await POST(
      request(await sessionFor(pageId, []), acmeLink),
    );
    expect(filenameOf(response)).toBe("Tong-Sheng-Ng-CV.pdf");
    const text = await pdfText(response);
    expect(text).not.toContain("Acme");
    expect(text).toContain(TAILORED_SUMMARY);
    expect(JSON.stringify(model.doGenerateCalls[0]?.prompt)).toContain(
      "Lead our automation platform.",
    );
  });

  // The company logo belongs on the company page only, never on the CV.
  it("keeps the company logo off the CV", async () => {
    await addCompanyPage({ bytes: PNG_BYTES, type: "image/png" });
    const response = await POST(request(undefined, acmeLink));
    expect(response.status).toBe(200);
    expect(await imageCount(response)).toBe(0);
  });

  it("does not tailor a public conversation on a company link", async () => {
    await addCompanyPage();
    const response = await POST(request(await sessionFor(), acmeLink));
    expect(filenameOf(response)).toBe("Tong-Sheng-Ng-CV.pdf");
    expect(model.doGenerateCalls).toHaveLength(0);
  });

  it("falls back to the default after 3 tailored CVs a day", async () => {
    const cookie = await sessionFor();
    for (let i = 0; i < 3; i++) await POST(request(cookie));
    const fourth = await POST(request(cookie));
    expect(fourth.status).toBe(200);
    expect(await pdfText(fourth)).toContain(N8N_LINE);
    expect(model.doGenerateCalls).toHaveLength(3);
  });

  it("gives the default CV when the database fails", async () => {
    const cookie = await sessionFor();
    await database.pglite.close();
    const response = await POST(request(cookie, acmeLink));
    expect(response.status).toBe(200);
    expect(filenameOf(response)).toBe("Tong-Sheng-Ng-CV.pdf");
    expect(model.doGenerateCalls).toHaveLength(0);
    database = await createTestDatabase();
  });

  it("records what it printed, with the page and conversation it came from", async () => {
    const pageId = await addCompanyPage();
    await POST(request(await sessionFor(pageId), acmeLink));
    expect(await recorded()).toEqual([
      {
        kind: "tailored",
        reason: null,
        company_page_id: pageId,
        has_conversation: true,
        summary: TAILORED_SUMMARY,
        line_ids: ["sa-hours", "sa-lead-team"],
      },
    ]);
  });

  it.each([
    { reason: "no-session", cookie: async () => undefined, linked: false },
    { reason: "other-page", cookie: () => sessionFor(), linked: false },
    {
      reason: "no-input",
      cookie: (pageId: string | null) => sessionFor(pageId, []),
      linked: true,
    },
  ])("records a default CV as $reason", async ({ reason, cookie, linked }) => {
    // "no-input" needs the public page: a company page always has a job description to tailor to.
    const pageId = reason === "no-input" ? null : await addCompanyPage();
    await POST(request(await cookie(pageId), pageId ? acmeLink : {}));
    expect(await recorded()).toMatchObject([
      {
        kind: "default",
        reason,
        company_page_id: pageId,
        has_conversation: linked,
      },
    ]);
  });

  it("records lookup-failed against the page already found", async () => {
    const pageId = await addCompanyPage();
    const cookie = await sessionFor(pageId);
    await database.pglite.exec(
      "ALTER TABLE conversation RENAME TO conversation_gone",
    );
    await POST(request(cookie, acmeLink));
    expect(await recorded()).toMatchObject([
      { reason: "lookup-failed", company_page_id: pageId },
    ]);
  });

  it("still returns the tailored CV when recording fails", async () => {
    await database.pglite.exec("DROP TABLE cv_download");
    const response = await POST(request(await sessionFor()));
    expect(response.status).toBe(200);
    expect(await pdfText(response)).toContain(TAILORED_SUMMARY);
    expect(console.error).toHaveBeenCalledWith("cv record failed", "error");
  });

  it("refuses extra fields and other origins", async () => {
    const extra = await POST(request(undefined, { summary: "forged" }));
    expect(extra.status).toBe(400);
    const crossSite = await POST(
      request(undefined, {}, { origin: "https://evil.example" }),
    );
    expect(crossSite.status).toBe(403);
  });
});

describe("GET /api/cv", () => {
  it("stays the default CV and records nothing", async () => {
    const response = await GET();
    expect(filenameOf(response)).toBe("Tong-Sheng-Ng-CV.pdf");
    expect(await pdfText(response)).toContain(N8N_LINE);
    expect(await recorded()).toEqual([]);
  });
});
