"""Build an explainer video from content/<slug>.json.

    <venv>/bin/python video/build.py video/content/<slug>.json [--no-render] [--no-tts]

Writes video/out/<slug>/ (the hyperframes project), video/out/<slug>.mp4, .jpg and .vtt,
and prints the settle points to pass to `hyperframes check --at`.
"""

import argparse
import sys
from pathlib import Path

from kit import captions, compose, content, mix, render, scenes, timeline, tts

KIT = Path(__file__).resolve().parent
CACHE = KIT / ".cache" / "tts"
OUT = KIT / "out"
MUSIC = KIT.parent / "public" / "music" / "warm-cup-of-coffee.mp3"


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("content", type=Path)
    parser.add_argument("--no-render", action="store_true", help="write the project and captions only")
    parser.add_argument("--no-tts", action="store_true", help="use cached narration only; estimate the rest")
    args = parser.parse_args(argv)
    # Keep our lines in order with the render subprocess output when piped.
    sys.stdout.reconfigure(line_buffering=True)

    try:
        video = content.load(args.content)
    except content.ContentError as err:
        print(f"{args.content}: {err}", file=sys.stderr)
        return 2

    wavs: dict[str, Path] = {}
    vo: list[tuple[str, float]] = []
    for scene in video.scenes:
        wav, seconds = tts.narrate(scene.narration, CACHE, synthesise=not args.no_tts)
        if wav:
            wavs[scene.id] = wav
        else:
            print(f"warning: scene {scene.id} has no cached narration; duration estimated", file=sys.stderr)
        vo.append((scene.id, seconds))

    slots = timeline.plan(vo)
    built = {s.id: scenes.build(s, slot.vo) for s, slot in zip(video.scenes, slots, strict=True)}
    project = OUT / video.slug
    compose.write_project(project, KIT / "assets", KIT / "blocks", video, slots, built, wavs)

    cues = [c for s, slot in zip(video.scenes, slots, strict=True) for c in captions.scene_cues(s.narration, slot.start, slot.vo)]
    (OUT / f"{video.slug}.vtt").write_text(captions.to_vtt(cues))

    settle = ",".join(f"{slot.settle:g}" for slot in slots)
    print(f"project: {project}")
    print(f"duration: {timeline.total(slots):g}s")
    print(f"settle points: {settle}")

    if args.no_render:
        return 0
    if len(wavs) != len(slots):
        print("refusing to render: some scenes have no narration audio (run without --no-tts)", file=sys.stderr)
        return 1
    master = OUT / f"{video.slug}.master.mp4"
    final = OUT / f"{video.slug}.mp4"
    soundtrack = OUT / f"{video.slug}.soundtrack.wav"
    render.render_master(project, master)
    levels = mix.mix(master, MUSIC, soundtrack)
    print(f"loudness: voice {levels.voice:g} LUFS, bed {levels.bed:g} LUFS ({levels.voice - levels.bed:.1f} dB apart)")
    crf = render.encode(master, soundtrack, final)
    master.unlink()
    soundtrack.unlink()
    render.poster(final, slots[0].settle, OUT / f"{video.slug}.jpg")
    print(f"video: {final} ({final.stat().st_size} bytes, CRF {crf})")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
