# Loop 08: "How I automate my work" blog post
Orchestrator: standard
## Goal
The owner's post `assets/source.html` is live as a hidden static page at `/blog/how-i-automate-my-work`: light theme,
sticky side quick jump, narrow reading column with wide figures, design-note HTML comments intact in view-source,
zero CSP violations. Done: checks pass, merged to main and pushed.
## Decisions
| ID | Decision | Why | Rejected |
|---|---|---|---|
| D71 | Static HTML in `public/blog/how-i-automate-my-work.html` + `.css`, served at `/blog/how-i-automate-my-work` by one rewrite in `next.config.ts` | React strips HTML comments; the post keeps design notes "for readers who view source"; markup stays near-verbatim | Next.js page with injected HTML |
| D72 | Keep the source's 5 HTML comment blocks verbatim (DESIGN NOTES + 4 SYSTEM blocks) | Owner's context for source readers | Moving them into prose |
| D73 | Hidden: linked from nowhere, `<meta name="robots" content="noindex">` | "Hidden page for now"; the `/:company/:role` header rule may also add `X-Robots-Tag: noindex` | Navigation entry, sitemap |
| D74 | Light theme only: delete the dark `prefers-color-scheme` and `[data-theme="dark"]` blocks; `color-scheme: light` | Owner: light only for now | Keeping dark CSS unused |
| D75 | Quick jump: sticky left sidebar at >= 1100px viewport, existing sticky top bar below that. Plain anchors, CSS smooth scroll (off under `prefers-reduced-motion`), no JS, no active highlight | CSP `strict-dynamic` + nonce blocks unnonced script files; owner chose no JS | Scroll-spy script + CSP exception |
| D76 | Reading width: prose (p, li, callout, figcaption, lede, chapter job line) <= 68ch; figures, tables, legend card span the content column up to 1200px | Owner: narrow paragraphs, wide everything else | One uniform width |
| D77 | CSP unchanged. Styles in an external file (`style-src 'self'`), the 20 inline `style=` attributes become classes, fonts self-hosted as woff2 in `public/blog/fonts/` | Site CSP blocks inline style attributes and Google Fonts (`font-src 'self'`) | Loosening CSP for the blog |
| D78 | No unit tests; acceptance by curl and a browser pass | Static markup and config (AGENTS.md testing heuristic) | Snapshot tests |
| D79 | Merge to main pre-approved once check, typecheck, test, build pass and the browser pass shows 0 CSP errors | Owner approved; deploy only adds a hidden page | Owner merges |
| Preflight | Push to main deploys (Vercel); `Bash(git push origin HEAD:main)` is already allowed. No secrets, sign-ins or installers. Owner actions: none | | |
## Tasks
| # | Task | Status | Depends | Tier |
|---|---|---|---|---|
| 01 | Port the static page: CSS file, self-hosted fonts, light only, no inline styles, noindex | done | | standard |
| 02 | Layout: side quick jump and reading column | done | 01 | standard |
| 03 | Rewrite route, curl + browser checks, merge, push | done | 02 | standard |
<!-- status: todo | in-progress | done | blocked: <reason> -->
## Owner actions
None.
## Log
<!-- one line per event: YYYY-MM-DD · #NN · result · next -->
2026-12-06 · plan · loop written · /execute-loop docs/loops/08-automation-blog-post
2026-12-06 · #01 · started · standard
2026-12-06 · #01 · retry · first report claimed 0 style attrs, HTML still had 20 · sent back once
2026-12-06 · #01 · decision · source had one <style> block, not two; dev needs `pnpm dev --webpack` in worktrees (Turbopack rejects symlinked node_modules) · facts
2026-12-06 · #01 · decision · 2 Biome noDescendingSpecificity warnings kept (source selector order; fixing risks restyle) · check exits 0
2026-12-06 · #01 · done · browser check deferred to #03 (Chrome extension not connected) · #02
2026-12-06 · #02 · started · standard
2026-12-06 · #02 · decision · `.page` grid wraps hero+nav+main so the sidebar shows from the top; fig-lanes overflow ranges moved to 960-1099px and >=1220px so lanes fit beside the sidebar · keeps lane header sticky
2026-12-06 · #02 · decision · no li cap (only grid lists, no prose lists); legend-card cap removed; fig-narrow kept at 900px · D76
2026-12-06 · #02 · done · static review only; Chrome extension not connected · #03
2026-12-06 · #03 · started · standard; headless Chrome fallback for the browser pass
2026-12-06 · #03 · decision · browser pass via headless Chrome + DevTools script (extension not connected): 0 CSP/Refused lines, 3 fonts 200 + loaded, 375px scrollWidth == innerWidth · D79 evidence
2026-12-06 · #03 · decision · afterFiles rewrite beats [company]/[role] (curl-proven; Next docs path denied by permissions) · no beforeFiles needed
2026-12-06 · #03 · decision · orchestrator polish: favicon link to /icon.svg (was 404), eyebrow line-height 1.4 (wrapped lines touched beside sidebar) · one-line fixes
2026-12-06 · #03 · decision · worktree builds need `--webpack` (Turbopack rejects symlinked node_modules); Turbopack build re-run in main checkout after merge · CI parity
2026-12-06 · #03 · done · check, typecheck, test (359 pass), build, curl all pass · vault, merge
2026-12-06 · vault · ~/work/vault/sessions/tong-sheng-resume/2026-12-06-loop-08-automation-blog-post.md
2026-12-06 · merged to main
