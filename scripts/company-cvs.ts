import { pathToFileURL } from "node:url";
import { Pool } from "@neondatabase/serverless";
import { type CvPlan, resolvePlan } from "../src/cv/cv-plan.ts";
import type { CompanyLink } from "../src/server/company-link.ts";
import type { SqlClient } from "./company-list.ts";
import { linkFrom, NO_MATCH } from "./company-off.ts";

type FoundPage = { id: string; companyName: string; roleTitle: string };

type ChatMessage = { role: "user" | "assistant"; content: string };

type ListedDownload = CvPlan & {
  kind: "tailored" | "default";
  reason: string | null;
  createdAt: Date;
  /** Empty when the conversation was deleted or the download never had one. */
  messages: ChatMessage[];
};

interface Reader {
  find(link: CompanyLink): Promise<FoundPage | null>;
  /** The page's CV downloads, newest first. */
  downloads(pageId: string): Promise<ListedDownload[]>;
}

const SPEAKER = { user: "visitor", assistant: "guide" } as const;

function chatText(messages: ChatMessage[]): string {
  if (messages.length === 0) return "no chat (deleted or none)";
  // Continuation lines are indented, so text inside a message cannot pass as another speaker's turn.
  return messages
    .map(
      ({ role, content }) =>
        `${SPEAKER[role]}: ${content.replaceAll("\n", "\n  ")}`,
    )
    .join("\n");
}

function downloadText(download: ListedDownload): string {
  const time = download.createdAt.toISOString().slice(0, 16).replace("T", " ");
  const kind =
    download.reason === null
      ? download.kind
      : `${download.kind} (${download.reason})`;
  const { summary, roles } = resolvePlan(download);
  const printed = new Set(
    roles.flatMap(({ lines }) => lines.map((line) => line.id)),
  );
  const removed = [...new Set(download.lineIds)].filter(
    (id) => !printed.has(id),
  );
  return [
    `${time} UTC · ${kind}`,
    summary,
    ...roles.map(({ role, lines }) =>
      [
        `${role.organisation} · ${role.title} · ${role.period}`,
        ...lines.map((line) => `- ${line.text}`),
      ].join("\n"),
    ),
    ...(removed.length > 0 ? [`removed from bank: ${removed.join(", ")}`] : []),
    chatText(download.messages),
  ].join("\n\n");
}

/** Every CV download of the page behind the owner's link, as readable text with its chat. */
export async function showCompanyCvs(
  reader: Reader,
  input: string,
): Promise<string> {
  const link = linkFrom(input);
  if (link === null) throw new Error(NO_MATCH);
  const page = await reader.find(link);
  if (page === null) throw new Error(NO_MATCH);
  const downloads = await reader.downloads(page.id);
  if (downloads.length === 0) {
    return `No CV downloads for ${page.companyName} · ${page.roleTitle}.`;
  }
  return downloads.map(downloadText).join("\n\n----------\n\n");
}

export function neonReader(client: SqlClient): Reader {
  return {
    async find({ companySlug, roleSlug, code }) {
      const { rows } = await client.query(
        `SELECT id, company_name AS "companyName", role_title AS "roleTitle"
         FROM company_page WHERE company_slug = $1 AND role_slug = $2 AND code = $3`,
        [companySlug, roleSlug, code],
      );
      return (rows as FoundPage[])[0] ?? null;
    },
    async downloads(pageId) {
      const { rows } = await client.query(
        `SELECT d.kind, d.reason, d.summary, d.line_ids AS "lineIds", d.created_at AS "createdAt",
                COALESCE(
                  (SELECT json_agg(json_build_object('role', m.role, 'content', m.content) ORDER BY m.created_at)
                   FROM message m WHERE m.conversation_id = d.conversation_id),
                  '[]'
                ) AS messages
         FROM cv_download d
         WHERE d.company_page_id = $1
         ORDER BY d.created_at DESC`,
        [pageId],
      );
      return rows as ListedDownload[];
    },
  };
}

async function main(): Promise<void> {
  const input = process.argv[2];
  if (!input) throw new Error("Usage: pnpm company:cvs <link or path>");
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url) throw new Error("MIGRATION_DATABASE_URL is not set");

  const pool = new Pool({ connectionString: url });
  try {
    console.log(await showCompanyCvs(neonReader(pool), input));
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
