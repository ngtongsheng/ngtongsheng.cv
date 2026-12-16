"""When a camera dive moves: one floor at a time full frame, top to bottom, then a pull-back
to the whole stack. Each floor's first spoken part sets when the camera should be arriving
there; a floor whose words are short still holds long enough to be read."""

from dataclasses import dataclass

MOVE = 0.9  # one floor down, power2.inOut
PULL = 1.1  # the pull-back to the whole stack
SETTLE_LEAD = 0.25  # parts may land this long before the camera settles on their floor
MIN_HOLD = 1.5  # a floor stays framed at least this long after it is first seen
PULL_BEFORE_END = 1.6  # the whole stack holds at least this long before the scene ends


@dataclass(frozen=True)
class Dive:
    departs: list[float]  # move from floor k to floor k+1 starts here
    arrives: list[float]  # camera settles on floor k (the top floor is there from the start)
    pull: float  # the pull-back starts here


def plan(firsts: list[float], feed: float, duration: float) -> Dive:
    """`firsts`: each floor's first part time (the top floor's is when it is first seen).
    `feed`: the word the pull-back should have finished by, if the holds allow."""
    arrives = [0.0]
    departs = []
    seen = firsts[0]
    for first in firsts[1:]:
        depart = max(seen + MIN_HOLD, first - MOVE + SETTLE_LEAD)
        departs.append(round(depart, 3))
        arrives.append(round(depart + MOVE, 3))
        seen = depart + MOVE
    pull = max(seen + MIN_HOLD, feed - PULL)
    # A short voice squeezes the holds before it squeezes the final picture.
    pull = max(min(pull, duration - PULL - PULL_BEFORE_END), seen)
    return Dive(departs, arrives, round(pull, 3))


def land(at: float, arrive: float) -> float:
    """A part on a floor lands on its word, but never before the camera nears its floor."""
    return round(max(at, arrive - SETTLE_LEAD), 3)
