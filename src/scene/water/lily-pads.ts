/** Lily pads were all laid at one height, so where two overlap they cut into each other. */
import { InstancedMesh, Matrix4, type Object3D, Vector3 } from "three";

/** Metres from one layer to the next: as thick as a pad. */
const LAYER = 0.03;

interface Pad {
  x: number;
  z: number;
  radius: number;
}

/** The layer of each pad, 0 on the water: the lowest one that no overlapping pad before it has. */
export function padLayers(pads: readonly Pad[]): number[] {
  const layers: number[] = [];
  for (const [i, pad] of pads.entries()) {
    const taken = new Set(
      layers.filter((_, k) => {
        const other = pads[k];
        return (
          other !== undefined &&
          Math.hypot(pad.x - other.x, pad.z - other.z) <
            pad.radius + other.radius
        );
      }),
    );
    let layer = 0;
    while (taken.has(layer)) layer++;
    layers[i] = layer;
  }
  return layers;
}

/** Lifts the pads of a set that lie on others; a set without pads stays as it is. */
export function stackLilyPads(model: Object3D) {
  const copies = ["lily-pad-flower", "lily-pad"].flatMap((name) => {
    const mesh = model.getObjectByName(name);
    if (!(mesh instanceof InstancedMesh)) return [];
    return Array.from({ length: mesh.count }, (_, i) => ({ mesh, i }));
  });
  const matrix = new Matrix4();
  const pads = copies.map(({ mesh, i }) => {
    mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox;
    mesh.getMatrixAt(i, matrix);
    // Stored points start at a corner of the pad, not at its middle.
    const middle = box?.getCenter(new Vector3()) ?? new Vector3();
    const { x, z } = middle.applyMatrix4(matrix);
    const size = box?.getSize(new Vector3()).x ?? 0;
    return { x, z, radius: (size / 2) * matrix.getMaxScaleOnAxis() };
  });
  for (const [k, layer] of padLayers(pads).entries()) {
    const copy = copies[k];
    if (!copy || layer === 0) continue;
    copy.mesh.getMatrixAt(copy.i, matrix);
    matrix.elements[13] = (matrix.elements[13] ?? 0) + layer * LAYER;
    copy.mesh.setMatrixAt(copy.i, matrix);
    copy.mesh.instanceMatrix.needsUpdate = true;
  }
}
