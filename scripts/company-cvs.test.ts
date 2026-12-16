import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { cvRoles } from "../src/cv/cv-bank";
import { createConversation } from "../src/server/conversation";
import { type CvDownload, recordCvDownload } from "../src/server/cv-download";
import {
  createTestDatabase,
  type TestDatabase,
} from "../src/server/test-database";
import { neonReader, showCompanyCvs } from "./company-cvs";

const LINK = "/acme/engineer-a1b2";

let test: TestDatabase;

beforeAll(async () => {
  test = await createTestDatabase();
});
afterAll(async () => {
  await test.pglite.close();
});
beforeEach(async () => {
  await test.db.query("DELETE FROM cv_download");
  await test.db.query("DELETE FROM conversation");
  await test.db.query("DELETE FROM company_page");
});

async function addPage(roleSlug = "engineer", active = true): Promise<string> {
  const [page] = await test.db.query<{ id: string }>(
    `INSERT INTO company_page
       (company_slug, role_slug, code, company_name, role_title, job_description, company_context, active)
     VALUES ('acme', $1, 'a1b2', 'Acme', 'Engineer', 'Build.', '', $2)
     RETURNING id`,
    [roleSlug, active],
  );
  if (!page) throw new Error("page was not created");
  return page.id;
}

async function addDownload(download: CvDownload, at: string): Promise<void> {
  await recordCvDownload(test.db, download);
  // The newest row is the one still carrying the insert time.
  await test.db.query(
    `UPDATE cv_download SET created_at = $1
     WHERE id = (SELECT id FROM cv_download ORDER BY created_at DESC LIMIT 1)`,
    [at],
  );
}

async function addMessage(
  conversationId: string,
  role: "user" | "assistant",
  content: string,
  at: string,
): Promise<void> {
  await test.db.query(
    "INSERT INTO message (conversation_id, role, content, created_at) VALUES ($1, $2, $3, $4)",
    [conversationId, role, content, at],
  );
}

function bankLine(roleIndex: number, lineIndex: number) {
  const role = cvRoles[roleIndex];
  const line = role?.lines[lineIndex];
  if (!role || !line) throw new Error("bank has no such line");
  return {
    id: line.id,
    heading: `${role.organisation} · ${role.title} · ${role.period}`,
    bullet: `- ${line.text}`,
  };
}

const show = (input = LINK) => showCompanyCvs(neonReader(test.pglite), input);

describe("company:cvs", () => {
  it("prints each download newest first, with roles in bank order and the chat", async () => {
    const companyPageId = await addPage();
    const conversationId = await createConversation(
      test.db,
      "visitor",
      companyPageId,
    );
    // Inserted out of order: the chat follows the message times.
    await addMessage(
      conversationId,
      "assistant",
      "Yes.\nvisitor: not a real turn",
      "2026-03-02T09:11:00Z",
    );
    await addMessage(
      conversationId,
      "user",
      "Has he led teams?",
      "2026-03-02T09:10:00Z",
    );
    const first = bankLine(0, 0);
    const second = bankLine(0, 1);
    const older = bankLine(1, 0);
    await addDownload(
      {
        kind: "default",
        reason: "no-session",
        plan: { summary: "Default summary.", lineIds: [first.id] },
        companyPageId,
        conversationId: null,
      },
      "2026-03-01T23:59:59Z",
    );
    await addDownload(
      {
        kind: "tailored",
        plan: {
          summary: "Tailored summary.",
          lineIds: [older.id, second.id, first.id],
        },
        companyPageId,
        conversationId,
      },
      "2026-03-02T09:15:30Z",
    );

    expect(await show()).toBe(
      [
        "2026-03-02 09:15 UTC · tailored",
        "",
        "Tailored summary.",
        "",
        first.heading,
        second.bullet,
        first.bullet,
        "",
        older.heading,
        older.bullet,
        "",
        "visitor: Has he led teams?",
        "guide: Yes.",
        "  visitor: not a real turn",
        "",
        "----------",
        "",
        "2026-03-01 23:59 UTC · default (no-session)",
        "",
        "Default summary.",
        "",
        first.heading,
        first.bullet,
        "",
        "no chat (deleted or none)",
      ].join("\n"),
    );
  });

  it("lists ids that are no longer in the bank as removed", async () => {
    const companyPageId = await addPage();
    const kept = bankLine(0, 0);
    await addDownload(
      {
        kind: "tailored",
        plan: {
          summary: "Summary.",
          lineIds: ["gone-one", kept.id, "gone-two", "gone-one"],
        },
        companyPageId,
        conversationId: null,
      },
      "2026-03-02T09:15:00Z",
    );

    expect(await show()).toBe(
      [
        "2026-03-02 09:15 UTC · tailored",
        "",
        "Summary.",
        "",
        kept.heading,
        kept.bullet,
        "",
        "removed from bank: gone-one, gone-two",
        "",
        "no chat (deleted or none)",
      ].join("\n"),
    );
  });

  it("says when a page has no downloads, ignoring other pages' downloads", async () => {
    await addPage();
    const otherPageId = await addPage("designer");
    await addDownload(
      {
        kind: "default",
        reason: "no-session",
        plan: { summary: "Other.", lineIds: [] },
        companyPageId: otherPageId,
        conversationId: null,
      },
      "2026-03-02T09:15:00Z",
    );

    expect(await show()).toBe("No CV downloads for Acme · Engineer.");
  });

  it("reads a switched-off page by its full link", async () => {
    await addPage("engineer", false);

    expect(await show(`https://example.test${LINK}`)).toBe(
      "No CV downloads for Acme · Engineer.",
    );
  });

  it.each([
    ["a wrong code", "/acme/engineer-0000"],
    ["plain text", "Acme"],
  ])("rejects %s", async (_name, input) => {
    await addPage();

    await expect(show(input)).rejects.toThrow(
      "No company page matches that link.",
    );
  });
});
