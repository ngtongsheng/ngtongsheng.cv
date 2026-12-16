import { pathToFileURL } from "node:url";
import { Pool } from "@neondatabase/serverless";
import {
  type CompanyLink,
  parseCompanyLink,
} from "../src/server/company-link.ts";
import type { SqlClient } from "./company-list.ts";

export const NO_MATCH = "No company page matches that link.";

type FoundPage = { companyName: string; roleTitle: string; active: boolean };

interface Writer {
  find(link: CompanyLink): Promise<FoundPage | null>;
  switchOff(link: CompanyLink): Promise<void>;
}

/** Takes a full URL or a bare `/{company}/{role}-{code}` path. */
export function linkFrom(input: string): CompanyLink | null {
  // The base only lets a bare path parse; the host of a full URL is not used either.
  const path = URL.parse(input, "http://path.invalid")?.pathname ?? "";
  const [, company, role, ...rest] = path.replace(/\/$/, "").split("/");
  return rest.length > 0 ? null : parseCompanyLink(company, role);
}

/** Switches off the page behind the owner's link and says what happened. */
export async function switchCompanyPageOff(
  writer: Writer,
  input: string,
): Promise<string> {
  const link = linkFrom(input);
  if (link === null) throw new Error(NO_MATCH);
  const page = await writer.find(link);
  if (page === null) throw new Error(NO_MATCH);
  const name = `${page.companyName} · ${page.roleTitle}`;
  if (!page.active) return `Already off: ${name}`;
  await writer.switchOff(link);
  return `Switched off: ${name}`;
}

const MATCHES_LINK = "company_slug = $1 AND role_slug = $2 AND code = $3";

export function neonWriter(client: SqlClient): Writer {
  const values = ({ companySlug, roleSlug, code }: CompanyLink) => [
    companySlug,
    roleSlug,
    code,
  ];
  return {
    async find(link) {
      const { rows } = await client.query(
        `SELECT company_name AS "companyName", role_title AS "roleTitle", active
         FROM company_page WHERE ${MATCHES_LINK}`,
        values(link),
      );
      return (rows as FoundPage[])[0] ?? null;
    },
    async switchOff(link) {
      await client.query(
        `UPDATE company_page SET active = false WHERE ${MATCHES_LINK}`,
        values(link),
      );
    },
  };
}

async function main(): Promise<void> {
  const input = process.argv[2];
  if (!input) throw new Error("Usage: pnpm company:off <link or path>");
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url) throw new Error("MIGRATION_DATABASE_URL is not set");
  if (!process.env.SITE_URL) throw new Error("SITE_URL is not set");

  const pool = new Pool({ connectionString: url });
  try {
    console.log(await switchCompanyPageOff(neonWriter(pool), input));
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
