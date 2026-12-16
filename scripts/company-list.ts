import { pathToFileURL } from "node:url";
import { Pool } from "@neondatabase/serverless";
import type { CompanyLink } from "../src/server/company-link.ts";
import { fullCompanyLink } from "./company-add.ts";

/** The one call the Neon pool and PGlite share, so tests run the real SQL. */
export interface SqlClient {
  query(text: string, params?: unknown[]): Promise<{ rows: unknown[] }>;
}

type ListedPage = CompanyLink & {
  companyName: string;
  roleTitle: string;
  active: boolean;
  createdAt: Date;
};

interface Reader {
  /** Every company page, newest first. */
  pages(): Promise<ListedPage[]>;
}

/** One line per page with its status, names, full link and creation date (UTC). */
export async function listCompanyPages(
  reader: Reader,
  siteUrl: string,
): Promise<string> {
  const pages = await reader.pages();
  if (pages.length === 0) return "No company pages yet.";
  return pages
    .map((page) =>
      [
        page.active ? "active" : "off",
        `${page.companyName} · ${page.roleTitle}`,
        fullCompanyLink(siteUrl, page),
        page.createdAt.toISOString().slice(0, 10),
      ].join("  "),
    )
    .join("\n");
}

export function neonReader(client: SqlClient): Reader {
  return {
    async pages() {
      const { rows } = await client.query(
        `SELECT company_slug AS "companySlug", role_slug AS "roleSlug", code,
                company_name AS "companyName", role_title AS "roleTitle", active, created_at AS "createdAt"
         FROM company_page
         ORDER BY created_at DESC`,
      );
      return rows as ListedPage[];
    },
  };
}

async function main(): Promise<void> {
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url) throw new Error("MIGRATION_DATABASE_URL is not set");
  const siteUrl = process.env.SITE_URL;
  if (!siteUrl) throw new Error("SITE_URL is not set");

  const pool = new Pool({ connectionString: url });
  try {
    console.log(await listCompanyPages(neonReader(pool), siteUrl));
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
