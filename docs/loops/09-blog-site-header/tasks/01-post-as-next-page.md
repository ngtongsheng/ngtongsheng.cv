---
tier: frontier
why: two global stylesheets with colliding tokens and body rules on one route, plus file tracing for a runtime-read article
depends: []
---
# 01 Post as a Next page

## Goal
`/blog/how-i-automate-my-work` is served by `src/app/blog/how-i-automate-my-work/page.tsx` and looks the same as
loop 08's static page: sidebar, widths, light theme, fonts. All 5 HTML comments appear in the served HTML. The static
file and the rewrite are gone. The header itself is task 02. Leave room for it, but don't render it yet.

## Context
- Current files (loop 08): `public/blog/how-i-automate-my-work.html` (full document; body runs from line 13 to 2936; the 5
  `<!-- -->` blocks are in the body), `public/blog/how-i-automate-my-work.css` (Biome-formatted),
  `public/blog/fonts/*.woff2`. In `next.config.ts`, `rewrites()` maps the clean URL to the `.html` file.
- React strips JSX comments, but `dangerouslySetInnerHTML` outputs the string verbatim, comments included.
- The root layout `src/app/layout.tsx` imports `src/app/globals.css`, which sets `html, body { height: 100%; margin: 0 }`
  and `body { overflow: hidden; background: #14161c; font-family: var(--ui) }`. It also defines `--ink`, `--line`,
  `--accent`, `--panel` on `:root` and on `[data-phase=…]` (the time-of-day script stamps `data-phase` on `<html>`).
  The post CSS defines its own `--ink`, `--line`, `--accent` on `:root`, so the names collide. The post must look
  right in every phase (test at least `data-phase="night"` and `"day"`).
- The root layout reads `headers()`, so every page is dynamic. Reading the article file at request time is fine, as
  long as the file ships in the deploy (Vercel file tracing).
- Site CSP (`src/proxy.ts`): bundled CSS from `/_next/static` is allowed; inline `style=` and `<style>` without a
  nonce are not.
- Static segment `blog/how-i-automate-my-work` beats the `[company]/[role]` dynamic route.
- Read `node_modules/next/dist/docs/` for `metadata`, CSS imports and `outputFileTracingIncludes` before using them
  (the repo AGENTS.md requires it). If permissions deny that path, read the types in `node_modules/next/dist/` instead
  and say so.

## Files to touch
- `src/app/blog/how-i-automate-my-work/page.tsx` (new)
- `src/app/blog/how-i-automate-my-work/article.html` (new: body inner HTML from the static file, comments verbatim)
- `src/app/blog/how-i-automate-my-work/post.css` (moved from `public/blog/how-i-automate-my-work.css`)
- `next.config.ts` (remove the rewrite; add `outputFileTracingIncludes` only if tracing misses the article)
- Delete `public/blog/how-i-automate-my-work.html` and `.css`. Keep `public/blog/fonts/`.

## Steps
1. Move the body's inner HTML (everything between `<body>` and `</body>`) to `article.html`. Keep it byte-for-byte.
2. Write `page.tsx` as a server component. It reads `article.html` once (module scope or cached), imports
   `./post.css`, and renders a wrapper element (for example `<div className="post">`) holding the article via
   `dangerouslySetInnerHTML`. Keep the reason for the raw injection in one comment.
3. Add a `metadata` export: the title "How I automate my work", the description from the old meta tag, and
   `robots: { index: false, follow: false }`. Leave the icon to the app's `icon.svg` convention.
4. Make the post CSS win on this route only:
   - Override the global height/overflow/background/font so the page scrolls.
   - Resolve the token clash: the post's tokens must apply inside the post in every `data-phase`. Prefer scoping the
     post tokens to the wrapper, or a selector that beats `[data-phase]`, over touching `globals.css`.
   - `color-scheme: light`.
5. Remove the rewrite from `next.config.ts` and delete the two static files.
6. Check `pnpm build`. After it, `.next/server/app/blog/how-i-automate-my-work/page.js.nft.json` (or the equivalent)
   must list `article.html`. If it doesn't, add `outputFileTracingIncludes` for the route.
   Note: in a worktree with a symlinked `node_modules`, Turbopack fails. Use `pnpm build --webpack` there, and say so.

## Acceptance
With `pnpm build` (or `--webpack`, see above) and `pnpm start -p <port>`:
- `curl -s <host>/blog/how-i-automate-my-work | grep -c '<!--'` is at least 5, and each of the 5 comment blocks from
  `docs/loops/08-automation-blog-post/assets/source.html` appears verbatim (a script compares them).
- The `curl` output contains `name="robots" content="noindex` and `<title>How I automate my work</title>`.
- `curl -sI <host>/blog/how-i-automate-my-work.html` gives 404 (the static file is gone), and `curl -s <host>/` still serves the island.
- The tracing file lists `article.html`.
- `grep -c 'style="' src/app/blog/how-i-automate-my-work/article.html` gives `0`.
- Headless Chrome (`/Applications/Google Chrome.app/Contents/MacOS/Google Chrome --headless=new` plus a small Node
  DevTools-protocol script; the Claude in Chrome extension is not connected). At 1440x900 and 375x812, with
  `data-phase` forced to `night`, then `day`, report:
  - 0 CSP or "Refused to" console lines;
  - the page scrolls (`scrollHeight > innerHeight`, and `scrollTo` moves);
  - `scrollWidth <= innerWidth` at 375;
  - background colour and `--ink` read inside the post match loop 08 (cream and dark ink).
  Put screenshots in the scratchpad (the session scratchpad directory).
- `pnpm check`, `pnpm typecheck` and `pnpm test` pass (2 existing Biome `noDescendingSpecificity` warnings are accepted).

## Out of scope
Rendering the header (task 02). Changes to `globals.css` beyond what step 4 truly needs. Editing the post's words.
