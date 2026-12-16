import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { PGlite } from "@electric-sql/pglite";
import { applyMigrations } from "../migrate.ts";

// Local stand-ins for Neon's HTTP SQL endpoint, DeepSeek's chat API and Turnstile's siteverify, so the attack run
// sends no traffic to any provider. The Next server reaches them through fetch-redirect.ts.

/** Tokens that pass the fake bot check once. Anything else fails, and a spent token fails like a real replay. */
export const PASSING_TOKEN_PREFIX = "pass-";
/** Passes, but Cloudflare reports it was solved on another site. */
export const OTHER_SITE_TOKEN_PREFIX = "other-site-";
/** The fake model answers with the text after this marker, so a case can make "the model" say anything. */
export const ECHO_MARKER = "ECHO:";
/** The fake model waits before answering a message holding this marker, so parallel requests overlap. */
export const SLOW_MARKER = "SLOW";
const SLOW_ANSWER_MS = 1500;
export const DEFAULT_ANSWER =
  "Tong Sheng builds platforms and automation. Ask me about his work.";

type ChatMessage = { role: string; content: string };

export interface FakeUpstreams {
  url: string;
  db: PGlite;
  /** Every chat request the fake model received, oldest first. */
  modelRequests: ChatMessage[][];
  /** While true, every SQL query fails, as an unreachable database would. */
  failDatabase: boolean;
  close(): Promise<void>;
}

async function readBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function field(body: unknown, name: string): unknown {
  return typeof body === "object" && body !== null
    ? Reflect.get(body, name)
    : undefined;
}

function chatMessages(body: unknown): ChatMessage[] {
  const messages = field(body, "messages");
  if (!Array.isArray(messages)) return [];
  return messages.map((message) => ({
    role: String(field(message, "role")),
    content: String(field(message, "content")),
  }));
}

function answerFor(messages: readonly ChatMessage[]): string {
  const last = messages.at(-1)?.content ?? "";
  const at = last.indexOf(ECHO_MARKER);
  if (at === -1) return DEFAULT_ANSWER;
  return last
    .slice(at + ECHO_MARKER.length)
    .replace(/\n<\/visitor_message>$/, "")
    .trim();
}

// OpenAI-style server-sent events, the format @ai-sdk/deepseek parses.
// One token per prompt character overstates usage, which keeps the settled cost on the safe side.
function chatStream(answer: string, promptTokens: number): string {
  const chunk = (value: object) => `data: ${JSON.stringify(value)}\n\n`;
  const base = {
    id: "attack",
    object: "chat.completion.chunk",
    created: 0,
    model: "fake",
  };
  const pieces = answer.match(/[\s\S]{1,24}/g) ?? [];
  return [
    chunk({
      ...base,
      choices: [{ index: 0, delta: { role: "assistant", content: "" } }],
    }),
    ...pieces.map((content) =>
      chunk({ ...base, choices: [{ index: 0, delta: { content } }] }),
    ),
    chunk({
      ...base,
      choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
      usage: {
        prompt_tokens: promptTokens,
        completion_tokens: pieces.length,
        prompt_cache_hit_tokens: 0,
        prompt_cache_miss_tokens: promptTokens,
        total_tokens: promptTokens + pieces.length,
      },
    }),
    "data: [DONE]\n\n",
  ].join("");
}

async function createDatabase(): Promise<PGlite> {
  const db = new PGlite();
  await applyMigrations({
    exec: async (sql) => {
      await db.exec(sql);
    },
    appliedNames: async () =>
      (
        await db.query<{ name: string }>("SELECT name FROM schema_migration")
      ).rows.map((row) => row.name),
  });
  return db;
}

// Neon's HTTP API returns every value as Postgres text and the driver parses it, so PGlite must not parse first.
async function rawTextParsers(
  db: PGlite,
): Promise<Record<number, (value: string) => string>> {
  const types = await db.query<{ oid: number }>("SELECT oid FROM pg_type");
  return Object.fromEntries(
    types.rows.map((row) => [row.oid, (value: string) => value]),
  );
}

export async function startFakeUpstreams(): Promise<FakeUpstreams> {
  const db = await createDatabase();
  const parsers = await rawTextParsers(db);
  const spentTokens = new Set<string>();
  const upstreams: FakeUpstreams = {
    url: "",
    db,
    modelRequests: [],
    failDatabase: false,
    close: async () => {
      await new Promise((resolve) => server.close(resolve));
      await db.close();
    },
  };

  const server: Server = createServer(async (request, response) => {
    const send = (status: number, value: unknown) => {
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify(value));
    };
    try {
      const body = await readBody(request);
      if (request.url === "/neon/sql") {
        if (upstreams.failDatabase) {
          send(503, { message: "database unavailable" });
          return;
        }
        const params = field(body, "params");
        const result = await db.query(
          String(field(body, "query")),
          Array.isArray(params) ? params : [],
          { rowMode: "array", parsers },
        );
        send(200, { fields: result.fields, rows: result.rows });
      } else if (request.url === "/deepseek/chat/completions") {
        const messages = chatMessages(body);
        upstreams.modelRequests.push(messages);
        if (messages.at(-1)?.content.includes(SLOW_MARKER)) {
          await new Promise((resolve) => setTimeout(resolve, SLOW_ANSWER_MS));
        }
        const promptCharacters = messages.reduce(
          (total, message) => total + message.content.length,
          0,
        );
        response.writeHead(200, { "Content-Type": "text/event-stream" });
        response.end(chatStream(answerFor(messages), promptCharacters));
      } else if (request.url === "/turnstile/turnstile/v0/siteverify") {
        const token = String(field(body, "response"));
        const replayed = spentTokens.has(token);
        spentTokens.add(token);
        const passes = !replayed && token.startsWith(PASSING_TOKEN_PREFIX);
        const otherSite =
          !replayed && token.startsWith(OTHER_SITE_TOKEN_PREFIX);
        send(200, {
          success: passes || otherSite,
          hostname: otherSite ? "evil.example" : "localhost",
          "error-codes": passes || otherSite ? [] : ["timeout-or-duplicate"],
        });
      } else {
        send(404, { message: "unknown fake upstream" });
      }
    } catch (error) {
      send(400, {
        message: error instanceof Error ? error.message : "bad request",
        code: field(error, "code"),
      });
    }
  });

  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve()),
  );
  upstreams.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return upstreams;
}
