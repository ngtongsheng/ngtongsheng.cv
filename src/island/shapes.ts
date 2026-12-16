import {
  BufferAttribute,
  type BufferGeometry,
  Color,
  type ColorRepresentation,
  CylinderGeometry,
  type Material,
  Mesh,
  type Object3D,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export const TAU = Math.PI * 2;
export type Point = readonly [number, number, number];

/** Called every frame with scaled time and frame delta, in seconds. */
export type Animation = (time: number, delta: number) => void;

export interface Random {
  next(): number;
  pick<T>(list: readonly T[]): T;
}

/** Seeded so the island lays out the same way on every visit. */
export function createRandom(seed: number): Random {
  let state = seed;
  const next = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  return {
    next,
    pick(list) {
      const item = list[Math.floor(next() * list.length)];
      if (item === undefined) throw new Error("Cannot pick from an empty list");
      return item;
    },
  };
}

export const soft = (
  width: number,
  height: number,
  depth: number,
  radius = 0.16,
) => new RoundedBoxGeometry(width, height, depth, 3, radius);

/** Pushes vertices along their direction from the origin for an organic, hand-shaped surface. */
export function lump<T extends BufferGeometry>(
  geometry: T,
  amount: number,
  frequency: number,
  recalculate = true,
): T {
  const position = geometry.getAttribute("position");
  const vertex = new Vector3();
  const direction = new Vector3();
  for (let i = 0; i < position.count; i++) {
    vertex.fromBufferAttribute(position, i);
    const { x, y, z } = vertex;
    const bump =
      Math.sin(x * frequency + 1) *
        Math.sin(y * frequency * 1.3 + 2) *
        Math.sin(z * frequency * 0.9) +
      0.45 *
        Math.sin(x * frequency * 2.3 + z * frequency * 1.7 + y * frequency);
    vertex.addScaledVector(direction.copy(vertex).normalize(), bump * amount);
    position.setXYZ(i, vertex.x, vertex.y, vertex.z);
  }
  if (recalculate) geometry.computeVertexNormals();
  return geometry;
}

export function heightTint<T extends BufferGeometry>(
  geometry: T,
  topColour: ColorRepresentation,
  bottomColour: ColorRepresentation,
): T {
  const position = geometry.getAttribute("position");
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (!box) return geometry;
  const top = new Color(topColour);
  const bottom = new Color(bottomColour);
  const tint = new Color();
  const colours = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    tint.lerpColors(
      bottom,
      top,
      (position.getY(i) - box.min.y) / (box.max.y - box.min.y),
    );
    colours.set([tint.r, tint.g, tint.b], i * 3);
  }
  geometry.setAttribute("color", new BufferAttribute(colours, 3));
  return geometry;
}

export function place(
  geometry: BufferGeometry,
  material: Material,
  parent: Object3D,
  x = 0,
  y = 0,
  z = 0,
  shadow = true,
): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

const UP = new Vector3(0, 1, 0);

/** A cylinder from point a to point b: arms, legs, posts, ropes. */
export function limb(
  parent: Object3D,
  a: Point,
  b: Point,
  radius: number,
  material: Material,
): Mesh {
  const from = new Vector3(...a);
  const span = new Vector3(...b).sub(from);
  const mesh = place(
    new CylinderGeometry(radius, radius, span.length(), 8),
    material,
    parent,
  );
  mesh.position.copy(from).addScaledVector(span, 0.5);
  mesh.quaternion.setFromUnitVectors(UP, span.normalize());
  return mesh;
}
