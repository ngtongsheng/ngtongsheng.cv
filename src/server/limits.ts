import "server-only";
import type { Database } from "./database";

export const MESSAGES_PER_CONVERSATION = 20;
export const MESSAGES_PER_VISITOR_PER_DAY = 40;
export const MESSAGES_PER_BOT_CHECK = 10;
export const SESSIONS_PER_VISITOR_PER_HOUR = 10;
export const PDFS_PER_VISITOR_PER_DAY = 5;
export const TAILORED_CVS_PER_VISITOR_PER_DAY = 3;

type Window = "hour" | "day";

/**
 * Counts one use against a windowed limit in a single atomic upsert, so concurrent requests on different
 * serverless instances cannot both take the last slot. False when the limit is already reached.
 */
async function takeFromWindow(
  db: Database,
  key: string,
  window: Window,
  limit: number,
): Promise<boolean> {
  const rows = await db.query(
    `INSERT INTO usage_counter (key, window_start, count)
     VALUES ($1, date_trunc($2, now(), 'UTC'), 1)
     ON CONFLICT (key, window_start)
       DO UPDATE SET count = usage_counter.count + 1
       WHERE usage_counter.count < $3
     RETURNING count`,
    [key, window, limit],
  );
  return rows.length > 0;
}

export function takeVisitorMessage(
  db: Database,
  visitorKey: string,
): Promise<boolean> {
  return takeFromWindow(
    db,
    `message:${visitorKey}`,
    "day",
    MESSAGES_PER_VISITOR_PER_DAY,
  );
}

// Taken before parsing, so a file that fails to parse still counts: parsing is the costly part.
export function takeVisitorPdf(
  db: Database,
  visitorKey: string,
): Promise<boolean> {
  return takeFromWindow(
    db,
    `pdf:${visitorKey}`,
    "day",
    PDFS_PER_VISITOR_PER_DAY,
  );
}

// Only tailored CVs count: the default CV makes no model call.
export function takeVisitorTailoredCv(
  db: Database,
  visitorKey: string,
): Promise<boolean> {
  return takeFromWindow(
    db,
    `cv:${visitorKey}`,
    "day",
    TAILORED_CVS_PER_VISITOR_PER_DAY,
  );
}

export function takeSessionStart(
  db: Database,
  visitorKey: string,
): Promise<boolean> {
  return takeFromWindow(
    db,
    `session:${visitorKey}`,
    "hour",
    SESSIONS_PER_VISITOR_PER_HOUR,
  );
}

export type ConversationLimit = "ok" | "conversation-full" | "verify-again";

/** Counts one message against the conversation and the bot check, atomically. */
export async function takeConversationMessage(
  db: Database,
  conversationId: string,
): Promise<ConversationLimit> {
  const taken = await db.query(
    `UPDATE conversation
     SET message_count = message_count + 1,
         messages_since_check = messages_since_check + 1
     WHERE id = $1 AND message_count < $2 AND messages_since_check < $3
     RETURNING id`,
    [conversationId, MESSAGES_PER_CONVERSATION, MESSAGES_PER_BOT_CHECK],
  );
  if (taken.length > 0) return "ok";
  // Only picks which plain message to show; the refusal itself was decided atomically above.
  const [row] = await db.query<{ message_count: number }>(
    "SELECT message_count FROM conversation WHERE id = $1",
    [conversationId],
  );
  // A conversation that no longer exists also needs a new session, which the bot check creates.
  return row !== undefined && row.message_count >= MESSAGES_PER_CONVERSATION
    ? "conversation-full"
    : "verify-again";
}

/** A passed bot check on an existing conversation allows the next batch of messages. */
export async function recordBotCheck(
  db: Database,
  conversationId: string,
): Promise<boolean> {
  const rows = await db.query(
    "UPDATE conversation SET messages_since_check = 0 WHERE id = $1 RETURNING id",
    [conversationId],
  );
  return rows.length > 0;
}
