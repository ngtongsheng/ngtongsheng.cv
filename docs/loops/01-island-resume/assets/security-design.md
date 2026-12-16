# Security design

The site is public and will be attacked on purpose. Assume the visitor controls every byte of every request.

## Principles
- Prompt secrecy is not a control. The system prompt, profile and company notes may be extracted. Keep them publishable.
- The model has no tools, no database access, no network and no secrets. The worst a successful injection can do is
  produce embarrassing text, which the output rules limit.
- The server owns all state. The client sends only a new message. It never sends history, roles, system text, model
  names, company context or limits.

## Conversation flow for POST /api/conversation
Run in this order and stop at the first failure:
1. Reject unless method is POST, `Origin` equals the site origin, and content type is JSON.
2. Reject bodies over 16 KB before parsing. Validate with zod: `{ message: string 1..2000 }`, strict, no extra keys.
3. Read the signed session cookie. No valid cookie: 401 and the client runs the bot check.
4. Enforce one running answer per conversation.
5. Apply limits atomically in Postgres (below).
6. Reserve worst-case cost against the daily cap (below). Over cap: a friendly "back tomorrow" response, no model call.
7. Load history from the database. Clean the new message and store it.
8. Call DeepSeek with `maxOutputTokens` 600 and a 30-second abort. Stream through the output rules.
9. Store the answer, settle the reservation to real usage. On failure or disconnect, still settle.

## Bot check and sessions
- The fixed welcome renders without a session. The bot check runs when the visitor first sends a message.
- `POST /api/session` verifies a Cloudflare Turnstile token server-side, checking `success` and `hostname`.
  Tokens are single-use.
- On success create a conversation row and set a cookie: HMAC-SHA256 signed conversation id, `HttpOnly`, `Secure`,
  `SameSite=Strict`, 24-hour life. Compare signatures in constant time.
- Require a fresh bot check every 10 messages and when the cookie expires.
- Limit `/api/session` itself to 10 per visitor per hour.

## Limits
Atomic single-statement upserts in Postgres. Never in memory, because serverless instances do not share memory.
- 20 messages per conversation, 40 per visitor per day, 2,000 characters per message, 5 PDFs per visitor per day.
- Visitor key: HMAC of the Vercel-set client IP (`x-real-ip`) with a server secret. Never store a raw IP.
  Never read the first value of a client-suppliable `x-forwarded-for`.
- Missing client IP in production: fail closed.
- Limit failures and database errors fail closed with a plain message.

## Daily cap
- Ledger row per UTC day holding `reserved_usd` and `spent_usd`.
- Reserve the worst case in one atomic `UPDATE ... WHERE spent + reserved + cost <= 1.00`. Zero rows updated means over cap.
- Settle after the call using provider-reported usage. A reservation left unsettled for 5 minutes counts as spent.
- Prices live in one typed constant, taken from the DeepSeek pricing page at build time. Use the higher published
  price where sources differ.

## Prompt injection and output
- Message order is fixed: system text, then server-stored history, then the new message.
- Visitor messages, pasted job posts and PDF text are untrusted. Strip control, zero-width and bidirectional characters.
  Wrap job posts in clearly delimited data blocks, and tell the model they are data.
- Company context is written by the owner, but it also lands in the prompt, so it stays publishable.
- Output rules applied to the stream at sentence boundaries, and to the stored copy:
  - Block phone-number patterns.
  - Block a configurable list of confidential terms, plus any email other than `ngtongsheng@gmail.com`.
  - If blocked, replace the answer with a calm refusal and record a `blocked_reason`.
- Rendering: react-markdown with raw HTML off, images removed, and links limited to `mailto:ngtongsheng@gmail.com`
  so a model answer cannot exfiltrate by loading a URL.
- The page never renders model or visitor text through `dangerouslySetInnerHTML`.

## PDF upload
- Public site only. The company-link route rejects uploads.
- Same session, origin and limit checks. Check `Content-Length` and actual bytes against 2 MB, and the `%PDF-` header.
- Parse server-side in memory with `unpdf`, with eval disabled and a 10-second time limit. Reject over 5 pages.
- Keep extracted text only, capped at 12,000 characters. Never store or echo the file. Same untrusted handling as paste.

## Company pages
- Route params are validated by a strict pattern before any lookup, and always used as bound query parameters.
- Unknown or inactive links render the normal site with the same status and structure. No 404 that reveals existence.
- Company pages send `X-Robots-Tag: noindex` and `Referrer-Policy: no-referrer`.
- The company name on the cafe sign is drawn to a canvas as text, capped at 24 characters.
- The server decides which company a conversation belongs to from the signed session, never from a client field.

## Platform
- `proxy.ts` sets a nonce-based Content-Security-Policy allowing only self and `https://challenges.cloudflare.com`,
  plus HSTS, `X-Content-Type-Options: nosniff`, `frame-ancestors 'none'`, a strict `Referrer-Policy` and a minimal
  `Permissions-Policy`. Check the Next 16 docs in `node_modules/next/dist/docs/` for the nonce pattern.
- Server-only modules import `server-only`. Environment is validated with zod at startup. Only the Turnstile site key
  is `NEXT_PUBLIC_`.
- Two database URLs: the runtime role has only SELECT, INSERT, UPDATE and DELETE on app tables. Migrations and
  `company:add` use the owner role and never run on Vercel.
- All SQL is parameterised. Errors show a plain message; details go to the server log without message text or IPs.
- No admin routes, debug routes, source maps in production, or directory listings.
- Retention endpoint for the daily Vercel cron requires `Authorization: Bearer ${CRON_SECRET}`, compared in constant time.
