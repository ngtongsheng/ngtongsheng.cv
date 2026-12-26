/** The real island as the tests of play drive on it. */
import { readFileSync } from "node:fs";
import layout from "../../../public/scene/land/layout.json" with {
  type: "json",
};
import { besidePath } from "../characters/closed-path";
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
