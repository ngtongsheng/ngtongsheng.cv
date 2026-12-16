import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/retention/route";
import { deleteExpiredData } from "@/server/retention";
import { createTestDatabase, type TestDatabase } from "@/server/test-database";
import { applyMigrations } from "../../scripts/migrate";

let database: TestDatabase;

vi.mock("@/server/database", () => ({ getDatabase: () => database.db }));

beforeEach(async () => {
  database = await createTestDatabase();
});

afterEach(async () => {
  await database.pglite.close();
});

async function addConversation(daysOld: number): Promise<string> {
  const [conversation] = await database.db.query<{ id: string }>(
    `INSERT INTO conversation (visitor_key, created_at)
     VALUES ('visitor', now() - make_interval(days => $1)) RETURNING id`,
    [daysOld],
  );
  const id = conversation?.id ?? "";
  await database.db.query(
    `INSERT INTO message (conversation_id, role, content) VALUES ($1, 'user', 'hello')`,
    [id],
  );
  return id;
}

async function addCvDownload(daysOld: number): Promise<void> {
  await database.db.query(
    `INSERT INTO cv_download (kind, summary, line_ids, created_at)
     VALUES ('tailored', $1, '{}', now() - make_interval(days => $2))`,
    [`${daysOld} days old`, daysOld],
  );
}

async function count(table: "conversation" | "message"): Promise<number> {
  const [row] = await database.db.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM ${table}`,
  );
  return row?.n ?? 0;
}

describe("migrations", () => {
  it("applies cleanly, creates every table and records the migration", async () => {
    const tables = await database.db.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' ORDER BY table_name`,
    );
    expect(tables.map((t) => t.table_name)).toEqual([
      "company_page",
      "conversation",
      "cv_download",
      "daily_spend",
      "message",
      "schema_migration",
      "spend_reservation",
      "usage_counter",
    ]);
    const applied = await database.db.query<{ name: string }>(
      "SELECT name FROM schema_migration",
    );
    expect(applied.map((m) => m.name)).toEqual([
      "0001_initial.sql",
      "0002_spend_reservations.sql",
      "0003_company_logo.sql",
      "0004_cv_download.sql",
    ]);
  });

  it("skips migrations that are already recorded", async () => {
    const again = await applyMigrations({
      exec: async (sql) => {
        await database.pglite.exec(sql);
      },
      appliedNames: async () =>
        (
          await database.db.query<{ name: string }>(
            "SELECT name FROM schema_migration",
          )
        ).map((row) => row.name),
    });
    expect(again).toEqual([]);
  });
});

describe("deleteExpiredData", () => {
  it("deletes a 91-day-old conversation with its messages and keeps an 89-day-old one", async () => {
    await addConversation(91);
    const kept = await addConversation(89);

    const result = await deleteExpiredData(database.db);

    expect(result.conversationsDeleted).toBe(1);
    expect(await count("conversation")).toBe(1);
    expect(await count("message")).toBe(1);
    const [remaining] = await database.db.query<{ conversation_id: string }>(
      "SELECT conversation_id FROM message",
    );
    expect(remaining?.conversation_id).toBe(kept);
  });

  it("deletes a 91-day-old CV download and keeps a 1-day-old one", async () => {
    await addCvDownload(91);
    await addCvDownload(1);

    const result = await deleteExpiredData(database.db);

    expect(result.cvDownloadsDeleted).toBe(1);
    const remaining = await database.db.query<{ summary: string }>(
      "SELECT summary FROM cv_download",
    );
    expect(remaining.map((row) => row.summary)).toEqual(["1 days old"]);
  });

  it("deletes counters older than their window only", async () => {
    await database.db.query(
      `INSERT INTO usage_counter (key, window_start, count) VALUES
       ('old', now() - interval '3 days', 1), ('recent', now(), 1)`,
    );

    const result = await deleteExpiredData(database.db);

    expect(result.countersDeleted).toBe(1);
    const keys = await database.db.query<{ key: string }>(
      "SELECT key FROM usage_counter",
    );
    expect(keys.map((k) => k.key)).toEqual(["recent"]);
  });

  it("works with only the runtime role's grants", async () => {
    await addConversation(91);
    await addCvDownload(91);
    await database.pglite.exec("SET ROLE app_runtime");

    const result = await deleteExpiredData(database.db);

    expect(result.conversationsDeleted).toBe(1);
    expect(result.cvDownloadsDeleted).toBe(1);
    await expect(database.pglite.exec("DROP TABLE message")).rejects.toThrow();
  });
});

describe("GET /api/retention", () => {
  const secret = "s".repeat(32);

  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", "postgres://u:p@localhost:5432/db");
    vi.stubEnv("DEEPSEEK_API_KEY", "key");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "key");
    vi.stubEnv("SESSION_SECRET", "a".repeat(32));
    vi.stubEnv("VISITOR_KEY_SECRET", "b".repeat(32));
    vi.stubEnv("CRON_SECRET", secret);
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "key");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function request(authorization?: string): Request {
    return new Request("https://example.test/api/retention", {
      headers: authorization ? { authorization } : {},
    });
  }

  it("returns 401 without a bearer token", async () => {
    expect((await GET(request())).status).toBe(401);
  });

  it("runs retention with the correct bearer token", async () => {
    await addConversation(91);
    const response = await GET(request(`Bearer ${secret}`));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      conversationsDeleted: 1,
      cvDownloadsDeleted: 0,
      countersDeleted: 0,
    });
  });

  it("returns 401 with the wrong bearer token", async () => {
    expect((await GET(request(`Bearer ${"x".repeat(32)}`))).status).toBe(401);
    expect((await GET(request(secret))).status).toBe(401);
  });
});
