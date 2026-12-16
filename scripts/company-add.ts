import { readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Pool } from "@neondatabase/serverless";
import {
  type CompanyLink,
  type CompanyPageInput,
  companyLinkPath,
  companyPageInput,
  newLinkCode,
} from "../src/server/company-link.ts";
import { type CompanyLogo, checkLogo } from "../src/server/logo-file.ts";

const UNIQUE_VIOLATION = "23505";

interface Inserter {
  insert(
    page: CompanyPageInput,
    code: string,
    logo: CompanyLogo | null,
  ): Promise<void>;
}

async function readLogo(
  logoFile: string | undefined,
  directory: string,
): Promise<CompanyLogo | null> {
  if (logoFile === undefined) return null;
  const file = path.resolve(directory, logoFile);
  let bytes: Uint8Array;
  try {
    bytes = await readFile(file);
  } catch {
    throw new Error(`Invalid company file\nlogoFile: cannot read ${file}`);
  }
  try {
    return checkLogo(bytes);
  } catch (error) {
    const reason = error instanceof Error ? error.message : "unreadable";
    throw new Error(`Invalid company file\nlogoFile: ${reason}`);
  }
}

export function fullCompanyLink(siteUrl: string, link: CompanyLink): string {
  return `${siteUrl.replace(/\/+$/, "")}${companyLinkPath(link)}`;
}

/**
 * Validates the owner's JSON, stores the page and returns its full link. `logoDirectory` is where the JSON file lives,
 * which `logoFile` is relative to.
 */
export async function addCompanyPage(
  json: unknown,
  inserter: Inserter,
  siteUrl: string,
  logoDirectory: string = process.cwd(),
): Promise<string> {
  const parsed = companyPageInput.safeParse(json);
  if (!parsed.success) {
    const problems = parsed.error.issues.map(
      (issue) => `${issue.path.join(".") || "file"}: ${issue.message}`,
    );
    throw new Error(`Invalid company file\n${problems.join("\n")}`);
  }
  const logo = await readLogo(parsed.data.logoFile, logoDirectory);
  const code = newLinkCode();
  await inserter.insert(parsed.data, code, logo);
  return fullCompanyLink(siteUrl, {
    companySlug: parsed.data.companySlug,
    roleSlug: parsed.data.roleSlug,
    code,
  });
}

function neonInserter(pool: Pool): Inserter {
  return {
    async insert(page, code, logo) {
      try {
        await pool.query(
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
            logo === null ? null : Buffer.from(logo.bytes),
            logo === null ? null : logo.type,
          ],
        );
      } catch (error) {
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === UNIQUE_VIOLATION
        ) {
          throw new Error(
            "A page for this company and role already exists. Change the role title. To retire the old page, run `pnpm company:off <old link>`; its title stays taken.",
          );
        }
        throw error;
      }
    },
  };
}

async function main(): Promise<void> {
  const file = process.argv[2];
  if (!file) throw new Error("Usage: pnpm company:add <file.json>");
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url) throw new Error("MIGRATION_DATABASE_URL is not set");
  const siteUrl = process.env.SITE_URL;
  if (!siteUrl) throw new Error("SITE_URL is not set");

  const json: unknown = JSON.parse(await readFile(file, "utf8"));
  const pool = new Pool({ connectionString: url });
  try {
    console.log(
      await addCompanyPage(
        json,
        neonInserter(pool),
        siteUrl,
        path.dirname(path.resolve(file)),
      ),
    );
  } finally {
    await pool.end();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
