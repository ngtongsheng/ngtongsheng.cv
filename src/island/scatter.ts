import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  type ColorRepresentation,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  InstancedMesh,
  type MeshBasicMaterial,
  Object3D,
  SphereGeometry,
} from "three";
import type { Paint } from "./materials";
import { rockGeometry } from "./rock-geometry";
import type { Point } from "./shapes";
import type { SurfaceKind } from "./surface-detail";
import { barkTrunk, leafPuff, pineTier } from "./tree-geometry";

interface Kind {
  geometry(): BufferGeometry;
  surface?: SurfaceKind;
  /** Thins out with the foliage share on lower tiers. */
  thin?: boolean;
  /** Hidden on tiers without fine detail. */
  fine?: boolean;
  shadow?: boolean;
}

const kinds = {
  trunk: {
    geometry: () =>
      barkTrunk(
        { top: 0.1, bottom: 0.15, height: 1, flare: 0.1, roots: 4 },
        12,
        6,
      ),
    surface: "bark",
    shadow: true,
  },
  post: {
    geometry: () => new CylinderGeometry(0.1, 0.16, 1, 12).translate(0, 0.5, 0),
    shadow: true,
  },
  puff: { geometry: () => leafPuff(1, 5), surface: "leaf", shadow: true },
  clump: {
    geometry: () => leafPuff(1, 3),
    surface: "leaf",
    fine: true,
    shadow: true,
  },
  vine: { geometry: () => new IcosahedronGeometry(1, 1), thin: true },
  cone: {
    geometry: () => pineTier(),
    surface: "leaf",
    shadow: true,
  },
  tuft: {
    geometry: () => new ConeGeometry(1, 1, 6).translate(0, 0.5, 0),
    thin: true,
  },
  bloom: { geometry: () => new SphereGeometry(1, 10, 8), thin: true },
  rock: { geometry: () => rockGeometry(31), surface: "boulder", shadow: true },
  pebble: {
    geometry: () => rockGeometry(57, 1),
    surface: "boulder",
    thin: true,
  },
  box: {
    geometry: () => new BoxGeometry(1, 1, 1),
    surface: "wood",
    shadow: true,
  },
  disc: {
    geometry: () => new CylinderGeometry(1, 1, 1, 12),
    surface: "stone",
    shadow: true,
  },
  glow: { geometry: () => new SphereGeometry(1, 8, 6) },
} satisfies Record<string, Kind>;

export type ScatterKind = keyof typeof kinds;

interface Piece {
  at: Point;
  size: Point;
  colour: ColorRepresentation;
  turn: number;
}

export interface Scattered {
  /** The shared material of lamp and lantern bulbs. */
  glow: MeshBasicMaterial;
  setFoliage(share: number): void;
  /** Shows or hides the fine pieces, such as extra leaf clumps. */
  setFineDetail(on: boolean): void;
}

/**
 * Collects thousands of repeated small shapes, then draws each kind as one instanced mesh,
 * which keeps the draw call count low enough for phones.
 */
export function createScatter() {
  const piles = new Map<ScatterKind, Piece[]>();

  return {
    put(
      kind: ScatterKind,
      at: Point,
      size: Point,
      colour: ColorRepresentation,
      turn = 0,
    ) {
      const pile = piles.get(kind) ?? [];
      pile.push({ at, size, colour, turn });
      piles.set(kind, pile);
    },

    build(parent: Object3D, paint: Paint): Scattered {
      const glow = paint.lit(0xffffff, 2.3);
      const dummy = new Object3D();
      const tone = new Color();
      const thinned: { mesh: InstancedMesh; total: number }[] = [];
      const fine: InstancedMesh[] = [];
      for (const [name, pile] of piles) {
        const kind: Kind = kinds[name];
        const geometry = kind.geometry();
        const extra = { vertexColors: geometry.hasAttribute("color") };
        const mesh = new InstancedMesh(
          geometry,
          name === "glow"
            ? glow
            : kind.surface
              ? paint.surface(kind.surface, 0xffffff, extra)
              : paint.toon(0xffffff, extra),
          pile.length,
        );
        pile.forEach(({ at, size, colour, turn }, i) => {
          dummy.position.set(...at);
          dummy.scale.set(...size);
          dummy.rotation.set(0, turn, 0);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
          mesh.setColorAt(i, tone.set(colour));
        });
        mesh.castShadow = kind.shadow === true;
        mesh.receiveShadow = true;
        parent.add(mesh);
        if (kind.thin) thinned.push({ mesh, total: pile.length });
        if (kind.fine) fine.push(mesh);
      }
      return {
        glow,
        setFoliage(share) {
          for (const { mesh, total } of thinned)
            mesh.count = Math.round(total * share);
        },
        setFineDetail(on) {
          for (const mesh of fine) mesh.visible = on;
        },
      };
    },
  };
}

export type Scatter = ReturnType<typeof createScatter>;
