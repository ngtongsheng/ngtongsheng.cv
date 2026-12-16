---
tier: standard
why: one more chapter in the established kit and style, plus a one-line embed
depends: [15]
---
# 16 Video for "The dashboard works while I am away"
## Goal
`public/blog/video/11-while-away.{mp4,jpg,vtt}` exists, verified, and is embedded under that h2 like the other 10.
## Context
- The owner dropped "What still goes wrong" (page chapter 11), not this chapter; the earlier loop misread it. This chapter needs a video.
- Follow `.claude/skills/video/SKILL.md` + `references/house-style.md`: styling hard, presentation from this chapter's content; opening and closing pictures must differ from chapters 01-10 (`video/content/*.json`). Build a new kind with tests if the content needs one.
- Section: the `<h2>The dashboard works while I am away</h2>` section of `src/app/blog/how-i-automate-my-work/article.html` (asleep vs parked sessions, idle timers, notices, quiet hours etc.; read it fully).
- Embed pattern: copy an existing `<video class="chap-video" ...>` line from the article (right after the section's head div).
- Rules: never `npx hyperframes events`/`share`/`preview --background`; `npx hyperframes@0.10.15`; no new packages; headless Chrome only with a throwaway profile; anchor stopwords ("one", "two", "does", "done") cannot anchor; run `biome format --write` on the JSON.
## Files to touch
- `video/content/11-while-away.json`, any new kind + test, `public/blog/video/11-while-away.*`, the article (one line).
## Acceptance
- lint 0 errors, `check --at <settle points>` passes, ffprobe video+audio 1920x1080, 60-120 s, <= 6 MiB, VTT parses (`ffmpeg -v error -i x.vtt -f webvtt -y /dev/null`), bed >= 25 dB under voice; settle frames read.
- `grep -c '<video' src/app/blog/how-i-automate-my-work/article.html` = 11; `pnpm check`, `pnpm typecheck`, `pnpm test`, kit pytest pass.
## Out of scope
Other chapters.
