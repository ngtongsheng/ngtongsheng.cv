/** The real island as the tests of play drive on it. */
import { readFileSync } from "node:fs";
import { vi } from "vitest";
import layout from "../../../public/scene/land/layout.json" with {
  type: "json",
};
import { besidePath } from "../characters/closed-path";
import { loadCast } from "../characters/load-characters";
import { LANE, parseRoad } from "../characters/ride";
import { createDriveMap } from "./drive-map";
import { createRoadSand } from "./road-sand";
import { outlineAt, type ScooterGround, type ScooterPlace } from "./scooter";

export const map = createDriveMap(
  JSON.parse(readFileSync("public/scene/land/drive-map.json", "utf8")),
  layout.road.line as [number, number, number][],
);
export const ground: ScooterGround = {
  roomAt: map.roomAt,
  wayToRoad: map.wayToRoad,
  sandAt: createRoadSand(layout.road),
};
export const lane = besidePath(parseRoad(layout), LANE);

/** The people and animals as the browser loads them. Call with `fetch` free to be stubbed. */
export async function loadNeighbours() {
  const look = JSON.parse(readFileSync("public/scene/corner/day.json", "utf8"));
  vi.stubGlobal(
    "fetch",
    async (path: string) => new Response(readFileSync(`public${path}`)),
  );
  const cast = await loadCast(look);
  vi.unstubAllGlobals();
  if (!cast) throw new Error("The characters did not load");
  return cast;
}

export function random(seed: number) {
  return () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
}

export function fits(place: ScooterPlace): boolean {
  return outlineAt(place).every(
    ({ x, z, radius }) => map.roomAt(x, z).metres > radius,
  );
}

/** Places where he fits, turned any way. */
export function openPlaces(count: number, next: () => number): ScooterPlace[] {
  const places: ScooterPlace[] = [];
  while (places.length < count) {
    const place = {
      x: -21 + next() * 59,
      z: -15 + next() * 54,
      heading: next() * 2 * Math.PI,
    };
    if (fits(place)) places.push(place);
  }
  return places;
}
