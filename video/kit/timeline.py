"""Scene timing. Durations are quantised up to 1/4 s so cumulative starts stay
exact in binary floating point (trap 3: drifted starts make clips overlap)."""

import math
from dataclasses import dataclass

TAIL_PAD = 0.6
STEP = 0.25
SETTLE_BEFORE_END = 1.0


def scene_duration(vo_seconds: float) -> float:
    # Round first so a VO of e.g. 1.4000000001 s doesn't jump a whole step.
    steps = math.ceil(round((vo_seconds + TAIL_PAD) / STEP, 6))
    return steps * STEP


@dataclass(frozen=True)
class Slot:
    scene_id: str
    start: float
    duration: float
    vo: float

    @property
    def end(self) -> float:
        return self.start + self.duration

    @property
    def settle(self) -> float:
        """A frame after every reveal has landed."""
        return self.end - SETTLE_BEFORE_END


def plan(vo_by_scene: list[tuple[str, float]]) -> list[Slot]:
    slots = []
    start = 0.0
    for scene_id, vo in vo_by_scene:
        duration = scene_duration(vo)
        slots.append(Slot(scene_id, start, duration, vo))
        start += duration
    return slots


def total(slots: list[Slot]) -> float:
    return slots[-1].end if slots else 0.0
