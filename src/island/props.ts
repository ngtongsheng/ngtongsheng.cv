import {
  type ColorRepresentation,
  ConeGeometry,
  CylinderGeometry,
  Group,
  LatheGeometry,
  type Object3D,
  QuadraticBezierCurve3,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from "three";
import { bevelBox } from "./bevel-box";
import { type Crafting, jitter, vary } from "./building-details";
import { TAU } from "./shapes";
import { groundAt } from "./terrain";

const ROPE = 0xc9a46a;
const IRON = 0x3b3150;

/** A spot in `parent`'s space where a prop stands: on the ground, turned by `yaw`. */
export interface Spot {
  x: number;
  z: number;
  yaw?: number;
  /** Height in the parent's space; the ground under the spot when left out. */
  y?: number;
}

/** A group for one prop, standing on the ground (or at `y`) in the parent's space. */
function stand(parent: Object3D, { x, z, yaw = 0, y }: Spot): Group {
  const group = new Group();
  parent.add(group);
  group.position.set(x, 0, z);
  group.rotation.y = yaw;
  if (y === undefined) {
    parent.updateWorldMatrix(true, false);
    const foot = parent.localToWorld(new Vector3(x, 0, z));
    group.position.y = groundAt(foot.x, foot.z) - foot.y;
  } else group.position.y = y;
  return group;
}

/** A plank crate: corner posts, rim boards and a diagonal brace on each side. */
export function crate(
  craft: Crafting,
  parent: Object3D,
  spot: Spot,
  size = 0.5,
) {
  const { kit, random } = craft;
  const box = stand(parent, spot);
  const tone = vary(0xb07a4c, random, 0.08);
  kit.add(
    "wood",
    bevelBox(size * 0.94, size * 0.94, size * 0.94, 0.02),
    box,
    [0, size / 2, 0],
    {
      colour: tone.clone().multiplyScalar(0.78),
    },
  );
  const post = size * 0.13;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      kit.add(
        "wood",
        bevelBox(post, size, post, 0.015),
        box,
        [(sx * (size - post)) / 2, size / 2, (sz * (size - post)) / 2],
        {
          colour: vary(tone, random, 0.05),
        },
      );
  for (let side = 0; side < 4; side++) {
    const yaw = (side / 4) * TAU;
    const out = size / 2 - 0.005;
    const at = (y: number): [number, number, number] => [
      Math.sin(yaw) * out,
      y,
      Math.cos(yaw) * out,
    ];
    for (const y of [post / 2, size - post / 2])
      kit.add(
        "wood",
        bevelBox(size - post * 2, post * 0.9, 0.03, 0.01),
        box,
        at(y),
        {
          turn: [0, yaw, 0],
          colour: vary(tone, random, 0.06),
        },
      );
    kit.add(
      "wood",
      bevelBox(post * 0.8, size * 1.08, 0.025, 0.008),
      box,
      at(size / 2),
      {
        turn: [0, yaw, side % 2 ? Math.PI / 4 : -Math.PI / 4],
        colour: vary(tone, random, 0.06),
      },
    );
  }
}

/** A bellied barrel of faceted staves with two iron hoops. */
export function barrel(
  craft: Crafting,
  parent: Object3D,
  spot: Spot,
  radius = 0.2,
  height = 0.52,
) {
  const { kit, random } = craft;
  const keg = stand(parent, spot);
  const profile = [
    [0, 0],
    [0.84, 0],
    [0.93, 0.15],
    [1, 0.5],
    [0.93, 0.85],
    [0.84, 1],
    [0, 1],
  ].map(([r = 0, y = 0]) => new Vector2(r * radius, y * height));
  const staves = new LatheGeometry(profile, 12).toNonIndexed();
  staves.computeVertexNormals();
  kit.add("wood", staves, keg, [0, 0, 0], {
    turn: [0, random.next() * TAU, 0],
    colour: vary(0xa8703f, random, 0.08),
  });
  for (const y of [0.17, 0.83])
    kit.add(
      "plaster",
      new CylinderGeometry(radius * 0.96, radius * 0.96, 0.045, 12, 1, true),
      keg,
      [0, y * height, 0],
      {
        colour: IRON,
      },
    );
}

/** A coil of rope: three loops settling on each other. */
export function ropeCoil(craft: Crafting, parent: Object3D, spot: Spot) {
  const { kit, random } = craft;
  const coil = stand(parent, spot);
  for (let k = 0; k < 3; k++)
    kit.add(
      "fine",
      new TorusGeometry(0.15 - k * 0.025, 0.028, 5, 14).rotateX(Math.PI / 2),
      coil,
      [jitter(random, 0.015), 0.028 + k * 0.045, jitter(random, 0.015)],
      {
        turn: [jitter(random, 0.08), 0, jitter(random, 0.08)],
        colour: vary(ROPE, random, 0.06),
      },
    );
}

/** A post with a braced arm and a lantern hanging from it; the glass shares the lantern glow. */
export function lanternPost(
  craft: Crafting,
  parent: Object3D,
  spot: Spot,
  height = 2,
) {
  const { kit, random } = craft;
  const post = stand(parent, spot);
  const timber = vary(0x7a5236, random, 0.06);
  kit.add("stone", bevelBox(0.26, 0.12, 0.26, 0.03), post, [0, 0.05, 0], {
    colour: vary(0xcfc3cf, random, 0.08),
  });
  kit.add(
    "wood",
    bevelBox(0.13, height, 0.13, 0.025),
    post,
    [0, height / 2, 0],
    { colour: timber },
  );
  kit.add(
    "wood",
    bevelBox(0.66, 0.1, 0.1, 0.02),
    post,
    [0.28, height - 0.12, 0],
    { colour: timber },
  );
  kit.add(
    "wood",
    bevelBox(0.06, 0.4, 0.06, 0.012),
    post,
    [0.15, height - 0.3, 0],
    {
      turn: [0, 0, Math.PI / 4],
      colour: timber,
    },
  );
  const x = 0.5;
  const top = height - 0.42;
  kit.add(
    "plaster",
    new CylinderGeometry(0.006, 0.006, 0.2, 4),
    post,
    [x, height - 0.25, 0],
    { colour: IRON },
  );
  kit.add("plaster", new ConeGeometry(0.12, 0.1, 6), post, [x, top + 0.05, 0], {
    colour: IRON,
  });
  kit.add("glow", new CylinderGeometry(0.075, 0.065, 0.2, 6), post, [
    x,
    top - 0.1,
    0,
  ]);
  kit.add(
    "plaster",
    new CylinderGeometry(0.095, 0.08, 0.04, 6),
    post,
    [x, top - 0.22, 0],
    { colour: IRON },
  );
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU + 0.5;
    kit.add(
      "fine",
      bevelBox(0.016, 0.22, 0.016, 0.005),
      post,
      [x + Math.sin(a) * 0.085, top - 0.1, Math.cos(a) * 0.085],
      {
        colour: IRON,
      },
    );
  }
}

/** A post with two pointed boards, turned slightly differently, as if nailed up by hand. */
export function signpost(
  craft: Crafting,
  parent: Object3D,
  spot: Spot,
  boards: readonly ColorRepresentation[],
) {
  const { kit, random } = craft;
  const sign = stand(parent, spot);
  kit.add("wood", bevelBox(0.1, 1.35, 0.1, 0.02), sign, [0, 0.67, 0], {
    colour: vary(0x6b4a36, random),
  });
  kit.add("wood", bevelBox(0.15, 0.06, 0.15, 0.02), sign, [0, 1.37, 0], {
    colour: vary(0x5d4037, random),
  });
  boards.forEach((colour, i) => {
    const side = i % 2 ? -1 : 1;
    const yaw = jitter(random, 0.35);
    const y = 1.15 - i * 0.24;
    const board = new Group();
    board.position.set(0, y, 0);
    board.rotation.set(0, yaw, jitter(random, 0.05));
    sign.add(board);
    const tone = vary(colour, random, 0.05);
    kit.add(
      "wood",
      bevelBox(0.56, 0.15, 0.035, 0.012),
      board,
      [side * 0.26, 0, 0.065],
      { colour: tone },
    );
    kit.add(
      "wood",
      bevelBox(0.106, 0.106, 0.035, 0.012),
      board,
      [side * 0.54, 0, 0.065],
      {
        turn: [0, 0, Math.PI / 4],
        colour: tone,
      },
    );
  });
}

/**
 * A plank jetty: uneven planks with gaps on two stringers, posts that rise above the deck with
 * rope wrapped round their tops, and a sagging rope rail along each side. The deck top is y 0.035.
 */
export function jetty(
  craft: Crafting,
  parent: Object3D,
  planks: number,
  wood: ColorRepresentation,
  darkWood: ColorRepresentation,
) {
  const { kit, random } = craft;
  const length = planks * 0.32;
  for (let i = 0; i < planks; i++)
    kit.add(
      "wood",
      bevelBox(0.92 + jitter(random, 0.05), 0.065, 0.27, 0.015),
      parent,
      [jitter(random, 0.025), jitter(random, 0.006), 0.15 + i * 0.32],
      {
        turn: [
          jitter(random, 0.02),
          jitter(random, 0.035),
          jitter(random, 0.02),
        ],
        colour: vary(wood, random, 0.12),
      },
    );
  for (const side of [-1, 1])
    kit.add(
      "wood",
      bevelBox(0.08, 0.1, length, 0.02),
      parent,
      [side * 0.3, -0.08, length / 2],
      { colour: vary(darkWood, random) },
    );
  const ends = [0.06, length / 2, length - 0.02];
  for (const side of [-1, 1]) {
    const tops = ends.map((z) => {
      kit.add(
        "wood",
        new CylinderGeometry(0.068, 0.085, 0.98, 7),
        parent,
        [side * 0.5, -0.12, z],
        {
          turn: [
            jitter(random, 0.04),
            random.next() * TAU,
            jitter(random, 0.04),
          ],
          colour: vary(darkWood, random, 0.08),
        },
      );
      for (const y of [0.22, 0.27])
        kit.add(
          "fine",
          new TorusGeometry(0.085, 0.022, 5, 10).rotateX(Math.PI / 2),
          parent,
          [side * 0.5, y, z],
          {
            colour: vary(ROPE, random, 0.05),
          },
        );
      return new Vector3(side * 0.5, 0.25, z);
    });
    for (let k = 0; k < tops.length - 1; k++) {
      const a = tops[k];
      const b = tops[k + 1];
      if (!a || !b) continue;
      const middle = a
        .clone()
        .lerp(b, 0.5)
        .setY(a.y - 0.22);
      kit.add(
        "fine",
        new TubeGeometry(new QuadraticBezierCurve3(a, middle, b), 10, 0.016, 4),
        parent,
        [0, 0, 0],
        {
          colour: vary(ROPE, random, 0.05),
        },
      );
    }
  }
}
