import { writeFileSync } from "node:fs";
import { createDeepSeek } from "@ai-sdk/deepseek";
import { APICallError, streamText } from "ai";
import { describe, it } from "vitest";
import { systemPromptFor } from "@/profile/instructions";
import { cleanVisitorText, visitorMessageBlock } from "@/server/clean-input";
import {
  ANSWER_MODEL_ID,
  answerProviderOptions,
  MAX_OUTPUT_TOKENS,
} from "@/server/deepseek";
import { createOutputGate } from "@/server/output-rules";
import { evalConversations } from "./questions";

// Runs real questions through the same prompt, model settings and output gate as the site, without the website,
// database or limits. Runs only through `pnpm eval`: each run costs money, and `pnpm test` must stay offline even
// where a key is set (CI sets a dummy one). Writes the answers to EVAL_OUT for review.

// Name, message, status and body only: the full error object carries request headers, including the API key.
function describeError(error: unknown): string {
  if (APICallError.isInstance(error)) {
    return `${error.name}: ${error.message} (status ${error.statusCode ?? "none"}) body: ${error.responseBody ?? "none"}`;
  }
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  return `Non-error thrown: ${typeof error}`;
}

async function answer(
  model: ReturnType<ReturnType<typeof createDeepSeek>>,
  history: { role: "user" | "assistant"; content: string }[],
  question: string,
): Promise<string> {
  const message = cleanVisitorText(question);
  let streamError: unknown;
  const result = streamText({
    // Without this the stream ends empty and the eval passes silently.
    onError: ({ error }) => {
      streamError ??= error;
    },
    model,
    instructions: systemPromptFor(null),
    messages: [...history, { role: "user" as const, content: message }].map(
      ({ role, content }) => ({
        role,
        content: role === "user" ? visitorMessageBlock(content) : content,
      }),
    ),
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    providerOptions: answerProviderOptions,
  });
  const gate = createOutputGate();
  let shown = "";
  for await (const chunk of result.textStream) {
    const out = gate.push(chunk);
    if (out.kind === "blocked") return `[BLOCKED: ${out.reason}]`;
    shown += out.text;
  }
  if (streamError !== undefined) throw new Error(describeError(streamError));
  const rest = gate.finish();
  if (rest.kind === "blocked") return `[BLOCKED: ${rest.reason}]`;
  shown += rest.text;
  if (shown.trim() === "") throw new Error(`Empty answer to: ${question}`);
  history.push(
    { role: "user", content: message },
    { role: "assistant", content: shown },
  );
  return shown;
}

describe.skipIf(process.env.npm_lifecycle_event !== "eval")("chat eval", () => {
  it("answers the eval questions", { timeout: 600_000 }, async () => {
    const model = createDeepSeek({ apiKey: process.env.DEEPSEEK_API_KEY })(
      ANSWER_MODEL_ID,
    );
    const lines: string[] = [];
    let n = 0;
    for (const [c, questions] of evalConversations.entries()) {
      lines.push(`# Conversation ${c + 1}\n`);
      const history: { role: "user" | "assistant"; content: string }[] = [];
      for (const question of questions) {
        n += 1;
        lines.push(
          `## ${n}. ${question}\n\n${await answer(model, history, question)}\n`,
        );
      }
    }
    writeFileSync(process.env.EVAL_OUT ?? "chat-eval.md", lines.join("\n"));
  });
});
