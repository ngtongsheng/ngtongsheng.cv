"""When the voice names each part of a scene. A word's time is its character share of
the scene's voice span, the same estimate the captions use, so a part lands on the
word that says it. Parts the narration never names are spaced between their neighbours."""

import re
from dataclasses import dataclass

LEAD = 0.1  # start the reveal just before the word, so it lands as it is heard
MIN_GAP = 0.6
LAST_SHARE = 0.85  # nothing reveals in the last 15% of the voice
STOPWORDS = frozenset(
    "the and for with that this from into onto over under about every each one two "
    "are was were has have had its it's not but you your our their them they then than "
    "who what when where which while does done did can will just all any".split()
)
_WORD = re.compile(r"[A-Za-z0-9']+")


@dataclass(frozen=True)
class Word:
    stem: str
    at: float


def stem(word: str) -> str:
    w = word.lower().strip("'")
    for suffix in ("ing", "ed", "es", "s", "ly"):
        if w.endswith(suffix) and len(w) - len(suffix) >= 3:
            return w[: -len(suffix)]
    return w


def _key(word: str) -> str | None:
    """A word worth matching on: a number, or a stem of 3+ letters that is not a stopword."""
    if word.isdigit():
        return word
    if len(word) < 3 or word.lower() in STOPWORDS:
        return None
    return stem(word)


def _same(a: str, b: str) -> bool:
    if a == b:
        return True
    short, long_ = sorted((a, b), key=len)
    return len(short) >= 4 and not short.isdigit() and long_.startswith(short)


def spoken_words(narration: str, vo: float) -> list[Word]:
    length = max(len(narration), 1)
    words = []
    for m in _WORD.finditer(narration):
        key = _key(m.group())
        if key:
            words.append(Word(key, vo * m.start() / length))
    return words


def keys(text: str) -> list[str]:
    return [k for k in (_key(w) for w in _WORD.findall(text)) if k]


def anchor_times(
    narration: str, vo: float, parts: list[str], earliest: float, gap: float = MIN_GAP, last_share: float = LAST_SHARE
) -> list[float]:
    """One reveal time per part, in order, each at least `gap` after the last."""
    words = spoken_words(narration, vo)
    latest = max(earliest, vo * last_share)
    found: list[float | None] = []
    floor = earliest
    for part in parts:
        wanted = keys(part)
        hit = next((w for w in words if w.at - LEAD >= floor and any(_same(w.stem, k) for k in wanted)), None)
        if hit is None or hit.at - LEAD > latest:
            found.append(None)
            continue
        at = max(floor, hit.at - LEAD)
        found.append(at)
        floor = at + gap
    return _fill(found, earliest, latest, gap)


def _fill(found: list[float | None], earliest: float, latest: float, gap: float) -> list[float]:
    """Space unnamed parts evenly between their named neighbours, then enforce the gap."""
    times = list(found)
    i = 0
    while i < len(times):
        if times[i] is not None:
            i += 1
            continue
        j = i
        while j < len(times) and times[j] is None:
            j += 1
        lo = times[i - 1] if i else earliest - gap
        hi = times[j] if j < len(times) else latest + gap
        step = (hi - lo) / (j - i + 1)
        for k in range(i, j):
            times[k] = lo + step * (k - i + 1)
        i = j
    out: list[float] = []
    for t in times:
        floor = out[-1] + gap if out else earliest
        out.append(round(max(t or floor, floor), 3))
    return out
