---
tier: standard
why: mechanical embed following post 1's pattern plus a browser pass and merge
depends: [01, 02, 03, 04]
---
# 05 Embed 13 videos, browser pass, merge
## Goal
Both posts show a click-to-play video under each content h2; merged to main and pushed.
## Context
- Embed pattern: copy post 1 exactly, e.g. `src/app/blog/how-i-automate-my-work/article.html` line with
  `class="chap-video"` (poster, `<source type="video/mp4">`, `<track kind="captions" srclang="en" label="English" default>`,
  `aria-label="Video: <chapter title>"`). Styling `.chap-video` already exists in `src/app/blog/post.css`; reuse it.
- Loop 10 reference: `docs/loops/10-chapter-videos/tasks/07-embed-and-merge.md`.
- D8: never touch or commit the main checkout's staged scroll-spy files.
## Files to touch
- `public/blog/video/{tickets,setup}-*.{mp4,jpg,vtt}` (copied from `video/out/`)
- `src/app/blog/agent-harness-for-support-tickets/article.html`
- `src/app/blog/how-our-agentic-setup-works/article.html`
- `docs/debt.md` (D5 row)
## Steps
1. Copy the 13 outputs to `public/blog/video/` (`video/out/` is gitignored: any missing output, rebuild it with `build.py` from its committed content JSON). Log total size of `public/blog/video`.
2. Insert the `<video>` directly under each content h2 in both posts (7 + 6); none under "What the colours mean".
3. Add the D5 debt row to `docs/debt.md`.
4. Keep invariants: view-source comments, noindex, header, quick jump, 0 CSP violations.
5. Checks, then browser pass (throwaway Chrome profile) at 1280 and 375 px on both posts: posters show, one video per
   post plays with sound and captions, 0 CSP/"Refused" console lines, no horizontal scroll.
6. Merge to main and push (D3). Update the `~/work/AGENTS.md` project row.
## Acceptance
- `pnpm check`, `pnpm typecheck`, `pnpm test`, `pnpm build` pass; kit pytest passes.
- `curl -sI <dev>/blog/video/tickets-01-*.mp4` 200 `video/mp4`; tickets page has 7 `<video` tags, setup page 6.
- Browser pass evidence logged in loop.md.
## Out of scope
New kit features, re-scripting, scroll-spy, the RSC-payload debt.
