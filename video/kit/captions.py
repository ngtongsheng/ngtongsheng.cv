"""WebVTT captions from narration, timed by character share of each scene's VO span."""

import re
import textwrap
from collections.abc import Callable
from dataclasses import dataclass
from itertools import combinations

LINE_CHARS = 42
MAX_LINES = 2
SENTENCE_END = re.compile(r"(?<=[.!?])\s+")


@dataclass(frozen=True)
class Cue:
    start: float
    end: float
    lines: list[str]


# A break after a comma reads as a pause; elsewhere it costs this many characters of balance.
BREAK_PENALTY = 15


def _partition(words: list[str], count: int, fits: Callable[[str], bool]) -> list[str] | None:
    """Best split of words into `count` fitting chunks: balanced lengths, breaks after
    commas preferred, never a lone-word tail. None when no split fits."""
    best: tuple[int, list[str]] | None = None
    for cuts in combinations(range(1, len(words)), count - 1):
        bounds = [0, *cuts, len(words)]
        chunks = [" ".join(words[i:j]) for i, j in zip(bounds, bounds[1:])]
        if not all(fits(c) for c in chunks):
            continue
        score = max(map(len, chunks)) + BREAK_PENALTY * sum(not c.endswith(",") for c in chunks[:-1])
        if best is None or score < best[0]:
            best = (score, chunks)
    return best[1] if best else None


def _wrap(text: str) -> list[str]:
    lines = textwrap.wrap(text, LINE_CHARS, break_long_words=False)
    if len(lines) != 2:
        return lines
    return _partition(text.split(), 2, lambda line: len(line) <= LINE_CHARS) or lines


def _fits(text: str) -> bool:
    return len(textwrap.wrap(text, LINE_CHARS, break_long_words=False)) <= MAX_LINES


def _greedy(words: list[str]) -> list[str]:
    chunks: list[str] = []
    current = ""
    for word in words:
        candidate = f"{current} {word}".strip()
        if current and not _fits(candidate):
            chunks.append(current)
            current = word
        else:
            current = candidate
    if current:
        chunks.append(current)
    return chunks


def split_cues(narration: str) -> list[str]:
    """Sentence-first chunks, each fitting two caption lines, evenly sized within a sentence."""
    chunks: list[str] = []
    for sentence in SENTENCE_END.split(narration.strip()):
        words = sentence.split()
        greedy = _greedy(words)
        chunks.extend(_partition(words, len(greedy), _fits) or greedy)
    return chunks


def scene_cues(narration: str, vo_start: float, vo_seconds: float) -> list[Cue]:
    chunks = split_cues(narration)
    total_chars = sum(len(c) for c in chunks)
    cues = []
    at = vo_start
    for i, chunk in enumerate(chunks):
        # Last cue ends exactly on the VO end so rounding never leaks past it.
        end = vo_start + vo_seconds if i == len(chunks) - 1 else at + vo_seconds * len(chunk) / total_chars
        cues.append(Cue(at, end, _wrap(chunk)))
        at = end
    return cues


def timestamp(seconds: float) -> str:
    ms = round(seconds * 1000)
    h, rest = divmod(ms, 3_600_000)
    m, rest = divmod(rest, 60_000)
    s, ms = divmod(rest, 1000)
    return f"{h:02d}:{m:02d}:{s:02d}.{ms:03d}"


def to_vtt(cues: list[Cue]) -> str:
    blocks = ["WEBVTT"]
    for cue in cues:
        blocks.append(f"{timestamp(cue.start)} --> {timestamp(cue.end)}\n" + "\n".join(cue.lines))
    return "\n\n".join(blocks) + "\n"
