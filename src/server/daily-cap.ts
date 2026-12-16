import "server-only";
import type { LanguageModelUsage } from "ai";
import type { Database } from "./database";
import { MAX_OUTPUT_TOKENS, PRICE_USD_PER_MILLION_TOKENS } from "./deepseek";

export const DAILY_CAP_USD = 1;
// Five times the 30-second model abort: a reservation this old belongs to an instance that died mid-answer.
const STALE_RESERVATION_SECONDS = 5 * 60;
// Chat-template tokens DeepSeek adds around each message.
const TOKENS_PER_MESSAGE = 16;

// Amounts travel as whole micro-dollars (divided by 1000000 in SQL): tokens times the price per million tokens
// is already in micro-dollars, and integers avoid floating-point drift before Postgres numeric takes over.

/**
 * Most a call can cost before it is made. Every token covers at least one UTF-8 byte, so the byte count bounds
 * the input tokens, all priced as cache misses, plus the full output budget.
 */
export function worstCaseMicroUsd(promptTexts: readonly string[]): number {
  const inputTokens = promptTexts.reduce(
    (total, text) =>
      total + Buffer.byteLength(text, "utf8") + TOKENS_PER_MESSAGE,
    0,
  );
  return Math.ceil(
    inputTokens * PRICE_USD_PER_MILLION_TOKENS.inputCacheMiss +
      MAX_OUTPUT_TOKENS * PRICE_USD_PER_MILLION_TOKENS.output,
  );
}

/** Cost from the provider-reported usage, or null when the provider reported none. */
export function usageMicroUsd(usage: LanguageModelUsage): number | null {
  const { inputTokens, outputTokens } = usage;
  if (inputTokens === undefined || outputTokens === undefined) return null;
  const cacheRead = Math.min(
    usage.inputTokenDetails.cacheReadTokens ?? 0,
    inputTokens,
  );
  return Math.ceil(
    (inputTokens - cacheRead) * PRICE_USD_PER_MILLION_TOKENS.inputCacheMiss +
      cacheRead * PRICE_USD_PER_MILLION_TOKENS.inputCacheHit +
      outputTokens * PRICE_USD_PER_MILLION_TOKENS.output,
  );
}

// Moves reservations nobody settled into spent, so a crash still counts against the cap.
async function settleStaleReservations(db: Database): Promise<void> {
  await db.query(
    `WITH stale AS (
       DELETE FROM spend_reservation
       WHERE created_at < now() - make_interval(secs => $1)
       RETURNING day, reserved_usd
     ), totals AS (
       SELECT day, sum(reserved_usd) AS amount FROM stale GROUP BY day
     )
     UPDATE daily_spend AS d
     SET reserved_usd = d.reserved_usd - t.amount,
         spent_usd = d.spent_usd + t.amount
     FROM totals AS t
     WHERE d.day = t.day`,
    [STALE_RESERVATION_SECONDS],
  );
}

/**
 * Holds the worst-case cost against today's (UTC) cap. The check and the hold are one UPDATE, so concurrent
 * requests can never hold more than the cap between them. Returns the reservation id, or null when over cap.
 */
export async function reserveSpend(
  db: Database,
  microUsd: number,
): Promise<string | null> {
  const day = new Date().toISOString().slice(0, 10);
  await settleStaleReservations(db);
  await db.query(
    "INSERT INTO daily_spend (day) VALUES ($1) ON CONFLICT (day) DO NOTHING",
    [day],
  );
  const rows = await db.query<{ id: string }>(
    `WITH held AS (
       UPDATE daily_spend
       SET reserved_usd = reserved_usd + $2::numeric / 1000000
       WHERE day = $1
         AND spent_usd + reserved_usd + $2::numeric / 1000000 <= $3
       RETURNING day
     )
     INSERT INTO spend_reservation (day, reserved_usd)
     SELECT day, $2::numeric / 1000000 FROM held
     RETURNING id`,
    [day, microUsd, DAILY_CAP_USD],
  );
  return rows[0]?.id ?? null;
}

/**
 * Replaces the hold with the real cost; with no reported usage the whole hold counts as spent.
 * Settling twice, or after the hold went stale, changes nothing.
 */
export async function settleSpend(
  db: Database,
  reservationId: string,
  microUsd: number | null,
): Promise<void> {
  await db.query(
    `WITH released AS (
       DELETE FROM spend_reservation WHERE id = $1 RETURNING day, reserved_usd
     )
     UPDATE daily_spend AS d
     SET reserved_usd = d.reserved_usd - r.reserved_usd,
         spent_usd = d.spent_usd + coalesce($2::numeric / 1000000, r.reserved_usd)
     FROM released AS r
     WHERE d.day = r.day`,
    [reservationId, microUsd],
  );
}
