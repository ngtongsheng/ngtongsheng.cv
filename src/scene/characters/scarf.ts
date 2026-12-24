/** The loose end of the rider's scarf: hangs when parked, streams back and flutters with speed. */
import { Float32BufferAttribute, Mesh, type Object3D, Vector3 } from "three";

/** In the scarf's own frame: only the end over the shoulder reaches further out than this (art/characters/rider.py). */
const LOOSE_FROM = 0.19;
/** Where that end leaves the shoulder. */
const SHOULDER = { y: -0.02, z: -0.2 };
const LENGTH = 0.42;
/** How far back it lifts, in radians, at a speed no wind bends further. */
const LIFTED = 1.05;

export interface Scarf {
  /** `wind` is the speed in m/s, `phase` moves the waves along. */
  stream(wind: number, phase: number): void;
}

export function createScarf(scarf: Object3D): Scarf {
  let found: Mesh | undefined;
  scarf.traverse((object) => {
    if (object instanceof Mesh) found = object;
  });
  if (!found) throw new Error("The scarf has no mesh");
  const mesh = found;
  // The file packs positions into 16 bits; bending needs them in metres.
  mesh.updateMatrix();
  const { geometry } = mesh;
  const packed = {
    position: geometry.getAttribute("position"),
    normal: geometry.getAttribute("normal"),
  };
  const places: number[] = [];
  const normals: number[] = [];
  const loose: { index: number; at: Vector3; normal: Vector3; drop: number }[] =
    [];
  for (let index = 0; index < packed.position.count; index++) {
    const at = new Vector3()
      .fromBufferAttribute(packed.position, index)
      .applyMatrix4(mesh.matrix);
    const normal = new Vector3().fromBufferAttribute(packed.normal, index);
    places.push(...at);
    normals.push(...normal);
    const drop = (SHOULDER.y - at.y) / LENGTH;
    if (at.x > LOOSE_FROM && drop > 0) loose.push({ index, at, normal, drop });
  }
  const position = new Float32BufferAttribute(places, 3);
  const normal = new Float32BufferAttribute(normals, 3);
  geometry.setAttribute("position", position);
  geometry.setAttribute("normal", normal);
  geometry.computeBoundingSphere();
  mesh.position.set(0, 0, 0);
  mesh.scale.setScalar(1);

  return {
    stream(wind, phase) {
      const strength = 1 - Math.exp(-wind / 1.8);
      for (const { index, at, normal: rest, drop } of loose) {
        const angle =
          strength *
          (LIFTED * Math.min(1, drop * 4) +
            0.3 * drop * Math.sin(phase - drop * 4.5));
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const y = at.y - SHOULDER.y;
        const z = at.z - SHOULDER.z;
        position.setXYZ(
          index,
          at.x + strength * 0.03 * drop * Math.sin(phase * 0.7 - drop * 3),
          SHOULDER.y + y * cos - z * sin,
          SHOULDER.z + y * sin + z * cos,
        );
        normal.setXYZ(
          index,
          rest.x,
          rest.y * cos - rest.z * sin,
          rest.y * sin + rest.z * cos,
        );
      }
      position.needsUpdate = true;
      normal.needsUpdate = true;
    },
  };
}
