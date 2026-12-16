---
tier: standard
why: small refactor of a live page; must prove post 1 renders identically afterwards
depends: []
---
# 01 Shared blog layout and stylesheet

## Goal
Post 1 (`/blog/how-i-automate-my-work`) renders exactly as before, but its header band and stylesheet now come from
`src/app/blog/layout.tsx` and `src/app/blog/post.css`, ready for a second post (D87).

## Context
- Current post 1 page `src/app/blog/how-i-automate-my-work/page.tsx`: exports `metadata`, reads `article.html` with
  `readFileSync(join(process.cwd(), …))`, renders
  `<div className="blog-page"><IdentityMarks homeHref="/" /><div className="post" dangerouslySetInnerHTML=… /></div>`
  and imports `./post.css`. It has a scoped `biome-ignore lint/security/noDangerouslySetInnerHtml` (accepted in loop 09).
- `post.css` scopes post tokens to `.post`, styles `.blog-page .identity` (header band), and sets
  `html:has(.post)` / `body:has(.post)` to undo the global `overflow: hidden`. These selectors still work from a layout.
- Check the installed Next version's layout docs in `node_modules/next/dist/docs/` or the package types before writing
  the layout (global rule 3). Nested `layout.tsx` without `<html>`/`<body>` is the expected shape.

## Files to touch
- `src/app/blog/layout.tsx` (new)
- `src/app/blog/post.css` (moved from `src/app/blog/how-i-automate-my-work/post.css` with `git mv`)
- `src/app/blog/how-i-automate-my-work/page.tsx`

## Steps
1. Before editing: `pnpm build --webpack && pnpm start -p 3100`, save
   `curl -s localhost:3100/blog/how-i-automate-my-work` to the scratchpad as `before.html`. Stop the server.
2. `git mv` the stylesheet to `src/app/blog/post.css`.
3. Create `layout.tsx`: imports `./post.css` and `IdentityMarks`, renders
   `<div className="blog-page"><IdentityMarks homeHref="/" />{children}</div>`. One short why-comment.
4. Trim post 1's `page.tsx` to metadata + article read + `<div className="post" …/>` (keep the biome-ignore line and
   its comment on the injection).
5. Rebuild, save `after.html` the same way, and compare the two outside the `<script>`/`<link>` hashes.

## Acceptance
- `pnpm check && pnpm typecheck && pnpm test && pnpm build --webpack` pass (in a worktree; Turbopack fails there on the
  symlinked node_modules, as in loops 08/09).
- `grep -c '<!--' after.html` counts the same as `before.html` (5 design-note blocks still in the HTML).
- `after.html` contains `class="blog-page"`, `class="logo-link"`, and `noindex`.
- The DOM order of `.blog-page > *` matches before (header first, then `.post`).

## Out of scope
Post 2, CSS changes beyond the move, the debt row about the RSC payload.
