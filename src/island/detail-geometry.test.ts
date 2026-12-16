import { CylinderGeometry, Group, Mesh, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { bevelBox } from "./bevel-box";
import { createKit, occlusion } from "./kit";
import { createPaint } from "./materials";
import { rockTint } from "./rock-geometry";
import { TAU } from "./shapes";
import { createSurfaceDetail } from "./surface-detail";
import { pineTier, type TrunkShape, trunkRadius } from "./tree-geometry";

describe("bevelBox", () => {
  const box = bevelBox(2, 0.4, 1, 0.05);
  const position = box.getAttribute("position");
  const normal = box.getAttribute("normal");

  it("is 44 triangles that exactly fill the requested size", () => {
    expect(position.count).toBe(44 * 3);
    box.computeBoundingBox();
    const size = box.boundingBox?.getSize(new Vector3());
    expect(size?.x).toBeCloseTo(2);
    expect(size?.y).toBeCloseTo(0.4);
    expect(size?.z).toBeCloseTo(1);
  });

  it("faces every triangle outward", () => {
    const centre = new Vector3();
    const facing = new Vector3();
    for (let i = 0; i < position.count; i += 3) {
      centre.set(0, 0, 0);
      for (let k = 0; k < 3; k++)
        centre.add(new Vector3().fromBufferAttribute(position, i + k));
      facing.fromBufferAttribute(normal, i);
      expect(facing.dot(centre)).toBeGreaterThan(0);
    }
  });

  it("keeps the bevel smaller than the thinnest side", () => {
    const thin = bevelBox(1, 0.02, 1, 0.5);
    thin.computeBoundingBox();
    expect(thin.boundingBox?.getSize(new Vector3()).y).toBeCloseTo(0.02);
  });
});

describe("trunkRadius", () => {
  const shape: TrunkShape = {
    top: 0.6,
    bottom: 1,
    height: 4,
    flare: 0.8,
    roots: 5,
    rootTurn: 0.3,
  };

  it("flares at the base and tapers to the top", () => {
    const at = (y: number) =>
      Array.from({ length: 36 }, (_, i) =>
        trunkRadius(shape, (i / 36) * TAU, y),
      ).reduce((sum, r) => sum + r, 0) / 36;
    expect(at(0)).toBeGreaterThan(at(1));
    expect(at(1)).toBeGreaterThan(at(4));
    expect(at(4)).toBeCloseTo(0.6, 1);
  });

  it("puts roots at the turned angle and leaves a gap between them", () => {
    const root = trunkRadius(shape, 0.3, 0);
    const between = trunkRadius(shape, 0.3 + Math.PI / 5, 0);
    expect(root - between).toBeGreaterThan(0.4);
  });
});

describe("baked shading", () => {
  it("darkens pieces at the ground and faces turned down", () => {
    expect(occlusion(0, 1)).toBeLessThan(occlusion(1, 1));
    expect(occlusion(1, -1)).toBeLessThan(occlusion(1, 1));
    expect(occlusion(2, 0)).toBe(1);
  });

  it("greens a rock toward its base and lightens its top", () => {
    const [baseRed, baseGreen] = rockTint(0.2, -0.38, 0.1);
    const [topRed, topGreen] = rockTint(0.2, 0.7, 0.1);
    expect(baseGreen / baseRed).toBeGreaterThan(topGreen / topRed);
    expect(topGreen).toBeGreaterThan(baseGreen);
  });
});

describe("createKit", () => {
  it("merges indexed and plain pieces into one mesh per part", () => {
    const world = new Group();
    const kit = createKit(world);
    const house = new Group();
    house.position.set(20, 0, 0);
    world.add(house);
    kit.add("wood", new CylinderGeometry(0.1, 0.1, 1, 6), house, [0, 3, 0]);
    kit.add("wood", bevelBox(1, 1, 1, 0.1), house, [0, 5, 0]);
    kit.add("glow", bevelBox(0.2, 0.2, 0.2, 0.02), house, [0, 6, 0]);
    kit.build(createPaint(createSurfaceDetail(4, 1)));
    const meshes = world.children.filter((child) => child instanceof Mesh);
    expect(meshes).toHaveLength(2);
    const wood = meshes.find((mesh) => mesh.geometry.hasAttribute("color"));
    const cylinder = new CylinderGeometry(0.1, 0.1, 1, 6);
    expect(wood?.geometry.getAttribute("position").count).toBe(
      (cylinder.index?.count ?? 0) + 44 * 3,
    );
    wood?.geometry.computeBoundingBox();
    expect(wood?.geometry.boundingBox?.min.x).toBeCloseTo(19.5);
  });
});

describe("pineTier", () => {
  const tier = pineTier(9);
  const position = tier.getAttribute("position");
  const colour = tier.getAttribute("color");
  const points = Array.from({ length: position.count }, (_, i) =>
    new Vector3().fromBufferAttribute(position, i),
  );

  it("fills the unit cone it replaces", () => {
    for (const p of points) {
      expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(1 + 1e-6);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(1);
    }
  });

  it("droops its branch tips below the notches between them", () => {
    const rim = points.filter((p) => p.y < 0.2 && Math.hypot(p.x, p.z) > 0.5);
    const tips = rim.filter((p) => Math.hypot(p.x, p.z) > 0.95);
    const notches = rim.filter((p) => Math.hypot(p.x, p.z) < 0.85);
    expect(tips.length).toBeGreaterThan(0);
    expect(notches.length).toBeGreaterThan(0);
    expect(Math.max(...tips.map((p) => p.y))).toBeLessThan(
      Math.min(...notches.map((p) => p.y)),
    );
  });

  it("shades the underside darker than the tips", () => {
    const shades = Array.from({ length: colour.count }, (_, i) =>
      colour.getY(i),
    );
    expect(Math.min(...shades)).toBeLessThan(0.5);
    expect(Math.max(...shades)).toBeGreaterThan(0.95);
  });
});
