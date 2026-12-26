/** Dragging looks around the rider, and the wheel takes the camera nearer to him and away. */
import { MathUtils } from "three";
import { eased } from "../characters/rider-rig";

/** Metres between his head and the camera. */
const DISTANCE = { usual: 7.5, nearest: 4, farthest: 11 };
/** Radians up and down from where the camera is by itself. */
const UP = { least: -0.2, most: 0.9 };
/** Radians for a drag across the whole picture. */
const ACROSS = Math.PI;
/** Metres per pixel of wheel, the most that one event may count for, and pixels in a line of it. */
const WHEEL = { perPixel: 0.005, most: 0.75, line: 33 };
/** Seconds after a drag until the camera goes back behind him, how quickly, and from which speed on. */
const BACK = { after: 1, pace: 3, speed: 0.5 };

/** How the visitor wants to see him: turned from behind him, higher than usual, and from how many metres away. */
export interface Look {
  round: number;
  up: number;
  distance: number;
}

export interface LookAround {
  readonly look: Readonly<Look>;
  /** Straight from behind again, at the same distance. */
  reset(): void;
  /** Goes back behind him while he drives. */
  advance(seconds: number, speed: number): void;
  /** Until the returned function is called. */
  listen(): () => void;
}

export function createLookAround(
  canvas: HTMLElement,
  reducedMotion: boolean,
): LookAround {
  const look = { round: 0, up: 0, distance: DISTANCE.usual };
  /** Only the first pointer counts: a pinch does nothing. */
  let held: { id: number; x: number; y: number } | null = null;
  let quiet = 0;

  // The stick lies over the lower half of the island wherever there is a touch screen, also for a mouse.
  const onIsland = ({ target }: Event) =>
    target === canvas ||
    (target instanceof Element && target.closest(".drive-stick") !== null);
  const letGo = () => {
    held = null;
  };
  const onDown = (event: PointerEvent) => {
    if (held || event.button !== 0 || !onIsland(event)) return;
    if (event.target !== canvas && event.pointerType !== "mouse") return;
    held = { id: event.pointerId, x: event.clientX, y: event.clientY };
    // So that the end of the drag is heard of outside the window too.
    if (event.target instanceof Element)
      event.target.setPointerCapture(event.pointerId);
  };
  const onMove = (event: PointerEvent) => {
    if (held?.id !== event.pointerId) return;
    const scale = ACROSS / canvas.clientWidth;
    look.round = MathUtils.euclideanModulo(
      look.round - (event.clientX - held.x) * scale + Math.PI,
      2 * Math.PI,
    );
    look.round -= Math.PI;
    look.up = MathUtils.clamp(
      look.up + (event.clientY - held.y) * scale,
      UP.least,
      UP.most,
    );
    held = { id: held.id, x: event.clientX, y: event.clientY };
    quiet = 0;
  };
  const onEnd = (event: PointerEvent) => {
    if (held?.id === event.pointerId) letGo();
  };
  const onWheel = (event: WheelEvent) => {
    if (!onIsland(event)) return;
    // Also keeps the browser from zooming the page with ctrl held, which is how it reports a pinch on a touchpad.
    event.preventDefault();
    if (event.ctrlKey) return;
    const lines = event.deltaMode !== WheelEvent.DOM_DELTA_PIXEL;
    const metres = event.deltaY * (lines ? WHEEL.line : 1) * WHEEL.perPixel;
    look.distance = MathUtils.clamp(
      look.distance + MathUtils.clamp(metres, -WHEEL.most, WHEEL.most),
      DISTANCE.nearest,
      DISTANCE.farthest,
    );
  };

  return {
    look,
    reset() {
      look.round = look.up = 0;
    },
    advance(seconds, speed) {
      quiet = held || Math.abs(speed) < BACK.speed ? 0 : quiet + seconds;
      if (quiet < BACK.after) return;
      const left = reducedMotion ? 0 : 1 - eased(seconds, BACK.pace);
      look.round *= left;
      look.up *= left;
    },
    listen() {
      window.addEventListener("pointerdown", onDown);
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onEnd);
      window.addEventListener("pointercancel", onEnd);
      window.addEventListener("wheel", onWheel, { passive: false });
      window.addEventListener("blur", letGo);
      document.addEventListener("visibilitychange", letGo);
      return () => {
        letGo();
        window.removeEventListener("pointerdown", onDown);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onEnd);
        window.removeEventListener("pointercancel", onEnd);
        window.removeEventListener("wheel", onWheel);
        window.removeEventListener("blur", letGo);
        document.removeEventListener("visibilitychange", letGo);
      };
    },
  };
}
