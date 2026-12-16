---
tier: standard
why: HTML conversion with a few judgment calls (removals, inline styles), verifiable by grep
depends: [01]
---
# 02 Post 2: agentic setup article

## Goal
`/blog/how-our-agentic-setup-works` renders the owner's article through the shared blog layout (task 01), with the
treatment in D86, D88, D89.

## Context
- Source: `docs/loops/11-agentic-setup-blog-post/assets/source.html` (~113 KB). Its `<style>` block is identical to
  post 1's source, and it uses the same classes, so `src/app/blog/post.css` already styles it. Do not copy CSS.
- Post 1 for reference: `src/app/blog/how-i-automate-my-work/page.tsx` and `article.html` (body inner HTML only).
- Source landmarks (line numbers in source.html):
  - 7-9: Google Fonts `<link>`s (drop; the page head is Next's).
  - ~467-474: DESIGN NOTES comment; comments also at ~609-636, ~980-998, ~1113-1143. Keep all 4 byte-for-byte.
  - 495: `<div class="leverage"><b>Result</b>…</div>` in the hero → remove (D88).
  - 506: `<nav class="snav">`; 515: `<a href="#failures">…06…What goes wrong</a>` → remove that link (D89).
  - 857-858: two `<text … style="text-anchor:end">`; 1363: `<text … style="font-size:17px">` → replace with classes.
    Reuse a class post.css already has if one matches; otherwise add one small rule to `src/app/blog/post.css`.
  - 1397-1415: `<section class="sec" id="failures">` with the table, scroll hint and callout → remove the whole section
    (D89).
- CSP (`src/proxy.ts`) blocks `style=` attributes, un-nonced `<style>`, and external fonts. The article has no scripts.

## Files to touch
- `src/app/blog/how-our-agentic-setup-works/article.html` (new)
- `src/app/blog/how-our-agentic-setup-works/page.tsx` (new, mirrors post 1's page)
- `next.config.ts` (add the route to `outputFileTracingIncludes`)
- `src/app/blog/post.css` (only if a class for the inline styles is missing)
- `docs/debt.md` (extend the RSC-payload row to say it applies to both posts)

## Steps
1. Extract the `<body>` inner HTML into `article.html` and apply the removals and class swaps above.
2. `page.tsx`: metadata `title: "How our agentic setup works"`, a description from the hero lede,
   `robots: { index: false, follow: false }`; read and inject `article.html` exactly as post 1 does.
3. Add the tracing entry in `next.config.ts`.
4. Update the debt row.

## Acceptance
- `grep -c 'style=' src/app/blog/how-our-agentic-setup-works/article.html` → 0
- `grep -c '<table' …/article.html` → 0; `grep -c 'id="failures"' …` → 0; `grep -c 'href="#failures"' …` → 0
- `grep -c '<b>Result</b>' …` → 0; `grep -c 'googleapis' …` → 0
- Each of the 4 comment blocks in source.html appears verbatim in article.html (script: extract `<!--…-->` from both,
  compare as strings; 4/4 match).
- `pnpm check && pnpm typecheck && pnpm test && pnpm build --webpack` pass.
- `curl -s localhost:3100/blog/how-our-agentic-setup-works` after `pnpm start -p 3100` → 200, contains `noindex` and
  `class="logo-link"`.

## Out of scope
Diagram padding and visual audit (task 03), links between posts, dark theme.
