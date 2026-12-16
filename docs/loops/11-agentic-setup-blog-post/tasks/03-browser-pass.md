---
tier: standard
why: measurement and screenshot review across 13 figures; fixes are small viewBox or class edits
depends: [02]
---
# 03 Browser pass and diagram audit

## Goal
Both posts pass a headless browser check: 0 CSP errors, header band matches the island, and every figure on post 2 has
padding on all sides, uniform borders and arrows (D90).

## Context
- Claude in Chrome may not be connected. Loops 08/09 used headless Chrome plus small Node DevTools-protocol scripts
  (launch `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --remote-debugging-port=…`,
  drive it with the `ws` client already in node_modules or Node's built-in WebSocket). Write scripts to the scratchpad,
  not the repo.
- Known traps from post 1, already fixed in `src/app/blog/post.css`, to confirm on post 2:
  - Tight figures: content flush to the right edge. Fix by widening that SVG's `viewBox` (post 1 used e.g.
    `-14 0 1232 730`), never by CSS padding.
  - `.d-band.a` collides with the arrow class `.dg .a`; post.css sets `stroke: none` on bands.
  - All `.dg` box borders and arrows use `stroke-width: var(--dg-stroke)` (1.6).
- Fonts are latin subsets in `public/blog/fonts/`. Characters outside latin would fall back to a system font.

## Files to touch
- `src/app/blog/how-our-agentic-setup-works/article.html` (viewBox fixes only)
- `src/app/blog/post.css` (only if a post-2-only class needs a stroke rule)

## Steps
1. `pnpm build --webpack && pnpm start -p 3100`. Load both posts at 1440 and 390 wide.
2. Collect console and CSP errors on both. Expect 0.
3. For each `svg` in post 2: compare `getBBox()` of its content with the viewBox; flag any side with under 8 units of
   space. Screenshot each figure at 1440 wide and look at it.
4. Measure computed `stroke-width` of every box-like shape and every arrow path in `.dg` figures: all 1.6. List any
   other values with their selector.
5. Check the header: logo links to `/`, order logo · CV · LinkedIn · music, positions equal post 1's.
6. Scan `article.html` text for non-latin characters (code points above U+024F excluding common punctuation such as
   `’ “ ” – — … · → ×`); report any.
7. Fix what fails, re-run 2-5.

## Acceptance
- 0 console errors and 0 CSP violations on both posts at both widths.
- Every post 2 figure: content inside the viewBox with ≥ 8 units on every side.
- Every `.dg` box border and arrow measures 1.6; separators, axes and grid lines may differ.
- Header positions on post 2 equal post 1's at 1440 wide.
- `pnpm check && pnpm typecheck && pnpm test` pass; `pnpm build` (Turbopack) passes when run from the main checkout
  after merge.

## Out of scope
Changing figure designs, copy edits, post 1 figures (already audited).
