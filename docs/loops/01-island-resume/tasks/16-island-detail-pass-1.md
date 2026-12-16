---
model: opus
effort: high
why: Open-ended visual craft inside a performance budget; needs taste and iteration against screenshots
depends: [03]
---
# 16 Island detail pass 1: hero pieces
## Goal
The island keeps its approved cozy art direction (D2, look `cozyIsland`) but reads as refined and hand-crafted instead of low-poly. Owner reference: a code-built stylised island with rounded and bevelled forms, individual roof shingles and wall planks, small props (crates, barrels, lanterns, ropes), painted wood and stone surfaces, soft ambient shading, and stones whose faces are smoothed rather than flat-shaded.
## Context
Owner feedback on the live preview: the art direction is right, the level of detail is not. Rules that stay: built from code with no bought models or downloaded assets (D3), the rider and sidecar cat (D4), the answering reactions (D5), the quality tiers and step-down logic in `src/island/quality.ts`, reduced-motion behaviour, the CSP (no remote assets, `img-src 'self' blob: data:`), the `createIsland` API.
## Scope of this pass (hero pieces only)
1. **Buildings** (cafe, record house, windmill, domes and any other village structure): rounded or bevelled edges, individual shingles on roofs, planks with small gaps and slight irregularity, window frames and sills, doors, porch posts and rails where it fits, chimneys, small hanging lanterns. Slight per-piece variation so nothing looks stamped.
2. **The great tree and the main puffy trees**: keep the cotton-candy puff style, but add finer clumps, colour variation between puffs, a shaded underside and a painted texture so they stop reading as plain spheres. Trunks get bark ridges and a flared base.
3. **Rocks**: smoothed normals with a few readable facets, layered strata colour, moss or grass tufts at the base.
4. **Ground and road**: painted ground with soft colour blending (grass to sand), a subtle detail normal, tufts and pebbles along the road edge.
5. **Materials**: generate painted textures (wood grain, stone, plaster, shingle) and detail normal or roughness maps in code from seeded noise onto small canvases or data textures, shared across meshes. Add soft baked-looking ambient occlusion through vertex colours where it is cheap.
6. **Lighting**: keep the approved mood; tune shadows, contact darkening and rim light so the new detail reads. No heavy new post-processing passes.
## Budget
- Keep draw calls close to today by merging and instancing. Report triangle count and draw calls before and after.
- First-load cost: the 3D chunk may grow by at most about 100 KB gzip. Report the size before and after.
- Every added detail must respect the quality tiers: lower tiers drop the finer detail (smaller textures, fewer props and shingles, simpler materials) before dropping resolution. Add or adjust a tier test if the tier table changes.
- No new dependencies. No network requests.
## Steps
1. Read `src/island/*`, `assets/floating-road.html` (the approved prototype) and the task 03 notes in `loop.md` first. Capture before screenshots.
2. Work piece by piece, in the order above. After each piece, capture a screenshot and compare it with the reference style, then refine. Prefer a few well-made details to many noisy ones.
3. Keep pure logic (seeded noise, texture generation parameters, tier tables) in small testable modules and unit test it.
4. Browser checks: run `pnpm start` and capture screenshots at 1440x900 and 400px wide. If the Claude in Chrome extension is not connected, use headless Chrome through a CDP script in the scratchpad. Include a close crop of the cafe or house, the great tree, a rock and the road.
## Acceptance
`pnpm check`, `pnpm typecheck`, `pnpm test`, `pnpm build` exit 0. Before and after screenshot paths (desktop and phone, plus close crops) in the report, with a short honest note on what still looks low-poly. Triangle, draw call and chunk size numbers before and after. The island still loads without console errors and the rider, sidecar cat and answering reactions still work.
## Out of scope
Wildlife, the rider and sidecar models, music, the sky and water backdrop, the conversation UI, anything outside `src/island` except the tests and the loop log.
