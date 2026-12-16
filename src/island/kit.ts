import {
  BufferGeometry,
  Color,
  type ColorRepresentation,
  Euler,
  Float32BufferAttribute,
  type Group,
  type Material,
  Matrix3,
  Matrix4,
  Mesh,
  type Object3D,
  Quaternion,
  Vector3,
} from "three";
import type { Paint } from "./materials";
import type { Point } from "./shapes";
import { groundAt } from "./terrain";

/**
 * Each part becomes one merged mesh. "fine" is wood-textured small detail (shingles, ropes) that
 * lower tiers hide.
 */
export type KitPart = "wood" | "fine" | "plaster" | "stone" | "glow";

interface Piece {
  geometry: BufferGeometry;
  matrix: Matrix4;
  colour: Color;
}

export interface PieceOptions {
  /** Euler angles in YXZ order: yaw first, then tilt, then roll. */
  turn?: Point;
  scale?: Point;
  colour?: ColorRepresentation;
}

export interface Kit {
  /** Copies `geometry` into the part's merged mesh, placed in `parent`'s space. */
  add(
    part: KitPart,
    geometry: BufferGeometry,
    parent: Object3D,
    at: Point,
    options?: PieceOptions,
  ): void;
  /** Merges every part into one mesh each and adds them to the world. */
  build(paint: Paint): { setFineDetail(on: boolean): void };
}

const smooth = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** Baked occlusion: darker near the ground and on faces turned down, as under eaves and sills. */
export function occlusion(heightAboveGround: number, normalY: number): number {
  const ground = 0.6 + 0.4 * smooth(0, 0.8, heightAboveGround);
  const under = normalY < -0.4 ? 0.72 : 1;
  return ground * under;
}

function merge(pieces: Piece[], tinted: boolean) {
  let count = 0;
  for (const { geometry } of pieces)
    count += (geometry.index ?? geometry.getAttribute("position")).count;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const colours = new Float32Array(count * 3);
  const point = new Vector3();
  const direction = new Vector3();
  const turn = new Matrix3();
  let offset = 0;
  for (const { geometry, matrix, colour } of pieces) {
    const source = geometry.index ? geometry.toNonIndexed() : geometry;
    const position = source.getAttribute("position");
    const normal = source.getAttribute("normal");
    // A piece may carry its own grey shading, such as a shingle darkening under the next course.
    const tint = source.getAttribute("color");
    turn.getNormalMatrix(matrix);
    for (let i = 0; i < position.count; i++, offset++) {
      point.fromBufferAttribute(position, i).applyMatrix4(matrix);
      direction.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize();
      positions.set([point.x, point.y, point.z], offset * 3);
      normals.set([direction.x, direction.y, direction.z], offset * 3);
      const shade =
        occlusion(point.y - groundAt(point.x, point.z), direction.y) *
        (tint ? tint.getX(i) : 1);
      colours.set(
        [colour.r * shade, colour.g * shade, colour.b * shade],
        offset * 3,
      );
    }
    if (source !== geometry) source.dispose();
  }
  const merged = new BufferGeometry();
  merged.setAttribute("position", new Float32BufferAttribute(positions, 3));
  merged.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  if (tinted)
    merged.setAttribute("color", new Float32BufferAttribute(colours, 3));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Collects the small static pieces of buildings (planks, shingles, frames, stones) and merges them
 * per part, so hundreds of hand-placed pieces cost a handful of draw calls.
 */
export function createKit(world: Group): Kit {
  const parts = new Map<KitPart, Piece[]>();
  const toWorld = new Matrix4();
  const local = new Matrix4();
  const rotation = new Quaternion();
  const euler = new Euler(0, 0, 0, "YXZ");
  return {
    add(part, geometry, parent, at, { turn, scale, colour = 0xffffff } = {}) {
      parent.updateWorldMatrix(true, false);
      world.updateWorldMatrix(true, false);
      toWorld.copy(world.matrixWorld).invert().multiply(parent.matrixWorld);
      local.compose(
        new Vector3(...at),
        rotation.setFromEuler(euler.set(...(turn ?? [0, 0, 0]), "YXZ")),
        new Vector3(...(scale ?? [1, 1, 1])),
      );
      const pile = parts.get(part) ?? [];
      pile.push({
        geometry,
        matrix: toWorld.clone().multiply(local),
        colour: new Color(colour),
      });
      parts.set(part, pile);
    },

    build(paint) {
      const wood = paint.surface("wood", 0xffffff, { vertexColors: true });
      const materials: Record<KitPart, Material> = {
        wood,
        fine: wood,
        plaster: paint.surface("plaster", 0xffffff, { vertexColors: true }),
        stone: paint.surface("stone", 0xffffff, { vertexColors: true }),
        glow: paint.colours.warmGlow,
      };
      const fine: Mesh[] = [];
      for (const [part, pieces] of parts) {
        const glow = part === "glow";
        const mesh = new Mesh(merge(pieces, !glow), materials[part]);
        mesh.castShadow = !glow;
        mesh.receiveShadow = true;
        world.add(mesh);
        if (part === "fine") fine.push(mesh);
      }
      return {
        setFineDetail(on) {
          for (const mesh of fine) mesh.visible = on;
        },
      };
    },
  };
}
