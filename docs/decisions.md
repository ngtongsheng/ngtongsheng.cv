# Decisions

2026-12-15 · Baseline adopted (friday docs/guides/project-baseline.md).

2026-12-15 · This public repo is the source of truth; `scripts/check-public-clean.ts` runs in `pnpm check` and fails when flagged paths or terms reappear in tracked files.

2026-12-25 · The island with baked light in `src/scene/` replaces the spinning island of `src/island/`, which is deleted. Why: the same cozy island at animated-film quality needs light baked in Blender, which needs an island that does not spin. The camera circles it instead.

2026-12-26 · The page opens on the whole island with the camera slowly circling it, and stays there. Visitors turn and zoom the background themselves; questions do not move the camera. Why: the owner missed the turning island of the old site. This replaces the fixed views that a question led to, so everything is modelled and baked to be seen from every side.

2026-12-26 · Everybody first loads soft pictures; sharp ones follow on the first zoom in. Why: from far away nobody sees the difference, and the first download stays under 5 MB on a computer and 4 MB on a phone.
