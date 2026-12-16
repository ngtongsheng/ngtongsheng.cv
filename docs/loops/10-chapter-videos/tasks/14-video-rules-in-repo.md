---
tier: frontier
why: distilling six review rounds into rules future agents must follow; judgment on what is a rule vs a detail
depends: [04]
---
# 14 House rules and video skill checked into the repo
## Goal
Any coding agent on any machine can make a new chapter video in the signed-off style from the repo alone: the video
skill lives in the repo, and a house-style rules file states the signed-off pattern as hard rules.
## Context
- Owner (verbatim, on sign-off): "i want u to write some rules, check in rules to the branch, alot with the video skill, so in the future ai can use the same pattern for all video, i can also use other coding agent or other machine to work on this."
- Repo convention for skills: `.claude/skills/<name>/SKILL.md`, referenced from the root `AGENTS.md` (see the chat-review line) so non-Claude agents find it too. Use the `writing-for-agents` skill.
- Source material: global skill `~/work/config/agents/skills/video/` (SKILL.md + references), `video/assets/look.md` (art direction with numbers), `video/README.md`, `video/setup.sh`, `video/content/01-how-i-work.json` (the signed-off reference), loop decisions D86-D110 in `../loop.md` and the owner feedback lines in its Log (what was rejected and why).
- Rejected looks (must become "never" rules): slide-style heading + sentence/bullet scenes; cards wrapping layers; orange arrows/chevrons; the rider and any recognisable-object background; plain static background.
- Signed-off pattern (must become rules): show-don't-write visual kinds (hub, flow with token, loop, tally, layers as camera dive, title, close); labels <= 4 words; no scene headings; parts land on the narration word (anchors); camera moves and blur-whip seams; continuous root-level abstract background (2 soft fields + slow bokeh, <= 7 px/s); dark palette from `video/assets/palette.md`; Kokoro `af_heart` voice; site lofi bed ~28 dB under voice; 1920x1080 30fps, <= 6 MB, 60-120 s; VTT captions; verification gate (pytest, lint, check, ffprobe, VTT, read frames).
- Machine/agent portability: what another machine needs (`video/setup.sh`, the HeyGen hyperframes skills pinned v0.10.15 via `npx skills add heygen-com/hyperframes` or the ~/work config, never run `hyperframes events`, headless Chrome only with a throwaway profile), and the commands to build one chapter end to end.
## Files to touch
- `.claude/skills/video/SKILL.md` and `.claude/skills/video/references/{chart-rules.md,hyperframes-traps.md,house-style.md}` (moved from the global skill, updated to current kit reality: `kit/scenes/` package, kinds, `check` not `inspect`, music bed on, WebVTT check command `ffmpeg -v error -i x.vtt -f webvtt -y /dev/null`).
- `house-style.md`: the rules (Always / Never / Numbers), short, each with a one-line why; link `video/assets/look.md` for details instead of copying it.
- Root `AGENTS.md`: one line pointing to the skill for video work.
- `video/README.md`: point to the skill; quick start for a new machine.
- Global `~/work/config/agents/skills/video/`: replace SKILL.md with a short stub that points to the repo skill path (keep it discoverable for other projects); delete its references (now in the repo). Do not commit ~/work (orchestrator syncs).
## Steps
1. Write `house-style.md` from the sources; keep it under ~80 lines.
2. Move and update the skill into `.claude/skills/video/`; fix stale lines.
3. Root AGENTS.md line, README quick start, global stub.
## Acceptance
- `ls .claude/skills/video/SKILL.md .claude/skills/video/references/house-style.md` resolve; `grep -n "skills/video" AGENTS.md` matches.
- `grep -niE "inspect --at|no music bed|1080-wide" .claude/skills/video -r` returns nothing.
- house-style.md contains a Never section naming: heading + sentence scenes, cards around layers, arrows/chevrons, recognisable-object backgrounds.
- `pnpm check` exit 0.
## Out of scope
Kit code changes. Rendering.
