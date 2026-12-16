import { type BufferGeometry, Vector3 } from "three";
import { convexSolid } from "./convex-solid";

const signs = [-1, 1] as const;

/**
 * A box with every edge chamfered: 6 faces, 12 edge strips and 8 corner triangles (44 triangles).
 * Flat-shaded, so each bevel catches its own highlight like a hand-planed board.
 */
export function bevelBox(
  width: number,
  height: number,
  depth: number,
  bevel: number,
): BufferGeometry {
  const h = [width / 2, height / 2, depth / 2] as const;
  const b = Math.min(bevel, ...h.map((half) => half * 0.9));
  /** The vertex on the face of `axis`, at the corner with these signs. */
  const corner = (axis: number, s: readonly number[]) =>
    new Vector3(
      ...([0, 1, 2].map(
        (k) => (s[k] ?? 1) * ((h[k] ?? 0) - (k === axis ? 0 : b)),
      ) as [number, number, number]),
    );
  const polygons: Vector3[][] = [];
  for (let axis = 0; axis < 3; axis++) {
    const u = (axis + 1) % 3;
    const v = (axis + 2) % 3;
    for (const side of signs) {
      const at = (su: number, sv: number) => {
        const s = [0, 0, 0];
        s[axis] = side;
        s[u] = su;
        s[v] = sv;
        return corner(axis, s);
      };
      polygons.push([at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)]);
    }
    // The strip along axis v between the faces of `axis` and `u`.
    for (const sa of signs) {
      for (const su of signs) {
        const s = (sv: number) => {
          const out = [0, 0, 0];
          out[axis] = sa;
          out[u] = su;
          out[v] = sv;
          return out;
        };
        polygons.push([
          corner(axis, s(-1)),
          corner(axis, s(1)),
          corner(u, s(1)),
          corner(u, s(-1)),
        ]);
      }
    }
  }
  for (const sx of signs)
    for (const sy of signs)
      for (const sz of signs) {
        const s = [sx, sy, sz];
        polygons.push([corner(0, s), corner(1, s), corner(2, s)]);
      }

  return convexSolid(polygons);
}
