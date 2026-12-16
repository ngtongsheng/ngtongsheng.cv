import "server-only";
import { createDeepSeek } from "@ai-sdk/deepseek";
import type { LanguageModel } from "ai";
import { getEnv } from "@/config/env";

// DeepSeek's docs (api-docs.deepseek.com/quick_start/pricing) name `deepseek-flash` as the V4 Flash slug.
// The older `deepseek-v4-flash` is still accepted but retired.
export const ANSWER_MODEL_ID = "deepseek-flash";
export const MAX_OUTPUT_TOKENS = 600;
export const ANSWER_TIMEOUT_MS = 30_000;

// USD per 1M tokens, peak-hour rates (off-peak is half). The higher published figure is recorded on purpose:
// the daily cap (task 06) must never undercount spend.
export const PRICE_USD_PER_MILLION_TOKENS = {
  inputCacheHit: 0.006,
  inputCacheMiss: 0.3,
  output: 1.2,
} as const;

export function getAnswerModel(): LanguageModel {
  return createDeepSeek({ apiKey: getEnv().DEEPSEEK_API_KEY })(ANSWER_MODEL_ID);
}

// Thinking mode is on by default for V4. It would spend the 600-token budget before the answer starts,
// and the answers here are short lookups in the profile.
export const answerProviderOptions = {
  deepseek: { thinking: { type: "disabled" } },
} as const;
