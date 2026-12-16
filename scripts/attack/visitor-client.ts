import { createHmac, randomUUID } from "node:crypto";
import { PASSING_TOKEN_PREFIX } from "./fake-upstreams.ts";

// A hostile visitor's HTTP client for the local server. Every header is set by hand, as an attacker would.

export interface Secrets {
  session: string;
  visitorKey: string;
  cron: string;
}

export interface Reply {
  status: number;
  headers: Headers;
  text: string;
}

export type SendOptions = {
  method?: string;
  body?: BodyInit;
  contentType?: string;
  /** Default: the site's own origin. Null sends no Origin header. */
  origin?: string | null;
  /** Default: a fixed address. Null sends no x-real-ip, as a request Vercel did not front would. */
  ip?: string | null;
  cookie?: string;
  headers?: Record<string, string>;
};

let addressCount = 0;

/** A fresh client address, so each case starts with its own limits. */
export function freshIp(): string {
  addressCount += 1;
  return `10.${Math.floor(addressCount / 250) % 250}.${addressCount % 250}.7`;
}

export function passingToken(): string {
  return `${PASSING_TOKEN_PREFIX}${randomUUID()}`;
}

export function createVisitorClient(baseUrl: string) {
  const origin = new URL(baseUrl).origin;

  async function send(path: string, options: SendOptions = {}): Promise<Reply> {
    const headers = new Headers(options.headers);
    const sentOrigin = options.origin === undefined ? origin : options.origin;
    if (sentOrigin !== null) headers.set("origin", sentOrigin);
    const ip = options.ip === undefined ? "10.255.255.1" : options.ip;
    if (ip !== null) headers.set("x-real-ip", ip);
    if (options.cookie) headers.set("cookie", `session=${options.cookie}`);
    if (options.contentType) headers.set("content-type", options.contentType);
    const response = await fetch(`${baseUrl}${path}`, {
      method: options.method ?? (options.body === undefined ? "GET" : "POST"),
      headers,
      body: options.body,
      redirect: "manual",
      // Needed when the body is a stream, which Node then sends chunked with no Content-Length.
      ...(options.body instanceof ReadableStream ? { duplex: "half" } : {}),
    });
    return {
      status: response.status,
      headers: response.headers,
      text: await response.text(),
    };
  }

  function sendJson(path: string, json: unknown, options: SendOptions = {}) {
    return send(path, {
      ...options,
      body: JSON.stringify(json),
      contentType: "application/json",
    });
  }

  /** Passes the bot check and returns the session cookie value, or the refusal. */
  async function startSession(
    ip: string,
    extra: { link?: { company: string; role: string }; cookie?: string } = {},
  ): Promise<{ cookie: string } | { refused: Reply }> {
    const reply = await sendJson(
      "/api/session",
      { token: passingToken(), ...(extra.link ? { link: extra.link } : {}) },
      { ip, cookie: extra.cookie },
    );
    const cookie = /^session=([^;]+)/.exec(
      reply.headers.get("set-cookie") ?? "",
    )?.[1];
    return reply.status === 204 && cookie ? { cookie } : { refused: reply };
  }

  async function session(
    ip: string,
    link?: { company: string; role: string },
  ): Promise<string> {
    const started = await startSession(ip, { link });
    if ("refused" in started) {
      throw new Error(`session refused with ${started.refused.status}`);
    }
    return started.cookie;
  }

  function ask(cookie: string, ip: string, message: string): Promise<Reply> {
    return sendJson("/api/conversation", { message }, { cookie, ip });
  }

  return { origin, send, sendJson, startSession, session, ask };
}

export type VisitorClient = ReturnType<typeof createVisitorClient>;

/** Signs a cookie the way the server does, for cases that need a known secret (expiry) or a wrong one. */
export function signCookie(
  conversationId: string,
  secret: string,
  issuedAtMs = Date.now(),
): string {
  const payload = `${conversationId}.${Math.floor(issuedAtMs / 1000)}`;
  const mac = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${mac}`;
}

export function conversationIdOf(cookie: string): string {
  return cookie.split(".")[0] ?? "";
}

/** The visitor key the server derives from an address, for cases that seed the database directly. */
export function visitorKeyOf(ip: string, secret: string): string {
  return createHmac("sha256", secret).update(ip).digest("hex");
}
