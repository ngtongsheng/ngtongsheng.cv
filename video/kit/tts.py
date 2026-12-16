"""Kokoro narration per scene, cached by a hash of voice + text."""

import hashlib
from pathlib import Path

import soundfile

VOICE = "af_heart"
LANG = "a"
REPO = "hexgrad/Kokoro-82M"
SAMPLE_RATE = 24_000
# Used only with --no-tts when a scene has no cached wav yet.
WORDS_PER_SECOND = 2.6

_pipeline = None


def cache_path(cache_dir: Path, narration: str) -> Path:
    digest = hashlib.sha256(f"{VOICE}\n{narration}".encode()).hexdigest()[:16]
    return cache_dir / f"{digest}.wav"


def _synthesise(narration: str, out: Path) -> None:
    global _pipeline
    import numpy
    from kokoro import KPipeline

    if _pipeline is None:
        _pipeline = KPipeline(lang_code=LANG, repo_id=REPO)
    parts = [result.audio.numpy() for result in _pipeline(narration, voice=VOICE)]
    out.parent.mkdir(parents=True, exist_ok=True)
    tmp = out.with_suffix(".part.wav")
    soundfile.write(tmp, numpy.concatenate(parts), SAMPLE_RATE)
    tmp.replace(out)


def narrate(narration: str, cache_dir: Path, synthesise: bool) -> tuple[Path | None, float]:
    """Return (wav or None, seconds). Without synthesis and without a cached wav the
    duration is estimated so a --no-tts layout pass still works; render refuses it."""
    wav = cache_path(cache_dir, narration)
    if not wav.exists():
        if not synthesise:
            return None, len(narration.split()) / WORDS_PER_SECOND
        _synthesise(narration, wav)
    return wav, soundfile.info(str(wav)).duration
