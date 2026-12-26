/** Scenery that moves on its own: roof record, sails, dome, laundry, beacon. art/kit/turning.py marks it. */
import {
  type IUniform,
  Material,
  Mesh,
  type MeshBasicMaterial,
  type Object3D,
  Quaternion,
  type Texture,
  Vector3,
} from "three";
import { z } from "zod";
import { bakedMaterial } from "./baked-materials";
import type { Manifest } from "./load-scene";
import { glowMaterial } from "./static-parts";

const note = z.object({
  /** In the node's own frame. */
  axis: z.tuple([z.number(), z.number(), z.number()]),
  /** Radians per second. */
  speed: z.number(),
  /** How many times faster while an answer streams. */
  excited: z.number().positive(),
});
const motionSchema = z.discriminatedUnion("motion", [
  note.extend({ motion: z.literal("spin") }),
  /** `reach` is how far it goes to each side, in radians. */
  note.extend({ motion: z.literal("sway"), reach: z.number().positive() }),
  note.extend({ motion: z.literal("blink") }),
]);
type Motion = z.infer<typeof motionSchema>;

/** A lamp that blinks keeps this much of its light in between. */
const DIMMED = 0.12;

interface TurningPart {
  node: Object3D;
  motion: Motion;
  axis: Vector3;
  rest: Quaternion;
  phase: number;
  lamps: { material: MeshBasicMaterial; strength: number }[];
}

function dress(
  node: Object3D,
  solid: Material | null,
  glowOf: Manifest["glows"],
): TurningPart["lamps"] {
  const lamps: TurningPart["lamps"] = [];
  node.traverse((object) => {
    if (!(object instanceof Mesh && object.material instanceof Material))
      return;
    const old = object.material;
    if (object.geometry.hasAttribute("uv")) {
      if (!solid) throw new Error(`${node.name} has no baked picture`);
      object.material = solid;
    } else {
      const kind = z
        .enum(["glow-lamp", "glow-string", "glow-room", "glow-headlight"])
        .parse(old.name);
      const material = glowMaterial(glowOf[kind]);
      object.material = material;
      lamps.push({ material, strength: glowOf[kind] });
    }
    old.dispose();
  });
  return lamps;
}

export interface TurningParts {
  /** `energy` goes from 0 to 1 while an answer streams. */
  update(delta: number, energy: number): void;
}

export function createTurningParts(
  model: Object3D,
  picture: Texture | null,
  range: number,
  glowOf: Manifest["glows"],
  time: IUniform<number>,
): TurningParts {
  const nodes: Object3D[] = [];
  model.traverse((node) => {
    if ("motion" in node.userData) nodes.push(node);
  });
  const solid =
    picture && nodes.length > 0 ? bakedMaterial(picture, range, time) : null;
  const parts = nodes.map((node): TurningPart => {
    const motion = motionSchema.parse(node.userData);
    return {
      node,
      motion,
      axis: new Vector3(...motion.axis).normalize(),
      rest: node.quaternion.clone(),
      phase: 0,
      lamps: dress(node, solid, glowOf),
    };
  });
  const turn = new Quaternion();
  return {
    update(delta, energy) {
      for (const part of parts) {
        const { motion } = part;
        part.phase +=
          delta * motion.speed * (1 + energy * (motion.excited - 1));
        if (motion.motion === "blink") {
          const lit = 0.5 + 0.5 * Math.cos(part.phase);
          for (const { material, strength } of part.lamps)
            material.color.setScalar(
              strength * (DIMMED + (1 - DIMMED) * lit ** 3),
            );
          continue;
        }
        const angle =
          motion.motion === "sway"
            ? motion.reach * Math.sin(part.phase)
            : part.phase;
        part.node.quaternion
          .copy(part.rest)
          .multiply(turn.setFromAxisAngle(part.axis, angle));
      }
    },
  };
}
