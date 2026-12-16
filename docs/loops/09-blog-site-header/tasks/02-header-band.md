---
tier: standard
why: CSS overrides of an existing component on one route, verified in a browser at two widths
depends: [01]
---
# 02 Header band

## Goal
The blog page renders `<IdentityMarks />` in a top band. The logo is on the left, and LinkedIn, music and Download CV
are on the right. The band scrolls away with the page and always uses day (light) colours. Nothing else on the island
or the company pages changes.

## Context
- `src/identity/identity-marks.tsx` renders `<div class="identity">` holding the logo `svg.logo`, `a.linkedin`,
  `button.music` and the CV button (`.cv-download`).
- `src/app/globals.css` makes `.identity > *` `position: fixed` at the screen corners (`.logo` around line 249,
  `.linkedin` line 261, then `.music` and `.cv-download`). The tiles are 44px and share the `--panel/--ink/--line`
  surface. `.logo` has a drop shadow made for the sky.
- Day token values (globals.css `[data-phase="day"]`): `--panel: rgb(250 250 248 / 0.92)`, `--ink: #16181d`,
  `--line: rgb(22 24 29 / 0.22)`, `--accent: #16181d`, `--on-accent: #fafaf8`.
- Task 01 made `src/app/blog/how-i-automate-my-work/page.tsx` render a wrapper (for example `.post`) with the article,
  and scoped the post tokens. Read both files first.
- Owner layout (D81):
  ```
  | TS                       [in] [♪] [CV ↓]   |  <- band, scrolls away
  | 00 ... sidebar (sticky) | article          |
  ```
  At >= 1100px the band sits above the sidebar + content grid, full width. Below 1100px it sits above the hero, and
  the quick-jump top bar still sticks at top 0 once scrolled.

## Files to touch
- `src/app/blog/how-i-automate-my-work/page.tsx`
- `src/app/blog/how-i-automate-my-work/post.css`

## Steps
1. Render `<IdentityMarks />` before the article inside the page. Don't change the component's props or markup.
2. In `post.css`, scoped to the blog wrapper or route:
   - make `.identity` a flex row (logo left, the other three right) with about 24px side padding and a total band
     height of about 92px;
   - set `.identity > *` to `position: static`;
   - set the day token values on `.identity`;
   - remove the logo drop shadow (it was for the sky).
   Keep the 44px tile sizes and the focus outlines.
3. Make sure the sidebar's `height: 100dvh` sticky behaviour still works with the band above it (the sidebar sticks
   to top 0 after the band scrolls away).
4. Keep `globals.css` untouched. If something truly can't be done from `post.css`, report it as a deviation.

## Acceptance
- `pnpm build` (or `--webpack` in a worktree with symlinked node_modules), then `pnpm start -p <port>`.
- Headless Chrome plus a Node DevTools-protocol script (the extension is not connected), at 1440x900 and 375x812, with
  `data-phase` forced to `night`, then `day`:
  - The band is at the top, with the logo on the left and 3 tiles on the right, all in day colours (computed `.logo`
    colour is `rgb(22, 24, 29)`). Read the screenshots with the Read tool and describe them.
  - After `scrollTo(0, 2000)`: the band is off screen, the sidebar (1440) or top bar (375) is pinned at top 0, and no
    `.identity` child is visible.
  - 0 CSP or "Refused to" console lines. `scrollWidth <= innerWidth` at 375.
  - `curl -s -X POST <host>/api/cv -H 'content-type: application/json' -d '{}' -o /dev/null -w '%{http_code} %{content_type}'`
    gives `200 application/pdf`. The LinkedIn `href` is non-empty if `siteConfig.linkedinUrl` is set.
- Island regression: a headless screenshot of `/` at 1440 still shows the fixed corner marks.
- All 5 comment blocks still appear verbatim in `curl` output.
- `pnpm check`, `pnpm typecheck`, `pnpm test` and `pnpm build` pass.

## Out of scope
Logo as a home link, a sticky header, changes to `IdentityMarks` or `globals.css`, dark theme.
