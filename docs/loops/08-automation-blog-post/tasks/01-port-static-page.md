---
tier: standard
why: mechanical port, but a 3,100-line file with CSP traps (inline styles, fonts) needs care
depends: []
---
# 01 Port the static page

## Goal
`public/blog/how-i-automate-my-work.html` renders the post with the source's look (light theme), loads only
same-origin CSS and fonts, has no `style=` attributes, and keeps every HTML comment verbatim.

## Context
- Source: `docs/loops/08-automation-blog-post/assets/source.html` (owner's post, ~310 KB, inline SVG figures, no scripts).
- The site CSP (`src/proxy.ts`, applies to public files too): `style-src 'self' 'nonce-…'`, `font-src 'self'`,
  `img-src 'self' blob: data:`. So: no `<style>` blocks, no `style=` attributes, no Google Fonts links.
- The 5 `<!-- … -->` blocks (lines ~467, 935, 1747, 2570, 2732 of the source) are design notes for view-source readers.
  Keep them byte-for-byte (D72).
- Fonts used: Bricolage Grotesque (opsz 12..96, wght 500..800), Hanken Grotesk (wght 400..700),
  JetBrains Mono (wght 400..700). All are OFL licensed, so self-hosting is fine.
- Layout changes (sidebar, widths) belong to task 02. Don't restyle here.

## Files to touch
- `public/blog/how-i-automate-my-work.html` (new, from source)
- `public/blog/how-i-automate-my-work.css` (new, the two `<style>` blocks merged)
- `public/blog/fonts/*.woff2` (new, latin subset only)

## Steps
1. Copy the source to `public/blog/how-i-automate-my-work.html`.
2. Move both `<style>` blocks into `how-i-automate-my-work.css`, keeping their order. Link it with
   `<link rel="stylesheet" href="/blog/how-i-automate-my-work.css">`.
3. Delete the 3 Google Fonts `<link>` tags. Fetch
   `https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Hanken+Grotesk:wght@400..700&family=JetBrains+Mono:wght@400..700&display=swap`
   with a current desktop Chrome User-Agent (so it returns woff2). Download only the `/* latin */` variable files into
   `public/blog/fonts/` with kebab-case names. Add matching `@font-face` rules (same `font-weight`/`font-stretch`
   ranges, `font-display: swap`, latin `unicode-range`) at the top of the CSS with `/blog/fonts/…` URLs.
4. Light only (D74): delete the `@media screen and (prefers-color-scheme: dark)` block and the `:root[data-theme="dark"]`
   block, plus any other dark-only rule. Add `color-scheme: light` on `:root` and
   `<meta name="color-scheme" content="light">`.
5. Replace all 20 `style="…"` attributes (`grep -c 'style="'`) with classes in the CSS. For the repeated SVG
   `font-size` ones, use one class per size (e.g. `.fs-48`). For the 3 `.lane-head` grid templates, use one class
   per template, named by its role. For `figure style="max-width:900px"`, use a modifier class.
6. Add `<meta name="robots" content="noindex">` and a one-line `<meta name="description">` taken from the lede.
7. Check that the HTML comments survived: `grep -c '<!--'` is the same in source and output, and the 5 comment blocks
   diff clean.

## Acceptance
- `grep -c 'style="' public/blog/how-i-automate-my-work.html` → `0`
- `grep -c '<style' public/blog/how-i-automate-my-work.html` → `0`
- `grep -c 'googleapis\|gstatic' public/blog/how-i-automate-my-work.*` → `0` for both files
- `grep -c 'prefers-color-scheme\|data-theme="dark"' public/blog/how-i-automate-my-work.css` → `0`
- The `<!--` count matches the source (`docs/loops/08-automation-blog-post/assets/source.html`).
- `ls public/blog/fonts/*.woff2` lists 3 files (one per family; more only if Google splits a family's latin subset).
- `pnpm check` passes. If Biome lints `public/` and flags the CSS, fix the CSS; don't disable rules.
- Visual: `pnpm dev`, open `/blog/how-i-automate-my-work.html` in Claude in Chrome. Fonts render, the page is light,
  and the console shows no CSP violations.

## Out of scope
Sidebar, reading widths (task 02). The rewrite route (task 03). Editing the post's words.
