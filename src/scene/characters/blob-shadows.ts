/** One soft dark patch under everyone who casts no real shadow. */
import {
  InstancedBufferAttribute,
  InstancedMesh,
  type IUniform,
  Matrix4,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from "three";
import { multiplied } from "../baked-materials";
import type { Manifest } from "../load-scene";

/** Lifted this far, so the patch does not flicker against the floor. */
const LIFT = 0.012;

export interface Patch {
  /** On the floor, not on the seat. */
  at: Vector3;
  /** Half width and half depth in metres. */
  size: [number, number];
  turn: number;
  /** 1 is as dark as the shadow the look's main light throws. */
  strength: number;
}

const laid = new Matrix4();
const wide = new Vector3();

/** Puts patch `i` somewhere else; its strength stays as it was made. */
export function layPatch(
  mesh: InstancedMesh,
  i: number,
  { at, size, turn }: Omit<Patch, "strength">,
): void {
  laid
    .makeRotationY(turn)
    .scale(wide.set(size[0], 1, size[1]))
    .setPosition(at.x, at.y + LIFT, at.z);
  mesh.setMatrixAt(i, laid);
}

export function createBlobShadows(
  patches: Patch[],
  tint: Manifest["shadow"]["tint"],
  /** Scales the strength of all patches together. */
  fade: IUniform<number> = { value: 1 },
): InstancedMesh {
  const geometry = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  geometry.setAttribute(
    "strength",
    new InstancedBufferAttribute(
      Float32Array.from(patches, ({ strength }) => strength),
      1,
    ),
  );
  const material = new ShaderMaterial({
    ...multiplied,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
    uniforms: { tint: { value: new Vector3(...tint) }, fade },
    vertexShader: `
      uniform float fade;
      attribute float strength;
      varying float vStrength;
      varying vec2 vPlace;
      void main() {
        vStrength = strength * fade;
        vPlace = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 tint;
      varying float vStrength;
      varying vec2 vPlace;
      void main() {
        float dark = vStrength * (1.0 - smoothstep(0.3, 1.0, length(vPlace)));
        gl_FragColor = vec4(tint * dark, dark);
      }`,
  });
  const mesh = new InstancedMesh(geometry, material, patches.length);
  for (const [i, patch] of patches.entries()) layPatch(mesh, i, patch);
  mesh.name = "blob-shadows";
  mesh.renderOrder = 1;
  return mesh;
}
