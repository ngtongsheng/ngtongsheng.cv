import { type NextRequest, NextResponse } from "next/server";

const TURNSTILE_ORIGIN = "https://challenges.cloudflare.com";

export function buildContentSecurityPolicy(
  nonce: string,
  isDev: boolean,
): string {
  // React needs eval in dev only (server stack traces in the browser); production never does.
  const devEval = isDev ? " 'unsafe-eval'" : "";
  return [
    "default-src 'self'",
    // strict-dynamic lets the nonced Next scripts and the Turnstile loader pull in their own chunks.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' ${TURNSTILE_ORIGIN}${devEval}`,
    `style-src 'self' 'nonce-${nonce}'${isDev ? " 'unsafe-inline'" : ""}`,
    "img-src 'self' blob: data:",
    "font-src 'self'",
    `connect-src 'self' ${TURNSTILE_ORIGIN}`,
    `frame-src ${TURNSTILE_ORIGIN}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export function proxy(request: NextRequest): NextResponse {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = buildContentSecurityPolicy(
    nonce,
    process.env.NODE_ENV === "development",
  );

  // Next reads the nonce from the request's CSP header and stamps it on its own scripts and styles.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("Content-Security-Policy", policy);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = {
  // Hashed static files, the icon and the scene files need no policy; pages and API replies get one.
  // Scene files are one folder down. `/scene/x` is a company link's shape, renders a page and stays in.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|scene/[^/]+/).*)"],
};
