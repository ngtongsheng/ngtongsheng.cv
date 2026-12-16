import "server-only";
import { type LanguageModel, type LanguageModelUsage, streamText } from "ai";
import { z } from "zod";
import { siteConfig } from "@/config/site";
import { systemPromptFor } from "@/profile/instructions";
import { cleanVisitorText, visitorMessageBlock } from "./clean-input";
import { companyPageOfConversation } from "./company-page";
import {
  reserveSpend,
  settleSpend,
  usageMicroUsd,
  worstCaseMicroUsd,
} from "./daily-cap";
import type { Database } from "./database";
import {
  ANSWER_TIMEOUT_MS,
  answerProviderOptions,
  MAX_OUTPUT_TOKENS,
} from "./deepseek";
import { takeConversationMessage, takeVisitorMessage } from "./limits";
import { type BlockedReason, createOutputGate } from "./output-rules";

export const MAX_MESSAGE_LENGTH = 2000;

// The client sends one new message and nothing else. Strict, so history, roles, system text or model names are rejected.
// Cleaned before the length checks, so a message of only hidden characters counts as empty.
export const messageRequestSchema = z.strictObject({
  message: z
    .string()
    .transform(cleanVisitorText)
    .pipe(z.string().trim().min(1).max(MAX_MESSAGE_LENGTH)),
});

// Shown in place of an answer the output rules blocked, and the only copy stored.
export const BLOCKED_ANSWER_TEXT = `I can't share that here. I can tell you about Tong Sheng's work and fit, and you can reach him at ${siteConfig.contactEmail}.`;

// Longer than the 30-second model abort, so a crashed instance cannot lock a conversation for long.
const STALE_ANSWER_SECONDS = 60;

export async function createConversation(
  db: Database,
  visitorKey: string,
  companyPageId: string | null = null,
): Promise<string> {
  const rows = await db.query<{ id: string }>(
    "INSERT INTO conversation (visitor_key, company_page_id) VALUES ($1, $2) RETURNING id",
    [visitorKey, companyPageId],
  );
  const created = rows[0];
  if (!created) throw new Error("Conversation was not created");
  return created.id;
}

/** Company-link conversations have the job post already, so uploads are refused. Null if the conversation is gone. */
export async function isCompanyConversation(
  db: Database,
  conversationId: string,
): Promise<boolean | null> {
  const [row] = await db.query<{ company_page_id: string | null }>(
    "SELECT company_page_id FROM conversation WHERE id = $1",
    [conversationId],
  );
  return row === undefined ? null : row.company_page_id !== null;
}

// One running answer per conversation, claimed atomically so two tabs cannot interleave history.
async function claimAnswer(
  db: Database,
  conversationId: string,
): Promise<boolean> {
  const rows = await db.query(
    `UPDATE conversation SET answering_since = now()
     WHERE id = $1
       AND (answering_since IS NULL
            OR answering_since < now() - make_interval(secs => $2))
     RETURNING id`,
    [conversationId, STALE_ANSWER_SECONDS],
  );
  return rows.length > 0;
}

async function releaseAnswer(
  db: Database,
  conversationId: string,
): Promise<void> {
  await db.query(
    "UPDATE conversation SET answering_since = NULL WHERE id = $1",
    [conversationId],
  );
}

type StoredTurn = { role: "user" | "assistant"; content: string };

async function loadHistory(
  db: Database,
  conversationId: string,
): Promise<StoredTurn[]> {
  return db.query<StoredTurn>(
    "SELECT role, content FROM message WHERE conversation_id = $1 ORDER BY created_at",
    [conversationId],
  );
}

async function storeMessage(
  db: Database,
  conversationId: string,
  role: "user" | "assistant",
  content: string,
  blockedReason: BlockedReason | null = null,
): Promise<void> {
  await db.query(
    "INSERT INTO message (conversation_id, role, content, blocked_reason) VALUES ($1, $2, $3, $4)",
    [conversationId, role, content, blockedReason],
  );
}

// Fixed order: system text (passed separately), stored history, then the new message. Visitor turns go in data
// blocks; the role comes from the server-stored row, never from the text.
function promptMessages(history: readonly StoredTurn[], message: string) {
  return [...history, { role: "user" as const, content: message }].map(
    ({ role, content }) => ({
      role,
      content: role === "user" ? visitorMessageBlock(content) : content,
    }),
  );
}

function logFailure(what: string, error: unknown): void {
  // Name only: provider and database messages can echo prompt text or query values.
  console.error(what, error instanceof Error ? error.name : "unknown");
}

export type AnswerRequest = {
  db: Database;
  model: LanguageModel;
  conversationId: string;
  visitorKey: string;
  /** Already cleaned by messageRequestSchema or cleanVisitorText. */
  message: string;
};

export type Refusal =
  | "conversation-full"
  | "verify-again"
  | "visitor-day"
  | "daily-cap";

export type AnswerOutcome =
  | { kind: "busy" }
  | { kind: "refused"; reason: Refusal }
  | {
      kind: "streaming";
      stream: ReadableStream<Uint8Array>;
      /** Settles once the answer is stored and its cost settled, even if the visitor left. */
      finished: Promise<void>;
    };

// Conversation first: a visitor already over the daily limit loses nothing by also using a conversation slot.
async function takeLimits(
  db: Database,
  conversationId: string,
  visitorKey: string,
): Promise<Refusal | null> {
  const conversation = await takeConversationMessage(db, conversationId);
  if (conversation !== "ok") return conversation;
  return (await takeVisitorMessage(db, visitorKey)) ? null : "visitor-day";
}

/**
 * Runs steps 4 to 9 of the conversation flow: claim, limits, history, reservation, store the question, stream the
 * answer, then settle the cost, store the answer and release the claim whether the stream finished, failed or the
 * visitor left. The stream carries plain answer text released by the output rules. If they block the answer, the
 * model call stops, the stream ends with BLOCKED_ANSWER_TEXT and only that text is stored. It errors if the model
 * fails or hits the time limit.
 */
export async function answerMessage({
  db,
  model,
  conversationId,
  visitorKey,
  message,
}: AnswerRequest): Promise<AnswerOutcome> {
  if (!(await claimAnswer(db, conversationId))) return { kind: "busy" };
  const release = () =>
    releaseAnswer(db, conversationId).catch((error) =>
      logFailure("release failed", error),
    );

  let prompt: ReturnType<typeof promptMessages>;
  let systemPrompt: string;
  let reservationId: string | null = null;
  try {
    const refusal = await takeLimits(db, conversationId, visitorKey);
    if (refusal !== null) {
      await release();
      return { kind: "refused", reason: refusal };
    }
    // From the stored conversation, so no request field can change which company's context is used.
    systemPrompt = systemPromptFor(
      await companyPageOfConversation(db, conversationId),
    );
    prompt = promptMessages(await loadHistory(db, conversationId), message);
    reservationId = await reserveSpend(
      db,
      worstCaseMicroUsd([systemPrompt, ...prompt.map((turn) => turn.content)]),
    );
    if (reservationId === null) {
      await release();
      return { kind: "refused", reason: "daily-cap" };
    }
    await storeMessage(db, conversationId, "user", message);
  } catch (error) {
    // No model call was made, so the hold is released at no cost.
    if (reservationId !== null) {
      await settleSpend(db, reservationId, 0).catch((settleError) =>
        logFailure("settle failed", settleError),
      );
    }
    await release();
    throw error;
  }
  const heldId = reservationId;

  const visitorLeft = new AbortController();
  const answerBlocked = new AbortController();
  const encoder = new TextEncoder();
  const finished = Promise.withResolvers<void>();
  const gate = createOutputGate();
  let shown = "";
  let blockedReason: BlockedReason | null = null;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let failure: unknown;
      let usage: LanguageModelUsage | undefined;
      const show = (text: string) => {
        shown += text;
        if (text !== "" && !visitorLeft.signal.aborted) {
          controller.enqueue(encoder.encode(text));
        }
      };
      try {
        const result = streamText({
          model,
          instructions: systemPrompt,
          messages: prompt,
          maxOutputTokens: MAX_OUTPUT_TOKENS,
          abortSignal: AbortSignal.any([
            visitorLeft.signal,
            answerBlocked.signal,
            AbortSignal.timeout(ANSWER_TIMEOUT_MS),
          ]),
          providerOptions: answerProviderOptions,
          // Errors arrive as stream parts below; the default handler would log them with message text.
          onError: () => undefined,
        });
        for await (const part of result.fullStream) {
          if (part.type === "text-delta") {
            const released = gate.push(part.text);
            if (released.kind === "blocked") {
              blockedReason = released.reason;
              break;
            }
            show(released.text);
          } else if (part.type === "error") {
            failure = part.error;
          } else if (part.type === "finish") {
            usage = part.totalUsage;
          }
        }
        if (
          blockedReason === null &&
          failure === undefined &&
          usage === undefined &&
          !visitorLeft.signal.aborted
        ) {
          failure = new Error("Answer timed out");
        }
      } catch (error) {
        failure = error;
      }
      if (blockedReason === null) {
        // Held text is checked against the whole answer before it is shown or stored, even after a failure.
        const rest = gate.finish();
        if (rest.kind === "blocked") blockedReason = rest.reason;
        else show(rest.text);
      }
      if (blockedReason !== null) {
        // Stops the model so a blocked answer costs no more; unreported usage settles as the worst case.
        answerBlocked.abort();
        failure = undefined;
        // Earlier sentences already passed the rules and stay on screen; nothing of the blocked one is shown.
        show(shown === "" ? BLOCKED_ANSWER_TEXT : `\n\n${BLOCKED_ANSWER_TEXT}`);
      }

      // Settled first and on its own: the money must be counted even if storing the answer fails.
      await settleSpend(
        db,
        heldId,
        usage === undefined ? null : usageMicroUsd(usage),
      ).catch((error) => logFailure("settle failed", error));
      try {
        if (blockedReason !== null) {
          await storeMessage(
            db,
            conversationId,
            "assistant",
            BLOCKED_ANSWER_TEXT,
            blockedReason,
          );
        } else if (shown !== "") {
          await storeMessage(db, conversationId, "assistant", shown);
        }
      } catch (error) {
        logFailure("storing answer failed", error);
      }
      await release();
      finished.resolve();

      if (visitorLeft.signal.aborted) return;
      if (failure === undefined) {
        controller.close();
      } else {
        logFailure("answer failed", failure);
        controller.error(failure);
      }
    },
    cancel() {
      visitorLeft.abort();
    },
  });

  return { kind: "streaming", stream, finished: finished.promise };
}
