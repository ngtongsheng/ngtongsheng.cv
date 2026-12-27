# Decisions

## 2026-12-15 · Baseline adopted
Baseline adopted (friday docs/guides/project-baseline.md).
Why: not recorded

## 2026-12-15 · Public repo is the source of truth
This public repo is the source of truth; `scripts/check-public-clean.ts` runs in `pnpm check` and fails when flagged paths or terms reappear in tracked files.
Why: the public repo is now the source, so later work must keep it clean.

## 2026-12-25 · Baked island replaces the spinning island
The island with baked light in `src/scene/` replaces the spinning island of `src/island/`, which is deleted.
Why: the same cozy island at animated-film quality needs light baked in Blender, which needs an island that does not spin. The camera circles it instead.

## 2026-12-26 · Visitors turn and zoom the island
The page opens on the whole island with the camera slowly circling it, and stays there. Visitors turn and zoom the background themselves; questions do not move the camera.
Why: the owner missed the turning island of the old site. This replaces the fixed views that a question led to, so everything is modelled and baked to be seen from every side.
Replaced by: in part, 2026-12-26 · Nearer start, farther play camera: only where the page opens, now one zoom step in from the whole island.

## 2026-12-26 · Soft pictures first
Everybody first loads soft pictures; sharp ones follow on the first zoom in.
Why: from far away nobody sees the difference, and the first download stays under 5 MB on a computer and 4 MB on a phone.

## 2026-12-26 · Drive the scooter round the island
Visitors can drive the scooter round the island themselves. Ground, obstacles and camera all read one map made from the Blender scene, without a physics engine; nobody falls off, crashes or scores. Its code and map load after the button; only the stick and the help line are in the page.
Why: the owner asked for a character to roam with, and roaming needs no more than knowing where things stand.

## 2026-12-26 · Nearer start, farther play camera
The page opens one zoom step in from the whole island; - still leads out to all of it. Play rests 7.5 m behind the rider, the wheel goes from 4 to 11 m.
Why: owner's wish.

## 2026-12-26 · Shared template, work on `dev`
The repo takes its shared files and checks from `project-template`. Work lands on `dev`; `main` moves only at a release and is what Vercel deploys. A release merges with `--no-ff`. Checks run with dummy values. Lines are wider, from the template's format. The repo is not an "app" in the template's sense, because it is a Next.js site.
Why: shared files stay the same across repos, and the live site changes only when a release is meant. `--no-ff` gives `main` a commit of its own, so Vercel does not reuse the preview of `dev`. With dummy values the build never depends on a local env file. An "app" there is a Vite app with its own tokens, gallery and picture script.
Rejected: fast-forward releases; local lines in template-owned files; answering that the repo is an app, which brings Vite files that cannot run here.

## 2026-12-26 · Blog on the design library
The blog takes its display font, control and label sizes, spacing, control corners, buttons, focus ring and the two main
ink colours from `@ngtongsheng/design-system`, pinned to a tag. Its own stay in `src/app/blog/tokens.css`: cream paper,
the figure colours and strokes, the 8 px figure corner, Hanken Grotesk at 17 px for reading, JetBrains Mono for code, and
the sizes of page and section titles. Where both use a name, such as `--surface`, the blog's value wins on blog pages.
The home page does not load the library yet.
Why: controls look the same as in the owner's apps, while a long read needs larger text than an app, and the figures'
colours each carry a meaning that the library does not know.
Rejected: everything from the library, which has no reading text or meaning colours; nothing from it, which keeps two sets
of controls.
Replaced by: "Blog figures take the library's card corner", for the figure corner only; "Home page on the design
library", for the home page's use of the library.

## 2026-12-26 · Blog figures take the library's card corner
Figures, their frames and videos use `--radius-card` of the design library (20 px), not an 8 px corner of the blog's own.
Why: the approved mockup rounds figures like the library's cards.

## 2026-12-26 · Playing figures replace the video kit
A post's own figure plays in the page, with voice, captions and sound effects; an MP4 is made from the same code, for
sharing only. The kit that built the chapter videos (Python scenes, HyperFrames) is deleted. The videos it made stay in
`public/blog/video/`, apart from the one the first playing figure replaces.
Why: one picture instead of a figure plus a video, a small download, and one way of making both.
Rejected: two kits side by side; a video box above each figure; remaking all old videos.

## 2026-12-26 · Home page on the design library
The home page takes its font, sizes, spacing, corners, buttons and focus ring from `@ngtongsheng/design-system`. It
keeps two sets of control colours of its own, light for dawn and day, dark for dusk and night. Play is the only yellow
control. Inter stays, only because the cafe sign is painted with it.
Why: controls match the blog and the owner's apps, while the page lies over an island whose sky changes with the time of
day, and Play has to be the button seen first.
Rejected: the library's colours for every control, one set for all four looks; nothing from the library, which keeps two
sets of controls.

## 2026-12-27 · The first playing figure is held back
"How our agentic setup works" shows its old video again. The player, its figure and the video skill stay in the repo.
Why: the owner does not want the new video released yet.
Replaced by: nothing yet; this stands until the owner releases the figure.

## 2026-12-27 · Sizes of the blog and of its figures
Every size of the blog is in `rem`. From 960px wide the root is 17.6px, so the blog looks at 100% as it did at 110%; below
that it is 16px. A figure keeps at least 16px of room inside its own `viewBox`, never by CSS padding. Its box titles, or its
section labels (`by-label`), are 21 units, at least the article's text size. A phone shows drawings 1020px wide.
Why: the owner read the blog at 110%, wanted one text per figure as large as the article, and padding moved the lanes out
of line with their header.
Rejected: `zoom`; padding around every drawing.

## 2026-12-27 · A phone has no zoom buttons and no Play
From 1140px wide zoom and Play sit in the bottom corners; narrower, under the top row. At 600px wide or less, or on a
touch screen under 500px high, the home page shows neither. Play is checked on a computer or tablet.
Why: buttons at the bottom were in the way on smaller screens, and a phone zooms by pinch.
Rejected: a row just above the chat.

## 2026-12-27 · A still picture when the 3D fails
A visitor whose device cannot show the island sees a picture of its opening view for their time of day, also when the
3D is lost during the visit or draws nothing in 45 seconds. Everybody else loads nothing extra and sees the plain
backdrop while loading.
Why: a plain colour looked like a broken page.
Rejected: the plain backdrop; the picture also while the 3D loads.

## 2026-12-27 · A missing font never stops the island
The cafe sign asks for each of its fonts by itself and goes on without those that fail.
Why: `next/font` adds a fallback made of the device's own Arial. Android has none, and `document.fonts.load` fails for a
whole list when one font in it does, so Android showed no island at all. PCs have Arial, so it never failed there.
Rejected: turning the fallback off (`adjustFontFallback`), which brings back the jump of the page when the font arrives.
