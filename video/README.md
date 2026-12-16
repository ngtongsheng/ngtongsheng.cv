# Explainer video kit

Builds narrated 16:9 explainer videos (1920x1080, 30fps, H.264 + AAC, Kokoro
voice, WebVTT captions) with hyperframes. Used for the chapter videos of
`/blog/how-i-automate-my-work`.

## Setup (once per machine)

```bash
bash video/setup.sh
```

It installs espeak-ng, Python 3.12 (mise), a venv at
`~/.local/share/video-kit/venv` with Kokoro, downloads the voice model and
warms up the pinned hyperframes. It ends with `setup ok`.

## Use

Follow the repo skill `.claude/skills/video/SKILL.md`; its `references/house-style.md` holds the signed-off look as
rules. Quick start on a new machine:

```bash
bash video/setup.sh                                                    # once, ends with `setup ok`
~/.local/share/video-kit/venv/bin/python video/build.py video/content/<slug>.json --no-render
npx hyperframes@0.10.15 check video/out/<slug> --at <settle points>    # printed by the build
~/.local/share/video-kit/venv/bin/python video/build.py video/content/<slug>.json
```

Renders go to `video/out/` and cached audio to `video/.cache/`; both are gitignored.
