import {
  Color,
  type ColorRepresentation,
  ConeGeometry,
  CylinderGeometry,
  type Object3D,
  SphereGeometry,
  Vector3,
} from "three";
import { bevelBox } from "./bevel-box";
import { type Crafting, jitter, vary } from "./building-details";
import { convexSolid } from "./convex-solid";
import type { Point } from "./shapes";
import { layCourses, shingle } from "./shingles";

export interface RoofShape {
  width: number;
  depth: number;
  /** Height of the eaves in the building's space. */
  base: number;
  colour: ColorRepresentation;
}

const EAVE = 0.08;
const RISE = 1.42;
const COURSING = { exposure: 0.2, width: 0.23, thickness: 0.045 };
/** The bare roof under the shingles: what lower tiers show, and the gaps between shingles. */
const UNDER = 0.74;

/** Overlapping capping tiles from `from` to `to`, each fatter at its lower end. */
function capRow(
  { kit, random }: Crafting,
  parent: Object3D,
  from: Vector3,
  to: Vector3,
  colour: Color,
) {
  const span = new Vector3().subVectors(to, from);
  const tiles = Math.max(1, Math.round(span.length() / 0.17));
  const along = span.clone().normalize();
  // Lower end first, so each tile's fat end laps over the one below it.
  const upward = along.y >= 0 ? along : along.clone().negate();
  const tilt = Math.atan2(Math.hypot(upward.x, upward.z), upward.y);
  const yaw = Math.atan2(upward.x, upward.z);
  for (let i = 0; i < tiles; i++) {
    const at = from.clone().addScaledVector(span, (i + 0.5) / tiles);
    kit.add(
      "wood",
      new CylinderGeometry(0.05, 0.075, (span.length() / tiles) * 1.1, 6),
      parent,
      [at.x, at.y + 0.03, at.z],
      {
        turn: [tilt, yaw, jitter(random, 0.06)],
        colour: vary(colour, random, 0.05),
      },
    );
  }
}

/**
 * A hipped roof of hand-laid shingles over a dark bare roof: courses offset by half a shingle,
 * each shingle a touch rotated and lifted, rows varying in tone, capping tiles along the ridge and
 * hips, and a dark soffit under the overhang.
 */
export function shingleRoof(
  craft: Crafting,
  parent: Object3D,
  { width, depth, base, colour }: RoofShape,
) {
  const { kit } = craft;
  const ex = width / 2 + EAVE;
  const ez = depth / 2 + EAVE;
  const run = Math.min(ex, ez);
  const slope = Math.hypot(run, RISE);
  const pitch = Math.atan2(RISE, run);
  const ridge = RISE + base;
  const rx = ex - run;
  const rz = ez - run;
  const shade = new Color(colour);

  kit.add(
    "plaster",
    bevelBox(ex * 2 - 0.06, 0.17, ez * 2 - 0.06, 0.04),
    parent,
    [0, base - 0.1, 0],
    { colour: shade.clone().multiplyScalar(0.42) },
  );
  const corners = [
    [-ex, -ez],
    [ex, -ez],
    [ex, ez],
    [-ex, ez],
  ].map(([x = 0, z = 0]) => new Vector3(x, base, z));
  const low = corners.map((c) => c.clone().setY(base - 0.03));
  const top = [new Vector3(-rx, ridge, -rz), new Vector3(rx, ridge, rz)];
  const [a, b, c, d] = corners;
  const [p, q] = top;
  if (!a || !b || !c || !d || !p || !q) return;
  // Hip faces meet the ridge at p (the -x or -z end) and q.
  const hips =
    rx >= rz
      ? [
          [a, b, q, p],
          [b, c, q],
          [c, d, p, q],
          [d, a, p],
        ]
      : [
          [a, b, p],
          [b, c, q, p],
          [c, d, q],
          [d, a, p, q],
        ];
  kit.add(
    "plaster",
    convexSolid([
      ...hips,
      low,
      ...corners.map((corner, i) => {
        const next = (i + 1) % 4;
        return [corner, corners[next], low[next], low[i]].filter(
          (v): v is Vector3 => v !== undefined,
        );
      }),
    ]),
    parent,
    [0, 0, 0],
    { colour: shade.clone().multiplyScalar(UNDER) },
  );

  for (const [yaw, half, out] of [
    [0, ex, ez],
    [Math.PI / 2, ez, ex],
    [Math.PI, ex, ez],
    [-Math.PI / 2, ez, ex],
  ] as const) {
    const across = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const up = new Vector3(
      -Math.sin(yaw) * run,
      RISE,
      -Math.cos(yaw) * run,
    ).divideScalar(slope);
    const outward = new Vector3(
      Math.sin(yaw) * RISE,
      run,
      Math.cos(yaw) * RISE,
    ).divideScalar(slope);
    const eave = new Vector3(Math.sin(yaw) * out, base, Math.cos(yaw) * out);
    lay(craft, parent, {
      face: { half, slope, closing: run / slope },
      origin: eave,
      across,
      up,
      outward,
      yaw,
      pitch,
      colour,
    });
  }

  const cap = shade.clone().multiplyScalar(0.66);
  if (p.distanceTo(q) > 0.05) capRow(craft, parent, p, q, cap);
  for (const [corner, end] of [
    [a, p],
    [b, rx >= rz ? q : p],
    [c, q],
    [d, rx >= rz ? p : q],
  ] as const)
    capRow(craft, parent, corner, end, cap);
}

interface Laying {
  face: Parameters<typeof layCourses>[0];
  origin: Vector3;
  across: Vector3;
  up: Vector3;
  outward: Vector3;
  yaw: number;
  pitch: number;
  colour: ColorRepresentation;
  coursing?: typeof COURSING;
}

/** Shingles over one face, placed through the face's own axes. */
function lay(
  { kit, random }: Crafting,
  parent: Object3D,
  {
    face,
    origin,
    across,
    up,
    outward,
    yaw,
    pitch,
    colour,
    coursing = COURSING,
  }: Laying,
) {
  const tones: Color[] = [];
  const at = new Vector3();
  for (const laid of layCourses(face, random, coursing)) {
    tones[laid.course] ??= vary(colour, random, 0.08);
    const row = tones[laid.course] ?? new Color(colour);
    // Each shingle rests on the course below, so its butt lifts and it lies a little flatter.
    const lift = laid.course === 0 ? 0.012 : coursing.thickness * 0.7;
    at.copy(origin)
      .addScaledVector(across, laid.across)
      .addScaledVector(up, laid.up)
      .addScaledVector(outward, lift + jitter(random, 0.006));
    const point: Point = [at.x, at.y, at.z];
    kit.add("fine", shingle(laid.shape), parent, point, {
      turn: [
        pitch - Math.atan2(lift, laid.shape.length) + jitter(random, 0.03),
        yaw + jitter(random, 0.035),
        jitter(random, 0.03),
      ],
      colour: vary(row, random, 0.045),
    });
  }
}

export interface ConeRoofShape {
  radius: number;
  height: number;
  /** Height of the eaves in the parent's space. */
  base: number;
  colour: ColorRepresentation;
}

/** A conical roof of shingle courses that thin toward the tip, with a soffit ring and a finial. */
export function coneRoof(
  craft: Crafting,
  parent: Object3D,
  { radius, height, base, colour }: ConeRoofShape,
) {
  const { kit, random } = craft;
  const shade = new Color(colour);
  const slope = Math.hypot(radius, height);
  const pitch = Math.atan2(height, radius);
  kit.add(
    "plaster",
    new ConeGeometry(radius, height, 18),
    parent,
    [0, base + height / 2, 0],
    { colour: shade.clone().multiplyScalar(UNDER) },
  );
  kit.add(
    "plaster",
    new CylinderGeometry(radius - 0.02, radius - 0.12, 0.14, 18),
    parent,
    [0, base - 0.07, 0],
    { colour: shade.clone().multiplyScalar(0.42) },
  );
  const exposure = 0.15;
  const courses = Math.floor((slope - 0.25) / exposure);
  for (let course = 0; course < courses; course++) {
    const up = course === 0 ? -0.04 : course * exposure;
    const length = exposure * 1.8;
    const ring = radius * (1 - up / slope) + 0.02;
    const narrowing = Math.max(0.2, 1 - length / (slope - up));
    const count = Math.max(6, Math.round((Math.PI * 2 * ring) / 0.17));
    const step = (Math.PI * 2) / count;
    const tone = vary(colour, random, 0.08);
    const lift = course === 0 ? 0.012 : 0.03;
    for (let n = 0; n < count; n++) {
      const yaw = (n + (course % 2) / 2) * step + jitter(random, step * 0.06);
      const half = (ring * step) / 2 - 0.006;
      const reach = ring + Math.sin(pitch) * lift;
      kit.add(
        "fine",
        shingle({
          bottom: [-half, half],
          top: [-half * narrowing, half * narrowing],
          length,
          thickness: 0.04,
        }),
        parent,
        [
          Math.sin(yaw) * reach,
          base + (up * height) / slope + Math.cos(pitch) * lift,
          Math.cos(yaw) * reach,
        ],
        {
          turn: [
            pitch - Math.atan2(lift, length) + jitter(random, 0.03),
            yaw,
            jitter(random, 0.03),
          ],
          colour: vary(tone, random, 0.045),
        },
      );
    }
  }
  const tip = base + height;
  kit.add(
    "wood",
    new CylinderGeometry(0.03, 0.15, 0.3, 8),
    parent,
    [0, tip - 0.1, 0],
    { colour: shade.clone().multiplyScalar(0.8) },
  );
  kit.add("wood", new SphereGeometry(0.07, 8, 6), parent, [0, tip + 0.1, 0], {
    colour: 0xe8b04a,
  });
}
