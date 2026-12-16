// Test-only stand-in for Cloudflare's siteverify, following its published test secret keys: `1x…AA` always passes,
// `2x…AA` always fails, and like production a token is spent on first use. Never import from app code.
export const PASSING_SECRET = "1x0000000000000000000000000000000AA";
export const FAILING_SECRET = "2x0000000000000000000000000000000AA";

export function fakeSiteverify(hostname: string): typeof fetch {
  const spent = new Set<string>();
  return async (_url, init) => {
    const body: unknown = JSON.parse(String(init?.body));
    const isObject = typeof body === "object" && body !== null;
    const secret = isObject && "secret" in body ? body.secret : undefined;
    const token = isObject && "response" in body ? String(body.response) : "";
    const replayed = spent.has(token);
    spent.add(token);
    if (secret === PASSING_SECRET && !replayed) {
      return Response.json({ success: true, hostname, "error-codes": [] });
    }
    return Response.json({
      success: false,
      "error-codes": [
        replayed ? "timeout-or-duplicate" : "invalid-input-response",
      ],
    });
  };
}
