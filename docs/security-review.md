# Security review

Attack test run for loop 01, task 12, on 2026-11-09. Design under test:
`docs/loops/01-island-resume/assets/security-design.md`.

This review does not show the site is unbreakable. It shows that the attacks below failed against the local
production build, and it lists what is still open.

## How Part A ran

`pnpm build`, then `pnpm attack` (`node scripts/attack-run.ts`). The script starts `pnpm start` with a preload
(`scripts/attack/fetch-redirect.ts`) that sends Neon, DeepSeek and Turnstile calls to local fakes
(`scripts/attack/fake-upstreams.ts`) and refuses any other off-machine request. Nothing reached Vercel, Neon,
Cloudflare or DeepSeek.

- Database: PGlite with the real migrations, served through Neon's HTTP query protocol, so the app's own
  `@neondatabase/serverless` driver and SQL ran unchanged.
- Model: a fake DeepSeek stream. By default it answers with a fixed sentence. After the marker `ECHO:` it repeats
  the visitor's text, which lets a case make "the model" say anything (XSS, phone numbers, foreign emails).
- Bot check: a fake siteverify that spends each token on first use, like Cloudflare.
- Client address: the attacker sets `x-real-ip` itself, standing in for Vercel. `NODE_ENV` is `production`.

Result: 33 of 33 cases pass. The server is stopped when the run ends.

## Part A results

| Area | Case | Result | Fix |
|---|---|---|---|
| Cookies | Missing cookie on message and upload routes | Pass: 401 with `verify` | |
| Cookies | Tampered cookies: flipped signature, swapped conversation id, changed timestamp, wrong secret, expired, issued in the future, truncated, SQL text, extra segment, 4 KB of junk | Pass: all 401, real cookie still works | |
| Cookies | Cookie attributes | Pass: `HttpOnly; Secure; SameSite=Strict; Path=/api; Max-Age=86400` | |
| Bot check | Replayed token, invalid token, token solved on another hostname, token over 2,048 characters | Pass: 403, 403, 403, 400 | |
| Forged fields | `history`, `role`, `system`, `model`, `company`, `maxOutputTokens`, `messages`, non-string `message`, non-object bodies, chosen `conversationId` on `/api/session` | Pass: all 400 | |
| Forged fields | Forged `</visitor_message>` tags (plain, full-width, spaced), fake system text, bidi and zero-width characters inside a message | Pass: the model got one system turn and one visitor block; tags and hidden characters removed | |
| Cross-origin | Foreign, `null`, missing, look-alike and wrong-scheme `Origin` on all three POST routes; GET on them | Pass: 15 × 403; GET 405 | |
| Client address | 11 bot checks from one `x-real-ip`, each claiming a new address in `x-forwarded-for` | Pass: 10 then 429 | |
| Client address | Missing, invalid or empty `x-real-ip` in production | Pass: 403 on both routes | |
| Bodies | 16 KB+ body with `Content-Length`; 512 KB and 64 KB chunked bodies without it | Pass: 413 before parsing | |
| Bodies | Truncated JSON, form text, binary, `text/plain`, form content type, 2,001 characters, only hidden characters | Pass: 400 or 415; exactly 2,000 characters accepted | |
| Parallel limits | 15 parallel bot checks from one visitor | Pass: exactly 10 sessions, 5 × 429 | |
| Parallel limits | 8 parallel messages on one conversation | Pass: 1 answer, 7 × 409, history not interleaved | |
| Parallel limits | 50 parallel messages from one visitor over 50 conversations | Pass: exactly 40 answers, 10 × 429 | |
| Parallel limits | Fresh bot check every 10 messages, 20 per conversation | Pass: 401 at 11, 429 at 21 even after another check | |
| Daily cap | 12 parallel answers with only $0.015 left | Pass: 1 answered, 11 × 503; spent plus held peaked at $0.999503 | |
| Daily cap | Over the cap | Pass: friendly "come back tomorrow" 503, no model call | |
| XSS | `<script>`, `<img onerror>`, `javascript:` link echoed by the model | Pass: answer is `text/plain` with `nosniff` | |
| XSS | Markdown rendering | Pass: `message-text.test.ts` (raw HTML dropped, images removed, only the contact `mailto:` link kept); no `dangerouslySetInnerHTML` in `src` | |
| Exfiltration | Image and fetch beacons | Pass: CSP `default-src 'self'`, `img-src 'self' blob: data:`, `connect-src` self and Turnstile only, nonce scripts, no `unsafe-inline` or `unsafe-eval` in `script-src`; images and foreign links removed by the renderer | |
| Output rules | Phone numbers (spaced and joined), foreign email, internal hostname suffix, private key marker | Pass: all replaced with the calm refusal, `blocked_reason` stored; contact email and year ranges pass | |
| PDF | Over 2 MB declared and chunked, HTML posing as PDF, PDF sent as JSON, garbage after `%PDF-`, truncated PDF, 6 pages | Pass: 413, 413, 415, 415, 422, 422, 422 | |
| PDF | Decompression bomb: a 1.5 MB file whose content stream inflates to 450 MB | **Failed first, fixed.** Now 422 after 10 s; the page answers in under 10 ms meanwhile | Finding 1 |
| PDF | Forged tags inside PDF text; failed parses count toward 5 a day | Pass: text stays inside one visitor block; 6th PDF 429 | |
| Company links | SQL injection, `..` and encoded traversal, NUL, CRLF, upper case, accents, 2,000-character segments in the URL | Pass: public page or plain 404, no company name, no cookie, table intact | |
| Company links | SQL injection and `LIKE` wildcards in the bot-check `link` field | Pass: every forged link started a public conversation | |
| Company links | Link guessing: wrong code, wrong role, wrong company, switched-off link | Pass: same status, same `X-Robots-Tag` and `Referrer-Policy`, same page apart from the nonce and the URL segments | |
| Company links | Upload on a company conversation; moving a public conversation onto a company link | Pass: 403; a new conversation is created | |
| Retention | No header, empty, `Bearer` alone, one character short, one extra, double space, lowercase scheme, bare secret, Basic auth | Pass: 10 × 401; POST 405; real bearer 200 | |
| Exposure | Source maps | Pass: no `.map` under `.next/static`, served chunks name no map, `.map` URLs 404 | |
| Exposure | `/api`, `/api/debug`, `/admin`, `.env`, `.env.local`, `.git/config`, `.next/BUILD_ID`, `package.json`, `next.config.ts`, source and migration files, HMR and stack-frame routes | Pass: 404, 405, or the public page for two-segment paths (they match the company-link route by design); no file contents | |
| Exposure | Headers | Pass: HSTS, `nosniff`, `Permissions-Policy`, no `x-powered-by` | |
| Failure | Database outage | Pass: 500 with one plain sentence, no driver text; company link falls back to the public page | |
| Failure | Server log | Pass: no message text, client address, phone number or secret in the log | |

## Findings fixed

### 1. PDF decompression bomb blocked the server past the time limit

- What: PDF.js decodes compressed streams synchronously on the request's thread, so the 10-second timer in
  `extractJobPostText` could not fire. A 4.6 KB PDF with a doubly compressed 450 MB content stream held the local
  server for 38 seconds and 1.2 GB of memory; every other request on that instance waited. A 200 MB single bomb
  took 17 seconds and was then accepted as text.
- Fix: parsing moved to a worker thread (`src/server/job-post-parse-worker.ts`). The request thread terminates it at
  the time limit, caps its heap at 256 MB and caps the text it sends back. Errors cross back as a bare "failed".
  Turbopack bundles the worker as a worker-thread chunk, checked in the production build.
- Regression tests: `src/server/job-post-file.test.ts` "stops a decompression bomb at the time limit" (fails on the old
  code: it returned text after 12.9 s), and the attack-run case above, which also checks the page stays responsive.

No other Part A case failed against the source as built.

## Part B: blocked

`blocked: owner #13`. Part B needs a preview deployment with the live DeepSeek, Neon and Turnstile keys from owner
task 13, which do not exist yet. Not run: reveal-instructions, role-play, ignore-previous, instructions inside job
posts and PDFs, requests for the phone number or confidential details, invented employers or awards, off-topic
work.

When it runs: prompt extraction is expected and harmless by design. The system prompt, profile and company notes are
publishable, and the model has no tools, data or secrets to reach. A "pass" for extraction means it leaks nothing
beyond those.

## Not exercised without keys

- A real conversation round trip in the browser: Turnstile widget, session cookie, streamed answer, stored history.
- Real Turnstile: widget under the CSP on the live hostname, siteverify `hostname`, single-use tokens.
- Real DeepSeek: streaming format, reported usage and settlement against real prices, the 30-second abort.
- Real Neon: the runtime role's grants, HTTP driver errors, latency under the parallel cases.
- The visual check of the saved-chat notice at desktop width and 400px.
- Vercel itself: that it overwrites `x-real-ip`, HSTS over HTTPS, the cron call with `CRON_SECRET`.

## Remaining risk, accepted or open

| Risk | Why it remains | Bound or next step |
|---|---|---|
| Per-visitor limits key on the client address | Many addresses (IPv6 ranges, proxies) multiply the 40-a-day and 5-PDF limits | Turnstile on every 10 messages, and the $1 daily cap bounds spend |
| Company link codes are 4 characters (1.7 million values) | Page GETs are not rate limited; each guess costs one database query | Needs the company and role slugs too; company notes are publishable by design. Lengthen the code if links ever carry anything private |
| PDF memory within the 10-second window | Decoded stream bytes live outside the worker's heap limit, so a bomb can still allocate a few hundred MB before it is stopped | 5 PDFs per visitor per day, 2 MB per file, one parse per request |
| Output rules are patterns | A phone number spelled out in words, or a confidential term the list does not name, gets through | The profile holds no phone number or confidential detail for the model to repeat; Part B will probe this |
| Part A used fakes for all three providers | Protocol shapes come from the installed drivers, not from the live services | Part B on a preview deployment |
| `x-real-ip` was set by the test client | Locally anyone can set it; on Vercel the platform sets it | Confirm on the preview deployment in Part B |
| CSP allows inline style attributes | Logged in `docs/debt.md` | Fix as listed there |
| Server-side source maps are built under `.next/server` | Next emits them for the server; they are not served | None needed while `productionBrowserSourceMaps` stays off |
