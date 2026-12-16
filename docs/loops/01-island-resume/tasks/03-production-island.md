---
model: opus
effort: medium
why: Large port with performance judgment; the visual centrepiece of the site
depends: [01]
---
# 03 Production island
## Goal
The approved Cozy Island running as a full-screen background, split into focused modules, loading after the page is usable.
## Context
Source: `docs/loops/01-island-resume/assets/floating-road.html`, function `cozyIsland` plus the helpers it uses, the
`paintedSurface` shader, the `miniature` pass and bloom. It is throwaway prototype code: rewrite cleanly, keep the look.
Drop the `golden` and `neon` looks, `hoverScooter`, `cafeRacer`, the look switcher and the sample chat markup.
Pin `three` to the installed version and import from it, not a CDN. Read its types before using an API.
Island rotates slowly one way; rider circles at a different speed on real wheels, following road height.
## Files to touch
`src/island/island-canvas.tsx`, `src/island/world.ts`, `src/island/terrain.ts`, `src/island/materials.ts`,
`src/island/village.ts`, `src/island/wildlife.ts`, `src/island/rider.ts`, `src/island/quality.ts`, `src/app/page.tsx`
## Steps
1. Load the island with a client-only dynamic import, so the page and text render first.
2. Module API: `createIsland(canvas, options)` returns `{ setAnswering(boolean), setCafeSign(text | null), dispose() }`.
   Task 04 uses `setAnswering`, task 09 `setCafeSign`. Implement both: answering raises rider and record speed and brightens
   lanterns, eased over about a second. The cafe sign draws plain text on a canvas texture, capped at 24 characters.
3. `quality.ts`: start from device hints, then watch frame time and step down (pixel ratio, shadow map size, foliage detail,
   post-processing) to hold a smooth frame rate. Phones get a lighter tier from the start.
4. Respect `prefers-reduced-motion`. If WebGL is unavailable show a plain themed background; the conversation still works.
5. Pause rendering when the tab is hidden. Dispose geometries, materials and listeners on unmount.
## Acceptance
`pnpm check`, `pnpm typecheck`, `pnpm build` exit 0. Open the running page in a browser and confirm: island renders at about 90% of
desktop width, rider on wheels moves along the road, no console errors, 3D code is in a separately loaded chunk. Test `quality.ts`
step-down logic with unit tests. Attach a desktop and a phone-width screenshot path to the log.
## Out of scope
Conversation UI, music.
