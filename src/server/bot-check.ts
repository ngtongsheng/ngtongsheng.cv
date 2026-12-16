import "server-only";
import { z } from "zod";

const SITEVERIFY_URL =
  "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const VERIFY_TIMEOUT_MS = 10_000;

// Turnstile tokens are at most 2048 characters.
export const botCheckRequestSchema = z.strictObject({
  token: z.string().min(1).max(2048),
  // The route segments of a company link, checked against the database. Only the public page omits it.
  link: z
    .strictObject({ company: z.string().max(64), role: z.string().max(64) })
    .optional(),
  // The first check on a page load. The page shows a fresh chat, so the model must not see an older conversation.
  newConversation: z.boolean().optional(),
});

const siteverifyResponse = z.object({
  success: z.boolean(),
  hostname: z.string().optional(),
});

export type BotCheck = {
  token: string;
  secret: string;
  /** The site's own hostname. A token solved on another site is refused. */
  hostname: string;
  fetch?: typeof fetch;
};

/**
 * Asks Cloudflare whether the Turnstile token is genuine. Cloudflare spends the token, so a replay fails.
 * Any doubt (network error, odd reply, wrong hostname) is a failed check.
 */
export async function passesBotCheck({
  token,
  secret,
  hostname,
  fetch: send = fetch,
}: BotCheck): Promise<boolean> {
  try {
    const response = await send(SITEVERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret, response: token }),
      signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
    });
    if (!response.ok) return false;
    const result = siteverifyResponse.safeParse(await response.json());
    return (
      result.success && result.data.success && result.data.hostname === hostname
    );
  } catch (error) {
    console.error(
      "bot check failed",
      error instanceof Error ? error.name : "unknown",
    );
    return false;
  }
}
