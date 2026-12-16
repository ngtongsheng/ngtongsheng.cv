import { type Material, Mesh, type Object3D, TorusGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/**
 * Ribs over an observatory dome and a ring at its foot, as one mesh that turns with the dome.
 * The ribs sit between the meridians the slit runs along.
 */
export function domeRibs(dome: Object3D, material: Material, radius = 1.72) {
  const parts = [
    ...Array.from({ length: 4 }, (_, i) =>
      new TorusGeometry(radius, 0.04, 4, 16, Math.PI).rotateY(
        ((i + 0.5) / 4) * Math.PI,
      ),
    ),
    new TorusGeometry(radius, 0.07, 5, 40).rotateX(Math.PI / 2),
  ];
  const merged = mergeGeometries(parts);
  if (!merged) throw new Error("Dome rib parts do not merge");
  const ribs = new Mesh(merged, material);
  ribs.castShadow = true;
  ribs.receiveShadow = true;
  dome.add(ribs);
}
