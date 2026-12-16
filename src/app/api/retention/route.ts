import { createHash, timingSafeEqual } from "node:crypto";
import { getEnv } from "@/config/env";
import { getDatabase } from "@/server/database";
import { deleteExpiredData } from "@/server/retention";

// Hashing first gives equal-length buffers, so the comparison never leaks length.
function matchesBearer(header: string | null, secret: string): boolean {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(header ?? ""), digest(`Bearer ${secret}`));
}

// Called daily by the Vercel cron in vercel.json, which sends the CRON_SECRET bearer token.
export async function GET(request: Request): Promise<Response> {
  if (
    !matchesBearer(request.headers.get("authorization"), getEnv().CRON_SECRET)
  ) {
    return new Response("Unauthorized", { status: 401 });
  }
  try {
    return Response.json(await deleteExpiredData(getDatabase()));
  } catch (error) {
    // Name only: database messages can echo query values.
    console.error(
      "retention failed",
      error instanceof Error ? error.name : "unknown",
    );
    return new Response("Retention failed", { status: 500 });
  }
}
