import {
  Color,
  type ColorRepresentation,
  CylinderGeometry,
  type Object3D,
  SphereGeometry,
} from "three";
import { bevelBox } from "./bevel-box";
import type { Kit } from "./kit";
import type { Random } from "./shapes";

/** A colour nudged lighter or darker, so repeated pieces never look stamped. */
export function vary(
  colour: ColorRepresentation,
  random: Random,
  amount = 0.05,
): Color {
  return new Color(colour).offsetHSL(
    0,
    (random.next() - 0.5) * amount * 0.6,
    (random.next() - 0.5) * amount * 2,
  );
}

export const jitter = (random: Random, amount: number) =>
  (random.next() - 0.5) * 2 * amount;

export interface Crafting {
  kit: Kit;
  random: Random;
}

/** A low wall of bevelled stones around a building's foot, two staggered courses. */
export function stonePlinth(
  { kit, random }: Crafting,
  parent: Object3D,
  width: number,
  depth: number,
  doorway?: readonly [from: number, to: number],
) {
  const course = 0.14;
  for (let row = 0; row < 2; row++) {
    for (const [yaw, along, out] of [
      [0, width, depth],
      [Math.PI / 2, depth, width],
      [Math.PI, width, depth],
      [-Math.PI / 2, depth, width],
    ] as const) {
      const half = along / 2 + 0.06;
      let t = -half + (row ? 0.2 : 0);
      while (t < half) {
        const length = Math.min(0.32 + random.next() * 0.26, half - t);
        const middle = t + length / 2;
        t += length + 0.015;
        if (length < 0.08) continue;
        if (yaw === 0 && doorway && middle > doorway[0] && middle < doorway[1])
          continue;
        const reach = out / 2 + 0.035 + jitter(random, 0.012);
        kit.add(
          "stone",
          bevelBox(length, course * (0.9 + random.next() * 0.15), 0.14, 0.035),
          parent,
          [
            Math.cos(yaw) * middle + Math.sin(yaw) * reach,
            course * (row + 0.5) - 0.02,
            -Math.sin(yaw) * middle + Math.cos(yaw) * reach,
          ],
          {
            turn: [0, yaw + jitter(random, 0.03), jitter(random, 0.025)],
            colour: vary(0xcfc3cf, random, 0.09),
          },
        );
      }
    }
  }
}

/** Timber corner posts and an eaves beam, the frame of a cottage. */
export function timberFrame(
  { kit, random }: Crafting,
  parent: Object3D,
  width: number,
  depth: number,
  height: number,
  colour: ColorRepresentation,
) {
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      kit.add(
        "wood",
        bevelBox(0.17, height, 0.17, 0.03),
        parent,
        [sx * (width / 2 + 0.01), height / 2, sz * (depth / 2 + 0.01)],
        {
          colour: vary(colour, random),
        },
      );
  for (const [x, z, w, d] of [
    [0, depth / 2 + 0.03, width + 0.12, 0.12],
    [0, -depth / 2 - 0.03, width + 0.12, 0.12],
    [width / 2 + 0.03, 0, 0.12, depth + 0.12],
    [-width / 2 - 0.03, 0, 0.12, depth + 0.12],
  ] as const)
    kit.add("wood", bevelBox(w, 0.13, d, 0.03), parent, [x, height - 0.07, z], {
      colour: vary(colour, random),
    });
}

export interface Opening {
  x: number;
  y: number;
  /** The wall face the opening sits in. */
  z: number;
  width: number;
  height: number;
}

/** Frame, lintel, optional sill and glazing bars around a window pane. */
export function windowFrame(
  { kit, random }: Crafting,
  parent: Object3D,
  { x, y, z, width, height }: Opening,
  colour: ColorRepresentation,
  { sill = true, bars = true } = {},
) {
  const bar = 0.08;
  const face = z + 0.045;
  for (const side of [-1, 1])
    kit.add(
      "wood",
      bevelBox(bar, height + bar * 2, 0.07, 0.02),
      parent,
      [x + side * (width / 2 + bar / 2), y, face],
      {
        colour: vary(colour, random),
      },
    );
  kit.add(
    "wood",
    bevelBox(width + bar * 3, 0.1, 0.09, 0.025),
    parent,
    [x, y + height / 2 + 0.06, face + 0.01],
    {
      colour: vary(colour, random),
    },
  );
  kit.add(
    "wood",
    bevelBox(width, bar, 0.07, 0.02),
    parent,
    [x, y - height / 2 - bar / 2, face],
    {
      colour: vary(colour, random),
    },
  );
  if (sill)
    kit.add(
      "wood",
      bevelBox(width + 0.3, 0.07, 0.2, 0.025),
      parent,
      [x, y - height / 2 - bar - 0.02, z + 0.09],
      {
        colour: vary(colour, random),
      },
    );
  if (bars) {
    kit.add("wood", bevelBox(0.04, height, 0.04, 0.012), parent, [x, y, face], {
      colour,
    });
    kit.add("wood", bevelBox(width, 0.04, 0.04, 0.012), parent, [x, y, face], {
      colour,
    });
  }
}

/** A door of uneven vertical planks with a frame, a lintel and a round knob. */
export function plankDoor(
  { kit, random }: Crafting,
  parent: Object3D,
  { x, z, width, height }: Omit<Opening, "y">,
  colour: ColorRepresentation,
  frame: ColorRepresentation,
) {
  const planks = Math.max(3, Math.round(width / 0.17));
  const plank = width / planks;
  for (let i = 0; i < planks; i++)
    kit.add(
      "wood",
      bevelBox(plank - 0.015, height - random.next() * 0.03, 0.05, 0.015),
      parent,
      [x - width / 2 + plank * (i + 0.5), height / 2, z + 0.03],
      {
        colour: vary(colour, random, 0.08),
      },
    );
  for (const y of [0.3, height - 0.3])
    kit.add(
      "wood",
      bevelBox(width - 0.04, 0.09, 0.03, 0.012),
      parent,
      [x, y, z + 0.065],
      {
        colour: vary(colour, random, 0.04),
      },
    );
  for (const side of [-1, 1])
    kit.add(
      "wood",
      bevelBox(0.09, height + 0.06, 0.08, 0.02),
      parent,
      [x + side * (width / 2 + 0.045), (height + 0.06) / 2, z + 0.04],
      {
        colour: vary(frame, random),
      },
    );
  kit.add(
    "wood",
    bevelBox(width + 0.3, 0.11, 0.1, 0.025),
    parent,
    [x, height + 0.09, z + 0.05],
    {
      colour: vary(frame, random),
    },
  );
  kit.add(
    "plaster",
    new SphereGeometry(0.035, 8, 6),
    parent,
    [x + width * 0.32, height * 0.48, z + 0.09],
    {
      colour: 0xe8b04a,
    },
  );
}

/** A chimney of stacked stones with a capping slab, rising from `y` to `top`. */
export function stoneChimney(
  { kit, random }: Crafting,
  parent: Object3D,
  x: number,
  y: number,
  z: number,
  top: number,
) {
  const course = 0.16;
  const rows = Math.round((top - y) / course);
  for (let row = 0; row < rows; row++) {
    const cy = y + course * (row + 0.5);
    const across = row % 2 === 0;
    for (const side of [-1, 1]) {
      const length = 0.24 + random.next() * 0.04;
      kit.add(
        "stone",
        bevelBox(
          across ? 0.5 : length,
          course - 0.012,
          across ? length : 0.5,
          0.03,
        ),
        parent,
        [x + (across ? 0 : side * 0.12), cy, z + (across ? side * 0.12 : 0)],
        {
          colour: vary(0xd8c2b6, random, 0.1),
          turn: [0, jitter(random, 0.03), 0],
        },
      );
    }
  }
  kit.add(
    "stone",
    bevelBox(0.62, 0.08, 0.62, 0.025),
    parent,
    [x, top + 0.02, z],
    {
      colour: vary(0xb9a8b0, random),
    },
  );
}

/** A wall bracket with a small hanging lantern; its glass shares the lantern glow. */
export function wallLantern(
  { kit, random }: Crafting,
  parent: Object3D,
  x: number,
  y: number,
  z: number,
) {
  const iron = 0x3b3150;
  kit.add(
    "wood",
    bevelBox(0.07, 0.07, 0.36, 0.015),
    parent,
    [x, y + 0.32, z + 0.16],
    {
      colour: vary(0x6b4a36, random),
    },
  );
  kit.add(
    "wood",
    bevelBox(0.05, 0.22, 0.05, 0.012),
    parent,
    [x, y + 0.18, z + 0.03],
    {
      colour: vary(0x6b4a36, random),
    },
  );
  kit.add(
    "plaster",
    new CylinderGeometry(0.005, 0.005, 0.12, 4),
    parent,
    [x, y + 0.24, z + 0.3],
    {
      colour: iron,
    },
  );
  kit.add(
    "plaster",
    new CylinderGeometry(0.035, 0.12, 0.07, 6),
    parent,
    [x, y + 0.155, z + 0.3],
    {
      colour: iron,
    },
  );
  kit.add("glow", new CylinderGeometry(0.075, 0.065, 0.18, 6), parent, [
    x,
    y + 0.03,
    z + 0.3,
  ]);
  kit.add(
    "plaster",
    new CylinderGeometry(0.1, 0.08, 0.04, 6),
    parent,
    [x, y - 0.075, z + 0.3],
    {
      colour: iron,
    },
  );
}

/**
 * Horizontal clapboards with small gaps over a dark core wall, split around openings on the front.
 * Boards are a touch uneven in length, tilt and colour.
 */
export function plankWalls(
  { kit, random }: Crafting,
  parent: Object3D,
  width: number,
  depth: number,
  height: number,
  colour: ColorRepresentation,
  openings: readonly Opening[],
) {
  const board = 0.17;
  const rows = Math.floor(height / board);
  for (let row = 0; row < rows; row++) {
    const y = board * (row + 0.5);
    for (const [yaw, along, out] of [
      [0, width, depth],
      [Math.PI / 2, depth, width],
      [Math.PI, width, depth],
      [-Math.PI / 2, depth, width],
    ] as const) {
      const half = along / 2;
      const cuts: (readonly [number, number])[] = [];
      if (yaw === 0)
        for (const { x, y: oy, height: oh, width: ow } of openings)
          if (Math.abs(y - oy) < oh / 2 + board * 0.6)
            cuts.push([x - ow / 2 - 0.1, x + ow / 2 + 0.1]);
      const spans: [number, number][] = [[-half, half]];
      for (const [from, to] of cuts) {
        const next: [number, number][] = [];
        for (const [a, b] of spans) {
          if (to <= a || from >= b) next.push([a, b]);
          else {
            if (from > a) next.push([a, from]);
            if (to < b) next.push([to, b]);
          }
        }
        spans.splice(0, spans.length, ...next);
      }
      for (const [a, b] of spans) {
        if (b - a < 0.1) continue;
        // Long spans split into two boards at an uneven joint.
        const joint =
          b - a > 1.2 ? a + (b - a) * (0.35 + random.next() * 0.3) : b;
        for (const [from, to] of joint < b
          ? [
              [a, joint],
              [joint, b],
            ]
          : [[a, b]]) {
          if (from === undefined || to === undefined) continue;
          const middle = (from + to) / 2;
          const reach = out / 2 + 0.02;
          kit.add(
            "wood",
            bevelBox(to - from - 0.012, board - 0.018, 0.05, 0.018),
            parent,
            [
              Math.cos(yaw) * middle + Math.sin(yaw) * reach,
              y + jitter(random, 0.006),
              -Math.sin(yaw) * middle + Math.cos(yaw) * reach,
            ],
            {
              turn: [jitter(random, 0.03), yaw, jitter(random, 0.012)],
              colour: vary(colour, random, 0.09),
            },
          );
        }
      }
    }
  }
}

/** A ring of stones around the foot of a round tower. */
export function stoneRing(
  { kit, random }: Crafting,
  parent: Object3D,
  radius: number,
  stones: number,
) {
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < stones; i++) {
      const a = ((i + row * 0.5) / stones) * Math.PI * 2;
      const reach = radius + 0.05 - row * 0.03;
      kit.add(
        "stone",
        bevelBox(((Math.PI * 2 * reach) / stones) * 0.94, 0.14, 0.16, 0.035),
        parent,
        [Math.sin(a) * reach, 0.06 + row * 0.14, Math.cos(a) * reach],
        {
          turn: [0, a + jitter(random, 0.04), jitter(random, 0.03)],
          colour: vary(0xcfc3cf, random, 0.09),
        },
      );
    }
  }
}
