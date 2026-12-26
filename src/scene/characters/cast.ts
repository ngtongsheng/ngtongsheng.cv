/** The villagers: shared parts drawn as copies, each with its own colours, place and small movements. */
import {
  Color,
  Euler,
  Group,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Vector3,
} from "three";
import type { Manifest } from "../load-scene";
import { nodeNamed } from "../static-parts";
import { createBlobShadows, type Patch } from "./blob-shadows";
import { BODY, type Body, stillBody, type Visitor } from "./body";
import { createGaze } from "./gaze";
import type { Person, Seat } from "./load-characters";
import { giveShelter, OPEN, type Shelter, sheltered } from "./sheltered-light";

/** A seated body has its origin on the seat, this far above the floor (SEAT in art/characters/villagers.py). */
const SEAT_HEIGHT = 0.46;
const PATCH = {
  standing: { ahead: 0.02, size: [0.44, 0.38] },
  seated: { ahead: 0.2, size: [0.46, 0.52] },
} as const;

interface Figure {
  person: Person;
  home: Matrix4;
  floor: number;
  shelter: Shelter;
  phase: number;
  /** Where the head sits on the body. */
  neck: Matrix4;
  body: Matrix4;
  head: Matrix4;
  turn: number;
  gaze: ReturnType<typeof createGaze>;
}

/** One copy of a part: it follows the body or the head of its figure. */
interface Copy {
  figure: Figure;
  follows: "body" | "head";
  /** Its own frame, for things in hands, with the unpacking of the file's 16-bit positions. */
  frame: Matrix4;
  colour: string | null;
}

export interface Cast {
  group: Group;
  /** Where everybody is; the same objects, moved by `update`. */
  bodies: readonly Body[];
  /** While a visitor is about, those near him look. `seconds` since the last time are real ones, for the turn of heads. */
  update(time: number, visitor?: Visitor | null, seconds?: number): void;
}

function placeOf(model: Object3D, name: string): Matrix4 {
  const node = nodeNamed(model, name);
  node.updateMatrix();
  return node.matrix;
}

function settle(person: Person, seat: Seat, index: number, model: Object3D) {
  const home = new Matrix4().makeRotationY(seat.turn).setPosition(...seat.at);
  const figure: Figure = {
    person,
    home,
    floor: seat.at[1] - (person.pose === "seated" ? SEAT_HEIGHT : 0),
    shelter: person.shelter ?? OPEN,
    phase: index * 2.4,
    neck: placeOf(model, `${person.pose}-head`),
    body: new Matrix4(),
    head: new Matrix4(),
    turn: seat.turn,
    gaze: createGaze(),
  };
  return figure;
}

function patchUnder({ person, home, floor, shelter }: Figure): Patch {
  const { ahead, size } = PATCH[person.pose];
  const at = new Vector3(0, 0, ahead).applyMatrix4(home).setY(floor);
  const turn = new Euler().setFromRotationMatrix(home, "YXZ").y;
  // Where no sun arrives, there is little left to take away.
  return {
    at,
    size: [...size],
    turn,
    strength: shelter.shadeFrom > 0 ? 1 : 0.5,
  };
}

/** What a figure is made of, by part name. */
function* piecesOf(person: Person) {
  const { pose, hair } = person;
  yield { part: `${pose}-shirt`, at: undefined, colour: person.shirt };
  yield { part: `${pose}-rest`, at: undefined, colour: undefined };
  yield { part: "head", at: "head", colour: undefined } as const;
  yield {
    part: `hair-${hair.shape}`,
    at: "head",
    colour: hair.colour,
  } as const;
  yield* person.extras;
}

const breath = new Vector3();
const nod = new Matrix4();
const turned = new Euler(0, 0, 0, "YXZ");

function pose(
  figure: Figure,
  time: number,
  visitor: Visitor | null,
  seconds: number,
) {
  const { home, neck, phase, body, head, turn } = figure;
  const { x, z } = breath.setFromMatrixPosition(home);
  const { share, yaw } = figure.gaze(seconds, x, z, turn, visitor);
  const lungs = Math.sin(time * 1.6 + phase);
  body.copy(home).scale(breath.set(1, 1 + lungs * 0.006, 1 + lungs * 0.016));
  turned.set(
    Math.sin(time * 0.7 + phase) * 0.055 + 0.02,
    MathUtils.lerp(Math.sin(time * 0.4 + phase) * 0.28, yaw, share),
    Math.sin(time * 0.31 + phase * 1.7) * 0.03,
  );
  head
    .copy(home)
    .multiply(neck)
    .multiply(nod.makeRotationFromEuler(turned))
    .setPosition(new Vector3().setFromMatrixPosition(neck).applyMatrix4(body));
}

/** People whose seat the layout does not have yet are left out. Null when nobody has a seat. */
export function createCast(
  model: Object3D,
  people: Person[],
  seats: ReadonlyMap<string, Seat>,
  look: Pick<Manifest, "shadow" | "glows">,
): Cast | null {
  const figures = people.flatMap((person, index) => {
    const seat = seats.get(person.seat);
    return seat ? [settle(person, seat, index, model)] : [];
  });
  if (figures.length === 0) return null;

  const parts = new Map<string, Copy[]>();
  for (const figure of figures) {
    for (const { part, at, colour } of piecesOf(figure.person)) {
      const frame = new Matrix4();
      if (at && at !== "head")
        frame.copy(placeOf(model, `${figure.person.pose}-${at}`));
      const copies = parts.get(part) ?? [];
      copies.push({
        figure,
        follows: at === "head" ? "head" : "body",
        frame: frame.multiply(placeOf(model, part)),
        colour: colour ?? null,
      });
      parts.set(part, copies);
    }
  }

  const group = new Group();
  group.name = "cast";
  const drawn: { mesh: InstancedMesh; copies: Copy[] }[] = [];
  for (const [part, copies] of parts) {
    // A part with two surfaces arrives as a group of two meshes.
    nodeNamed(model, part).traverse((object) => {
      if (!(object instanceof Mesh)) return;
      const { geometry, material } = object;
      if (!(material instanceof MeshStandardMaterial))
        throw new Error(`${part} has a material that takes no light`);
      sheltered(material);
      const mesh = new InstancedMesh(geometry, material, copies.length);
      mesh.name = part;
      mesh.receiveShadow = true;
      for (const [i, { colour }] of copies.entries())
        if (colour) mesh.setColorAt(i, new Color(colour));
      giveShelter(
        mesh,
        copies.map(({ figure }) => figure),
        look.glows["glow-room"],
      );
      group.add(mesh);
      drawn.push({ mesh, copies });
    });
  }
  group.add(createBlobShadows(figures.map(patchUnder), look.shadow.tint));

  const matrix = new Matrix4();
  const bodies = figures.map(({ home, floor }) => {
    const { x, z } = new Vector3().setFromMatrixPosition(home);
    return stillBody([x, floor, z], BODY.person);
  });
  const update = (
    time: number,
    visitor: Visitor | null = null,
    seconds = 0,
  ) => {
    for (const figure of figures) pose(figure, time, visitor, seconds);
    for (const { mesh, copies } of drawn) {
      for (const [i, { figure, follows, frame }] of copies.entries())
        mesh.setMatrixAt(i, matrix.multiplyMatrices(figure[follows], frame));
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
  update(0);
  return { group, bodies, update };
}
