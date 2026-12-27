# Playing figures

Scripts for the figures of a post that play with a voice (`src/blog-figure/`). How to make one:
[.claude/skills/video/SKILL.md](../.claude/skills/video/SKILL.md). Needs `uv`, `ffmpeg` and Chrome.

| Command | Does |
|---|---|
| `pnpm figure:voice <name>` | speaks `figures/<name>.json` and writes the word timings |
| `pnpm figure:sound <name>` | mixes the voice with the effects into the MP3 |
| `pnpm figure:render <name> --stills 10 40` | pictures of the figure at those seconds |
| `pnpm figure:render <name>` | the MP4 |

Work files go to `video/out/`, which is gitignored.

`assets/fonts/bricolage-grotesque-latin.woff2` is read by `art/buildings/cafe.py`.
