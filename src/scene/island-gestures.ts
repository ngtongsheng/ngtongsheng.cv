/** Turns wheel, drag and pinch on the canvas into turning and zooming. The chat is a layer above it and keeps its own. */
import { type Orbit, type Spot, ZOOM_STEP } from "./orbit";

/** Pixels a pointer moves before it is a drag and not a click. */
const CLICK = 4;
/** Radians for a drag across the whole picture. */
const ACROSS = Math.PI;
/** Pixels of wheel for one zoom step, and the most steps one event may count for. */
const WHEEL_STEP = 100;
const MOST_STEPS = 1.5;
const LINE = 33;
/** Browsers report a pinch on a touchpad as a wheel with ctrl held, in much smaller amounts. */
const TOUCHPAD_PINCH = 10;

function wheelSteps(event: WheelEvent, pageHeight: number): number {
  const unit =
    event.deltaMode === WheelEvent.DOM_DELTA_LINE
      ? LINE
      : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
        ? pageHeight
        : 1;
  const pixels = event.deltaY * unit * (event.ctrlKey ? TOUCHPAD_PINCH : 1);
  return Math.max(-MOST_STEPS, Math.min(MOST_STEPS, -pixels / WHEEL_STEP));
}

export function listenForGestures(
  canvas: HTMLCanvasElement,
  orbit: Pick<Orbit, "turnBy" | "zoomBy" | "hold">,
) {
  /** One finger or mouse button turns, two fingers zoom, more are ignored. */
  const pointers = new Map<number, { x: number; y: number }>();
  let moving = false;

  const spotAt = (x: number, y: number): Spot => {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    return {
      x: ((x - left) / width) * 2 - 1,
      y: 1 - ((y - top) / height) * 2,
      aspect: width / height,
    };
  };
  const pinch = () => {
    const [a, b] = [...pointers.values()];
    if (!a || !b) return null;
    return {
      gap: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
    };
  };
  const setMoving = (next: boolean) => {
    if (moving === next) return;
    moving = next;
    orbit.hold(next);
  };

  const onWheel = (event: WheelEvent) => {
    // Also keeps the browser from zooming the page with ctrl held.
    event.preventDefault();
    const steps = wheelSteps(event, canvas.clientHeight);
    if (steps) orbit.zoomBy(steps, spotAt(event.clientX, event.clientY));
  };
  const onDown = (event: PointerEvent) => {
    if (event.button !== 0 || pointers.size === 2) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    canvas.setPointerCapture(event.pointerId);
    if (pointers.size === 2) setMoving(true);
  };
  const onMove = (event: PointerEvent) => {
    const from = pointers.get(event.pointerId);
    if (!from) return;
    const to = { x: event.clientX, y: event.clientY };
    if (!moving && Math.hypot(to.x - from.x, to.y - from.y) < CLICK) return;
    const before = pinch();
    pointers.set(event.pointerId, to);
    const after = pinch();
    if (before && after)
      orbit.zoomBy(
        Math.log(after.gap / before.gap) / Math.log(ZOOM_STEP),
        spotAt(after.x, after.y),
      );
    // The island follows the pointer, so the camera goes the other way.
    else if (moving)
      orbit.turnBy((-(to.x - from.x) / canvas.clientWidth) * ACROSS);
    setMoving(true);
  };
  const onEnd = (event: PointerEvent) => {
    pointers.delete(event.pointerId);
    if (pointers.size === 0) setMoving(false);
  };

  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  // Comes after the pointer went up or was cancelled, and also when the capture ends in another way.
  canvas.addEventListener("lostpointercapture", onEnd);
  return {
    /** True during a drag or a pinch. */
    moving: () => moving,
    dispose() {
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("lostpointercapture", onEnd);
    },
  };
}
