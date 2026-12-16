# Loop 09: Site header on the blog post
Orchestrator: standard
## Goal
`/blog/how-i-automate-my-work` shows the site header (logo, LinkedIn, music, Download CV) in a top band that scrolls
away. It does this by becoming a Next page that reuses `IdentityMarks`. Everything from loop 08 still holds: light
theme, side quick jump, reading widths, 5 view-source comments, noindex, 0 CSP violations. Merged to main and pushed.
## Decisions
| ID | Decision | Why | Rejected |
|---|---|---|---|
| D80 | Supersedes D71: the post is a Next page `src/app/blog/how-i-automate-my-work/page.tsx` rendering `<IdentityMarks />` + the article body via `dangerouslySetInnerHTML`. The static `.html` and the rewrite are removed | Reuse the real header (no duplicate markup); raw injection keeps HTML comments | Static hand-copied header (drifts, no music) |
| D81 | Header is a top band in normal flow that scrolls away: logo left, LinkedIn/music/CV right. Sidebar and mobile quick-jump bar stay sticky at top 0 | Owner pick; nothing covers the text | Fixed corners as on the island; sticky band |
| D82 | Header uses the day (light) tokens on the blog whatever `data-phase` says | Page is light-only (D74) | Phase colours |
| D83 | Post CSS imported by the page (Next serves it as a same-origin stylesheet), overriding the global `html, body { height: 100% }` / `body { overflow: hidden }` so the page scrolls. Fonts stay in `public/blog/fonts/` | CSP-safe without changes | Inline `<style>` (needs nonce plumbing) |
| D84 | Title, description and `robots: { index: false }` move to the page's `metadata` export | Next owns `<head>` now | Hand-written meta tags |
| D85 | Merge to main pre-approved once check, typecheck, test, build pass and the headless browser pass shows 0 CSP errors | Owner approved for loop 09 | Owner merges |
| Preflight | Push to main deploys (Vercel); `Bash(git push origin HEAD:main)` is already allowed. No secrets, sign-ins or installers. Owner actions: none | | |
## Tasks
| # | Task | Status | Depends | Tier |
|---|---|---|---|---|
| 01 | Post as a Next page: article file, page, CSS, metadata; drop static file + rewrite | done | | frontier |
| 02 | Header band, light tokens, browser pass, checks | done | 01 | standard |
<!-- status: todo | in-progress | done | blocked: <reason> -->
## Owner actions
None.
## Log
<!-- one line per event: YYYY-MM-DD · #NN · result · next -->
2026-12-06 · plan · loop written after owner found the header missing in loop 08 · execute in this session
2026-12-06 · #01 · started · frontier
2026-12-06 · #01 · decision · scoped `biome-ignore lint/security/noDangerouslySetInnerHtml` on the one injection line: D80 requires raw injection; flagged to owner (conflicts with global rule 14)
2026-12-06 · #01 · decision · `/blog/how-i-automate-my-work.html` now 200 with the island page: [company]/[role] catches unknown two-segment paths by design · accepted
2026-12-06 · #01 · decision · `.next/` reads are denied, so tracing not inspected; added `outputFileTracingIncludes` for article.html and will curl the deployed page after merge
2026-12-06 · #01 · decision · RSC payload duplicates the article (655 KB / 133 KB gzip) · logged in docs/debt.md
2026-12-06 · #01 · done · comments 5/5 verbatim, noindex, title, check/typecheck/build pass · #02
2026-12-06 · #02 · started · standard
2026-12-06 · #02 · decision · band tiles in DOM order (in, music, CV) per D81 diagram; island keeps its own fixed order · owner diagram
2026-12-06 · #02 · decision · band background #faf6ee (post ground) since `.post` tokens don't reach the wrapper · reads as one page
2026-12-06 · #02 · done · band 92px, day colours in night+day phases, scrolls away, sidebar/top bar pinned, 0 CSP lines, island marks still fixed · vault, merge
2026-12-06 · vault · ~/work/vault/sessions/tong-sheng-resume/2026-12-06-loop-09-blog-site-header.md
2026-12-06 · merged to main
