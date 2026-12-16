import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createConversation } from "@/server/conversation";
import { recordCvDownload } from "@/server/cv-download";
import { createTestDatabase, type TestDatabase } from "@/server/test-database";

let database: TestDatabase;

beforeEach(async () => {
  database = await createTestDatabase();
});

afterEach(async () => {
  await database.pglite.close();
});

function downloads() {
  return database.db.query(
    "SELECT company_page_id, conversation_id, kind, reason, summary, line_ids FROM cv_download",
  );
}

const plan = {
  summary: 'I build "internal" platforms, {and} automation.',
  lineIds: ["sa-lead-team", "sa-hours"],
};

describe("recordCvDownload", () => {
  it("round-trips a tailored CV with its line order and no reason", async () => {
    const conversationId = await createConversation(
      database.db,
      "visitor",
      null,
    );

    await recordCvDownload(database.db, {
      kind: "tailored",
      plan,
      companyPageId: null,
      conversationId,
    });

    expect(await downloads()).toEqual([
      {
        company_page_id: null,
        conversation_id: conversationId,
        kind: "tailored",
        reason: null,
        summary: plan.summary,
        line_ids: plan.lineIds,
      },
    ]);
  });

  it("works with only the runtime role's grants", async () => {
    await database.pglite.exec("SET ROLE app_runtime");

    await recordCvDownload(database.db, {
      kind: "default",
      reason: "no-session",
      plan,
      companyPageId: null,
      conversationId: null,
    });

    expect(await downloads()).toMatchObject([
      { kind: "default", reason: "no-session" },
    ]);
  });

  it("keeps the download when its conversation is deleted", async () => {
    const conversationId = await createConversation(
      database.db,
      "visitor",
      null,
    );
    await recordCvDownload(database.db, {
      kind: "tailored",
      plan,
      companyPageId: null,
      conversationId,
    });
    // Retention deletes conversations as this role, which has no UPDATE grant on cv_download.
    await database.pglite.exec("SET ROLE app_runtime");

    await database.db.query("DELETE FROM conversation WHERE id = $1", [
      conversationId,
    ]);

    expect(await downloads()).toMatchObject([
      { conversation_id: null, summary: plan.summary },
    ]);
  });
});
