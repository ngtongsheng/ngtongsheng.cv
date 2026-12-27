---
name: video
description: Playing figures (a blog post's own diagram, told with voice, captions and sound) and the MP4 made from the same code. Use when asked to make a video or explainer, to make a figure of a post play, or to "turn this article/page into a video".
---

# Playing figures

A figure of a post gets a Play button and tells its part of the post with voice, captions and sound effects. The MP4 is
the same drawing filmed, for sharing only; the page does not link it. A video that is not a figure of a post (portrait,
footage, logo sting) is a different product: ask before building. `one-proxy` is the worked example, copy its shape.

## Look

- The stage is the post's own figure, taken apart: boxes and arrows draw themselves as they are named.
- One thing travels through it (a paper slip) and collects what happens to it. The camera follows.
- Every sentence has a visible event within 0.4 s of its key word, and no stretch over 3 s is without one.
- The last frame is the whole figure, equal to the still figure, so the change back is not seen.
- Voice and effects only, no music.
- Phone: its own camera frames. The text being spoken about is at least 12 px high on screen; the full view at the end
  is the one exception.
- Calm mode (reduced motion): Play works; the camera and the parts change in steps instead of moving, and nothing runs
  through the figure at the end.
- Words and numbers come from the post. Moments come from spoken words (`spokenIn`), never from typed seconds.

## Steps

Needs `uv`, `ffmpeg` and Chrome. `<name>` is the figure's name. Outputs go to `video/out/<name>/` (gitignored).

1. Article: `data-figure="<name>"` on the `<figure>` whose `.fig-scroll` holds the SVG. `take-apart.ts` relies on the
   order in the SVG: a box (`rect`) or arrow (`path.a`), then its texts and badges; the first text names the box.
2. Script: `video/figures/<name>.json`, paragraphs of caption lines, each line at most about 85 characters (the page
   reserves that much).
3. Voice: add the script's abbreviations to `CHECKED_WORDS` in `video/voice.py`, then `pnpm figure:voice <name>`.
   It writes `voice.wav` and `src/blog-figure/figures/<name>.timing.ts` (in git, never edited). Read the printed
   phonemes. The first run downloads the speech packages and model. Each run sounds very slightly different, so commit the
   MP3 and MP4 again only after a change to the script, sounds or drawing.
4. Beats and drawing, in `src/blog-figure/figures/`: `<name>.beats.ts` (moments, routes, wide camera frames and the
   `sounds` list; no DOM, Node reads it), `<name>.narrow.ts` (phone frames) and `<name>.ts` (exports `draw`).
   `seek(time)` draws any moment from the time alone, also backwards. Relative imports end in `.ts` and types are
   erasable, because Node runs these files as they are. Add the figure to `src/blog-figure/figures.ts`.
5. Stills: `pnpm figure:render <name> --stills 10 40`, one per second for the whole length (`--stills $(seq 0 65)`),
   and for the phone `--size 350x480`. Look at them.
6. Sound: `pnpm figure:sound <name>` writes `public/blog/figure/<name>.mp3` (in git) and `mix.wav`, and prints the
   loudness.
7. MP4: `pnpm figure:render <name>` writes `public/blog/video/<name>.mp4`; another file name goes in `FILM_NAMES` in
   `video/render.mjs`. After steps 3 and 6. It runs several Chromes and takes a few minutes.

## Gate

Not done until all hold:

- `bash scripts/check.sh` passes.
- Stills, wide and phone, looked at: nothing cut or covered, no frame without a readable subject, slips do not hide what
  is being named. Jumping back to a time gives the same picture; the last still equals the figure at rest.
- Calm mode, with `prefers-reduced-motion` emulated: two moments 0.1 s apart inside one step look the same.
- Production build (`pnpm build`, `pnpm start`, dummy values of `scripts/check.sh`), driven over DevTools with
  `withChrome` of `scripts/headless-chrome.mjs`, at 1440 px and 390 px: Play, Pause and seeking work, by keyboard too;
  the end brings the still figure back; no console error or CSP report; no jump in page height, no sideways scrolling;
  no frame over 50 ms after the first second; the MP3 and drawing code load only on Play.
- Sound: voice at -16 LUFS, peak at most -1 dB, effects at least 10 dB under the voice, MP3 under 1 MB.
- MP4: `ffprobe` shows video and audio, 1920x1080, the length of the timing file; at most 6 MB (10 MB if small text
  gets muddy, and say so). Read ten frames in full size and compare captions with the voice at three.

## Traps

- The live Content Security Policy refuses `<style>`, `style="..."` and `setAttribute("style", ...)`. Set
  `element.style.<name>`; site rules such as `.dg text` beat SVG attributes. `pnpm dev` allows inline styles and hides
  the error.
- Safari only starts sound right in the click: `audio.play()` before any `await`.
- A wrong reading shows in the printed phonemes before it is heard. Fix it in `video/voice.py`; the caption text stays
  as written.
- `next dev` reads `article.html` once per start: restart it after an edit.
