/** Shared parts drawn as copies: every animal asks for its own copies and moves them each frame. */
import {
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
} from "three";
import { nodeNamed } from "../static-parts";
import { coated, isMarking } from "./coat";

/** One copy of one part. */
export interface Copy {
  /** Where the part's own frame is now. */
  put(frame: Matrix4): void;
  hide(): void;
}

export interface Flock {
  group: Group;
  /** `colour` is that of a "coat" or "wing" surface and the paint of a "cloth" one; the others keep their own. */
  copy(part: string, colour?: string): Copy;
  /** Makes the meshes, once every copy has been asked for. */
  build(): void;
  /** Sends the copies' places to the graphics card. */
  commit(): void;
}

const TINTED = new Set(["coat", "wing", "cloth"]);
const GONE = new Matrix4().makeScale(0, 0, 0);

export function createFlock(model: Object3D): Flock {
  const parts = new Map<
    string,
    { colours: (string | undefined)[]; meshes: InstancedMesh[] }
  >();
  const group = new Group();
  const matrix = new Matrix4();
  const coats = new Set<MeshStandardMaterial>();

  return {
    group,
    copy(part, colour) {
      const made = parts.get(part) ?? { colours: [], meshes: [] };
      parts.set(part, made);
      const index = made.colours.push(colour) - 1;
      const node = nodeNamed(model, part);
      node.updateMatrix();
      // Undoes the file's 16-bit positions.
      const unpack = node.matrix.clone();
      const set = (next: Matrix4) => {
        for (const mesh of made.meshes) mesh.setMatrixAt(index, next);
      };
      return {
        put: (frame) => set(matrix.multiplyMatrices(frame, unpack)),
        hide: () => set(GONE),
      };
    },
    build() {
      for (const [part, { colours, meshes }] of parts) {
        // A part with several surfaces arrives as a group of meshes.
        nodeNamed(model, part).traverse((object) => {
          if (!(object instanceof Mesh)) return;
          const { geometry, material } = object;
          if (!(material instanceof MeshStandardMaterial))
            throw new Error(`${part} has a material that takes no light`);
          if (isMarking(material.name) && !coats.has(material)) {
            coated(material, material.name);
            coats.add(material);
          }
          const mesh = new InstancedMesh(geometry, material, colours.length);
          mesh.name = part;
          mesh.receiveShadow = true;
          // The copies move, and the bounds three keeps for culling would not.
          mesh.frustumCulled = false;
          if (TINTED.has(material.name))
            for (const [i, colour] of colours.entries())
              mesh.setColorAt(i, new Color(colour ?? "#ffffff"));
          meshes.push(mesh);
          group.add(mesh);
        });
      }
    },
    commit() {
      for (const { meshes } of parts.values())
        for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
