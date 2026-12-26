import { easeInOut, lerp, progress } from "./easing.ts";

export type Size = { width: number; height: number };
/** A part of the drawing, in its own units. */
export type Area = Size & { x: number; y: number };
/** From `at` on, the camera moves to `area` and stays there until the next frame. */
export type CameraFrame = { at: number; area: Area; seconds?: number };

const MOVE_SECONDS = 1.2;

/** The smallest view in the shape of `box` that holds the whole area, with the area in its middle. */
export function fitArea(area: Area, box: Size): Area {
  const unit = Math.max(area.width / box.width, area.height / box.height);
  const width = box.width * unit;
  const height = box.height * unit;
  return { x: area.x + (area.width - width) / 2, y: area.y + (area.height - height) / 2, width, height };
}

/** What the camera shows at `time`. Frames are in order of time; before the first one it already shows that one. */
export function viewAt(frames: readonly CameraFrame[], time: number, box: Size): Area {
  const index = Math.max(
    frames.findLastIndex((frame) => frame.at <= time),
    0,
  );
  const current = frames[index];
  if (!current) throw new Error("A figure needs a camera frame");
  const to = fitArea(current.area, box);
  const before = frames[index - 1];
  if (!before) return to;
  const from = fitArea(before.area, box);
  // A move is over when the next one starts, so the picture never jumps.
  const free = (frames[index + 1]?.at ?? Number.POSITIVE_INFINITY) - current.at;
  const share = progress(time, current.at, Math.min(current.seconds ?? MOVE_SECONDS, free), easeInOut);
  // Even zoom to the eye: each moment multiplies the size by the same factor.
  const width = from.width * (to.width / from.width) ** share;
  const height = (width * box.height) / box.width;
  const x = lerp(from.x + from.width / 2, to.x + to.width / 2, share) - width / 2;
  const y = lerp(from.y + from.height / 2, to.y + to.height / 2, share) - height / 2;
  return { x, y, width, height };
}
