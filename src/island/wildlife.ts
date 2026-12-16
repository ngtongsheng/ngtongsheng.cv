import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  type ColorRepresentation,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  MeshBasicMaterial,
  type Object3D,
  Points,
  PointsMaterial,
  RingGeometry,
  type Scene,
  SphereGeometry,
} from "three";
import { createSoftDot, type Paint } from "./materials";
import { type Animation, limb, place, type Random, TAU } from "./shapes";
import { AREA, type Claim, groundAt, LAKE, WATER } from "./terrain";

export interface CatPose {
  turn?: number;
  sitting?: boolean;
  size?: number;
}

/** One cat factory per island, so every cat's tail can be wagged from a single animation. */
export function createCats(paint: Paint) {
  const tails: Group[] = [];
  const { ink } = paint.colours;

  return {
    cat(
      parent: Object3D,
      at: readonly [number, number, number],
      coat: ColorRepresentation,
      pose: CatPose = {},
    ): Group {
      const { turn = 0, sitting = false, size = 1.35 } = pose;
      const pet = new Group();
      const fur = paint.toon(coat);
      pet.position.set(...at);
      pet.rotation.y = turn;
      pet.scale.setScalar(size);
      parent.add(pet);
      place(
        new SphereGeometry(0.25, 12, 9).scale(
          0.95,
          sitting ? 1.25 : 0.74,
          sitting ? 1 : 1.35,
        ),
        fur,
        pet,
        0,
        sitting ? 0.3 : 0.19,
        0,
      );
      const headY = sitting ? 0.68 : 0.38;
      const headZ = sitting ? 0.08 : 0.3;
      place(new SphereGeometry(0.19, 12, 9), fur, pet, 0, headY, headZ);
      for (const side of [-1, 1]) {
        place(
          new ConeGeometry(0.075, 0.16, 4),
          fur,
          pet,
          side * 0.11,
          headY + 0.17,
          headZ,
        );
        place(
          new SphereGeometry(0.028, 6, 5),
          ink,
          pet,
          side * 0.075,
          headY + 0.02,
          headZ + 0.17,
          false,
        );
      }
      const tail = new Group();
      tail.position.set(0, 0.16, -0.26);
      pet.add(tail);
      limb(tail, [0, 0, 0], [0, 0.24, -0.16], 0.04, fur);
      limb(tail, [0, 0.24, -0.16], [0.08, 0.42, -0.1], 0.036, fur);
      tails.push(tail);
      return pet;
    },
    wag(time: number) {
      tails.forEach((tail, i) => {
        tail.rotation.z = Math.sin(time * 1.8 + i * 1.4) * 0.3;
      });
    },
  };
}

export type Cats = ReturnType<typeof createCats>;

/** Drifting glowing specks: pollen in the air, fireflies in the forest. */
export function motes(
  random: Random,
  count: number,
  radius: number,
  height: number,
  colour: ColorRepresentation,
  size: number,
) {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const a = random.next() * TAU;
    const r = Math.sqrt(random.next()) * radius;
    positions.set(
      [Math.cos(a) * r, (random.next() - 0.4) * height, Math.sin(a) * r],
      i * 3,
    );
  }
  const geometry = new BufferGeometry().setAttribute(
    "position",
    new BufferAttribute(positions, 3),
  );
  return new Points(
    geometry,
    new PointsMaterial({
      color: colour,
      size,
      map: createSoftDot(),
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
}

function sheep(
  world: Group,
  paint: Paint,
  random: Random,
  claims: Claim[],
): Animation[] {
  const { white, ink } = paint.colours;
  const steps: Animation[] = [];
  for (let i = 0; i < 6; i++) {
    const a = AREA.meadow + (i - 2.5) * 0.17;
    const r = i % 2 ? 9.3 : 13.6;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const body = new Group();
    body.position.set(x, groundAt(x, z), z);
    body.rotation.y = random.next() * TAU;
    world.add(body);
    claims.push([x, z, 0.8]);
    place(
      new IcosahedronGeometry(0.42, 1).scale(1, 0.85, 1.25),
      white,
      body,
      0,
      0.5,
      0,
    );
    const face = place(
      new SphereGeometry(0.17, 10, 8),
      ink,
      body,
      0,
      0.56,
      0.5,
    );
    for (const [lx, lz] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ] as const) {
      place(
        new CylinderGeometry(0.045, 0.045, 0.3, 6),
        ink,
        body,
        lx * 0.2,
        0.15,
        lz * 0.26,
      );
    }
    steps.push((time) => {
      face.position.y = 0.46 + Math.sin(time * 0.8 + i * 2) * 0.1;
    });
  }
  return steps;
}

function ducks(world: Group, paint: Paint): Animation {
  const { white, mustard } = paint.colours;
  const flock = new Group();
  flock.position.set(LAKE.x, WATER, LAKE.z);
  world.add(flock);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * 1.4;
    const duck = new Group();
    duck.position.set(Math.cos(a) * 1.9, 0.12, Math.sin(a) * 1.9);
    duck.rotation.y = -a;
    flock.add(duck);
    place(new SphereGeometry(0.15, 8, 6).scale(1, 0.8, 1.35), white, duck);
    place(new SphereGeometry(0.09, 8, 6), white, duck, 0, 0.17, -0.14);
    place(
      new ConeGeometry(0.035, 0.09, 5).rotateX(-Math.PI / 2),
      mustard,
      duck,
      0,
      0.17,
      -0.26,
      false,
    );
  }
  return (_time, delta) => {
    flock.rotation.y += 0.09 * delta;
  };
}

function strollingCats(world: Group, cats: Cats): Animation[] {
  return (
    [
      [0, 6.6, 0.55, 0xf6d7b0],
      [Math.PI, 6.9, 0.38, 0x8f8499],
    ] as const
  ).map(([start, r, speed, coat], i) => {
    const pivot = new Group();
    world.add(pivot);
    const walker = cats.cat(pivot, [r, 0, 0], coat, {
      turn: Math.PI,
      size: 1.3,
    });
    let angle = start;
    return (time, delta) => {
      angle += speed * 0.26 * delta;
      pivot.rotation.y = angle;
      walker.position.y =
        groundAt(Math.cos(-angle) * r, Math.sin(-angle) * r) +
        Math.abs(Math.sin(time * 5 + i)) * 0.04;
    };
  });
}

function butterflies(world: Group, random: Random): Animation[] {
  const wingTones = [0xff9ac2, 0xffd76a, 0x9bdcff, 0xd2a9ff];
  const steps: Animation[] = [];
  for (let i = 0; i < 20; i++) {
    const a = random.next() * TAU;
    const r = 3.5 + random.next() * 12;
    const hx = Math.cos(a) * r;
    const hz = Math.sin(a) * r;
    const hy = Math.max(groundAt(hx, hz), 0.5) + 0.8 + random.next() * 0.8;
    const butterfly = new Group();
    const wing = new MeshBasicMaterial({
      color: random.pick(wingTones),
      side: DoubleSide,
    });
    world.add(butterfly);
    const wings = [-1, 1].map((side) => {
      const flap = new Group();
      butterfly.add(flap);
      place(
        new CircleGeometry(0.14, 8)
          .rotateX(-Math.PI / 2)
          .scale(1.2, 1, 0.9)
          .translate(side * 0.16, 0, 0),
        wing,
        flap,
        0,
        0,
        0,
        false,
      );
      return { flap, side };
    });
    steps.push((time) => {
      butterfly.position.set(
        hx + Math.sin(time * 0.55 + i) * 1.5,
        hy + Math.sin(time * 1.9 + i) * 0.3,
        hz + Math.cos(time * 0.43 + i * 2) * 1.5,
      );
      butterfly.rotation.y = time * 0.4 + i;
      for (const { flap, side } of wings)
        flap.rotation.z = side * Math.sin(time * 16 + i) * 0.85;
    });
  }
  return steps;
}

function birds(scene: Scene, paint: Paint): Animation {
  const flock = new Group();
  flock.position.y = 14;
  scene.add(flock);
  const feather = paint.toon(0xfffaf2);
  const wings: { flap: Group; side: number; i: number }[] = [];
  for (let i = 0; i < 9; i++) {
    const bird = new Group();
    const row = Math.ceil(i / 2);
    const side = i % 2 ? 1 : -1;
    bird.position.set(13 + side * row * 0.8, row * 0.1, row * 1.1);
    flock.add(bird);
    place(
      new SphereGeometry(0.11, 8, 6).scale(0.7, 0.7, 1.7),
      feather,
      bird,
      0,
      0,
      0,
      false,
    );
    for (const wingSide of [-1, 1]) {
      const flap = new Group();
      bird.add(flap);
      place(
        new BoxGeometry(0.46, 0.025, 0.17).translate(wingSide * 0.23, 0, 0),
        feather,
        flap,
        0,
        0,
        0,
        false,
      );
      wings.push({ flap, side: wingSide, i });
    }
  }
  return (time, delta) => {
    flock.rotation.y -= 0.16 * delta;
    for (const { flap, side, i } of wings)
      flap.rotation.z = side * Math.sin(time * 7 + i * 0.5) * 0.6;
  };
}

function leapingFish(world: Group, paint: Paint): Animation {
  const fish = place(
    new SphereGeometry(0.17, 10, 8).scale(0.7, 0.8, 1.5),
    paint.toon(0xf08a3c),
    world,
    LAKE.x,
    0,
    LAKE.z,
    false,
  );
  const splash = new MeshBasicMaterial({ color: 0xeafcff, transparent: true });
  const ripple = place(
    new RingGeometry(0.2, 0.26, 24).rotateX(-Math.PI / 2),
    splash,
    world,
    LAKE.x - 0.55,
    WATER + 0.03,
    LAKE.z,
    false,
  );
  fish.rotation.y = Math.PI / 2;
  return (time) => {
    const k = (time % 5) / 0.95;
    fish.visible = k < 1;
    if (k < 1) {
      fish.position.set(
        LAKE.x - 0.55 + k * 1.1,
        WATER + Math.sin(k * Math.PI) * 1.05,
        LAKE.z,
      );
      fish.rotation.z = (k - 0.5) * 2.4;
    }
    const spread = Math.min(1, (time % 5) / 2.2);
    ripple.scale.setScalar(1 + spread * 4);
    splash.opacity = 1 - spread;
  };
}

function fireflies(world: Group, random: Random): Animation {
  const swarm = motes(random, 110, 5, 3, 0xd9ff7a, 0.24);
  const x = Math.cos(AREA.forest) * 14;
  const z = Math.sin(AREA.forest) * 14;
  swarm.position.set(x, groundAt(x, z) + 1.5, z);
  world.add(swarm);
  return (time) => {
    swarm.material.opacity = 0.55 + Math.sin(time * 2.6) * 0.4;
    swarm.rotation.y = time * 0.08;
  };
}

/** Sheep, ducks, strolling cats, butterflies, birds, a leaping fish and fireflies. */
export function buildWildlife(
  world: Group,
  scene: Scene,
  paint: Paint,
  random: Random,
  claims: Claim[],
  cats: Cats,
): Animation {
  const steps = [
    ...sheep(world, paint, random, claims),
    ducks(world, paint),
    ...strollingCats(world, cats),
    ...butterflies(world, random),
    birds(scene, paint),
    leapingFish(world, paint),
    fireflies(world, random),
  ];
  return (time, delta) => {
    for (const step of steps) step(time, delta);
  };
}
