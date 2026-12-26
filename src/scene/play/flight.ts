/** The camera's flight between the orbit and the place behind the rider: over everything that stands in between. */
import { MathUtils, Spherical, Vector3 } from "three";
import type { Shot } from "../camera";
import { shortTurn } from "../characters/closed-path";
import { lowestEye } from "../clearance";

/** Seconds from one end to the other, and how quickly it turns back on the way, per second. */
const SECONDS = 2;
const TURN_BACK = 12;
/** From above things it comes down to him, and up again, within a cone this steep: metres up per metre away. */
const CONE = 2.5;
/** Metres higher in the middle for each metre that what it looks at moves, for a look from above on the way across. */
const HOP = 0.3;

function armOf({ eye, target }: Shot): Spherical {
  return new Spherical().setFromVector3(eye.clone().sub(target));
}

/** What is seen on the way, from `share` 0 at the orbit to 1 behind the rider, `turn` radians further round him. */
function shotBetween(
  orbit: Shot,
  behind: Shot,
  share: number,
  turn: number,
): Shot {
  const [from, to] = [armOf(orbit), armOf(behind)];
  // Each moment as many times nearer as the one before, so that he grows evenly, and the target moves with that.
  const radius = from.radius * (to.radius / from.radius) ** share;
  const span = from.radius - to.radius;
  const come = MathUtils.lerp(
    share,
    Math.abs(span) > 1 ? (from.radius - radius) / span : share,
    MathUtils.smoothstep(Math.abs(span), 1, 20),
  );
  const target = orbit.target.clone().lerp(behind.target, come);
  const eye = new Vector3()
    .setFromSphericalCoords(
      radius,
      MathUtils.lerp(from.phi, to.phi, share),
      from.theta + turn * share,
    )
    .add(target);
  const across = Math.hypot(
    orbit.target.x - behind.target.x,
    orbit.target.z - behind.target.z,
  );
  eye.y += across * HOP * 4 * share * (1 - share);
  const away = Math.hypot(eye.x - behind.eye.x, eye.z - behind.eye.z);
  eye.y = Math.max(
    eye.y,
    Math.min(lowestEye(eye.x, eye.z), behind.eye.y + away * CONE),
  );
  return {
    eye,
    target,
    focus: MathUtils.lerp(orbit.focus, behind.focus, come),
    fstop: MathUtils.lerp(orbit.fstop, behind.fstop, share),
    tall: MathUtils.lerp(orbit.tall, behind.tall, share),
  };
}

export interface Flight {
  /** 0 at the orbit, 1 behind the rider, eased. */
  readonly share: number;
  advance(seconds: number, toRider: boolean): void;
  shot(orbit: Shot, behind: Shot): Shot;
}

/** Starts at the orbit. With `cuts` it is at the other end at once. */
export function createFlight(cuts: boolean): Flight {
  let flown = 0;
  /** From -1 to 1: which way it goes, and how fast. */
  let pace = 0;
  /** How far round it goes. He turns meanwhile, and that must not send it round the other way. */
  let turn = 0;
  return {
    get share() {
      return MathUtils.smootherstep(flown, 0, 1);
    },
    shot(orbit, behind) {
      const share = MathUtils.smootherstep(flown, 0, 1);
      const wanted = armOf(behind).theta - armOf(orbit).theta;
      // From either end it takes the short way.
      if (share === 0 || share === 1) turn = 0;
      turn += shortTurn(wanted - turn);
      if (share === 0) return orbit;
      return share === 1 ? behind : shotBetween(orbit, behind, share, turn);
    },
    advance(seconds, toRider) {
      const wanted = toRider ? 1 : -1;
      if (flown === (toRider ? 1 : 0)) return;
      if (flown === 0 || flown === 1) pace = wanted;
      pace += (wanted - pace) * (1 - Math.exp(-seconds * TURN_BACK));
      flown = cuts
        ? Number(toRider)
        : MathUtils.clamp(flown + (pace * seconds) / SECONDS, 0, 1);
    },
  };
}
