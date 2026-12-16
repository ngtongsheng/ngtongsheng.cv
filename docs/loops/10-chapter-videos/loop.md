# Loop 10: Chapter videos for the automation post
Orchestrator: frontier
## Goal
Each of the 11 content chapters (12 minus "The dashboard works while I am away") of `/blog/how-i-automate-my-work` has a 60-120s narrated 16:9 video (female Kokoro
voice, dark cinematic look, WebVTT captions) embedded under its h2 as click-to-play. Videos come from a reusable
16:9 explainer kit in `video/` driven by a global `video` skill. The pilot (chapter 1) is signed off by the owner
before the other 11 are made. Merged to main and pushed.
## Decisions
| ID | Decision | Why | Rejected |
|---|---|---|---|
| D86 | 11 videos: every h2 except "What the colours mean" and loop chapter 11 "The dashboard works while I am away" (owner dropped it 2026-12-06) | Legend has nothing to narrate | All 13 |
| D87 | 60-120s condensed first-person script per chapter, explainer style; every claim and number traces to the chapter text; diagrams rebuilt as scenes | ~15-20 min total; verbatim would be ~1 h | Verbatim read; 30s teasers |
| D88 | Voice: Kokoro (local, open source), voice `af_heart`, lang `a` | Free, no key, no data sent out, natural female voice | OpenAI TTS, ElevenLabs, macOS Samantha |
| D89 | 1920x1080, 30fps, H.264 + AAC, `+faststart`, target <= 6 MB each; poster JPG at the title card | 16:9 per owner; keeps repo and page light | 1080x1920 kit default |
| D90 | Dark cinematic look: one dark surface, blog fonts (copied locally into the kit), palette run through a validator (dataviz skill); light accents only as text, darkened steps for marks (chart-rules.md) | Owner pick | Blog light theme; music bed |
| D91 | Superseded by D104 | | |
| D92 | Kit lives in `video/` in this repo, outside the Next build; one explainer kit only (no promo kit). Source, scenes, content JSON and tests committed; `out/`, audio and frames gitignored | Owner pick; 16:9 explainer covers every chapter | Standalone repo |
| D93 | Kit Python env lives at `~/.local/share/video-kit/venv` (Python 3.12 via mise), not inside the repo | Loop work runs in worktrees; one owner-run setup must serve them all. Kokoro does not support 3.13 | `video/.venv` per worktree |
| D94 | hyperframes pinned at `0.10.15` via `npx hyperframes@0.10.15` | Version on npm at plan time; skill demands a pin | Unpinned |
| D95 | Superseded by D111. Was: global skill at `~/work/config/agents/skills/video/` (symlinked to `~/.agents/skills`), adapted from `assets/source-skill/`: 16:9 explainer only, `$EXPLAINER_KIT` documented as this repo's `video/`, promo path removed | Reusable from any project | Repo-only README |
| D96 | WebVTT captions generated from each scene's narration and its TTS duration | Accessibility; readable muted | No captions |
| D97 | Embed: `<video controls preload="none" playsinline poster>` + `<track kind="captions" default>` directly under each h2, full reading width; files in `public/blog/video/<chapter-slug>.{mp4,jpg,vtt}` | Page stays light until clicked | Muted autoplay; YouTube |
| D98 | Pilot = chapter 1 "How I work: one dashboard on top of a company foundation"; loop stops at #04 for owner sign-off before #05/#06 | Owner: one video first, sign off, then the rest; diagram-heavy chapter stress-tests the kit | Friday chapter |
| D99 | Scripts are not gated; owner reviews the pilot video only. Feedback at #04 goes back into the kit/pilot, re-rendered, then asked again | Re-renders are local and free | Script approval gate |
| D100 | Installers run by the owner via `video/setup.sh` (brew espeak-ng, mise python 3.12, pip kokoro/torch into D93 venv, model download, `npx hyperframes@0.10.15` warm-up) | Owner pick: nothing installs unattended | Allow rules |
| D101 | Loop 09 runs and merges first; this loop starts after it. #07 edits the post as loop 09 left it (Next page) | Avoid conflicts on the post | Parallel |
| D102 | Merge to main pre-approved once `pnpm check`, `pnpm typecheck`, `pnpm test`, `pnpm build`, kit pytest pass and headless browser pass shows 0 CSP errors and videos play | Same bar as D85 | Owner merges |
| D103 | Install HeyGen's official hyperframes skills (9, pinned v0.10.15, Apache-2.0) into `~/work/config/agents/skills`; decline the usage note (never run `hyperframes events`) | Owner: pilot looked like slides; these carry motion, look, explainer and a ~450-block registry for the same engine | Remotion skills (engine switch) |
| D104 | Music: the site's lofi loop `public/music/warm-cup-of-coffee.mp3`, mixed barely audible (~30 dB under voice), faded, looped | Owner: "extremely soft until can't barely hear"; track already used on the site | No music; new track |
| D105 | Motion and design pass (#09) reworks the kit and re-renders the pilot; content unchanged; owner reviews again at #04 | Owner: content fine, look slide-like and plain | Restart from a style-sampling style |
| D106 | Visual pass (#10): every beat shown as a picture (icons, hub-and-satellite, moving tokens, counters); on-screen text only short labels; narration unchanged | Owner: "still see this presentation slide like sentence... make everything more visual" | More motion on the same text layouts |
| D107 | Superseded by D109. Was: the site's three.js motor rider rides left to right tied to video progress over a slow night parallax (<= 3 layers), replacing light pools + grid; sprite captured from `src/island/rider.ts` into committed PNGs; `src/` untouched | Owner idea; ties the videos to the home page | Hand-drawn rider; live 3D in every render |
| D108 | Layers scene: no cards, no orange arrows; "feeds" shown without arrows | Owner disliked both | |
| D109 | Background: minimal abstract dark field with subtle slow movement; rider system deleted | Owner: rider "doesnt look good"; content must stay the focus | Rider; night parallax |
| D110 | Layers scene = camera dive (Me, Personal, Git, Company full-screen in turn, then pull-back to all four); background adds slow soft blur shapes | Owner pick from 4 options; asked for subtle slow blur | Isometric stack, concentric rings, foundation build |
| D111 | Video skill + house-style rules live in the repo (`.claude/skills/video/`, referenced from root AGENTS.md); global skill becomes a stub pointing there | Owner: other agents and machines must reproduce the signed-off pattern from the repo | Global-only skill |
| D112 | #05/#06 run on frontier (was standard) | Storyboarding visual metaphors per chapter is judgment; owner rejected text-led output 3 times | standard |
| D113 | House style enforces styling only; presentation follows each chapter's content; pilot is a reference, not a template; new kinds when content needs them; chapters 2-7 redone (#15) | Owner: "we only enforce styling, not presentation" after ch2 looked like ch1 | Keep templated chapters |
| D114 | Remaining video tasks run on standard (sonnet/high), not frontier: #15 rest, #06 rest; orchestrator verifies frames | Owner low on usage | frontier (opus) |
| Preflight | Installers -> owner action (D100). Push to main deploys Vercel; `Bash(git push origin HEAD:main)` already allowed. Kokoro model download is in setup.sh. No secrets, no sign-ins | | |
## Tasks
| # | Task | Status | Depends | Tier |
|---|---|---|---|---|
| 01 | Install adapted global `video` skill; write `video/setup.sh` + kit skeleton | done | loop 09 merged | standard |
| 02 | 16:9 dark explainer kit: build.py, scene kinds, Kokoro TTS, VTT, palette, tests | done | 01, owner setup | frontier |
| 03 | Pilot: chapter 1 storyboard, script, render, frame-verify | done | 02 | frontier |
| 04 | Owner sign-off on pilot | done | 13 | economy |
| 05 | Chapters 2-6: scripts, render, frame-verify | done | 14 | frontier |
| 06 | Chapters 7-10, 12: scripts, render, frame-verify | done | 05 | frontier |
| 07 | Embed 11 videos in the post, CSP check, browser pass, merge | done | 15 | standard |
| 08 | Install HeyGen hyperframes skills v0.10.15 | done | 03 | economy |
| 09 | Motion and design pass on kit; re-render pilot with soft lofi bed | done | 08 | frontier |
| 10 | Visual scenes: show, not write; re-render pilot | done | 09 | frontier |
| 11 | Rider parallax background; layers without cards or arrows; re-render pilot | done | 10 | frontier |
| 12 | Minimal abstract background; remove rider; re-render pilot | done | 11 | frontier |
| 13 | Layers camera dive; slow background blur; re-render pilot | done | 12 | frontier |
| 14 | House-style rules + video skill in repo | done | 04 | frontier |
| 15 | Content-driven redo of chapters 2-7 | done | 06 (current chapter only) | frontier |
| 16 | Video for "The dashboard works while I am away"; embed | done | 15 | standard |
<!-- status: todo | in-progress | done | blocked: <reason> -->
## Owner actions
- After #01: run `! bash video/setup.sh` from the worktree #01 names (installs are machine-wide; venv at D93). Expect it to end with `setup ok`.
- #04: watch `video/out/01-how-i-work.mp4` (path printed by #03). Reply "signed off" or give feedback; executor resumes with `/execute-loop docs/loops/10-chapter-videos`.
## Log
<!-- one line per event: YYYY-MM-DD · #NN · result · next -->
2026-12-06 · plan · loop written; skill source extracted from owner's "Video skill.html" into assets/source-skill · run loop 09 first
2026-12-06 · #01 · started · standard
2026-12-06 · #01 · decision · skill linked into ~/.agents/skills and ~/.claude/skills via symlinks; frame thumbs 960 wide, crop 1280x720; kokoro 0.9.4, soundfile 0.14.0, pytest 9.2.0 pinned · subagent deviations
2026-12-06 · #01 · done · bash -n ok, skill resolves, 0 "Path A"; shellcheck not installed; setup.sh untested (owner runs it) · skill committed in ~/work
2026-12-06 · #02 · blocked · owner — run `bash video/setup.sh` from the worktree, expect `setup ok` · resume /execute-loop
2026-12-06 · #01 · decision · setup.sh prefers Homebrew python@3.12 (already installed); mise 2026.6.11 attestation check failed on python 3.12.16 (TSA cert mismatch, sigstore reachable) · owner re-runs setup
2026-12-06 · plan · decision · owner dropped chapter 11 video; read as loop numbering ("The dashboard works while I am away", page chapter 10), not "What still goes wrong" (unnumbered on the page) · 11 videos
2026-12-06 · setup · owner ran setup.sh: setup ok, kokoro imports, hyperframes 0.10.15 · #02
2026-12-06 · #02 · started · frontier
2026-12-06 · #02 · decision · added kit/compose.py + kit/render.py; projects generated into video/out/<slug>/; inspect deprecated -> use check; biome ignores vendored gsap.min.js; palette surface #12141b, slots #4a8fd6/#d9773a, validator pass · subagent deviations
2026-12-06 · #02 · done · pytest 14 pass, lint 0/0, ffprobe video+audio 1920x1080, smoke 23.3s 585 KB, pnpm check 0, frames read · #03
2026-12-06 · #03 · started · frontier
2026-12-06 · #03 · decision · new scene kind `layers` for the overview diagram; contracts table and hook counts left out to stay <120s; narration says "merge request"/"identifier"; VTT check is `ffmpeg -i x.vtt -f webvtt -y /dev/null` (`-f null` exits 234 on any subtitle-only file) · subagent deviations
2026-12-06 · #03 · done · pytest 19 pass, lint 0/0, 96.3s 1920x1080 video+audio 2.7 MB, VTT ok, last cue is closing line, pnpm check 0, frames read · #04
2026-12-06 · #04 · blocked · owner — watch video/out/01-how-i-work.mp4 in the worktree and sign off · #05/#06 wait
2026-12-06 · #04 · feedback · owner: "the content itself is fine, but the motion and presentation look pretty much like a presentation slide, the background is also pretty plain and boring" · research → D103-D105, add #08/#09; #04 now depends on #09
2026-12-06 · #08 · started · economy
2026-12-06 · #08 · decision · linked via scratch call to links.mjs applyLinks (no CLI); Apache LICENSE copied as skills/HYPERFRAMES-LICENSE; upstream skills still tell agents to run `hyperframes events` (kept verbatim; video skill + task prompts forbid it; beacon only fires on that command) · subagent deviations
2026-12-06 · #08 · done · 9 skills resolve in ~/.claude and ~/.agents, never-run note present, ~/work synced · #09
2026-12-06 · #09 · started · frontier
2026-12-06 · #09 · decision · registry blocks mk-background, dynamic-grid, grain-overlay (static), kinetic-center-build, zoom-through-transition adapted into video/blocks + kit; elements timed to narration words (kit/anchors.py); bed mixed in ffmpeg (Studio preview silent); CRF 32 to fit 6 MB; scenes.py 211 lines kept · subagent deviations
2026-12-06 · #09 · done · pytest 31 pass, lint 0/0, check ok, 96.3s 1920x1080 video+audio 5.44 MB, VTT ok, voice -16.0 / bed -44.6 LUFS (28.6 dB under), pnpm check 0, frames read · #04
2026-12-06 · #04 · blocked · owner — second review of video/out/01-how-i-work.mp4 · #05/#06 wait
2026-12-06 · #04 · feedback · owner on #09 render: "i still see this presentation slide like sentence? can make everything more visual whenever it makes senses?" (screenshot: heading + one bullet line) · D106, add #10
2026-12-06 · #10 · started · frontier
2026-12-06 · #10 · decision · scenes.py -> kit/scenes/ package; new kinds hub, loop, tally; bullets/statement/split retired; no headings; labels <= 4 words (schema-enforced); 29 original line icons; scene 6 drops 3 unspoken numbers · subagent deviations
2026-12-06 · #10 · done · pytest 39 pass, lint 0/0, check ok, 96.3s video+audio 5.2 MB, VTT ok, bed 28.6 dB under, pnpm check 0, frames read (layers, flow, tally) · #04
2026-12-06 · #04 · blocked · owner — third review of video/out/01-how-i-work.mp4 · #05/#06 wait
2026-12-06 · #04 · feedback · owner on #10 render: "almost there"; dislikes the layers scene cards and orange arrows; wants the home page motor rider riding left to right with video progress over a slow night parallax · D107, D108, add #11
2026-12-06 · #11 · started · frontier
2026-12-06 · #11 · decision · rider sprite sheet (12 frames) captured from real createRider via vite + headless Chrome into video/assets/rider/; every scene scaled 0.9 to reserve the rider band, labels 30->32px; feed shown as rising dots (look.md bans glow); first capture run used the owner's real Chrome profile, re-run with a throwaway profile · subagent deviations
2026-12-06 · #11 · done · pytest 45 pass, lint 0/0, check ok, typecheck 0, src/ untouched, 96.3s video+audio 5.6 MB, VTT ok, bed 28.6 dB under, frames read (layers, end, rider positions) · #04
2026-12-06 · #04 · blocked · owner — fourth review of video/out/01-how-i-work.mp4 · #05/#06 wait
2026-12-06 · #04 · feedback · owner on #11: "the rider is not a good idea, doesnt look good. can fall back to some minimal abstract background, with sutle movement without distracting the content" · D109, add #12
2026-12-06 · #12 · started · frontier
2026-12-06 · #12 · decision · background = 2 soft radial fields (blue 10% upper-left, orange 6% lower-right) on #12141b, drift <= 7 px/s, adapted inline from registry mk-background/mesh-gradient-bg; no seam reaction; 0.9 canvas scale removed · subagent deviations
2026-12-06 · #12 · done · pytest 39 pass, lint 0/0, check ok, typecheck 0, src/ untouched, no rider refs, 96.3s video+audio 4.7 MB, VTT ok, bed 28.6 dB under, frame read · #04
2026-12-06 · #04 · blocked · owner — fifth review · #05/#06 wait
2026-12-06 · #04 · feedback · owner on #12: layers scene still not right (picked camera dive); wants subtle slow-moving blur · D110, add #13
2026-12-06 · #13 · started · frontier
2026-12-06 · #13 · decision · dive timing in kit/dive.py (>= 1.5 s per floor, 800px floors, 0.9 s moves with 5px mid-move blur); part names fade in pull-back (would be 23px); 6 bokeh discs 220-560px at 2.5-5% opacity, <= 5 px/s · subagent deviations
2026-12-06 · #13 · done · pytest 44 pass, lint 0/0, check ok, typecheck 0, pnpm check 0 after orchestrator biome format on look.md, 96.3s video+audio 4.9 MB, VTT ok, frames read (Personal shot, pull-back) · #04
2026-12-06 · #04 · blocked · owner — sixth review · #05/#06 wait
2026-12-06 · #04 · done · owner signed off the #13 render
2026-12-06 · #04 · decision · owner asked for house rules + video skill checked into the branch for other agents/machines · D111, add #14; #05/#06 to frontier (D112), sequential
2026-12-06 · #14 · started · frontier
2026-12-06 · #14 · decision · palette single source video/assets/palette.md (removed from chart-rules); global stub tells other projects to ask before building; orchestrator fixed stale inspect docstring in build.py · subagent deviations
2026-12-06 · #14 · done · skill + house-style.md in .claude/skills/video, AGENTS.md line 16, no stale strings, Never section complete, pnpm check 0, ~/work synced · #05
2026-12-06 · #05 · started · frontier
2026-12-06 · #05 · decision · new kind `fork` (added to house-style kind list by orchestrator); hub wire fix for >6 satellites; 2 new icons; ch6 flow shows 6 of 8 plan nodes (voice names all 8); article says 14 domain files in ch1 vs 12 in ch2, each video uses its own chapter's figure · subagent deviations
2026-12-06 · #05 · done · 5 chapters 85.8-116.3 s, 4.95-5.97 MB, video+audio 1920, VTT ok, lint 0/0 each, pytest 72, pnpm check 0, frames read (02 hub, 03 fork) · #06
2026-12-06 · #06 · started · frontier
2026-12-06 · #06 · decision · owner: commit+push after every finished video; orchestrator copies each verified render to public/blog/video and pushes per chapter (01-06 done in e153b8e) · resume on any machine
2026-12-06 · #06 · feedback · owner: "why chapter 2 video so similar to chapter 1?" then "we only enforce styling, not presentation" · house-style.md rewritten (presentation follows content); running #06 agent told; D113, add #15 for ch2-7
2026-12-06 · #06 · decision · owner: revise generated videos before continuing; #06 stops after its current chapter, #15 (ch2-7 redo) runs next, then #06 resumes the rest · avoids building more on the old pattern
2026-12-06 · #06 · decision · new kind `graph` (dependency columns, states); scene-cue test assumes <= 3 words/s voice instead of fixed 12 s; 01-07 rebuilt --no-render, scene files byte-identical · subagent deviations
2026-12-06 · #06 · paused · ch07 (old pattern, redo in #15) and ch08 (content-driven: fork opener, graph, flow close) verified: 71.8s 4.96 MB, lint 0/0, pytest 86, frame read; 09, 10, 12 not started (candidate kinds: cascade, matrix, pad, graph) · #15
2026-12-06 · #15 · started · frontier
2026-12-06 · #15 · ch02 redone: 100.5s 4.7 MB, lint 0/0, pytest 105, frame read; new kinds fields, lanes (in progress) · pushed
2026-12-06 · #15 · decision · owner low on usage: current opus agent stops after its chapter; rest of #15 and #06 relaunch on standard (D114)
2026-12-06 · #15 · ch03 redone: 100.8s 4.6 MB, lint 0/0, pytest 105; ch02 closing matrix frame read · pushed
2026-12-06 · #15 · decision · new kinds fields, matrix, meter, lanes (added to house-style); ch04-07 storyboards written (not rendered; meter and lanes untested in frame); ch06 graph node names illustrative · opus agent stopped (D114)
2026-12-06 · #15 · ch04 redone (sonnet): 88.0s 6.01 MB (under 6 MiB kit cap), VTT ok, meter frame read · pushed
2026-12-06 · #15 · ch05 redone (sonnet): 85.3s 5.73 MB, VTT ok, matrix opener frame read · pushed
2026-12-06 · #15 · ch06 redone (sonnet): 92.0s 6.22 MB (under 6 MiB), VTT ok, closing graph frame read (node names illustrative) · pushed
2026-12-06 · #15 · ch07 redone (sonnet): 103.0s 4.72 MB, lint 0/0, VTT ok, lanes frame read; ch06 graph order swapped to avoid crossed wires; 06 JSON biome-formatted · pushed
2026-12-06 · #15 · done · ch02-07 redone content-first, openings/closings all differ, pytest 105, pnpm check 0 · #06 rest (09, 10, 12) on standard
2026-12-06 · #06 · resumed · standard (D114)
2026-12-06 · #06 · decision · new kinds tree, converge, cascade, pad, dotgrid (added to house-style); figures over 100 spoken not drawn; ch12 counts from the article table (19) · subagent deviations
2026-12-06 · #06 · done · ch09 70.3s 5.05 MB, ch10 89.3s 4.23 MB, ch12 63.3s 4.41 MB; VTT ok; pytest 141; pnpm check 0; frames read (10 cascade, 12 dotgrid); 11 videos in public/blog/video · #07
2026-12-06 · #07 · started · standard
2026-12-06 · #07 · decision · CSP default-src 'self' covers media, proxy.ts unchanged; CSP pass on prod build (dev devtools inline styles are dev-only); .chap-video added to print break-inside list · subagent deviations
2026-12-06 · #07 · done · 11 <video> under 11 h2s, check/typecheck 0, test 359 pass, build --webpack pass, curl mp4 200 video/mp4, headless prod pass: 0 CSP, posters 11/11, playback with captions, scrollWidth 375 at 375 · vault, merge
2026-12-06 · vault · ~/work/vault/sessions/tong-sheng-resume/2026-12-06-loop-10-chapter-videos.md
2026-12-06 · merge · conflict · main (23e4a52, owner) dropped "What still goes wrong" = page chapter 11, not "The dashboard works while I am away" · my D86 reading was wrong; kept main's removal, removed 12-what-still-fails video+content; dotgrid kind kept (tested, reusable)
2026-12-06 · #16 · added · video for "The dashboard works while I am away" (slug 11-while-away), embed, then merge · standard
2026-12-06 · #16 · decision · new kind dial (added to house-style); 02-07 out/ projects stale so regression compared by builder diff; one accidental git stash, popped immediately · subagent deviations
2026-12-06 · #16 · done · 11-while-away 102.5s 4.75 MB, VTT ok, closing dial frame read, 11 <video>, pytest 149, test 359, check/typecheck 0 · merge
2026-12-06 · merged to main
