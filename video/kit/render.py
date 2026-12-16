"""Render through hyperframes, then re-encode to the delivery spec (D89):
H.264, AAC 128k, +faststart, <= 6 MB, with the mixed soundtrack (kit/mix.py) in place of
the render's narration-only audio; poster JPG at the title card's settle point."""

import subprocess
from pathlib import Path

HYPERFRAMES = ["npx", "--yes", "hyperframes@0.10.15"]
MAX_BYTES = 6 * 1024 * 1024
CRF_START, CRF_STEP, CRF_MAX = 23, 3, 35


def _run(cmd: list[str]) -> None:
    subprocess.run(cmd, check=True)


def render_master(project: Path, out: Path) -> None:
    _run([*HYPERFRAMES, "render", str(project), "--fps", "30", "--quality", "looks", "-o", str(out)])


def encode(master: Path, soundtrack: Path, out: Path) -> int:
    """Raise CRF until the file fits the size budget. Returns the CRF used."""
    crf = CRF_START
    while True:
        _run([
            "ffmpeg", "-v", "error", "-y", "-i", str(master), "-i", str(soundtrack), "-map", "0:v", "-map", "1:a",
            "-c:v", "libx264", "-preset", "slow", "-crf", str(crf), "-pix_fmt", "yuv420p", "-r", "30",
            "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", str(out),
        ])
        if out.stat().st_size <= MAX_BYTES:
            return crf
        if crf >= CRF_MAX:
            raise RuntimeError(f"{out.name} is {out.stat().st_size} bytes at CRF {crf}; shorten the video")
        crf += CRF_STEP


def poster(video: Path, at: float, out: Path) -> None:
    _run(["ffmpeg", "-v", "error", "-y", "-ss", f"{at}", "-i", str(video), "-frames:v", "1", "-q:v", "3", str(out)])
