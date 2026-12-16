"""The soundtrack: narration normalised to VOICE_LUFS over a barely audible music bed
(D104): the site's lofi loop at BED_LUFS, looped to the video's length, faded in and out.
Each stem is written and measured on its own, so the report shows the real gap."""

import re
import subprocess
from dataclasses import dataclass
from pathlib import Path

VOICE_LUFS = -16.0
BED_LUFS = -45.0
FADE = 1.5
LIMIT_DB = -1.0  # sample-peak ceiling after the voice gain
FORMAT = "aformat=sample_rates=48000:channel_layouts=stereo"
_INTEGRATED = re.compile(r"Integrated loudness:\s+I:\s+(-?[\d.]+|-inf) LUFS")


@dataclass(frozen=True)
class Levels:
    voice: float
    bed: float


def parse_integrated(ebur128_log: str) -> float:
    """Integrated loudness from an ffmpeg ebur128 summary; -inf for silence."""
    matches = _INTEGRATED.findall(ebur128_log)
    if not matches:
        raise ValueError("no ebur128 summary in ffmpeg output")
    return float(matches[-1])


def gain_db(measured: float, target: float) -> float:
    return round(target - measured, 2)


def voice_filter(gain: float) -> str:
    limit = round(10 ** (LIMIT_DB / 20), 4)
    return f"{FORMAT},volume={gain}dB,alimiter=limit={limit}:level=disabled"


def bed_filter(gain: float, duration: float) -> str:
    """The looped bed cut to the video's length, with a FADE at each end."""
    out_at = round(max(duration - FADE, 0), 3)
    return (
        f"atrim=0:{duration},asetpts=N/SR/TB,{FORMAT},volume={gain}dB,"
        f"afade=t=in:st=0:d={FADE},afade=t=out:st={out_at}:d={FADE}"
    )


def _ffmpeg(*args: str) -> str:
    done = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", *args], check=True, capture_output=True, text=True)
    return done.stderr


def loudness(path: Path) -> float:
    return parse_integrated(_ffmpeg("-i", str(path), "-af", "ebur128", "-f", "null", "-"))


def duration(path: Path) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        check=True, capture_output=True, text=True,
    )
    return float(out.stdout.strip())


def mix(master: Path, music: Path, out: Path) -> Levels:
    """Write the mixed soundtrack of `master` (its narration) with `music` under it to `out`."""
    length = duration(master)
    voice = out.with_name(f"{out.stem}.voice.wav")
    bed = out.with_name(f"{out.stem}.bed.wav")
    _ffmpeg("-y", "-i", str(master), "-vn", "-af", voice_filter(gain_db(loudness(master), VOICE_LUFS)), str(voice))
    bed_gain = gain_db(loudness(music), BED_LUFS)
    _ffmpeg("-y", "-stream_loop", "-1", "-i", str(music), "-af", bed_filter(bed_gain, length), "-t", f"{length}", str(bed))
    levels = Levels(voice=loudness(voice), bed=loudness(bed))
    _ffmpeg("-y", "-i", str(voice), "-i", str(bed), "-filter_complex", "amix=inputs=2:normalize=0:duration=first", str(out))
    voice.unlink()
    bed.unlink()
    return levels
