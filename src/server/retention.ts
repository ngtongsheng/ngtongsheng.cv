import "server-only";
import type { Database } from "@/server/database";

export const CONVERSATION_RETENTION_DAYS = 90;
// Counters only matter inside their limit window (an hour or a day).
const COUNTER_RETENTION_DAYS = 2;

export interface RetentionResult {
  conversationsDeleted: number;
  cvDownloadsDeleted: number;
  countersDeleted: number;
}

type DeletedCount = { deleted: number };

// Messages go with their conversation through ON DELETE CASCADE.
export async function deleteExpiredData(
  db: Database,
): Promise<RetentionResult> {
  const [conversations] = await db.query<DeletedCount>(
    `WITH removed AS (
       DELETE FROM conversation
       WHERE created_at < now() - make_interval(days => $1)
       RETURNING 1
     ) SELECT count(*)::int AS deleted FROM removed`,
    [CONVERSATION_RETENTION_DAYS],
  );
  // Same age limit as the chats they were tailored from.
  const [cvDownloads] = await db.query<DeletedCount>(
    `WITH removed AS (
       DELETE FROM cv_download
       WHERE created_at < now() - make_interval(days => $1)
       RETURNING 1
     ) SELECT count(*)::int AS deleted FROM removed`,
    [CONVERSATION_RETENTION_DAYS],
  );
  const [counters] = await db.query<DeletedCount>(
    `WITH removed AS (
       DELETE FROM usage_counter
       WHERE window_start < now() - make_interval(days => $1)
       RETURNING 1
     ) SELECT count(*)::int AS deleted FROM removed`,
    [COUNTER_RETENTION_DAYS],
  );
  return {
    conversationsDeleted: conversations?.deleted ?? 0,
    cvDownloadsDeleted: cvDownloads?.deleted ?? 0,
    countersDeleted: counters?.deleted ?? 0,
  };
}
