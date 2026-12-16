---
tier: standard
why: adapting a skill and writing an installer script; judgment on what to cut, little logic
depends: []
---
# 01 Global video skill + setup script
## Goal
The adapted `video` skill is installed globally, and `video/setup.sh` exists for the owner to run once.
## Context
- Source skill (verbatim from the owner): `docs/loops/10-chapter-videos/assets/source-skill/` (SKILL.md + 2 references).
- Decisions D88, D89, D92-D95, D100 in `../loop.md`.
- Skills dir: `~/work/config/agents/skills/` (symlinked as `~/.agents/skills`). Use the `writing-for-agents` skill for the edit.
- Kokoro: PyPI `kokoro` (+ `soundfile`), `KPipeline(lang_code='a')`, voice `af_heart`, 24 kHz. Check its README on PyPI/GitHub for the current Python range and espeak-ng need before writing setup.sh.
## Files to touch
- `~/work/config/agents/skills/video/SKILL.md`, `references/chart-rules.md`, `references/hyperframes-traps.md`
- `video/setup.sh`, `video/README.md`, `.gitignore` (add `video/out/`, `video/.cache/`)
## Steps
1. Copy the 3 source files into the skill dir. Adapt SKILL.md: one 16:9 explainer kit (drop Path A promo and the routing table's promo rows), `$EXPLAINER_KIT` = `~/work/projects/tong-sheng-resume/video`, venv at `~/.local/share/video-kit/venv`, Kokoro voice default, frame width 1920 (fix 1080-wide numbers and crop example in the references to 1920x1080; keep proportions). Keep the verification and reporting sections intact.
2. Write `video/setup.sh` (idempotent, `set -euo pipefail`): `brew install espeak-ng` if missing; `mise install python@3.12`; create the venv at D93 with that python; pip install pinned `kokoro`, `soundfile`, `pytest`; run a one-line Kokoro synth to download the model; `npx -y hyperframes@0.10.15 --version`; print `setup ok`.
3. `video/README.md`: what the kit is, run setup once, point to the skill.
4. Commit the skill in `~/work` (normal main sync); commit repo files on the loop branch.
## Acceptance
- `bash -n video/setup.sh` exits 0; `shellcheck video/setup.sh` clean if installed.
- `ls ~/.agents/skills/video/SKILL.md` resolves; `grep -c "Path A" ~/.agents/skills/video/SKILL.md` is 0.
- Park for owner action: run setup.sh. Then `~/.local/share/video-kit/venv/bin/python -c "import kokoro"` exits 0.
## Out of scope
Kit code (#02). Running installers yourself.
