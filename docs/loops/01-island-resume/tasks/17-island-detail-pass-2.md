---
model: opus
effort: high
why: Visual craft inside a performance budget; needs taste and iteration against screenshots
depends: [16]
---
# 17 Island detail pass 2: roofs, then props
## Goal
Finish the refinement the owner asked for ("more artsy and detailed", reference screenshot at `/private/tmp/claude-501/-Users-tongshengng-work-projects-gq-projects-crm/6fdcebf3-6070-414d-a2f2-e28adf4db1d7/images/9.jpg`). Pass 1 (task 16) is merged in this branch; read its log lines in `loop.md` first.
## Scope
1. **Roofs** (cafe, record house, bookshop, cabin, windmill cone): shingles currently read as a blocky tile grid. Make them look hand-laid: rounded or tapered shingle shapes, rows offset by half a shingle, small random rotation and height per shingle, a ridge cap, slight colour variation per row, a darker gap between rows, and eave overhang shadow. Keep draw calls merged.
2. **Props from the reference**: dock planks with posts and rope, crates, barrels, rope coils, hanging lanterns on posts, small signposts. Place them where they make sense near the cafe, dock and road, inside the approved layout (do not move the buildings or road).
3. **Windmill sails and cone roof**, **pines** (layered tiers with slight droop and colour variation instead of smooth cones), **observatory** if cheap.
4. Keep every rule from task 16: no new dependencies, no network, tiers drop fine detail first, chunk growth at most about +60 KB gzip, `src/island/**` and tests only, no reaction or API changes.
## Acceptance
`pnpm check`, `pnpm typecheck`, `pnpm test`, `pnpm build` exit 0. Before and after screenshots (desktop 1440x900, phone 400px, close crops of a roof, the dock, a pine). Triangle, draw call and chunk numbers before and after. Honest note on what still looks low-poly. Island loads with no console errors; rider, cat and answering reactions still work.
## Out of scope
Rider and sidecar models, music, sky and water, conversation UI, anything outside `src/island` except tests and the loop log.
