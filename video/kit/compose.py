"""Write a hyperframes project: index.html mounting the stage (the continuous abstract ground),
one sub-composition per scene, the lens (grain, vignette, dips) and the narration audio.
Layout follows the hyperframes traps: each scene file links the shared CSS, GSAP and the
camera helpers itself and uses scene-local times. Scenes sit back to back on one track;
each seam is the outgoing scene's exit move and the incoming scene's entrance."""

import json
import shutil
from html import escape
from pathlib import Path

from .content import Video
from .motion import EXIT, FINAL_FADE, Cue, seam_kinds, timeline_lines
from .scenes import Built
from .timeline import Slot, total

WIDTH, HEIGHT = 1920, 1080


def shot_cues(sid: str, duration: float, enter: str | None, leave: str | None) -> list[Cue]:
    """The shot wrapper's seam moves. A dip seam holds the outgoing shot (the lens darkens);
    the last scene fades to the stage."""
    shot = f"#{sid}-shot"
    cues = []
    if enter:
        cues.append(Cue("shot-in", shot, 0.0, {"kind": enter}))
    if leave is None:
        cues.append(Cue("shot-out", shot, round(duration - FINAL_FADE, 3), {"kind": "end"}))
    elif leave != "dip":
        cues.append(Cue("shot-out", shot, round(duration - EXIT[leave], 3), {"kind": leave}))
    return cues


def scene_file(slot: Slot, kind: str, built: Built, enter: str | None, leave: str | None) -> str:
    sid = slot.scene_id
    cues = built.cues + shot_cues(sid, slot.duration, enter, leave)
    tweens = "\n          ".join(timeline_lines(cues))
    return f"""<template id="{sid}-template">
  <div data-composition-id="{sid}" data-width="{WIDTH}" data-height="{HEIGHT}" data-duration="{slot.duration}" id="root" data-kind="{kind}">
    <link rel="stylesheet" href="../assets/kit.css" />
    <style>
      /* Root rules must be inline: a linked sheet's #root never matches the merged root. */
      #root {{
        width: {WIDTH}px;
        height: {HEIGHT}px;
        overflow: hidden;
        background: transparent;
        color: var(--ink-1);
        font-family: var(--font-body);
      }}
    </style>
    <div id="{sid}-shot" class="shot"><div id="{sid}-cam" class="cam">{built.markup}</div></div>
    <script src="../assets/gsap.min.js"></script>
    <script src="../assets/motion.js"></script>
    <script>
      // Built after the fonts load: the camera helpers measure laid-out text.
      document.fonts.ready.then(() => {{
        const kit = window.kit;
        const tl = gsap.timeline({{ paused: true }});
        {tweens}
        tl.set({{}}, {{}}, {slot.duration});
        window.__timelines = window.__timelines || {{}};
        window.__timelines["{sid}"] = tl;
      }});
    </script>
  </div>
</template>
"""


def _host(cid: str, start: float, duration: float, track: int, cls: str = "scene-host") -> str:
    return (
        f'<div id="{cid}-host" class="{cls}" data-composition-id="{cid}" data-composition-src="compositions/{cid}.html" '
        f'data-start="{start}" data-duration="{duration}" data-track-index="{track}" data-width="{WIDTH}" data-height="{HEIGHT}"></div>'
    )


def index_file(video: Video, slots: list[Slot], audio: dict[str, str]) -> str:
    length = total(slots)
    mounts = [_host("stage", 0, length, 0, "scene-host stage-host")]
    for slot in slots:
        mounts.append(_host(slot.scene_id, slot.start, slot.duration, 1))
        if slot.scene_id in audio:
            # The renderer finds media by id: an <audio> without one renders silent (trap 1).
            mounts.append(
                f'<audio id="vo-{slot.scene_id}" src="{audio[slot.scene_id]}" data-start="{slot.start}" '
                f'data-duration="{slot.vo}" data-track-index="2"></audio>'
            )
    mounts.append(_host("lens", 0, length, 3, "scene-host lens-host"))
    body = "\n      ".join(mounts)
    return f"""<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width={WIDTH}, height={HEIGHT}" />
    <title>{escape(video.title)}</title>
    <link rel="stylesheet" href="assets/kit.css" />
    <script src="assets/gsap.min.js"></script>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="{length}" data-width="{WIDTH}" data-height="{HEIGHT}">
      {body}
    </div>
    <script>
      window.__timelines = window.__timelines || {{}};
      window.__timelines["main"] = gsap.timeline({{ paused: true }});
    </script>
  </body>
</html>
"""


def block_file(template: str, length: float, seams: list[dict]) -> str:
    dips = [s["at"] for s in seams if s["kind"] == "dip"]
    return (
        template.replace("__DURATION__", f"{length:g}")
        .replace("__SEAMS__", json.dumps(seams))
        .replace("__DIPS__", json.dumps(dips))
    )


def write_project(
    project: Path, assets: Path, blocks: Path, video: Video, slots: list[Slot], built: dict[str, Built], wavs: dict[str, Path]
) -> None:
    if project.exists():
        shutil.rmtree(project)
    (project / "compositions").mkdir(parents=True)
    shutil.copytree(assets, project / "assets", ignore=shutil.ignore_patterns("*.md"))
    audio = {}
    if wavs:
        (project / "audio").mkdir()
    for sid, wav in wavs.items():
        shutil.copy2(wav, project / "audio" / f"{sid}.wav")
        audio[sid] = f"audio/{sid}.wav"
    kinds = {s.id: s.kind for s in video.scenes}
    seam_list = seam_kinds(len(slots))
    for i, slot in enumerate(slots):
        enter = seam_list[i - 1] if i else None
        leave = seam_list[i] if i < len(seam_list) else None
        page = scene_file(slot, kinds[slot.scene_id], built[slot.scene_id], enter, leave)
        (project / "compositions" / f"{slot.scene_id}.html").write_text(page)
    seams = [{"at": slot.end, "kind": kind} for slot, kind in zip(slots, seam_list)]
    for name in ("stage", "lens"):
        page = block_file((blocks / f"{name}.html").read_text(), total(slots), seams)
        (project / "compositions" / f"{name}.html").write_text(page)
    (project / "index.html").write_text(index_file(video, slots, audio))
    (project / "hyperframes.json").write_text(json.dumps({"paths": {"blocks": "compositions", "assets": "assets"}}, indent=2) + "\n")
