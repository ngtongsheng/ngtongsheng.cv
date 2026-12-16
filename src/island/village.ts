import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  type Material,
  type Mesh,
  type Object3D,
  PlaneGeometry,
  PointLight,
  RingGeometry,
  SphereGeometry,
  TorusGeometry,
} from "three";
import { bevelBox } from "./bevel-box";
import {
  type Crafting,
  plankDoor,
  plankWalls,
  stoneChimney,
  stonePlinth,
  stoneRing,
  timberFrame,
  vary,
  wallLantern,
  windowFrame,
} from "./building-details";
import { createCafeSign } from "./cafe-sign";
import { domeRibs } from "./dome-ribs";
import type { Kit } from "./kit";
import type { Paint } from "./materials";
import { barrel, crate, jetty, lanternPost, ropeCoil, signpost } from "./props";
import { coneRoof, shingleRoof } from "./roofs";
import type { Scatter } from "./scatter";
import {
  type Animation,
  createRandom,
  limb,
  lump,
  type Point,
  place,
  type Random,
  soft,
  TAU,
} from "./shapes";
import {
  AREA,
  anchor,
  type Claim,
  groundAt,
  LAKE,
  roadHeight,
  roadRadius,
  WATER,
} from "./terrain";
import {
  barkTrunk,
  leafPuff,
  type TrunkShape,
  trunkRadius,
} from "./tree-geometry";
import type { Cats } from "./wildlife";
import { windmillSails } from "./windmill-sails";

/** Vinyl records around the island; they spin faster while an answer streams. */
export function createRecords(paint: Paint) {
  const spinners: Group[] = [];
  const { vinylBlack, coral, cream } = paint.colours;
  const groove = paint.toon(0x5a5070);
  return {
    record(parent: Object3D, radius: number, at: Point = [0, 0, 0]): Group {
      const record = new Group();
      record.position.set(...at);
      parent.add(record);
      place(new CylinderGeometry(radius, radius, 0.06, 48), vinylBlack, record);
      for (const k of [0.5, 0.68, 0.86]) {
        place(
          new RingGeometry(radius * k, radius * (k + 0.018), 48).rotateX(
            -Math.PI / 2,
          ),
          groove,
          record,
          0,
          0.034,
          0,
          false,
        );
      }
      place(
        new CylinderGeometry(radius * 0.32, radius * 0.32, 0.07, 24),
        coral,
        record,
        0,
        0.012,
        0,
      );
      place(
        new BoxGeometry(radius * 0.14, 0.02, radius * 0.3),
        cream,
        record,
        0,
        0.05,
        radius * 0.1,
        false,
      );
      spinners.push(record);
      return record;
    },
    spin(delta: number) {
      for (const record of spinners) record.rotation.y += 1.2 * delta;
    },
  };
}

export type Records = ReturnType<typeof createRecords>;

interface Builders {
  world: Group;
  paint: Paint;
  random: Random;
  scatter: Scatter;
  /** Static detail pieces, on their own seed so the approved layout keeps its random sequence. */
  craft: Crafting;
  claims: Claim[];
  cats: Cats;
  records: Records;
  steps: Animation[];
}

function table(
  parent: Object3D,
  paint: Paint,
  x: number,
  z: number,
  top: Material,
) {
  const { darkWood, white, coral } = paint.colours;
  place(new CylinderGeometry(0.06, 0.1, 0.72, 8), darkWood, parent, x, 0.36, z);
  place(new CylinderGeometry(0.5, 0.5, 0.07, 16), top, parent, x, 0.75, z);
  place(
    new CylinderGeometry(0.11, 0.09, 0.15, 10),
    white,
    parent,
    x + 0.12,
    0.86,
    z,
  );
  for (const side of [-1, 1]) {
    place(
      new CylinderGeometry(0.2, 0.17, 0.42, 10),
      coral,
      parent,
      x + side * 0.82,
      0.21,
      z,
    );
  }
}

function villager(
  b: Builders,
  parent: Object3D,
  at: Point,
  shirt: number,
  hair: number,
  turn = 0,
  seated = false,
) {
  const { paint } = b;
  const { ink } = paint.colours;
  const person = new Group();
  const top = paint.toon(shirt);
  person.position.set(...at);
  person.rotation.y = turn;
  person.scale.setScalar(1.35);
  parent.add(person);
  const hip = seated ? 0.1 : 0.38;
  place(
    new SphereGeometry(0.2, 12, 10).scale(0.95, 1.25, 0.85),
    top,
    person,
    0,
    hip + 0.22,
    0,
  );
  const head = new Group();
  head.position.y = hip + 0.64;
  person.add(head);
  place(new SphereGeometry(0.21, 14, 10), paint.toon(0xf3c6a0), head);
  place(
    new SphereGeometry(0.235, 14, 8, 0, TAU, 0, Math.PI * 0.55),
    paint.toon(hair),
    head,
    0,
    0.03,
    -0.02,
  );
  for (const side of [-1, 1]) {
    place(
      new SphereGeometry(0.026, 6, 5),
      ink,
      head,
      side * 0.08,
      0,
      0.2,
      false,
    );
    limb(
      person,
      [side * 0.16, hip + 0.34, 0],
      [side * 0.2, hip + 0.12, 0.2],
      0.05,
      top,
    );
    if (seated)
      limb(
        person,
        [side * 0.1, hip + 0.02, 0.05],
        [side * 0.12, 0.05, 0.42],
        0.06,
        ink,
      );
    else
      limb(
        person,
        [side * 0.09, hip + 0.06, 0],
        [side * 0.1, 0.02, 0],
        0.06,
        ink,
      );
  }
  const phase = b.random.next() * TAU;
  b.steps.push((time) => {
    head.rotation.y = Math.sin(time * 0.4 + phase) * 0.28;
    head.rotation.x = Math.sin(time * 0.7 + phase) * 0.06 + 0.08;
  });
}

function cafe(b: Builders) {
  const { paint, cats } = b;
  const { cream, coral, warmGlow, white, teal, mustard, wood } = paint.colours;
  const shop = anchor(b.world, b.claims, AREA.village, 14.4, 3.2);
  const { craft } = b;
  craft.kit.add("plaster", soft(3.6, 2.2, 2.4), shop, [0, 1.1, 0], {
    colour: cream.color,
  });
  stonePlinth(craft, shop, 3.6, 2.4, [-0.5, 0.5]);
  timberFrame(craft, shop, 3.6, 2.4, 2.2, 0x8a5a3c);
  shingleRoof(craft, shop, {
    width: 4.1,
    depth: 2.95,
    base: 2.3,
    colour: coral.color,
  });
  plankDoor(
    craft,
    shop,
    { x: 0, z: 1.2, width: 0.72, height: 1.45 },
    0x6b4a3a,
    0x8a5a3c,
  );
  for (const side of [-1, 1]) {
    place(
      new BoxGeometry(0.98, 0.82, 0.05),
      warmGlow,
      shop,
      side * 1.15,
      1.08,
      1.23,
      false,
    );
    windowFrame(
      craft,
      shop,
      { x: side * 1.15, y: 1.08, z: 1.2, width: 0.98, height: 0.82 },
      0xfff5e6,
      { sill: false },
    );
  }
  for (let i = 0; i < 9; i++) {
    craft.kit.add(
      "plaster",
      bevelBox(0.42, 0.06, 0.9, 0.02),
      shop,
      [-1.68 + i * 0.42, 2.0, 1.62],
      { turn: [0.42, 0, 0], colour: (i % 2 ? white : teal).color },
    );
  }
  wallLantern(craft, shop, 0.62, 1.55, 1.2);
  stoneChimney(craft, shop, 1.05, 2.55, -0.15, 3.95);
  place(
    new CylinderGeometry(0.42, 0.34, 0.62, 14),
    white,
    shop,
    -0.5,
    3.75,
    0.25,
  );
  place(new TorusGeometry(0.2, 0.06, 8, 16), white, shop, -0.08, 3.75, 0.25);
  place(
    new CylinderGeometry(0.37, 0.37, 0.02, 14),
    paint.toon(0x6b3f2a),
    shop,
    -0.5,
    4.06,
    0.25,
    false,
  );
  const smokes = Array.from({ length: 6 }, (_, i) => ({
    puff: place(
      new IcosahedronGeometry(0.2, 1),
      white,
      shop,
      1.05,
      4,
      -0.15,
      false,
    ),
    phase: i / 6,
  }));
  b.steps.push((time) => {
    for (const { puff, phase } of smokes) {
      const k = (time * 0.22 + phase) % 1;
      puff.position.set(1.05 + Math.sin(k * 6) * 0.2, 4 + k * 2.3, -0.15);
      puff.scale.setScalar(0.4 + k * 1.8);
    }
  });
  table(shop, paint, -1.5, 2.25, teal);
  table(shop, paint, 1.5, 2.25, mustard);
  cats.cat(shop, [-1.5, 0.79, 2.25], 0xf0a04a, { turn: 0.6 });
  cats.cat(shop, [-1.45, 3.05, 0.5], 0x4b4458, { turn: 2.5 });
  for (const x of [-1.15, 1.15]) {
    craft.kit.add(
      "wood",
      bevelBox(1.05, 0.14, 0.2, 0.03),
      shop,
      [x, 0.58, 1.3],
      {
        colour: wood.color,
      },
    );
    for (let i = 0; i < 5; i++)
      place(
        new SphereGeometry(0.09, 7, 5),
        i % 2 ? coral : teal,
        shop,
        x - 0.4 + i * 0.2,
        0.71,
        1.3,
        false,
      );
  }
  villager(b, shop, [1.5, 0.3, 2.95], 0x7bc8e0, 0xc66a3d, Math.PI, true);
  villager(b, shop, [0, 0.02, 1.32], 0xfff5e6, 0x2f2a3a);
  crate(craft, shop, { x: 3.05, z: -0.95, yaw: 0.2 });
  crate(craft, shop, { x: 3.03, z: -0.93, yaw: -0.25, y: 0.5 }, 0.36);
  barrel(craft, shop, { x: 3.1, z: -0.3 });
  barrel(craft, shop, { x: 2.75, z: 1.25 }, 0.17, 0.46);
  barrel(craft, shop, { x: -2.95, z: -1.05 }, 0.18, 0.46);
  crate(craft, shop, { x: -3.2, z: -0.5, yaw: -0.4 }, 0.42);
  ropeCoil(craft, shop, { x: -2.6, z: 1.45 });
  lanternPost(craft, shop, { x: -3.05, z: 1.6 }, 2.2);
  signpost(craft, shop, { x: 2.65, z: -1.6, yaw: -0.3 }, [
    0xe9c08a,
    coral.color,
  ]);
  return createCafeSign(shop, paint);
}

function recordShop(b: Builders) {
  const { paint, cats, records } = b;
  const { teal, ink, white, warmGlow, coral, mustard, plum, darkWood } =
    paint.colours;
  const shop = anchor(b.world, b.claims, AREA.village - 0.33, 8.25, 2.8);
  const { craft } = b;
  craft.kit.add("plaster", soft(3.1, 2.2, 2.3), shop, [0, 1.1, 0], {
    colour: teal.color,
  });
  craft.kit.add("plaster", soft(3.45, 0.28, 2.65, 0.1), shop, [0, 2.34, 0], {
    colour: ink.color,
  });
  stonePlinth(craft, shop, 3.1, 2.3, [0.7, 1.5]);
  timberFrame(craft, shop, 3.1, 2.3, 2.2, 0x6b4a6a);
  records.record(shop, 1.08, [-0.3, 2.53, 0]);
  limb(shop, [1.25, 2.72, -0.8], [0.35, 2.68, 0.15], 0.04, white);
  place(
    new CylinderGeometry(0.14, 0.14, 0.34, 10),
    white,
    shop,
    1.25,
    2.6,
    -0.8,
  );
  place(
    new BoxGeometry(2.2, 0.95, 0.05),
    warmGlow,
    shop,
    -0.25,
    1.28,
    1.17,
    false,
  );
  windowFrame(
    craft,
    shop,
    { x: -0.25, y: 1.28, z: 1.15, width: 2.2, height: 0.95 },
    0xfff5e6,
    { bars: false },
  );
  wallLantern(craft, shop, 1.1, 1.62, 1.15);
  [coral, mustard, plum, white].forEach((sleeve, i) => {
    place(
      new BoxGeometry(0.44, 0.44, 0.03),
      sleeve,
      shop,
      -0.98 + i * 0.5,
      1.28,
      1.21,
      false,
    );
  });
  plankDoor(
    craft,
    shop,
    { x: 1.1, z: 1.15, width: 0.62, height: 1.3 },
    darkWood.color,
    0x6b4a6a,
  );
  place(new BoxGeometry(0.9, 1.5, 0.8), ink, shop, -2.05, 0.75, 0.6);
  for (const y of [0.42, 1.08]) {
    place(
      new CylinderGeometry(0.28, 0.28, 0.05, 16).rotateX(Math.PI / 2),
      mustard,
      shop,
      -2.05,
      y,
      1.02,
      false,
    );
  }
  cats.cat(shop, [-2.05, 1.5, 0.6], 0xfff6ec, { turn: 0.2, sitting: true });
  records.record(shop, 0.42, [1.95, 0.08, 1.15]);
}

function bookshop(b: Builders) {
  const { paint, cats } = b;
  const {
    plum,
    mustard,
    warmGlow,
    coral,
    teal,
    cream,
    white,
    wood,
    darkWood,
    ink,
  } = paint.colours;
  const books = anchor(b.world, b.claims, AREA.village + 0.34, 8.25, 2.6);
  const { craft } = b;
  craft.kit.add("plaster", soft(2.2, 3.1, 2.1), books, [0, 1.55, 0], {
    colour: plum.color,
  });
  stonePlinth(craft, books, 2.2, 2.1);
  timberFrame(craft, books, 2.2, 2.1, 3.1, 0x7a5236);
  shingleRoof(craft, books, {
    width: 2.75,
    depth: 2.65,
    base: 3.2,
    colour: mustard.color,
  });
  stoneChimney(craft, books, -0.6, 3.3, -0.55, 4.75);
  for (const y of [1.05, 2.3]) {
    place(new BoxGeometry(1.4, 0.72, 0.05), warmGlow, books, 0, y, 1.07, false);
    windowFrame(
      craft,
      books,
      { x: 0, y, z: 1.05, width: 1.4, height: 0.72 },
      0xfff0d8,
    );
  }
  [coral, teal, cream, mustard, white, coral, teal].forEach((cover, i) => {
    place(
      new BoxGeometry(1.15 - i * 0.05, 0.22, 0.82),
      cover,
      books,
      1.85,
      0.11 + i * 0.22,
      0.45,
    ).rotation.y = i * 0.22;
  });
  cats.cat(books, [1.85, 1.55, 0.45], 0x8f8499, { turn: -0.5 });
  place(new BoxGeometry(1.3, 0.12, 0.5), wood, books, -1.85, 0.48, 0.8);
  for (const side of [-1, 1])
    place(
      new BoxGeometry(0.1, 0.48, 0.45),
      darkWood,
      books,
      -1.85 + side * 0.55,
      0.24,
      0.8,
    );
  limb(books, [-2.75, 0, 0.8], [-2.75, 1.7, 0.8], 0.04, ink);
  place(new ConeGeometry(0.3, 0.32, 10), mustard, books, -2.75, 1.8, 0.8);
  place(
    new SphereGeometry(0.1, 8, 6),
    warmGlow,
    books,
    -2.75,
    1.65,
    0.8,
    false,
  );
  place(new BoxGeometry(0.34, 0.06, 0.26), coral, books, -1.7, 0.57, 0.8);
  villager(b, books, [-1.85, 0.5, 0.85], 0xeec36a, 0x4a3430, 0, true);

  const machine = anchor(b.world, b.claims, AREA.village + 0.42, 14.3, 1.1);
  place(soft(0.95, 1.8, 0.7), paint.toon(0xe64f6a), machine, 0, 0.9, 0);
  place(
    new BoxGeometry(0.72, 0.85, 0.04),
    paint.colours.cyanGlow,
    machine,
    0,
    1.18,
    0.36,
    false,
  );
  cats.cat(machine, [0.95, 0, 0.3], 0xf0a04a, { turn: -0.5, sitting: true });
}

function meadowCorner(b: Builders) {
  const { paint, cats, records } = b;
  const { wood, teal, white, coral, darkWood, ink, cream, warmGlow, plum } =
    paint.colours;
  const hammock = anchor(b.world, b.claims, AREA.meadow, 14.2, 3);
  for (const side of [-1, 1]) {
    limb(hammock, [side * 2.1, 0, 0], [side * 2.1, 1.8, 0], 0.09, wood);
    place(
      lump(new IcosahedronGeometry(0.72, 4), 0.09, 4.4, false),
      paint.toon(0xf4a4b8),
      hammock,
      side * 2.1,
      2.1,
      0,
    );
  }
  const sag: Point[] = [
    [-2.1, 1.45, 0],
    [-1.2, 0.86, 0],
    [0, 0.66, 0],
    [1.2, 0.86, 0],
    [2.1, 1.45, 0],
  ];
  sag.slice(1).forEach((to, i) => {
    const from = sag[i];
    if (from) limb(hammock, from, to, 0.2, teal);
  });
  cats.cat(hammock, [0, 0.82, 0], 0xf6d7b0, { turn: 1.57 });
  villager(b, hammock, [2.9, 0.02, 1.0], 0x9d8ae0, 0xf0d39c, -0.9, true);

  const picnic = anchor(b.world, b.claims, AREA.meadow + 0.42, 14.5, 1.8);
  for (let i = -2; i <= 2; i++) {
    for (let j = -2; j <= 2; j++) {
      place(
        new BoxGeometry(0.5, 0.03, 0.5),
        (i + j) % 2 ? white : coral,
        picnic,
        i * 0.5,
        0.16,
        j * 0.5,
        false,
      );
    }
  }
  place(new BoxGeometry(0.72, 0.42, 0.5), wood, picnic, 0.4, 0.38, 0.2);
  limb(picnic, [0.04, 0.58, 0.2], [0.76, 0.58, 0.2], 0.03, darkWood);
  cats.cat(picnic, [-0.5, 0.18, -0.3], 0x4b4458, { turn: 1, sitting: true });

  const nook = anchor(b.world, b.claims, AREA.meadow - 0.2, 8, 2);
  place(new BoxGeometry(1.2, 0.5, 1), coral, nook, 0, 0.3, 0);
  place(new BoxGeometry(1.2, 1, 0.28), coral, nook, 0, 0.8, -0.42);
  for (const side of [-1, 1])
    place(
      new BoxGeometry(0.22, 0.72, 1),
      paint.toon(0xc9523f),
      nook,
      side * 0.65,
      0.5,
      0,
    );
  limb(nook, [1.2, 0, -0.4], [1.2, 1.9, -0.4], 0.035, ink);
  place(new ConeGeometry(0.34, 0.36, 10), cream, nook, 1.2, 2, -0.4);
  place(new SphereGeometry(0.1, 8, 6), warmGlow, nook, 1.2, 1.85, -0.4, false);
  cats.cat(nook, [0, 0.56, 0], 0xfff6ec);
  place(
    new CylinderGeometry(0.5, 0.42, 0.14, 14),
    plum,
    nook,
    -1.35,
    0.08,
    0.2,
  );
  records.record(nook, 0.32, [-1.35, 0.19, 0.2]);

  const cassette = anchor(b.world, b.claims, AREA.meadow - 0.45, 14.6, 1.8);
  const tape = new Group();
  tape.position.y = 1.08;
  tape.rotation.x = -0.32;
  cassette.add(tape);
  place(soft(2.5, 1.55, 0.3, 0.1), ink, tape);
  place(new BoxGeometry(2.05, 0.46, 0.03), cream, tape, 0, 0.42, 0.16, false);
  place(
    new BoxGeometry(1.45, 0.42, 0.03),
    paint.toon(0x5a4a70),
    tape,
    0,
    -0.18,
    0.16,
    false,
  );
  for (const side of [-1, 1]) {
    const holder = new Group();
    holder.position.set(side * 0.56, -0.18, 0.2);
    holder.rotation.x = Math.PI / 2;
    tape.add(holder);
    records.record(holder, 0.25);
  }
}

function headphoneArch(b: Builders) {
  const { ink, coral } = b.paint.colours;
  const arch = anchor(b.world, b.claims, Math.PI, roadRadius(Math.PI), 2.2);
  place(
    new TorusGeometry(1.95, 0.17, 10, 36, Math.PI).rotateY(Math.PI / 2),
    ink,
    arch,
    0,
    2.5,
    0,
  );
  for (const side of [-1, 1]) {
    place(
      new CylinderGeometry(0.62, 0.62, 0.42, 18),
      coral,
      arch,
      0,
      2.5,
      side * 1.95,
    ).rotation.x = Math.PI / 2;
    place(new BoxGeometry(0.16, 2.5, 0.16), ink, arch, 0, 1.2, side * 1.95);
  }
}

function forestCamp(b: Builders) {
  const { paint, cats } = b;
  const { mustard, warmGlow, fire, darkWood, wood } = paint.colours;
  const camp = anchor(b.world, b.claims, AREA.forest + 0.2, 14.6, 2.8);
  place(
    new ConeGeometry(1.4, 1.55, 4).rotateY(Math.PI / 4),
    mustard,
    camp,
    -0.9,
    0.78,
    -0.2,
  );
  place(
    new BoxGeometry(0.44, 0.9, 0.03),
    warmGlow,
    camp,
    -0.9,
    0.46,
    0.8,
    false,
  );
  place(new ConeGeometry(0.42, 0.72, 6), fire, camp, 1, 0.42, 0.7, false);
  for (const turn of [0.4, 1.5, 2.6]) {
    place(
      new CylinderGeometry(0.07, 0.07, 1, 6).rotateZ(Math.PI / 2),
      darkWood,
      camp,
      1,
      0.12,
      0.7,
    ).rotation.y = turn;
  }
  const ember = new PointLight(0xff9a50, 12, 7, 1.6);
  ember.position.set(1, 1, 0.7);
  camp.add(ember);
  b.steps.push((time) => {
    ember.intensity = 11 + Math.sin(time * 11) * 3 + Math.sin(time * 17) * 2;
  });
  cats.cat(camp, [1.85, 0, 0.3], 0x8f8499, { turn: -1.1, sitting: true });
  villager(b, camp, [0.35, 0.02, 1.35], 0xc66a8a, 0x6b4a32, 0.7, true);

  const cabin = anchor(b.world, b.claims, AREA.forest - 0.32, 8.4, 2.3);
  const { craft } = b;
  craft.kit.add("wood", soft(2.3, 1.5, 1.9), cabin, [0, 0.75, 0], {
    colour: 0x4a3328,
  });
  const pane = { x: -0.55, y: 0.85, z: 0.95, width: 0.62, height: 0.55 };
  const door = { x: 0.55, y: 0.52, z: 0.95, width: 0.58, height: 1.05 };
  plankWalls(craft, cabin, 2.3, 1.9, 1.5, wood.color, [pane, door]);
  timberFrame(craft, cabin, 2.3, 1.9, 1.5, 0x6b4a36);
  shingleRoof(craft, cabin, {
    width: 2.85,
    depth: 2.45,
    base: 1.6,
    colour: 0x3c6f5e,
  });
  place(
    new BoxGeometry(0.62, 0.55, 0.04),
    warmGlow,
    cabin,
    -0.55,
    0.85,
    0.97,
    false,
  );
  windowFrame(craft, cabin, pane, 0x7a5236);
  plankDoor(craft, cabin, door, darkWood.color, 0x6b4a36);
  stoneChimney(craft, cabin, -0.8, 1.2, -0.75, 2.95);
  wallLantern(craft, cabin, 1.05, 1.15, 0.95);
  signpost(craft, cabin, { x: 1.7, z: 1.9, yaw: 0.4 }, [0xe9c08a, 0x3c6f5e]);
  barrel(craft, cabin, { x: -1.55, z: 0.55 }, 0.17, 0.44);
}

function highland(b: Builders) {
  const { paint, cats } = b;
  const { white, coral, teal, ink, cream } = paint.colours;
  const observatory = anchor(b.world, b.claims, AREA.highland, 14.5, 3);
  place(
    new CylinderGeometry(1.65, 1.85, 1.9, 18),
    white,
    observatory,
    0,
    0.95,
    0,
  );
  place(
    new BoxGeometry(0.72, 1.3, 0.05),
    coral,
    observatory,
    0,
    0.65,
    1.78,
    false,
  );
  stoneRing(b.craft, observatory, 1.85, 26);
  const dome = new Group();
  dome.position.y = 1.9;
  observatory.add(dome);
  domeRibs(dome, paint.surface("plaster", cream.color.getHex()));
  place(new SphereGeometry(1.7, 20, 10, 0, TAU, 0, Math.PI / 2), teal, dome);
  place(
    new BoxGeometry(0.5, 1.3, 0.2),
    ink,
    dome,
    0,
    1.0,
    1.4,
    false,
  ).rotation.x = 0.7;
  limb(dome, [0, 0.5, 0.3], [0, 2.25, 2.2], 0.17, cream);
  cats.cat(observatory, [-2.1, 0, 1.4], 0xfff6ec, {
    turn: -0.3,
    sitting: true,
  });

  const windmill = anchor(b.world, b.claims, AREA.highland + 0.3, 8.1, 1.8);
  // A flat side faces out, so the door and window sit on a face rather than an edge.
  place(
    new CylinderGeometry(0.6, 1, 3.6, 8),
    cream,
    windmill,
    0,
    1.8,
    0,
  ).rotation.y = Math.PI / 8;
  stoneRing(b.craft, windmill, 0.98, 14);
  const face = new Group();
  face.position.z = Math.cos(Math.PI / 8) + 0.005;
  face.rotation.x = -Math.atan2(0.4 * Math.cos(Math.PI / 8), 3.6);
  windmill.add(face);
  plankDoor(
    b.craft,
    face,
    { x: 0, z: 0, width: 0.42, height: 0.85 },
    paint.colours.darkWood.color,
    0x8a5a3c,
  );
  place(
    new BoxGeometry(0.34, 0.42, 0.04),
    paint.colours.warmGlow,
    face,
    0,
    2.15,
    0,
    false,
  );
  windowFrame(
    b.craft,
    face,
    { x: 0, y: 2.15, z: 0, width: 0.34, height: 0.42 },
    0x8a5a3c,
  );
  coneRoof(b.craft, windmill, {
    radius: 0.88,
    height: 1.05,
    base: 3.6,
    colour: coral.color,
  });
  const sails = windmillSails(paint, [white.color, teal.color]);
  sails.position.set(0, 3.3, 0.78);
  windmill.add(sails);

  const mast = anchor(b.world, b.claims, AREA.highland - 0.35, 8.2, 1.2);
  limb(mast, [-0.45, 0, 0], [0, 4.4, 0], 0.05, ink);
  limb(mast, [0.45, 0, 0], [0, 4.4, 0], 0.05, ink);
  for (const y of [1.2, 2.4, 3.4])
    place(new BoxGeometry(1 - y * 0.2, 0.05, 0.05), ink, mast, 0, y, 0, false);
  const beacon = place(
    new SphereGeometry(0.16, 10, 8),
    paint.lit(0xff5f70, 3),
    mast,
    0,
    4.5,
    0,
    false,
  );
  place(
    new SphereGeometry(0.75, 16, 8, 0, TAU, 0, Math.PI / 2).rotateX(-0.9),
    white,
    mast,
    0.1,
    3.1,
    0.2,
  );

  b.steps.push((time, delta) => {
    sails.rotation.z += 0.7 * delta;
    dome.rotation.y = Math.sin(time * 0.12) * 0.7;
    beacon.visible = Math.sin(time * 3) > -0.4;
  });
}

function lakeside(b: Builders) {
  const { paint, cats } = b;
  const { wood, darkWood, coral, cream, white, teal, mustard } = paint.colours;
  const dock = anchor(b.world, b.claims, AREA.lake, 12.9, 0.1);
  dock.position.y = WATER + 0.28;
  jetty(b.craft, dock, 8, wood.color, darkWood.color);
  ropeCoil(b.craft, dock, { x: -0.22, z: 0.45, y: 0.035 });
  barrel(b.craft, dock, { x: 0.24, z: 0.62, y: 0.035 }, 0.15, 0.4);
  crate(b.craft, dock, { x: 0.22, z: 0.25, y: 0.035, yaw: 0.4 }, 0.3);
  lanternPost(b.craft, dock, { x: 0.66, z: -0.18, y: -0.1, yaw: Math.PI }, 1.6);
  cats.cat(dock, [0.1, 0.04, 2.25], 0xf0a04a, { sitting: true, size: 1.2 });
  limb(dock, [0.2, 0.72, 2.5], [0.3, 1.45, 3.5], 0.018, darkWood);

  const boat = new Group();
  boat.position.set(LAKE.x + 0.9, WATER, LAKE.z - 1.5);
  boat.rotation.y = 0.7;
  b.world.add(boat);
  place(
    new SphereGeometry(0.6, 12, 8, 0, TAU, Math.PI / 2, Math.PI / 2).scale(
      0.7,
      0.5,
      1.5,
    ),
    coral,
    boat,
    0,
    0.26,
    0,
  );
  place(new BoxGeometry(0.72, 0.05, 0.2), cream, boat, 0, 0.26, 0);
  b.steps.push((time) => {
    boat.rotation.z = Math.sin(time * 1.1) * 0.05;
  });

  const easel = anchor(b.world, b.claims, AREA.lake + 0.42, 13.9, 1.4);
  limb(easel, [-0.4, 0, 0], [0, 1.5, -0.05], 0.03, wood);
  limb(easel, [0.4, 0, 0], [0, 1.5, -0.05], 0.03, wood);
  limb(easel, [0, 0, -0.5], [0, 1.5, -0.05], 0.03, wood);
  place(
    new BoxGeometry(0.95, 0.72, 0.05),
    white,
    easel,
    0,
    1.05,
    0.05,
  ).rotation.x = -0.12;
  [coral, teal, mustard].forEach((dab, i) => {
    place(
      new SphereGeometry(0.11, 8, 6).scale(1.5, 1, 0.2),
      dab,
      easel,
      -0.26 + i * 0.26,
      1.06 - i * 0.03,
      0.1,
      false,
    );
  });
  villager(b, easel, [0, 0.02, -0.95], 0x63d2bd, 0x5a3a2a);
}

function garden(b: Builders) {
  const { paint, cats, scatter, random } = b;
  const { white, teal, wood, cream, ink, mustard, coral, plum, cyanGlow } =
    paint.colours;
  const greenhouse = anchor(b.world, b.claims, AREA.garden, 14.5, 2.5);
  place(
    new CylinderGeometry(1.9, 1.9, 0.18, 20),
    white,
    greenhouse,
    0,
    0.09,
    0,
  );
  place(
    new SphereGeometry(1.85, 20, 12, 0, TAU, 0, Math.PI / 2),
    paint.toon(0xbdf5ea, { transparent: true, opacity: 0.45 }),
    greenhouse,
    0,
    0.18,
    0,
    false,
  );
  for (let i = 0; i < 3; i++) {
    place(
      new TorusGeometry(1.87, 0.03, 6, 34, Math.PI),
      white,
      greenhouse,
      0,
      0.18,
      0,
      false,
    ).rotation.y = (i / 3) * Math.PI;
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    place(
      new IcosahedronGeometry(0.42, 3),
      paint.toon(random.pick([0x62b56d, 0x7dd3bb, 0xf4a4b8])),
      greenhouse,
      Math.cos(a) * 0.95,
      0.56,
      Math.sin(a) * 0.95,
    );
  }
  for (let row = 0; row < 7; row++) {
    for (let i = 0; i < 12; i++) {
      for (const [inner, offset] of [
        [8.1, 0],
        [15.2, 0.42],
      ] as const) {
        const a = AREA.garden + (row - 3) * 0.075 + offset;
        const r = inner - 0.9 + i * 0.16;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        if (Math.hypot(x, z) > 16.2) continue;
        scatter.put(
          "bloom",
          [x, groundAt(x, z) + 0.13, z],
          [0.15, 0.13, 0.15],
          row % 2 ? 0xef8f5a : 0x7cc15f,
        );
      }
    }
  }

  const scarecrow = anchor(b.world, b.claims, AREA.garden - 0.38, 14.2, 1.1);
  limb(scarecrow, [0, 0, 0], [0, 1.6, 0], 0.07, wood);
  limb(scarecrow, [-0.75, 1.15, 0], [0.75, 1.15, 0], 0.05, wood);
  place(new BoxGeometry(0.72, 0.6, 0.56), cream, scarecrow, 0, 1.88, 0);
  place(
    new BoxGeometry(0.5, 0.4, 0.04),
    cyanGlow,
    scarecrow,
    -0.03,
    1.88,
    0.29,
    false,
  );
  limb(scarecrow, [-0.14, 2.18, 0], [-0.32, 2.62, 0], 0.016, ink);
  limb(scarecrow, [0.14, 2.18, 0], [0.32, 2.62, 0], 0.016, ink);
  cats.cat(scarecrow, [0.8, 0, 0.45], 0x4b4458, { turn: -0.8, sitting: true });

  const gardener = anchor(b.world, b.claims, AREA.garden + 0.2, 13.45, 0.8);
  villager(b, gardener, [0, 0.02, 0], 0xe7a14a, 0x7a4a2a, 2);
  place(
    new CylinderGeometry(0.15, 0.18, 0.28, 10),
    teal,
    gardener,
    0.5,
    0.15,
    0.3,
  );

  for (const y of [0.16, 0.48, 0.8]) {
    for (const [x, z] of [
      [0, 0],
      [1, 0.1],
      [0.45, -0.75],
    ] as const) {
      const hive = anchor(b.world, b.claims, AREA.garden - 0.1, 8.5, 0);
      hive.position.x += x * 0.9 - 1;
      hive.position.z += z * 0.9;
      place(
        new CylinderGeometry(0.3 - y * 0.07, 0.36 - y * 0.07, 0.3, 12),
        mustard,
        hive,
        0,
        y,
        0,
      );
    }
  }

  const laundry = anchor(b.world, b.claims, AREA.garden + 0.38, 8.5, 2);
  for (const side of [-1, 1])
    limb(laundry, [side * 1.6, 0, 0], [side * 1.6, 2, 0], 0.05, wood);
  limb(laundry, [-1.6, 1.92, 0], [1.6, 1.92, 0], 0.012, ink);
  [coral, white, teal, mustard, plum].forEach((cloth, i) => {
    const hanger = new Group();
    hanger.position.set(-1.2 + i * 0.6, 1.92, 0);
    laundry.add(hanger);
    place(
      new PlaneGeometry(0.46, 0.68),
      paint.toon(cloth.color, { side: DoubleSide }),
      hanger,
      0,
      -0.36,
      0,
    );
    b.steps.push((time) => {
      hanger.rotation.x = Math.sin(time * 1.8 + i * 0.9) * 0.22;
    });
  });
}

const greatTrunk: TrunkShape = {
  top: 0.62,
  bottom: 1.0,
  height: 4.1,
  flare: 0.85,
  roots: 5,
  // A root on each side of the door, none in front of it.
  rootTurn: Math.PI / 2 - Math.PI / 5,
};

function greatTree(b: Builders) {
  const { paint, cats, craft } = b;
  const { warmGlow, ink, wood } = paint.colours;
  const tree = new Group();
  tree.position.y = groundAt(0, 0) - 0.1;
  b.world.add(tree);
  b.claims.push([0, 0, 3]);
  const bark = paint.surface("bark", 0x8a5e47, { vertexColors: true });
  place(barkTrunk(greatTrunk, 30, 16), bark, tree);
  // The doorway leans with the trunk so it sits on the bark between two roots.
  const doorFoot = trunkRadius(greatTrunk, Math.PI / 2, 0.08);
  const doorHead = trunkRadius(greatTrunk, Math.PI / 2, 1.03);
  const doorway = new Group();
  doorway.position.set(0, 0.55, (doorFoot + doorHead) / 2 + 0.01);
  doorway.rotation.x = -Math.atan2(doorFoot - doorHead, 0.95);
  tree.add(doorway);
  place(new BoxGeometry(0.56, 0.95, 0.05), warmGlow, doorway, 0, 0, 0, false);
  windowFrame(
    craft,
    doorway,
    { x: 0, y: 0, z: 0, width: 0.56, height: 0.95 },
    0x6b4a36,
    { sill: false, bars: false },
  );
  const branches: Point[] = [
    [-2, 5.2, 0.8],
    [2.1, 5, -0.6],
    [0.3, 5.7, -1.8],
    [0.5, 5.3, 2],
  ];
  for (const tip of branches) limb(tree, [0, 3.5, 0], tip, 0.18, bark);
  const crowns = [
    [0, 6.5, 0, 2.6],
    [-2.4, 5.8, 0.9, 1.8],
    [2.5, 5.7, -0.7, 1.9],
    [0.3, 6, -2.4, 1.6],
    [0.6, 5.7, 2.5, 1.65],
    [-1.2, 7.6, -0.8, 1.3],
    [1.3, 7.6, 0.7, 1.25],
  ] as const;
  const clumps = craft.random;
  crowns.forEach(([x, y, z, s], i) => {
    const tone = vary(i % 3 ? 0xf4a4b8 : 0xffc58a, clumps, 0.06);
    place(
      leafPuff(s, 7),
      paint.surface("leaf", tone, { vertexColors: true }),
      tree,
      x,
      y,
      z,
    ).rotation.y = i;
    // Smaller clumps breaking up the silhouette, a shade off the crown they grow from.
    for (let k = 0; k < 5; k++) {
      const a = clumps.next() * TAU;
      const lift = 0.15 + clumps.next() * 0.75;
      const reach = s * 0.86;
      const size = s * (0.26 + clumps.next() * 0.14);
      b.scatter.put(
        "clump",
        [
          x + Math.cos(a) * reach * Math.sqrt(1 - lift * lift),
          tree.position.y + y + reach * lift,
          z + Math.sin(a) * reach * Math.sqrt(1 - lift * lift),
        ],
        [size, size * 0.9, size],
        vary(tone, clumps, 0.08),
        clumps.next() * TAU,
      );
    }
  });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    const x = Math.cos(a) * 3;
    const z = Math.sin(a) * 3;
    limb(tree, [x, 4.5, z], [x, 3.5, z], 0.012, ink);
    place(new SphereGeometry(0.17, 10, 8), warmGlow, tree, x, 3.42, z, false);
  }
  for (const side of [-1, 1])
    limb(
      tree,
      [side * 0.28 - 2, 4.9, 0.85],
      [side * 0.28 - 2, 2.2, 0.85],
      0.015,
      ink,
    );
  place(new BoxGeometry(0.72, 0.06, 0.28), wood, tree, -2, 2.2, 0.85);
  cats.cat(tree, [-2, 2.24, 0.85], 0xf6d7b0, { sitting: true, size: 1.05 });
}

function roadside(b: Builders) {
  const { scatter, random } = b;
  const paths = [
    [AREA.village, 13.05],
    [AREA.village - 0.33, 9.85],
    [AREA.village + 0.34, 9.85],
    [AREA.forest + 0.2, 13.05],
    [AREA.forest - 0.32, 9.8],
    [AREA.highland, 13.0],
    [AREA.meadow - 0.2, 9.3],
    [AREA.meadow, 13.05],
    [AREA.garden, 13.05],
  ] as const;
  for (const [area, r] of paths) {
    const centre = roadRadius(area);
    const steps = Math.max(3, Math.round(Math.abs(r - centre) / 0.42));
    for (let i = 1; i <= steps; i++) {
      const stone = centre + Math.sign(r - centre) * (1.1 + (i - 0.35) * 0.42);
      const x = Math.cos(area) * stone + (random.next() - 0.5) * 0.14;
      const z = Math.sin(area) * stone + (random.next() - 0.5) * 0.14;
      scatter.put(
        "disc",
        [x, groundAt(x, z) + 0.05, z],
        [0.19, 0.04, 0.19],
        0xe2cfb8,
      );
    }
  }
  for (let i = 0; i < 16; i++) {
    if (Math.abs(i - 7.5) < 1) continue;
    const a = AREA.village + (i - 7.5) * 0.08;
    const x = Math.cos(a) * (roadRadius(a) - 1.52);
    const z = Math.sin(a) * (roadRadius(a) - 1.52);
    const y = groundAt(x, z);
    scatter.put("disc", [x, y + 0.14, z], [0.16, 0.28, 0.16], 0xc76b4a);
    scatter.put(
      "puff",
      [x, y + 0.42, z],
      [0.22, 0.22, 0.22],
      random.pick([0x62b56d, 0xf4a4b8, 0xffc58a]),
      random.next() * TAU,
    );
  }
  for (let i = 0; i < 56; i++) {
    const k = i / 55;
    const a = AREA.village - 0.56 + k * 1.12;
    const sag = Math.sin(((k * 5) % 1) * Math.PI) * 0.42;
    scatter.put(
      "glow",
      [
        Math.cos(a) * (roadRadius(a) + 1.48),
        roadHeight(a) + 1.9 - sag,
        Math.sin(a) * (roadRadius(a) + 1.48),
      ],
      [0.075, 0.075, 0.075],
      0xffd27a,
    );
  }
  for (let i = 0; i < 12; i++) {
    const a = AREA.garden - 0.52 + i * 0.095;
    const x = Math.cos(a) * (roadRadius(a) + 1.6);
    const z = Math.sin(a) * (roadRadius(a) + 1.6);
    const y = groundAt(x, z);
    scatter.put("box", [x, y + 0.3, z], [0.08, 0.6, 0.08], 0x9a6a4a, -a);
    if (i < 11) {
      const m = a + 0.0475;
      scatter.put(
        "box",
        [
          Math.cos(m) * (roadRadius(m) + 1.6),
          y + 0.42,
          Math.sin(m) * (roadRadius(m) + 1.6),
        ],
        [0.05, 0.07, 1.14],
        0xc08c62,
        -m,
      );
    }
  }
}

function deliveryDrone(b: Builders) {
  const { mustard, cyanGlow, wood, ink } = b.paint.colours;
  const drone = new Group();
  b.world.add(drone);
  place(soft(0.72, 0.42, 0.56, 0.1), mustard, drone);
  place(new BoxGeometry(0.38, 0.2, 0.03), cyanGlow, drone, 0, 0, 0.29, false);
  place(new BoxGeometry(0.46, 0.42, 0.46), wood, drone, 0, -0.5, 0);
  const rotors: Mesh[] = [-1, 1].map((side) => {
    limb(drone, [side * 0.36, 0.14, 0], [side * 0.78, 0.26, 0], 0.03, ink);
    return place(
      new BoxGeometry(0.82, 0.02, 0.1),
      ink,
      drone,
      side * 0.78,
      0.3,
      0,
      false,
    );
  });
  b.steps.push((time, delta) => {
    const a = time * 0.2;
    drone.position.set(
      Math.cos(a) * 7.6,
      7.2 + Math.sin(time * 1.3) * 0.28,
      Math.sin(a) * 7.6,
    );
    drone.rotation.y = Math.PI / 2 - a + Math.PI;
    for (const rotor of rotors) rotor.rotation.y += 28 * delta;
  });
}

export interface Village {
  animate: Animation;
  setCafeSign(text: string | null): void;
}

/** Every building, prop and villager. Registers claims so ground cover keeps clear. */
export function buildVillage(
  world: Group,
  paint: Paint,
  random: Random,
  scatter: Scatter,
  kit: Kit,
  claims: Claim[],
  cats: Cats,
  records: Records,
): Village {
  const b: Builders = {
    world,
    paint,
    random,
    scatter,
    craft: { kit, random: createRandom(808) },
    claims,
    cats,
    records,
    steps: [],
  };
  const sign = cafe(b);
  recordShop(b);
  bookshop(b);
  meadowCorner(b);
  headphoneArch(b);
  forestCamp(b);
  highland(b);
  lakeside(b);
  garden(b);
  greatTree(b);
  roadside(b);
  deliveryDrone(b);
  return {
    animate(time, delta) {
      for (const step of b.steps) step(time, delta);
    },
    setCafeSign: sign.set,
  };
}
