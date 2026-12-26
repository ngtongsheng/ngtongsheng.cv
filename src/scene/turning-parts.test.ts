import {
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  Texture,
} from "three";
import { describe, expect, it } from "vitest";
import { createTurningParts } from "./turning-parts";

const GLOWS = {
  "glow-lamp": 8,
  "glow-string": 1,
  "glow-room": 1,
  "glow-headlight": 1,
};

function piece(extras: object, material: string) {
  const geometry = new BufferGeometry();
  if (material === "baked")
    geometry.setAttribute("uv", new BufferAttribute(new Float32Array(6), 2));
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ name: material }));
  const node = new Group().add(mesh);
  node.userData = extras;
  const model = new Group().add(node);
  const parts = createTurningParts(model, new Texture(), 1, GLOWS, {
    value: 0,
  });
  return { node, mesh, parts };
}

const about = { axis: [0, 1, 0], speed: 0.5, excited: 3 };

describe("createTurningParts", () => {
  it("spins faster while an answer streams", () => {
    const { node, parts } = piece({ motion: "spin", ...about }, "baked");
    parts.update(0.5, 0);
    expect(node.rotation.y).toBeCloseTo(0.25);
    parts.update(0.5, 1);
    expect(node.rotation.y).toBeCloseTo(1);
  });

  it("sways no further than its reach", () => {
    const { node, parts } = piece(
      { motion: "sway", reach: 0.1, ...about },
      "baked",
    );
    let far = 0;
    for (let i = 0; i < 200; i++) {
      parts.update(0.1, 0);
      far = Math.max(far, Math.abs(node.rotation.y));
    }
    expect(far).toBeCloseTo(0.1, 2);
  });

  it("dims a blinking lamp without moving it", () => {
    const { node, mesh, parts } = piece(
      { motion: "blink", ...about },
      "glow-lamp",
    );
    const strength = () =>
      mesh.material instanceof MeshBasicMaterial ? mesh.material.color.r : 0;
    parts.update(0, 0);
    expect(strength()).toBeCloseTo(8);
    parts.update(Math.PI / about.speed, 0);
    expect(strength()).toBeLessThan(1.5);
    expect(node.rotation.y).toBe(0);
  });

  it("refuses a motion it does not know", () => {
    expect(() => piece({ motion: "wobble", ...about }, "baked")).toThrow();
  });
});
