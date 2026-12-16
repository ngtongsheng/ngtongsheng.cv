---
tier: standard
why: CSS layout judgment across 13 sections, 36 figures and 8 tables at desktop and phone widths
depends: [01]
---
# 02 Layout: side quick jump and reading column

## Goal
At >= 1100px viewport, a sticky left sidebar lists the 12 sections and the content sits beside it. Below 1100px, the
existing sticky top bar (`.snav`) shows instead. Prose stays <= 68ch. Figures, tables and the legend card use the full
content column, up to 1200px.

## Context
- The files come from task 01: `public/blog/how-i-automate-my-work.html` and `.css`.
- The source nav is `<nav class="snav">` with 12 anchors (`#overview` … `#failures`), each with a number `<i>`.
  It is currently a horizontal sticky bar. Reuse that one nav element. Don't duplicate the link list.
- Existing widths: `.wrap` max 1200px, `p { max-width: 65ch }`, `.lede` 62ch, `figcaption` 80ch, `.callout` 80ch,
  `.chap-job` 62ch. Figures use 1200-wide SVG viewBoxes inside `.fig-scroll` (which scrolls sideways on narrow screens).
- No JS is allowed (D75: CSP blocks it). Highlighting the active section is out of scope.

## Files to touch
- `public/blog/how-i-automate-my-work.html`
- `public/blog/how-i-automate-my-work.css`

## Steps
1. At >= 1100px: lay out the page as a grid with a sidebar column of about 220px and a content column (minmax(0, 1fr)).
   Choose the grid container from the existing markup: it may need one wrapper element around `nav` + `main`.
   Make the nav `position: sticky; top: 0; height: 100dvh; overflow-y: auto`, with links stacked vertically: number,
   then label. Hide or restyle `.snav-title` to suit a sidebar.
2. Below 1100px: keep the current horizontal sticky bar as it is.
3. Reading width (D76): cap `p`, `li`, `.lede`, `.chap-job`, `.callout` and `figcaption` at 68ch. Leave `figure`,
   `.fig`, `table`, the `.legend-card` and `.spine` free to fill the content column (max 1200px).
   Remove any per-figure cap you added in task 01 only if it conflicts.
4. Anchors: `html { scroll-behavior: smooth }` inside `@media (prefers-reduced-motion: no-preference)`. Give section
   targets a `scroll-margin-top` so the narrow-screen sticky bar doesn't cover headings.
5. Keep every HTML comment intact.

## Acceptance
- `pnpm dev`, then Claude in Chrome at 1440x900: the sidebar stays visible while scrolling, all 12 links jump to
  their sections, paragraph lines are <= ~68ch, and figures are clearly wider than the text.
- At 375x812: no sidebar, top bar present, no horizontal page scroll
  (`document.documentElement.scrollWidth <= innerWidth`), and figures scroll inside `.fig-scroll`.
- Console: 0 CSP violations.
- `grep -c 'style="' public/blog/how-i-automate-my-work.html` → `0`. The `<!--` count still matches the source.
- `pnpm check` passes.

## Out of scope
JS and active-section highlighting, dark theme, site navigation links, word changes.
