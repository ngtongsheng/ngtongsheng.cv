import "server-only";

export function reply(
  status: number,
  error: string,
  extra: Record<string, unknown> = {},
): Response {
  return Response.json(
    { error, ...extra },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

// Reads at most maxBytes, so a chunked body with no Content-Length cannot be buffered whole.
export async function readLimitedBody(
  request: Request,
  maxBytes: number,
): Promise<Uint8Array | null> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > maxBytes || !request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  // A plain Uint8Array, not a Buffer, whose slice() would share memory.
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

export function isSameOrigin(request: Request): boolean {
  return request.headers.get("origin") === new URL(request.url).origin;
}

interface PostBodyRules {
  contentType: string;
  maxBytes: number;
  wrongTypeText: string;
  tooLargeText: string;
}

/**
 * The checks every visitor POST starts with: same origin, expected content type, size limit before any parsing.
 * Returns the raw bytes, or the response that refuses the request.
 */
export async function readPostBody(
  request: Request,
  rules: PostBodyRules,
): Promise<{ bytes: Uint8Array } | { refusal: Response }> {
  if (!isSameOrigin(request)) {
    return { refusal: reply(403, "Forbidden") };
  }
  if (!request.headers.get("content-type")?.startsWith(rules.contentType)) {
    return { refusal: reply(415, rules.wrongTypeText) };
  }
  const bytes = await readLimitedBody(request, rules.maxBytes);
  if (bytes === null) return { refusal: reply(413, rules.tooLargeText) };
  return { bytes };
}

/** `readPostBody` for JSON routes: returns the parsed JSON, or the response that refuses the request. */
export async function readJsonPost(
  request: Request,
  maxBytes: number,
): Promise<{ json: unknown } | { refusal: Response }> {
  const body = await readPostBody(request, {
    contentType: "application/json",
    maxBytes,
    wrongTypeText: "Send JSON",
    tooLargeText: "Message too large",
  });
  if ("refusal" in body) return body;
  try {
    return { json: JSON.parse(new TextDecoder().decode(body.bytes)) };
  } catch {
    return { refusal: reply(400, "Invalid message") };
  }
}
