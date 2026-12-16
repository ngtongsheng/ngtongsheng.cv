import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { GET } from "@/app/api/company-logo/[company]/[role]/route";
import { addCompanyPage } from "../../scripts/company-add";
import { findCompanyLogo, findCompanyPage } from "./company-page";
import { checkLogo, LOGO_MAX_BYTES } from "./logo-file";
import { createTestDatabase, type TestDatabase } from "./test-database";
import { PNG_BYTES, WEBP_BYTES } from "./test-logo";

let test: TestDatabase;
let directory: string;

vi.mock("@/server/database", () => ({ getDatabase: () => test.db }));

beforeAll(async () => {
  test = await createTestDatabase();
  directory = await mkdtemp(path.join(tmpdir(), "company-logo-"));
});
afterAll(async () => {
  await test.pglite.close();
  await rm(directory, { recursive: true, force: true });
});
beforeEach(async () => {
  await test.db.query("DELETE FROM company_page");
});

async function addPage(
  extra: { logoFile?: string } = {},
  company = "Acme",
): Promise<{ company: string; role: string }> {
  const link = await addCompanyPage(
    {
      company,
      role: "Platform Lead",
      jobDescription: "Run the platform team.",
      context: "",
      ...extra,
    },
    {
      insert: async (page, code, logo) => {
        await test.db.query(
          `INSERT INTO company_page
             (company_slug, role_slug, code, company_name, role_title, job_description, company_context, logo, logo_type)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            page.companySlug,
            page.roleSlug,
            code,
            page.companyName,
            page.roleTitle,
            page.jobDescription,
            page.companyNotes,
            logo?.bytes ?? null,
            logo?.type ?? null,
          ],
        );
      },
    },
    "https://example.test",
    directory,
  );
  const [, , , companySegment = "", roleSegment = ""] = link.split("/");
  return { company: companySegment, role: roleSegment };
}

async function logoFile(name: string, bytes: Uint8Array): Promise<string> {
  await writeFile(path.join(directory, name), bytes);
  return name;
}

function getLogo(link: { company: string; role: string }): Promise<Response> {
  return GET(new Request("https://example.test/api/company-logo/x/y"), {
    params: Promise.resolve(link),
  });
}

describe("checkLogo", () => {
  it("accepts PNG and WebP by their bytes", () => {
    expect(checkLogo(PNG_BYTES).type).toBe("image/png");
    expect(checkLogo(WEBP_BYTES).type).toBe("image/webp");
  });

  it("refuses SVG, even when it is small", () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    expect(() => checkLogo(svg)).toThrow("PNG or WebP");
  });

  it("refuses a RIFF file that is not WebP", () => {
    const wave = Uint8Array.from([
      ...Buffer.from("RIFF"),
      0,
      0,
      0,
      0,
      ...Buffer.from("WAVEfmt "),
    ]);
    expect(() => checkLogo(wave)).toThrow("PNG or WebP");
  });

  it("refuses an empty file and one over the limit", () => {
    expect(() => checkLogo(new Uint8Array())).toThrow("empty");
    const big = new Uint8Array(LOGO_MAX_BYTES + 1);
    big.set(PNG_BYTES);
    expect(() => checkLogo(big)).toThrow("limit is 100 KB");
    const edge = new Uint8Array(LOGO_MAX_BYTES);
    edge.set(PNG_BYTES);
    expect(checkLogo(edge).type).toBe("image/png");
  });
});

describe("company:add with a logo", () => {
  it("stores the logo and its type beside the page", async () => {
    const link = await addPage({
      logoFile: await logoFile("a.png", PNG_BYTES),
    });
    const [row] = await test.db.query<{ logo_type: string }>(
      "SELECT logo_type FROM company_page WHERE company_slug = $1",
      [link.company],
    );
    expect(row?.logo_type).toBe("image/png");
  });

  it("works without a logo", async () => {
    const link = await addPage();
    const page = await findCompanyPage(test.db, {
      companySlug: link.company,
      roleSlug: "platform-lead",
      code: link.role.slice(-4),
    });
    expect(page?.hasLogo).toBe(false);
  });

  it.each([
    ["a wrong type", "wrong.png", Buffer.from("GIF89a")],
    ["an SVG", "logo.svg", Buffer.from("<svg></svg>")],
    ["a file over 100 KB", "big.png", new Uint8Array(LOGO_MAX_BYTES + 1)],
  ])("refuses %s and stores nothing", async (_name, file, bytes) => {
    await expect(
      addPage({ logoFile: await logoFile(file, bytes) }),
    ).rejects.toThrow(/logoFile/);
    const rows = await test.db.query("SELECT 1 FROM company_page");
    expect(rows).toHaveLength(0);
  });

  it("refuses a missing file", async () => {
    await expect(addPage({ logoFile: "nope.png" })).rejects.toThrow(
      /logoFile: cannot read/,
    );
  });
});

describe("database constraints", () => {
  it("refuses a logo type outside PNG and WebP", async () => {
    await expect(
      test.db.query(
        `INSERT INTO company_page (company_slug, role_slug, code, company_name, role_title, job_description, company_context, logo, logo_type)
         VALUES ('x', 'y', 'abcd', 'X', 'Y', 'z', '', $1, 'image/svg+xml')`,
        [PNG_BYTES],
      ),
    ).rejects.toThrow();
  });

  it("refuses bytes without a type", async () => {
    await expect(
      test.db.query(
        `INSERT INTO company_page (company_slug, role_slug, code, company_name, role_title, job_description, company_context, logo)
         VALUES ('x', 'y', 'abcd', 'X', 'Y', 'z', '', $1)`,
        [PNG_BYTES],
      ),
    ).rejects.toThrow();
  });
});

describe("GET /api/company-logo/[company]/[role]", () => {
  it("serves the logo with its type and the private headers", async () => {
    const link = await addPage({
      logoFile: await logoFile("a.png", PNG_BYTES),
    });
    const response = await getLogo(link);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("cache-control")).toBe(
      "private, max-age=86400",
    );
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(PNG_BYTES);
  });

  it("serves WebP as WebP", async () => {
    const link = await addPage({
      logoFile: await logoFile("a.webp", WEBP_BYTES),
    });
    expect((await getLogo(link)).headers.get("content-type")).toBe(
      "image/webp",
    );
  });

  it("answers 404 for a wrong code", async () => {
    const link = await addPage({
      logoFile: await logoFile("a.png", PNG_BYTES),
    });
    const wrong =
      link.role.slice(0, -4) + (link.role.endsWith("zzzz") ? "yyyy" : "zzzz");
    expect((await getLogo({ ...link, role: wrong })).status).toBe(404);
  });

  it("answers 404 for a switched-off page", async () => {
    const link = await addPage({
      logoFile: await logoFile("a.png", PNG_BYTES),
    });
    await test.db.query("UPDATE company_page SET active = false");
    expect((await getLogo(link)).status).toBe(404);
    expect(
      await findCompanyLogo(test.db, {
        companySlug: link.company,
        roleSlug: "platform-lead",
        code: link.role.slice(-4),
      }),
    ).toBeNull();
  });

  it("answers 404 for a page with no logo", async () => {
    expect((await getLogo(await addPage())).status).toBe(404);
  });

  it("answers 404 for a malformed link", async () => {
    expect((await getLogo({ company: "..", role: "x-abcd" })).status).toBe(404);
    expect(
      (await getLogo({ company: "acme", role: "' OR 1=1--" })).status,
    ).toBe(404);
  });
});
