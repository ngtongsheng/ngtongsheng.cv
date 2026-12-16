import { BufferGeometry, Float32BufferAttribute, Vector3 } from "three";

/**
 * A flat-shaded geometry from the faces of a convex solid. Each face is wound to point away from
 * the solid's middle, so callers can list corners in any order around the face. `shade`, when
 * given, becomes a grey vertex colour per corner.
 */
export function convexSolid(
  faces: readonly Vector3[][],
  shade?: (corner: Vector3) => number,
): BufferGeometry {
  const middle = new Vector3();
  let corners = 0;
  for (const face of faces)
    for (const corner of face) {
      middle.add(corner);
      corners += 1;
    }
  middle.divideScalar(Math.max(corners, 1));

  const positions: number[] = [];
  const normals: number[] = [];
  const colours: number[] = [];
  const centre = new Vector3();
  const normal = new Vector3();
  const edge = new Vector3();
  for (const source of faces) {
    const face = [...source];
    if (face.length < 3) continue;
    centre.set(0, 0, 0);
    normal.set(0, 0, 0);
    // Newell's sum: a stable normal even when some corners sit in a straight line.
    face.forEach((corner, i) => {
      centre.add(corner);
      normal.add(
        edge.crossVectors(corner, face[(i + 1) % face.length] ?? corner),
      );
    });
    normal.normalize();
    centre.divideScalar(face.length);
    if (normal.dot(centre.sub(middle)) < 0) {
      face.reverse();
      normal.negate();
    }
    for (let i = 1; i < face.length - 1; i++) {
      for (const corner of [face[0], face[i], face[i + 1]]) {
        if (!corner) continue;
        positions.push(corner.x, corner.y, corner.z);
        normals.push(normal.x, normal.y, normal.z);
        if (shade) {
          const k = shade(corner);
          colours.push(k, k, k);
        }
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  if (shade)
    geometry.setAttribute("color", new Float32BufferAttribute(colours, 3));
  return geometry;
}
