# Loop 01: Island Resume
Orchestrator: sonnet/high

## Goal
A public interactive resume at ngtongsheng.vercel.app: a full-screen 3D cozy island with the conversation as the main
text. Visitors ask about Tong Sheng, or paste or upload a job post. Private company links tailor the answers. The site
withstands bot spam, prompt injection and common penetration tests. Done when tasks 1 to 12 pass and task 14 is signed off.

## Decisions
| ID | Decision | Why | Rejected |
|---|---|---|---|
| D1 | Fresh private repo `tong-sheng-resume` | Clean history; old repo has the phone number in git | Rework `interactive-resume-tongsheng` |
| D2 | Island look from `assets/floating-road.html`, look `cozyIsland` only | Owner approved after preview rounds | Neon ring, first pass, particles, chrome, aurora, constellation |
| D3 | Built from code, no bought models | Owner chose it; no art cost or licences | Hand-made 3D models |
| D4 | Rider on a scooter with real wheels and a cat in the sidecar | Owner asked for wheels | Hover pads |
| D5 | Island reacts while an answer streams: rider faster, records faster, lanterns brighter | Ties chat and world together with no extra text | Pure background |
| D6 | Never labelled chatbot. No heading or product name | Owner brief | Named assistant UI |
| D7 | AI guide in third person, answers only from the profile | Base prompt; wrong answers are not read as his words | First-person impersonation |
| D8 | Contact details in answers: email only (`ngtongsheng@gmail.com`). Phone never present | Owner choice | Phone, no contact |
| D9 | Company links `/{company}/{role}-{4char code}`; unknown links render the normal site | Unguessable but still personal, reveals nothing | Plain guessable path, random-only code |
| D10 | No admin screen. Pages added with `pnpm company:add` | No admin surface to attack | Login-protected form |
| D11 | Company name on the cafe sign, name only, no logo | Small surprise inside the world | Same island for all |
| D12 | Job posts on the public site: paste or PDF upload, PDF max 2 MB and 5 pages, text only | Owner chose upload despite the added risk | Paste only |
| D13 | Neon free Postgres, not Supabase | Free Supabase slots are used by another project; must stay separate from its data | Supabase Pro, sharing that project's slots |
| D14 | DeepSeek V4 Flash; confirm slug in the DeepSeek docs at build time | Cheap, owner's choice of provider | Gemini (old repo) |
| D15 | Site-wide cap US$1 per UTC day, then a friendly "back tomorrow" message | Bounds attack cost | US$5, US$0.25 |
| D16 | Visitor limits: 20 messages per conversation, 40 per visitor per day, 2,000 characters per message, 5 PDFs per visitor per day | Owner accepted defaults | |
| D17 | Saved conversations with a one-line notice, deleted after 90 days | Owner choice; profile prompt's "do not store" line is removed | Keep forever, company pages only |
| D18 | Lo-fi music off by default; owner supplies a royalty-free file; button hidden until the file exists | Owner choice | No sound, generated audio |
| D19 | Treat the system prompt, profile and company notes as extractable. Nothing goes in them that cannot be public | Prompt secrecy is not a security control | Relying on "do not reveal" |
| D20 | Launch blocked until the owner confirms the confidentiality review of the internal tool names | Profile README requires it | Launching first |
| D21 | Dependencies allowed: next, react, three, ai + DeepSeek provider, zod, @neondatabase/serverless, unpdf, react-markdown; dev: @biomejs/biome, vitest, @electric-sql/pglite, typescript | Named here per the no-surprise-dependencies rule | Upstash, ORM, Langfuse |
| D22 | Cloudflare Turnstile plus Postgres-backed limits | Works on Vercel Hobby; BotID deep analysis and firewall rate limits need Pro | Vercel Pro features, in-memory limiter |
| D23 | Page furniture: thin white TS logo top left, "Staff Engineer & Automation Specialist" bottom left without the company name, round white LinkedIn button bottom right | Owner request; supersedes "only text is the chat" | |
| D24 | Chat bubbles slightly see-through with background blur; conversation 720px wide on desktop | Owner request; overrides the global no-glassmorphism default | Opaque bubbles, 460px |
| D25 | Conversation opens with a fixed welcome that makes no model call and needs no bot check | Instant, free, cannot be abused | AI-written welcome |
| D26 | Company links have their own welcome naming company and role, no job-post invitation and no upload button | The AI already has their job description | Same welcome everywhere |

Security design details: `assets/security-design.md`. Every security task follows it.

## Tasks
| # | Task | Status | Depends | Model/Effort |
|---|---|---|---|---|
| 01 | Project setup and checks | done | | sonnet/high |
| 02 | Database and retention | done | 01 | sonnet/high |
| 03 | Production island | done | 01 | opus/medium |
| 04 | Conversation over the island | done | 03 | sonnet/high |
| 05 | DeepSeek answers from the profile | done | 02, 04 | sonnet/high |
| 06 | Bot check, limits, daily cap | done | 05 | opus/medium |
| 07 | Injection and leak defences | done | 06 | opus/medium |
| 08 | PDF job-post upload | done | 07 | opus/medium |
| 09 | Company pages | done | 07 | sonnet/high |
| 10 | Security headers and hardening | done | 08, 09 | sonnet/high |
| 11 | Music button and saved-chat notice | done | 04 | haiku/low |
| 12 | Attack test run | done | 10, 11 | opus/medium |
| 13 | Owner: accounts, keys, address, music, LinkedIn link | done | 01 | owner |
| 14 | Owner: confidentiality review and launch | done | 12, 13 | owner |
| 15 | Persona and chat polish | done | 11 | opus/medium |
| 16 | Island detail pass 1: hero pieces | done | 03 | opus/high |
| 17 | Island detail pass 2: roofs, props | done | 16 | opus/high |
## Owner actions
- #13: create the Neon project, Cloudflare Turnstile widget, DeepSeek key and Vercel project; move
  `ngtongsheng.vercel.app` from the old project; provide a royalty-free lo-fi track and the LinkedIn profile link.
  Steps in `tasks/13-owner-accounts.md`.
- #14: confirm the confidentiality review is done, then approve launch. Steps in `tasks/14-owner-launch.md`.

## Log
<!-- one line per event: YYYY-MM-DD · #NN · result · next -->
2026-11-08 · plan · loop written, visual previews approved · execute #01
2026-11-08 · #01 · in-progress · delegate sonnet/high (worktree tong-sheng-resume-loops/01-island-resume)
2026-11-08 · #01 · done · check/typecheck/test/build pass; .env.local ignored
2026-11-08 · #01 · decision · hand-scaffolded (docs/ existed); biome excludes docs; extra zod rules (DATABASE_URL url, secrets >=32 chars); server-only aliased in vitest · subagent defaults
2026-11-08 · #02 · in-progress · delegate sonnet/high
2026-11-08 · #02 · done · check/typecheck/test(10)/build pass; Neon path never run against real Neon
2026-11-08 · #02 · decision · app_runtime role has no password (owner sets in #13); daily_spend may need a 0002 migration for #06 stale-reservation rule; retention skips daily_spend · subagent defaults
2026-11-08 · #03 · in-progress · delegate opus/medium
2026-11-08 · #03 · done · check/typecheck/test(26)/build pass; subagent browser check ok (island ~90% wide, rider moves, 3D in own chunk); screenshots: /var/folders/qm/nslc2xrn7c910v0y8jysc65r0000gn/T/claude-chrome-screenshots-l7LxyI/screenshot-1794149665118-4.jpg (desktop+phone inset); setAnswering/setCafeSign/step-down not seen in a real browser
2026-11-08 · #03 · decision · createIsland API {setAnswering,setCafeSign,dispose}; @types/three added; 4 quality tiers; WIDEST_FRAMED_ASPECT 1.72; no-WebGL2 falls back to gradient; island build takes seconds (prototype geometry load, not optimised) · subagent defaults
2026-11-08 · #04 · in-progress · delegate sonnet/high
2026-11-09 · #04 · done · check/typecheck/test(32)/build pass; browser match vs preview at desktop/400px NOT done (extension not connected), owner/#12 to eyeball
2026-11-09 · #04 · decision · IslandCanvas rendered by Conversation; stub answer streamStubAnswer for #05 to replace; siteConfig.linkedinUrl empty hides button; layout.tsx edited for Baloo 2 font; Next-generated AGENTS.md block committed as its text instructs
2026-11-09 · #04 · decision · vitest hook/test timeout 60s because PGlite boot hit the 10s default under load · flake fix
2026-11-09 · #05 · in-progress · delegate sonnet/high
2026-11-09 · #05 · done · check/typecheck/test(47)/build pass; model mocked, real DeepSeek call unverified until #13 key
2026-11-09 · #05 · decision · model slug deepseek-flash (docs; deepseek-v4-flash retired); thinking disabled; max 600 output tokens; 30s timeout; prices cache-hit 0.006 / miss 0.30 / out 1.20 per 1M at peak; profile bundled as TS string (copied by hand); conversation id in unsigned cookie and visitor_key=HMAC(x-real-ip) as interim, logged in docs/debt.md · #06 must replace with signed session and fail closed on missing IP
2026-11-09 · #06 · in-progress · delegate opus/medium
2026-11-09 · #06 · done · check/typecheck/test(84, 11s)/build pass; real Turnstile and browser untested (hostname returned by Cloudflare test secret key unverified) · check when #13 keys exist
2026-11-09 · #06 · decision · spend reserved after loading history (sized from actual prompt) not before; migration 0002 adds spend_reservation and conversation.messages_since_check; signed session cookie HttpOnly/Secure/SameSite=Strict Path=/api 24h; production fails closed without usable x-real-ip; after() settles spend after disconnect; unsettled reservation rows cleared only on next reservation · subagent defaults
2026-11-09 · #06 · note · #10 CSP must allow https://challenges.cloudflare.com for script and frame
2026-11-09 · #07 · in-progress · delegate opus/medium
2026-11-09 · #07 · done · check/typecheck/test(112)/build pass
2026-11-09 · #07 · decision · every visitor turn wrapped in <visitor_message> data block (client sends only message); blocked sentence replaced in stored data only, not on screen (needs protocol change in conversation.tsx); confidential-term seed is markers only, owner adds real names; blocked answers counted at worst-case cost; cleaning in request schema · #08 should pass PDF text through cleanVisitorText into the same path
2026-11-09 · #08 · in-progress · delegate opus/medium
2026-11-09 · #08 · done · check/typecheck/test(128)/build pass; PDF parsing not seen in a production build with real DB/keys
2026-11-09 · #08 · decision · unpdf 1.9.1 (2.0.1 only 11 days old); no eval in bundle; 10s parse race, Vercel timeout is backstop for sync work; PDF limit taken before parse so failed parses count; each upload also counts as a message; shared answer-response.ts
2026-11-09 · #09 · in-progress · delegate sonnet/high
2026-11-09 · #09 · done · check/typecheck/test(175)/build pass; company:add insert not run against real DB
2026-11-09 · #09 · decision · company comes from conversation row (session.ts unchanged); /api/session takes optional link {company,role}; unresolved links render public page with 200; noindex + no-referrer on two-segment paths incl. api routes (harmless); tsconfig allowImportingTsExtensions for the script; company:add reads SITE_URL, repeat company+role fails with plain message
2026-11-09 · #10 · in-progress · delegate sonnet/high
2026-11-09 · #10 · done · check/typecheck/test(187)/build pass; curl headers and 403/413/415 checks pass on next start; browser: island, font and Turnstile load under CSP; full conversation round trip NOT exercised (needs DB, DeepSeek key, client IP) · #12 covers it
2026-11-09 · #10 · decision · nonce CSP in src/proxy.ts with await connection() in layout (all routes dynamic); style-src-attr unsafe-inline for island inline styles (logged in docs/debt.md); connect-src includes challenges.cloudflare.com; no upgrade-insecure-requests (HSTS instead); pnpm audit --prod clean
2026-11-09 · #11 · in-progress · delegate haiku/low
2026-11-09 · #11 · done · check/typecheck/test(187)/build pass; button hidden while siteConfig.musicTrack empty (code-verified); notice layout at desktop/400px not visually verified · eyeball in #12 or at launch
2026-11-09 · #11 · decision · no muted token so notice uses cream at 0.85 opacity with text shadow; play failure resets button silently
2026-11-09 · #12 · in-progress · delegate opus/medium
2026-11-09 · #12 · Part A done · check/typecheck/test(187)/build/attack(33 of 33) pass; one real finding fixed: PDF decompression bomb froze server, parsing now in a worker thread with time and heap caps + regression tests; results in docs/security-review.md
2026-11-09 · #12 · decision · attack harness runs on node (pnpm attack), tsx not allowed by D21; harness inserts conversations directly to pass the 40/day limit
2026-11-09 · #12 · blocked: owner #13 · Part B (live keys, preview deploy, real round trip, real Turnstile/DeepSeek/Neon, notice visual check at desktop/400px)
2026-11-09 · vault · ~/work/vault/sessions/tong-sheng-resume/2026-11-09-loop-01-island-resume.md
2026-11-09 · #13 · partial · owner created Neon (Singapore), Turnstile widget, DeepSeek key, Vercel project tong-sheng-resume (Hobby); migrations 0001+0002 applied to Neon; app_runtime role given a password and DATABASE_URL on Vercel uses it; 7 vars set for Production and Preview; preview host added to Turnstile hostnames
2026-11-09 · #13 · decision · preview first failed with 500 because env vars were Production-only; fixed by adding Preview; Vercel only built the branch after a draft PR #1 was opened (do not merge); ngtongsheng.vercel.app NOT moved yet (deferred to launch, task 14)
2026-11-09 · #12 · Part B partial · preview https://tong-sheng-resume-git-loop-01-is-ebb6da-ng-tong-shengs-projects.vercel.app answered a real question end to end (real Turnstile, DeepSeek, Neon); saved-chat notice visible at desktop; still open: notice at 400px, music/LinkedIn buttons (need owner files), network log showed an unexplained 503 beside a good answer, check Vercel runtime logs
2026-11-09 · note · answer text names the employer and internal tools: D20 confidentiality review gates launch
2026-11-09 · #15 · in-progress · added from owner feedback (recruiter-consultant tone, cropped chat, font, spacing, focus blur); delegate opus/medium. Music deferred by owner; LinkedIn link set
2026-11-09 · #15 · done · check/typecheck/test(189)/build pass; headless-Chrome layout shots at 1440x900 and 400px in scratchpad/shots; persona untested against live model (do on preview)
2026-11-09 · #15 · decision · Times fallback cause was font variables on body not html (fixed, Nunito for chat, Baloo 2 for role line); top fade is a blurred strip not a mask (mask kills bubble backdrop blur); job-fit answers are prose not a table; focus effect via body:has(.talk input:focus) .island
2026-11-09 · #16 · in-progress · owner: art direction right, detail too low-poly; reference image supplied; staged as hero pieces first (houses, great tree, rocks, ground) then widen; delegate opus/high
2026-11-09 · #16 · done · verified: check, typecheck, test (205), build all exit 0; draw calls 1209 to 1145, triangles 462k to 616k (+33%), 3D chunk +8 KB gzip; shingled roofs, stone plinths, timber trims, textured foliage and rocks, softer ground; tiers drop fine detail
2026-11-09 · #16 · decision · roofs read as a blocky tile grid at close range, and props (dock, crates, barrels, ropes), windmill sails, pines and observatory are untouched; left for pass 2 pending owner review of the preview
2026-11-09 · #17 · in-progress · owner chose roofs then props; delegate opus/high
2026-11-09 · #17 · done · verified: check, typecheck, test (213), build exit 0; draw calls 1145 to 1117, triangles 616k to 678k (+10%), 3D chunk +6 KB gzip; hand-laid scalloped shingles with hip and ridge caps, lattice windmill sails, drooping pine tiers, observatory ribs, dock with posts and rope, crates, barrels, lantern post and signposts
2026-11-09 · #17 · decision · roofs changed from stepped slabs to a true hipped roof with the same footprint; cafe and bookshop chimneys raised 0.3 to meet the smooth roof
2026-11-09 · #17 · decision · still plain: windmill tower and observatory walls are smooth cylinders, crates have no plank seams, cafe-front props are hidden under the chat fade on desktop
2026-11-14 · #12 · done · Part B closed on the preview: real question answered end to end with the new island and persona; notice and chat fit at 400px; Vercel runtime logs show no errors for that request; the Nov 9 503 could not be traced (Hobby keeps 1 hour of logs) and did not reproduce
2026-11-14 · #14 · done · owner confirmed in chat: preview and confidentiality review OK, launch without the lo-fi track (siteConfig.musicTrack stays empty, button hidden); live smoke test and the ngtongsheng.vercel.app move happen after the merge
2026-11-14 · #13 · decision · music skipped for launch; a later loop can add the track
2026-11-23 · vault · ~/work/vault/sessions/tong-sheng-resume/2026-11-09-loop-01-island-resume.md (updated)
2026-11-23 · merged to main
