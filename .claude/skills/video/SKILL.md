---
name: video
description: Chapter videos (narrated 16:9 explainers) built with the repo's `video/` kit, then rendered and frame-verified. Use when asked to make a chapter video or explainer, or to "turn this article/page into a video".
---

# Video

One kit, one house style, and no render counts as done until its frames have been read.

Read `references/house-style.md` first: it is the signed-off styling as hard rules; presentation follows each chapter's content. Build every video from the kit in
`video/`; it already encodes the traps in `references/hyperframes-traps.md`, and a hand-authored hyperframes project
re-earns them.

## Kit

`video/` in this repo: `build.py` turns `video/content/<slug>.json` into a hyperframes project in `video/out/<slug>/`,
then renders `video/out/<slug>.{mp4,jpg,vtt}`. One builder per scene kind in `video/kit/scenes/` (the kind list and each
kind's fields are in `video/kit/content.py`, which rejects bad content with a message naming the field). Kokoro TTS
`af_heart` per scene, music bed mixed by `video/kit/mix.py`, delivery encode in `video/kit/render.py`. Output and TTS
cache are gitignored.

- Python: `~/.local/share/video-kit/venv/bin/python` (written below as `<py>`). Missing venv or kit: say so and point to
  `video/setup.sh`, which the owner runs. Never install mid-task.
- hyperframes is pinned: `npx hyperframes@0.10.15`, matching the HeyGen skills (v0.10.15).
- A request the kit does not cover (portrait, captions over footage, a logo sting): ask before building. Aspect and
  form change the whole design, and a wrong guess costs a full render.

## New machine or agent

1. `bash video/setup.sh` (owner): espeak-ng, Python 3.12 venv with Kokoro, voice model, hyperframes warm-up. Ends
   with `setup ok`.
2. HeyGen hyperframes skills at v0.10.15: `npx skills add heygen-com/hyperframes` (confirm the version), or the owner's
   `~/work/config` sync.
3. Never run `npx hyperframes events` (the owner declined telemetry), even where an upstream skill says to.
4. Headless Chrome (hyperframes check/render, any page capture) runs only with a throwaway profile, never the owner's.

## Upstream skills

Load `hyperframes` before composing anything new and `hyperframes-registry` before hand-building a named visual. The
kit's kinds come first; upstream skills feed a new kind or a fix, never a parallel project.

## Workflow

1. Read the source chapter **in full** (a faithful transcription, not a summary): exact numbers, every diagram.
2. Storyboard from its real structure, one scene per beat: title, each idea, close. Pick each scene's kind by the
   picture it needs (house style). No kind fits: add a builder in `video/kit/scenes/` with tests, not a forced fit.
3. Write `video/content/<slug>.json`: per scene `id`, `kind`, first-person `narration` and the kind's fields, with
   `say` anchors on the words that name each part. Every number traces to the source; "roughly three quarters" renders
   as `≈75%`.
4. Charts or counts: read `references/chart-rules.md` first, and load `dataviz` if installed.
5. `<py> video/build.py video/content/<slug>.json --no-render`. It prints the duration and the settle points.
6. `npx hyperframes@0.10.15 lint video/out/<slug>` (0 errors) and
   `npx hyperframes@0.10.15 check video/out/<slug> --at <settle points>` (passes). Both clean before spending a render.
7. `<py> video/build.py video/content/<slug>.json`, then the verification gate.

Runtime is **derived, never set**: each scene is its narration's TTS duration plus a tail, quantised up to 1/4 s. Too
long or short for 60-120 s: change the narration. Never pad or truncate scenes.

## Verification gate

lint and check prove the composition is **wired**; neither reads painted geometry, so a misdrawn picture passes both.
Every render, without exception:

```bash
<py> -m pytest video/tests                                   # kit changed or not
pnpm check                                                    # repo stays green
ffprobe -v error -show_entries stream=codec_type,width,height:format=duration,size -of compact video/out/<slug>.mp4
ffmpeg -v error -i video/out/<slug>.vtt -f webvtt -y /dev/null  # VTT parses
mkdir -p /tmp/frames
for t in <settle points>; do
  ffmpeg -v error -ss $t -i video/out/<slug>.mp4 -frames:v 1 -vf scale=960:-1 /tmp/frames/$t.png
done
```

Expect video **and** audio, 1920x1080, 60-120 s, <= 6 MB, the build's loudness line showing the bed >= 25 dB under the
voice, and the VTT's last cue being the closing line. Then **read every PNG**. A settle point is after everything in the
scene has landed; crop to full resolution (`-vf "crop=1280:720:320:180"`) when anything looks off, since thumbnails hide
collisions. Look for labels clear of marks and each other, no overflow, no literal HTML entities, every house-style
Never absent, the closing picture present. Fix and re-render rather than ship a known defect.

## Reporting

Absolute output paths, duration, dimensions, size, CRF, loudness gap; what you verified and how; every defect found
and fixed. Rendering is local; nothing is published or posted. Sharing a video is a separate, confirmed step.

## References

- `references/house-style.md`: the Always / Never / Numbers rules. Read first, every video.
- `references/hyperframes-traps.md`: bugs that pass every linter. Read before debugging or adding a kind.
- `references/chart-rules.md`: chart and count rules for a video frame.
