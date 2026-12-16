---
tier: standard
why: routing order against the [company]/[role] dynamic route must be proven, then a production build and merge
depends: [02]
---
# 03 Rewrite route, verify, merge

## Goal
`/blog/how-i-automate-my-work` serves the static post (not the `[company]/[role]` page) with the site CSP and 0 browser
violations. All checks pass, and the branch is merged to main and pushed (D79 pre-approves this).

## Context
- `src/app/[company]/[role]/page.tsx` catches any two-segment path, including `/blog/<slug>`. A default
  (`afterFiles`) rewrite should run before dynamic routes. Confirm it in `node_modules/next/dist/docs/`
  (search "rewrites"). If curl shows the company page anyway, use `beforeFiles`.
- `next.config.ts` already has `headers()`. Add `rewrites()` next to it with a one-line why comment.
- `src/proxy.ts` sets the CSP on every non-`_next/static` path, so the static file gets it too. Don't change the proxy.

## Files to touch
- `next.config.ts`
- `docs/loops/08-automation-blog-post/loop.md` (status and log only)

## Steps
1. Add the rewrite `/blog/how-i-automate-my-work` → `/blog/how-i-automate-my-work.html`.
2. Run `pnpm build && pnpm start`, then:
   - `curl -sI localhost:3000/blog/how-i-automate-my-work` → 200, `content-type: text/html`, a
     `content-security-policy` header present.
   - `curl -s localhost:3000/blog/how-i-automate-my-work | grep -c 'DESIGN NOTES FOR READERS WHO VIEW SOURCE'` → 1.
   - `curl -s localhost:3000/blog/how-i-automate-my-work | grep -c 'name="robots" content="noindex"'` → 1.
   - `curl -s localhost:3000/` still returns the island page (no regression).
3. Browser pass on the production server (Claude in Chrome) at 1440x900 and 375x812: 0 console CSP errors, fonts
   load (network shows `/blog/fonts/*.woff2` with status 200), and the sidebar and top bar behave as in task 02.
4. Run `pnpm check && pnpm typecheck && pnpm test && pnpm build`. All must pass.
5. Merge to main, push, and delete the branch and worktree (AGENTS.md rule 26, D79).

## Acceptance
Every command in steps 2 and 4 gives the stated result. `git log origin/main -1` shows the merge.

## Out of scope
A blog index, links from the island page, sitemap or robots.txt, CSP changes.
