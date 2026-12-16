import "server-only";
import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.url(),
  DEEPSEEK_API_KEY: z.string().min(1),
  TURNSTILE_SECRET_KEY: z.string().min(1),
  SESSION_SECRET: z.string().min(32),
  VISITOR_KEY_SECRET: z.string().min(32),
  CRON_SECRET: z.string().min(32),
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().min(1),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const names = [
      ...new Set(result.error.issues.map((issue) => issue.path.join("."))),
    ];
    throw new Error(`Invalid environment: ${names.join(", ")}`);
  }
  return result.data;
}

let cached: Env | undefined;

// Lazy so `next build` runs without secrets; the first request that needs them validates.
export function getEnv(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
