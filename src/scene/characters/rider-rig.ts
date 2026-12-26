/** The scooter with its rider and cat as one figure: wheels roll, bars turn, everyone leans. It does not know who drives. */
import { Group, MathUtils, type Object3D, Vector3 } from "three";
import { nodeNamed } from "../static-parts";
import { createScarf } from "./scarf";

/** WHEEL and WHEELS in art/characters/rider.py, before the rider's own scale. */
export const WHEEL_RADIUS = 0.25;
const WHEELBASE = 1.3;
const MOST_STEER = 0.45;
/** Between the hips and the saddle: leaning about it keeps the hands on the bars. */
const HIPS = new Vector3(0, 0.85, -0.3);
/** `most` is what art/check-ride.py clears the roadside for. */
const LEAN = { perPull: 0.017, most: 0.12 };
/** Braking harder than rolling out, in m/s2, tips him forward, in radians per m/s2 more. */
const TIP = { from: 3, per: 0.014, most: 0.08 };
/** Below this speed he stands, and looks around by so many radians. */
const STILL = { speed: 0.15, turns: 0.6 };
/** How far the cat turns with the bars. */
const CAT_TURN = 0.7;

const PARTS_ON_WHEELS = ["rider-scooter", "rider-cat", "rider-flowers"];
const TORSO = ["rider-body", "rider-head", "rider-scarf"];
const WHEELS = ["rider-wheel-front", "rider-wheel-rear", "rider-wheel-sidecar"];

/** Share of the gap closed in `delta` seconds, the same at any frame rate. */
export function eased(delta: number, perSecond: number): number {
  return 1 - Math.exp(-delta * perSecond);
}

/** Where the rider is and how he moves. */
export interface RigPose {
  /** On the ground, between the wheels. */
  position: Vector3;
  /** Spin around the up axis; 0 looks along +Z. */
  heading: number;
  /** Radians, positive with the nose up. */
  pitch: number;
  /** Radians, positive with the sidecar down. */
  roll: number;
  /** Metres per second, negative in reverse. */
  speed: number;
  /** Radians of turning per metre, positive to the left. */
  bend: number;
}

export interface RiderRig {
  /** What was shown last. */
  readonly pose: Readonly<RigPose>;
  /**
   * Without `leaning` everyone sits upright in a bend and in a stop. A rider who is `driven` by the visitor tips forward as
   * he brakes, looks around while he stands, and his cat looks where he steers.
   */
  show(
    pose: RigPose,
    time: number,
    delta: number,
    energy: number,
    leaning?: boolean,
    driven?: boolean,
  ): void;
}

export function createRiderRig(rider: Object3D): RiderRig {
  rider.rotation.order = "YXZ";
  const torso = new Group();
  torso.position.copy(HIPS);
  rider.add(torso);
  rider.updateWorldMatrix(true, true);
  for (const name of TORSO) torso.attach(nodeNamed(rider, name));
  const shaken = [
    ...PARTS_ON_WHEELS.map((name) => nodeNamed(rider, name)),
    torso,
  ].map((part) => ({ part, rest: part.position.y }));

  const wheels = WHEELS.map((name) => {
    const wheel = nodeNamed(rider, name);
    wheel.rotation.order = "YXZ";
    return wheel;
  });
  const frontWheel = nodeNamed(rider, "rider-wheel-front");
  const cat = nodeNamed(rider, "rider-cat");
  const head = nodeNamed(rider, "rider-head");
  const scarf = nodeNamed(rider, "rider-scarf");
  const scarfEnd = createScarf(scarf);
  const headTurn = head.rotation.y;
  const scarfTurn = scarf.rotation.y;
  const catTurn = cat.rotation.y;
  const radius = WHEEL_RADIUS * rider.scale.x;
  const wheelbase = WHEELBASE * rider.scale.x;

  const before = new Vector3();
  let steer = 0;
  let lean = 0;
  let idle = 0;
  let flutter = 0;
  let tip = 0;
  let still = 0;
  let catLooks = 0;
  let shown: RigPose = {
    position: rider.position.clone(),
    heading: rider.rotation.y,
    pitch: 0,
    roll: 0,
    speed: 0,
    bend: 0,
  };

  return {
    get pose() {
      return shown;
    },
    show(pose, time, delta, energy, leaning = true, driven = false) {
      const { position, heading, pitch, roll, speed, bend } = pose;
      const braked =
        delta > 0 ? (Math.abs(shown.speed) - Math.abs(speed)) / delta : 0;
      shown = { ...pose, position: position.clone() };
      before.copy(rider.position);
      rider.position.copy(position);
      rider.rotation.set(-pitch, heading, roll);

      // Rolling without slipping, by what the rig moved.
      const rolled =
        (before.distanceTo(position) / radius) * (speed < 0 ? -1 : 1);
      for (const wheel of wheels) wheel.rotation.x += rolled;
      const wanted = MathUtils.clamp(
        Math.atan(wheelbase * bend),
        -MOST_STEER,
        MOST_STEER,
      );
      steer += (wanted - steer) * eased(delta, 9);
      frontWheel.rotation.y = steer;

      const pull = leaning
        ? MathUtils.clamp(
            LEAN.perPull * speed ** 2 * bend,
            -LEAN.most,
            LEAN.most,
          )
        : 0;
      lean += (pull - lean) * eased(delta, 3);
      torso.rotation.z = -lean;
      cat.rotation.z = -lean * 0.7;
      const forward =
        driven && leaning
          ? MathUtils.clamp((braked - TIP.from) * TIP.per, 0, TIP.most)
          : 0;
      tip += (forward - tip) * eased(delta, 8);
      torso.rotation.x = tip;
      const stands = driven && Math.abs(speed) < STILL.speed;
      still += ((stands ? 1 : 0) - still) * eased(delta, 1);
      catLooks +=
        ((driven ? steer * CAT_TURN : 0) - catLooks) * eased(delta, 6);
      cat.rotation.y = catTurn + catLooks;

      // The engine shakes everything that sits on the wheels, more while an answer streams.
      idle += delta * (7 + energy * 12);
      const lift = Math.sin(idle) * (0.003 + energy * 0.004);
      for (const { part, rest } of shaken) part.position.y = rest + lift;
      head.rotation.y =
        headTurn +
        MathUtils.lerp(
          Math.sin(time * 0.5) * 0.06,
          Math.sin(time * 0.45) * STILL.turns,
          still,
        ) +
        steer * 0.6;
      scarf.rotation.y =
        scarfTurn + Math.sin(time * (2.3 + energy * 2)) * 0.035;
      const wind = Math.abs(speed);
      flutter += delta * (2 + wind * 1.6);
      scarfEnd.stream(wind, flutter);
    },
  };
}
