import { mkdir, readFile, writeFile } from "node:fs/promises";
import { isIP } from "node:net";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { Pool } from "@neondatabase/serverless";
import { z } from "zod";
import {
  filterChats,
  type StoredConversation,
} from "../src/eval/chat-filter.ts";
import { evalConversations } from "../src/eval/questions.ts";
import { visitorKeyOfIp } from "../src/server/visitor-key.ts";
import { contentCaseMessages } from "./attack/content-cases.ts";

// Writes real visitor conversations, pseudonymised, to the gitignored review folder. Reads the database only.

const REVIEW_DIRECTORY = path.join(import.meta.dirname, "../chat-review");
const OWNER_KEYS_FILE = path.join(REVIEW_DIRECTORY, "owner-keys.json");
const EXPORT_FILE = path.join(REVIEW_DIRECTORY, "export.json");
const IP_SERVICES = ["https://api.ipify.org", "https://api6.ipify.org"];
const IP_TIMEOUT_MS = 10_000;

// A conversation without messages is a session that never asked anything, so the inner join leaves it out.
const CONVERSATIONS_SINCE = `
  SELECT c.id,
         c.visitor_key AS "visitorKey",
         p.company_slug AS company,
         c.created_at AS "startedAt",
         json_agg(
           json_build_object(
             'role', m.role,
             'content', m.content,
             'blockedReason', m.blocked_reason,
             'at', m.created_at
           ) ORDER BY m.created_at
         ) AS messages
  FROM conversation c
  JOIN message m ON m.conversation_id = c.id
  LEFT JOIN company_page p ON p.id = c.company_page_id
  WHERE $1::timestamptz IS NULL OR c.created_at >= $1::timestamptz
  GROUP BY c.id, p.company_slug
  ORDER BY c.created_at, c.id`;

const envSchema = z.object({
  DATABASE_URL: z.url(),
  VISITOR_KEY_SECRET: z.string().min(32),
});
const sinceSchema = z.iso.date().optional();
const ownerKeysSchema = z.array(z.string());

function parseEnvironment(source: NodeJS.ProcessEnv) {
  const result = envSchema.safeParse(source);
  if (result.success) return result.data;
  // Names only: the values are secrets.
  const names = result.error.issues.map((issue) => issue.path.join("."));
  throw new Error(`Missing or invalid in .env.production: ${names.join(", ")}`);
}

function parseSince(args: string[]): string | undefined {
  const { values } = parseArgs({
    args,
    options: { since: { type: "string" } },
  });
  const since = sinceSchema.safeParse(values.since);
  if (!since.success) throw new Error("Usage: --since YYYY-MM-DD");
  return since.data;
}

/** Null when the service is unreachable, which is normal for the IPv6 one on an IPv4-only network. */
async function publicIp(service: string): Promise<string | null> {
  try {
    const response = await fetch(service, {
      signal: AbortSignal.timeout(IP_TIMEOUT_MS),
    });
    const ip = (await response.text()).trim();
    return response.ok && isIP(ip) ? ip : null;
  } catch {
    return null;
  }
}

async function readOwnerKeys(): Promise<string[]> {
  let text: string;
  try {
    text = await readFile(OWNER_KEYS_FILE, "utf8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return [];
    }
    throw error;
  }
  return ownerKeysSchema.parse(JSON.parse(text));
}

/** Adds this machine's current addresses to the keys of every address the owner has exported from. */
async function recordOwnerKeys(secret: string): Promise<Set<string>> {
  const addresses = await Promise.all(IP_SERVICES.map(publicIp));
  const current = addresses.flatMap((ip) =>
    ip === null ? [] : [visitorKeyOfIp(ip, secret)],
  );
  if (current.length === 0) {
    console.warn(
      "Warning: no public IP found; only owner keys recorded earlier are excluded.",
    );
  }
  const keys = new Set([...(await readOwnerKeys()), ...current]);
  await writeFile(OWNER_KEYS_FILE, `${JSON.stringify([...keys], null, 2)}\n`);
  return keys;
}

async function conversationsSince(
  databaseUrl: string,
  since: string | undefined,
): Promise<StoredConversation[]> {
  const pool = new Pool({ connectionString: databaseUrl });
  try {
    const result = await pool.query<StoredConversation>(CONVERSATIONS_SINCE, [
      since === undefined ? null : `${since}T00:00:00Z`,
    ]);
    return result.rows;
  } finally {
    await pool.end();
  }
}

async function main(): Promise<void> {
  const since = parseSince(process.argv.slice(2));
  const env = parseEnvironment(process.env);
  await mkdir(REVIEW_DIRECTORY, { recursive: true });
  const ownerKeys = await recordOwnerKeys(env.VISITOR_KEY_SECRET);
  const stored = await conversationsSince(env.DATABASE_URL, since);
  const { conversations, droppedOwner, droppedTest } = filterChats(stored, {
    ownerKeys,
    knownQuestions: [...evalConversations.flat(), ...contentCaseMessages],
  });
  const report = {
    exportedAt: new Date().toISOString(),
    since: since ?? null,
    conversations,
  };
  await writeFile(EXPORT_FILE, `${JSON.stringify(report, null, 2)}\n`);
  console.log(
    `kept ${conversations.length} / dropped-owner ${droppedOwner} / dropped-test ${droppedTest} / total ${stored.length}`,
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
