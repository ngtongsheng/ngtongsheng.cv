import {
  type BufferGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  Vector3,
} from "three";
import {
  mergeVertices,
  toCreasedNormals,
} from "three/addons/utils/BufferGeometryUtils.js";
import { createRandom } from "./shapes";

const smooth = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** Rock tint per vertex: light layered strata, a lighter top and moss creeping up from the base. */
export function rockTint(
  x: number,
  y: number,
  z: number,
): [number, number, number] {
  const band = 0.5 + 0.5 * Math.sin(y * 13 + 1.6 * Math.sin(x * 3.1 + z * 2.3));
  const shade = (0.84 + 0.12 * band) * (0.86 + 0.2 * smooth(-0.3, 0.75, y));
  const patch = smooth(0.25, 0.75, 0.5 + 0.5 * Math.sin(x * 4.7 + z * 3.9));
  const moss = (1 - smooth(-0.32, 0.02, y)) * (0.45 + 0.55 * patch);
  return [
    shade * (1 - 0.34 * moss),
    shade * (1 - 0.02 * moss),
    shade * (1 - 0.42 * moss),
  ];
}

/**
 * A boulder: a lumpy ball cut by a few flat planes, so it keeps readable facets, with creased
 * normals that stay smooth across the soft parts and break at the cut edges.
 */
export function rockGeometry(seed: number, detail = 3): BufferGeometry {
  const random = createRandom(seed);
  const rock = mergeVertices(
    new IcosahedronGeometry(1, detail)
      .deleteAttribute("uv")
      .deleteAttribute("normal"),
  );
  const cuts = Array.from({ length: 7 }, () => {
    const direction = new Vector3(
      random.next() - 0.5,
      random.next() * 0.9 - 0.15,
      random.next() - 0.5,
    ).normalize();
    return { direction, depth: 0.58 + random.next() * 0.2 };
  });
  const position = rock.getAttribute("position");
  const point = new Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    const { x, y, z } = point;
    point.multiplyScalar(
      1 +
        0.06 *
          Math.sin(x * 3.3 + 1) *
          Math.sin(y * 2.9 + 2) *
          Math.sin(z * 3.1),
    );
    for (const { direction, depth } of cuts) {
      const over = point.dot(direction) - depth;
      if (over > 0) point.addScaledVector(direction, -over);
    }
    if (point.y < -0.4) point.y = -0.4 + (point.y + 0.4) * 0.25;
    point.multiply(new Vector3(1.12, 0.86, 1));
    position.setXYZ(i, point.x, point.y, point.z);
  }
  const colours = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++)
    colours.set(
      rockTint(position.getX(i), position.getY(i), position.getZ(i)),
      i * 3,
    );
  rock.setAttribute("color", new Float32BufferAttribute(colours, 3));
  const creased = toCreasedNormals(rock, 0.55);
  rock.dispose();
  return creased;
}
