# Loop 11: Agentic setup blog post
Orchestrator: standard
## Goal
`/blog/how-our-agentic-setup-works` is a hidden (noindex, no links to it) light-only post that looks and behaves like
`/blog/how-i-automate-my-work`: site header band, side quick jump, narrow prose with wide figures, 4 view-source
comment blocks, 0 CSP violations. Both posts share one blog layout and one stylesheet. Merged to main and pushed.
## Decisions
| ID | Decision | Why | Rejected |
|---|---|---|---|
| D86 | Route `src/app/blog/how-our-agentic-setup-works/` → `/blog/how-our-agentic-setup-works`, `robots: { index: false, follow: false }`, no link from any page | Owner pick; matches post 1's slug pattern | `/blog/agentic-setup` |
| D87 | Shared chrome moves to `src/app/blog/layout.tsx` (`.blog-page` wrapper + `<IdentityMarks homeHref="/" />` + `import "./post.css"`); `post.css` moves from post 1's folder to `src/app/blog/post.css`. Each post `page.tsx` keeps only its metadata and `<div className="post">` injection | The source uses the identical `<style>` block and class set as post 1 (diff: 0 lines), so one stylesheet serves both; a layout is the Next convention for shared chrome | Copying page.tsx + post.css per post (drifts) |
| D88 | Article treatment matches post 1: body inner HTML only; the 4 `<!-- … -->` blocks byte-for-byte; hero `.leverage` "Result" callout removed; Google Fonts links and the 2 inline `style=` attributes removed (use existing classes or a new class in post.css) | "Same style as the 1st blog"; owner removed post 1's Result callout; CSP blocks inline styles and Google Fonts | |
| D89 | Chapter 06 "What still goes wrong" (`section#failures`), its nav link and its closing callout are dropped. No `<table>` remains | Owner pick; same call as post 1's chapter 11 | Prose rewrite |
| D90 | Every figure is audited: no clipped or flush-right content (widen the viewBox when tight), all box borders and arrows render at `--dg-stroke` (1.6), no stray band borders | Owner caught these on post 1 | |
| D91 | Merge to main pre-approved once check, typecheck, test, build pass and the headless browser pass shows 0 CSP errors on both posts | Owner approved for loop 11 | Owner merges |
| Preflight | Push to main deploys (Vercel); `Bash(git push origin HEAD:main)` is already allowed. No secrets, sign-ins or installers | | |
## Tasks
| # | Task | Status | Depends | Tier |
|---|---|---|---|---|
| 01 | Shared blog layout + stylesheet; post 1 unchanged | done | | standard |
| 02 | Post 2: article.html, page, tracing entry | done | 01 | standard |
| 03 | Browser pass: diagram audit, CSP, header, checks | done | 02 | standard |
<!-- status: todo | in-progress | done | blocked: <reason> -->
## Owner actions
After merge: open `https://<your domain>/blog/how-our-agentic-setup-works` and confirm it renders (the production
domain is not in the repo).
## Log
<!-- one line per event: YYYY-MM-DD · #NN · result · next -->
2026-12-06 · plan · loop written; source in assets/source.html · /execute-loop docs/loops/11-agentic-setup-blog-post
2026-12-06 · #01 · started · standard
2026-12-06 · #01 · decision · port 3100 held by the main checkout's next-server; verification used 3101/3102 · not ours to kill
2026-12-06 · #01 · done · post 1 HTML identical (head to article end), 5/5 comments, checks/build pass · #02
2026-12-06 · #02 · started · standard
2026-12-06 · #02 · decision · inline styles → existing `.e` and new `.t-lg` class in post.css · no matching class for 17px text
2026-12-06 · #02 · decision · subagent moved the RSC-payload debt trigger to "a third post"; reverted to "due now" · the second post is the trigger, don't hide it
2026-12-06 · #02 · done · greps all 0, comments 4/4 verbatim, 200 + noindex + header, checks/build pass · #03
2026-12-06 · #03 · started · standard
2026-12-06 · #03 · decision · figs 2 and 5 had 7.2 units side margin; viewBox widened to -8 0 1216 · same fix as post 1
2026-12-06 · #03 · done · 0 console/CSP on both posts at 1440+390, all borders/arrows 1.6, min margin 9, header x identical · vault, merge
2026-12-06 · vault · ~/work/vault/sessions/tong-sheng-resume/2026-12-06-loop-11-agentic-setup-blog-post.md
2026-12-06 · merged to main
