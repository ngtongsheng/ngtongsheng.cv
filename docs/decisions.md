# Decisions

2026-12-15 · Baseline adopted (friday docs/guides/project-baseline.md).

2026-12-15 · This public repo is the source of truth; `scripts/check-public-clean.ts` runs in `pnpm check` and fails when flagged paths or terms reappear in tracked files.

2026-12-25 · The island with baked light in `src/scene/` replaces the spinning island of `src/island/`, which is deleted. Why: the same cozy island at animated-film quality needs light baked in Blender, which needs an island that does not spin and a camera that glides between views.
