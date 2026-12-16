import {
  BoxGeometry,
  CapsuleGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  SphereGeometry,
  TorusGeometry,
} from "three";
import type { Paint } from "./materials";
import { limb, place, soft, TAU } from "./shapes";
import { roadHeight, roadRadius } from "./terrain";
import type { Records } from "./village";
import type { Cats } from "./wildlife";

const SCALE = 1.28;
const WHEEL_RADIUS = 0.37 * SCALE;
/** The sidecar hangs about 1.8 out to the right, so the bike rides left of centre to keep the rig on the road. */
const LANE = -0.6;
/** Road angle covered per second at normal pace. */
const PACE = 0.44;

function scooter(paint: Paint, cats: Cats, records: Records) {
  const { coral, mustard, white, plum, wood, ink } = paint.colours;
  const bike = new Group();
  const shell = paint.toon(0xef6450);
  const shellLight = paint.toon(0xfff0d8);
  const chrome = paint.toon(0xe8edf5);
  const leather = paint.toon(0x7a4a36);
  const jacket = paint.toon(0x47bfae);
  const boots = paint.toon(0x4b3556);
  const helmet = paint.toon(0xfff3df);
  const earInner = paint.toon(0xf4a4b8);
  const visor = paint.lit(0xa8f3ff, 1.5);

  place(
    new CapsuleGeometry(0.31, 0.82, 8, 16).rotateX(Math.PI / 2),
    shell,
    bike,
    0,
    0.62,
    0.05,
  );
  place(
    new SphereGeometry(0.46, 20, 14).scale(1, 0.86, 1.28),
    shell,
    bike,
    0,
    0.8,
    0.58,
  );
  place(soft(0.56, 0.1, 0.92, 0.05), shellLight, bike, 0, 0.42, -0.12);
  place(
    new SphereGeometry(0.42, 18, 14).scale(0.98, 1.42, 0.42),
    shell,
    bike,
    0,
    1,
    -0.66,
  );
  place(
    new SphereGeometry(0.27, 16, 12).scale(1, 1.28, 0.24),
    shellLight,
    bike,
    0,
    0.98,
    -0.82,
    false,
  );
  place(new TorusGeometry(0.2, 0.055, 10, 24), chrome, bike, 0, 1.46, -0.76);
  place(
    new SphereGeometry(0.19, 14, 10).scale(1, 1, 0.55),
    paint.lit(0xfff0b4, 3),
    bike,
    0,
    1.46,
    -0.76,
    false,
  );
  place(
    new CylinderGeometry(0.04, 0.04, 1, 8).rotateZ(Math.PI / 2),
    chrome,
    bike,
    0,
    1.68,
    -0.62,
  );
  for (const side of [-1, 1]) {
    place(
      new CapsuleGeometry(0.06, 0.14, 4, 8).rotateZ(Math.PI / 2),
      leather,
      bike,
      side * 0.5,
      1.68,
      -0.62,
    );
    limb(
      bike,
      [side * 0.42, 1.68, -0.62],
      [side * 0.6, 2.05, -0.6],
      0.018,
      chrome,
    );
    place(
      new CylinderGeometry(0.11, 0.11, 0.035, 14).rotateX(Math.PI / 2),
      chrome,
      bike,
      side * 0.6,
      2.12,
      -0.6,
    );
  }
  place(
    new CapsuleGeometry(0.25, 0.62, 6, 14).rotateX(Math.PI / 2),
    leather,
    bike,
    0,
    1.22,
    0.46,
  );
  place(soft(0.68, 0.32, 0.48, 0.04), wood, bike, 0, 1.25, -1.12);
  [coral, mustard, white, plum].forEach((petal, i) => {
    place(
      new SphereGeometry(0.11, 8, 6),
      petal,
      bike,
      -0.21 + i * 0.14,
      1.47 + (i % 2) * 0.05,
      -1.12,
      false,
    );
  });
  place(
    new CapsuleGeometry(0.055, 0.46, 4, 8).rotateZ(0.5),
    paint.toon(0xe0ac62),
    bike,
    0.2,
    1.6,
    -1.05,
  );
  place(soft(0.72, 0.42, 0.62, 0.05), wood, bike, 0, 1.3, 1.16);
  [coral, paint.colours.teal, mustard].forEach((sleeve, i) => {
    place(
      new BoxGeometry(0.5, 0.5, 0.03),
      sleeve,
      bike,
      0,
      1.58,
      1.0 + i * 0.16,
      false,
    ).rotation.x = 0.16;
  });

  const tyre = paint.toon(0x2b2636);
  const wheels = (
    [
      [0, -0.98],
      [0, 0.72],
      [1.08, 0.02],
    ] as const
  ).map(([x, z]) => {
    const wheel = new Group();
    wheel.position.set(x, 0.36, z);
    bike.add(wheel);
    place(
      new TorusGeometry(0.28, 0.09, 14, 40).rotateY(Math.PI / 2),
      tyre,
      wheel,
    );
    place(
      new CylinderGeometry(0.21, 0.21, 0.09, 28).rotateZ(Math.PI / 2),
      shellLight,
      wheel,
    );
    place(
      new CylinderGeometry(0.09, 0.09, 0.14, 16).rotateZ(Math.PI / 2),
      chrome,
      wheel,
    );
    for (let i = 0; i < 5; i++)
      place(new BoxGeometry(0.1, 0.34, 0.035), chrome, wheel).rotation.x =
        (i / 5) * Math.PI;
    return wheel;
  });
  limb(bike, [0.06, 1.02, -0.74], [0.08, 0.36, -0.98], 0.035, chrome);
  limb(bike, [-0.06, 1.02, -0.74], [-0.08, 0.36, -0.98], 0.035, chrome);
  place(
    new SphereGeometry(0.46, 24, 12, 0, TAU, 0, Math.PI / 2).scale(0.5, 1, 1),
    shell,
    bike,
    0,
    0.42,
    -0.98,
  );

  place(
    new CapsuleGeometry(0.36, 0.72, 10, 20)
      .rotateX(Math.PI / 2)
      .scale(1, 0.92, 1),
    shellLight,
    bike,
    1.05,
    0.78,
    0.02,
  );
  place(
    new TorusGeometry(0.33, 0.06, 12, 32).rotateX(Math.PI / 2),
    shell,
    bike,
    1.05,
    1.09,
    0.05,
  );
  limb(bike, [0.3, 0.6, 0.2], [0.8, 0.66, 0.2], 0.05, chrome);
  limb(bike, [0.3, 0.6, -0.3], [0.8, 0.66, -0.3], 0.05, chrome);
  const passenger = cats.cat(bike, [1.05, 0.88, 0], 0xf6a24e, {
    turn: Math.PI,
    sitting: true,
    size: 1.25,
  });
  place(
    new TorusGeometry(0.16, 0.035, 8, 18).scale(1.3, 0.7, 0.6),
    ink,
    passenger,
    0,
    0.72,
    0.1,
    false,
  );
  place(
    new BoxGeometry(0.3, 0.11, 0.02),
    paint.lit(0xa8f3ff, 1.4),
    passenger,
    0,
    0.72,
    0.21,
    false,
  );

  place(
    new SphereGeometry(0.36, 16, 12).scale(0.98, 1.08, 0.86),
    jacket,
    bike,
    0,
    1.92,
    0.3,
  );
  place(soft(0.56, 0.68, 0.32, 0.1), mustard, bike, 0, 1.95, 0.72);
  records.record(bike, 0.3, [0, 2.42, 0.74]).rotation.x = Math.PI / 2 - 0.15;
  for (const side of [-1, 1]) {
    limb(
      bike,
      [side * 0.33, 2.08, 0.18],
      [side * 0.5, 1.68, -0.58],
      0.095,
      jacket,
    );
    limb(
      bike,
      [side * 0.16, 1.62, 0.34],
      [side * 0.27, 1.14, -0.2],
      0.12,
      boots,
    );
    limb(
      bike,
      [side * 0.27, 1.14, -0.2],
      [side * 0.23, 0.56, -0.1],
      0.095,
      boots,
    );
    place(
      new SphereGeometry(0.15, 12, 8).scale(1, 0.75, 1.4),
      shell,
      bike,
      side * 0.23,
      0.5,
      -0.18,
    );
  }
  const head = new Group();
  head.position.set(0, 2.72, 0.12);
  bike.add(head);
  place(new SphereGeometry(0.44, 20, 16), paint.toon(0xf6cda9), head);
  place(
    new SphereGeometry(0.5, 22, 12, 0, TAU, 0, Math.PI * 0.53),
    helmet,
    head,
    0,
    0.05,
    0.02,
  );
  const goggleRim = paint.toon(0x4b3556);
  for (const side of [-1, 1]) {
    place(
      new ConeGeometry(0.17, 0.36, 4),
      helmet,
      head,
      side * 0.3,
      0.52,
      0.02,
    ).rotation.z = -side * 0.28;
    place(
      new ConeGeometry(0.09, 0.2, 4),
      earInner,
      head,
      side * 0.3,
      0.5,
      -0.09,
      false,
    ).rotation.z = -side * 0.28;
    place(
      new SphereGeometry(0.065, 10, 8),
      ink,
      head,
      side * 0.17,
      -0.03,
      -0.41,
      false,
    );
    place(
      new SphereGeometry(0.075, 8, 6).scale(1.2, 0.6, 0.3),
      earInner,
      head,
      side * 0.28,
      -0.14,
      -0.35,
      false,
    );
    place(
      new TorusGeometry(0.135, 0.04, 8, 18),
      goggleRim,
      head,
      side * 0.17,
      0.28,
      -0.44,
    );
    place(
      new CircleGeometry(0.105, 16).rotateY(Math.PI),
      visor,
      head,
      side * 0.17,
      0.28,
      -0.46,
      false,
    );
  }
  const scarf = Array.from({ length: 10 }, (_, i) =>
    place(
      new BoxGeometry(0.28, 0.06, 0.24),
      coral,
      bike,
      0.08,
      2.32,
      0.42 + i * 0.22,
    ),
  );
  place(
    new TorusGeometry(0.3, 0.11, 8, 18).rotateX(Math.PI / 2),
    coral,
    bike,
    0,
    2.34,
    0.15,
  );
  bike.scale.setScalar(SCALE);
  return { bike, head, wheels, scarf };
}

export interface Rider {
  /** Advances the ride. `pace` multiplies the normal speed, e.g. 1.8 while an answer streams. */
  ride(time: number, delta: number, pace: number): void;
}

/** The scooter rider with a cat in the sidecar, circling the road on rolling wheels. */
export function createRider(
  world: Group,
  paint: Paint,
  cats: Cats,
  records: Records,
): Rider {
  const { bike, head, wheels, scarf } = scooter(paint, cats, records);
  const orbit = new Group();
  world.add(orbit);
  orbit.add(bike);
  let trip = 0;

  return {
    ride(time, delta, pace) {
      const step = PACE * pace * delta;
      trip += step;
      orbit.rotation.y = trip;
      const angle = -trip;
      const here = roadHeight(angle);
      const radius = roadRadius(angle) + LANE;
      bike.position.set(
        radius,
        here + 0.1 + Math.abs(Math.sin(time * 9)) * 0.012,
        0,
      );
      const climb = Math.atan2(roadHeight(angle - 0.03) - here, 0.03 * radius);
      // Steer along the bends: the change in radius per unit of road travelled.
      const bend = Math.atan2(
        roadRadius(angle + 0.01) - roadRadius(angle - 0.01),
        0.02 * radius,
      );
      bike.rotation.set(climb, bend, 0.09, "XZY");
      // Roll without slipping: wheel turn equals distance travelled over wheel radius.
      const roll = (step * radius) / WHEEL_RADIUS;
      for (const wheel of wheels) wheel.rotation.x -= roll;
      head.rotation.y = Math.sin(time * 0.5) * 0.18;
      scarf.forEach((piece, i) => {
        piece.position.y =
          2.32 - i * 0.02 + Math.sin(time * 7 - i * 0.9) * (0.024 * i);
      });
    },
  };
}
