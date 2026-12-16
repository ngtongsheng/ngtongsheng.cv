---
tier: economy
why: copy pinned upstream files and link them; no logic
depends: [03]
---
# 08 Install HeyGen hyperframes skills (pinned v0.10.15)
## Goal
The 9 upstream skills from `heygen-com/hyperframes` tag `v0.10.15` (`skills/*`: hyperframes, hyperframes-cli, hyperframes-registry, media-use, style-sampling, slideshow, figma, remotion-to-hyperframes, reverse-any-video) are in `~/work/config/agents/skills/` and linked for every harness.
## Context
- D103-D105 in `../loop.md`. Apache-2.0 upstream; keep their LICENSE/NOTICE if the skills dir has one.
- Linking: `~/work/bin/links.mjs` (uses `link-map.mjs`; one link per skill into `~/.agents/skills` and `~/.claude/skills`). Read its usage first.
- Telemetry: the core skill says to run `npx hyperframes events --skill=...` as a usage note. The owner declined. Do NOT run it.
## Files to touch
- `~/work/config/agents/skills/<9 skill dirs>` (verbatim copies)
- `~/work/config/agents/skills/video/SKILL.md`: add a short "Upstream skills" section: load `hyperframes` (and `hyperframes-registry` before hand-building any named visual) before composing; never send the usage note (`hyperframes events`); our kit pins 0.10.15 so the skills' `plugin-cli.mjs` and `npx hyperframes@0.10.15` must match.
## Steps
1. `git clone --depth 1 --branch v0.10.15 --filter=blob:none --sparse https://github.com/heygen-com/hyperframes <scratch>` then `git sparse-checkout set skills`; copy each `skills/<name>` dir. Abort if a name collides with an existing non-HeyGen skill.
2. Run the links script so each skill resolves under `~/.claude/skills/` and `~/.agents/skills/`.
3. Edit the video skill as above.
## Acceptance
- `ls ~/.claude/skills/hyperframes/SKILL.md ~/.claude/skills/hyperframes-registry/SKILL.md ~/.agents/skills/style-sampling/SKILL.md` all resolve.
- `grep -c "hyperframes events" ~/work/config/agents/skills/video/SKILL.md` >= 1 (the never-run rule).
- No `hyperframes events` command was run (state it in the report).
## Out of scope
Kit changes (#09). Committing (orchestrator syncs ~/work).
