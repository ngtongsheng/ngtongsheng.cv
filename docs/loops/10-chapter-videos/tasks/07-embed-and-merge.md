---
tier: standard
why: page edit plus CSP and browser verification; pattern from loop 08/09
depends: [15]
---
# 07 Embed videos, verify, merge
## Goal
All 11 videos play under their h2 on `/blog/how-i-automate-my-work`; loop merged and pushed.
## Context
- D97, D102 in `../loop.md`. Post as loop 09 left it: `src/app/blog/how-i-automate-my-work/` (page + article file + CSS).
- CSP is per request in `src/proxy.ts`; check `media-src`/`default-src` allow same-origin video and VTT.
- Worktree builds need `pnpm build --webpack` / `pnpm dev --webpack` (loop 08 log). Headless Chrome fallback if the extension is not connected.
## Files to touch
- `public/blog/video/` (11 x mp4/jpg/vtt copied from `video/out/`), the article file, post CSS, `src/proxy.ts` only if CSP blocks media.
## Steps
1. Copy outputs to `public/blog/video/<NN-slug>.*`. Total size check (expect <= 66 MB).
2. Under each of the 11 h2s: `<video controls preload="none" playsinline poster=... aria-label="Video: <chapter title>"><source type="video/mp4"><track kind="captions" srclang="en" label="English" default></video>`. Width 100% of the reading column, `aspect-ratio: 16/9`, radius matching post figures. Not under "What the colours mean" or "The dashboard works while I am away".
3. Keep loop 08/09 invariants: view-source comments, noindex, side quick jump, 0 CSP violations.
4. Run checks; browser pass at 1280 and 375 px: posters show, one video plays with sound and captions, 0 CSP/Refused console lines, no horizontal scroll.
5. Merge to main and push (D102). Update the `~/work/AGENTS.md` project row.
## Acceptance
- `pnpm check`, `pnpm typecheck`, `pnpm test`, `pnpm build` pass; kit pytest passes.
- `curl -sI <dev>/blog/video/01-how-i-work.mp4` 200 `video/mp4`; page HTML has 11 `<video` tags.
- Browser pass evidence logged.
## Out of scope
New kit features. Re-scripting chapters.
