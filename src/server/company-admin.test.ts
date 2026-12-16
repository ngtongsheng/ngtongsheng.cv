import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addCompanyPage } from "../../scripts/company-add";
import { listCompanyPages, neonReader } from "../../scripts/company-list";
import { neonWriter, switchCompanyPageOff } from "../../scripts/company-off";
import { parseCompanyLink } from "./company-link";
import { findCompanyPage } from "./company-page";
import { createTestDatabase, type TestDatabase } from "./test-database";

const SITE = "https://example.test";
const NO_MATCH = "No company page matches that link.";

let test: TestDatabase;

beforeAll(async () => {
  test = await createTestDatabase();
});
afterAll(async () => {
  await test.pglite.close();
});
beforeEach(async () => {
  await test.db.query("DELETE FROM company_page");
});

async function addPage(company: string, createdAt = "2026-03-01T12:00:00Z") {
  const url = await addCompanyPage(
    { company, role: "Engineer", jobDescription: "Build.", context: "" },
    {
      insert: async (page, code) => {
        await test.db.query(
          `INSERT INTO company_page
             (company_slug, role_slug, code, company_name, role_title, job_description, company_context, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            page.companySlug,
            page.roleSlug,
            code,
            page.companyName,
            page.roleTitle,
            page.jobDescription,
            page.companyNotes,
            createdAt,
          ],
        );
      },
    },
    SITE,
  );
  const path = new URL(url).pathname;
  const [, companySegment, roleSegment] = path.split("/");
  const link = parseCompanyLink(companySegment, roleSegment);
  if (!link) throw new Error("generated link did not parse");
  return { url, path, link };
}

const list = () => listCompanyPages(neonReader(test.pglite), `${SITE}/`);
const switchOff = (input: string) =>
  switchCompanyPageOff(neonWriter(test.pglite), input);

describe("company:list", () => {
  it("says when there are no pages", async () => {
    expect(await list()).toBe("No company pages yet.");
  });

  it("shows active and switched-off pages, newest first, with full links", async () => {
    const older = await addPage("Older Co", "2026-01-05T08:00:00Z");
    const newer = await addPage("Newer Co", "2026-02-10T08:00:00Z");
    await switchOff(older.url);

    expect(await list()).toBe(
      [
        `active  Newer Co · Engineer  ${newer.url}  2026-02-10`,
        `off  Older Co · Engineer  ${older.url}  2026-01-05`,
      ].join("\n"),
    );
  });
});

describe("company:off", () => {
  it.each([
    ["full URL", (page: { url: string; path: string }) => page.url],
    ["path", (page: { url: string; path: string }) => page.path],
    [
      "URL with a trailing slash and query",
      (page: { url: string; path: string }) => `${page.url}/?from=mail`,
    ],
  ])("switches a page off by %s", async (_name, inputFor) => {
    const page = await addPage("Gone Co");
    const kept = await addPage("Kept Co");

    expect(await switchOff(inputFor(page))).toBe(
      "Switched off: Gone Co · Engineer",
    );
    expect(await findCompanyPage(test.db, page.link)).toBeNull();
    expect(await findCompanyPage(test.db, kept.link)).not.toBeNull();
  });

  it("says when a page is already off", async () => {
    const page = await addPage("Twice Co");
    await switchOff(page.path);

    expect(await switchOff(page.path)).toBe("Already off: Twice Co · Engineer");
    expect(await findCompanyPage(test.db, page.link)).toBeNull();
  });

  it.each([
    ["a wrong code", "/safe-co/engineer-0000"],
    ["an unknown company", "/nobody/engineer-a1b2"],
    ["no code", "/safe-co/engineer"],
    ["one segment", "/safe-co"],
    ["plain text", "Safe Co"],
    ["a broken URL", "https://"],
  ])("rejects %s and changes nothing", async (_name, input) => {
    const page = await addPage("Safe Co");

    await expect(switchOff(input)).rejects.toThrow(NO_MATCH);
    expect(await findCompanyPage(test.db, page.link)).not.toBeNull();
  });

  it("rejects extra path segments around a real link", async () => {
    const page = await addPage("Deep Co");

    await expect(switchOff(`${page.url}/extra`)).rejects.toThrow(NO_MATCH);
    await expect(switchOff(`/extra${page.path}`)).rejects.toThrow(NO_MATCH);
    expect(await findCompanyPage(test.db, page.link)).not.toBeNull();
  });
});
