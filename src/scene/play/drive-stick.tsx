/** The stick for one thumb, which appears where the thumb lands, and the line that says how to drive. */
import { useEffect, useRef, useState } from "react";
import { holdThumb, LET_GO, type Steering } from "./steering";

/** Pixels from the middle to full speed or full turn; the ring in globals.css is this wide. */
const REACH = 48;
/** Share of the way that does nothing. */
const DEAD = 0.2;

/** Where the thumb landed, and how far it is from there. */
export interface Thumb {
  x: number;
  y: number;
  dx: number;
  dy: number;
}

/** Each way on its own, so that a thumb that goes a little askew still drives straight. */
function share(pixels: number): number {
  const past = Math.min(Math.abs(pixels) / REACH, 1) - DEAD;
  return past > 0 ? (Math.sign(pixels) * past) / (1 - DEAD) : 0;
}

/** Pixels to the right and down of where the thumb landed, as steering. */
export function stickSteering(dx: number, dy: number): Steering {
  return { ahead: share(-dy), turn: share(-dx) };
}

/** Steers with the first pointer on the pad until the returned function is called. */
export function listenForThumb(
  pad: HTMLElement,
  show: (thumb: Thumb | null) => void,
): () => void {
  let held: { id: number; x: number; y: number } | null = null;
  const letGo = () => {
    held = null;
    holdThumb(LET_GO);
    show(null);
  };
  const onDown = (event: PointerEvent) => {
    // A mouse looks around, here as on the island above.
    if (held || event.button !== 0 || event.pointerType === "mouse") return;
    held = { id: event.pointerId, x: event.clientX, y: event.clientY };
    pad.setPointerCapture(event.pointerId);
    show({ x: held.x, y: held.y, dx: 0, dy: 0 });
  };
  const onMove = (event: PointerEvent) => {
    if (held?.id !== event.pointerId) return;
    const dx = event.clientX - held.x;
    const dy = event.clientY - held.y;
    holdThumb(stickSteering(dx, dy));
    show({ x: held.x, y: held.y, dx, dy });
  };
  const onEnd = (event: PointerEvent) => {
    if (held?.id === event.pointerId) letGo();
  };
  // A long press must not open a menu.
  const onMenu = (event: Event) => event.preventDefault();
  // With the phone turned, where the thumb landed means nothing any more.
  const turned = window.matchMedia("(orientation: portrait)");

  pad.addEventListener("pointerdown", onDown);
  pad.addEventListener("pointermove", onMove);
  pad.addEventListener("pointerup", onEnd);
  pad.addEventListener("pointercancel", onEnd);
  pad.addEventListener("lostpointercapture", onEnd);
  pad.addEventListener("contextmenu", onMenu);
  turned.addEventListener("change", letGo);
  window.addEventListener("blur", letGo);
  document.addEventListener("visibilitychange", letGo);
  return () => {
    letGo();
    pad.removeEventListener("pointerdown", onDown);
    pad.removeEventListener("pointermove", onMove);
    pad.removeEventListener("pointerup", onEnd);
    pad.removeEventListener("pointercancel", onEnd);
    pad.removeEventListener("lostpointercapture", onEnd);
    pad.removeEventListener("contextmenu", onMenu);
    turned.removeEventListener("change", letGo);
    window.removeEventListener("blur", letGo);
    document.removeEventListener("visibilitychange", letGo);
  };
}

/** By their place on the keyboard, as in drive-keys, which loads only with play. */
const DRIVE_KEY = /^(Arrow(Up|Down|Left|Right)|Key[WASD])$/;

/** Mounted while the visitor drives. CSS shows the stick only where there is a touch screen. */
export function DriveStick() {
  const padRef = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<Thumb | null>(null);
  const [steered, setSteered] = useState(false);
  const [byThumb] = useState(
    () => window.matchMedia("(pointer: coarse)").matches,
  );

  useEffect(() => {
    const pad = padRef.current;
    if (!pad) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (DRIVE_KEY.test(event.code)) setSteered(true);
    };
    window.addEventListener("keydown", onKey);
    const stop = listenForThumb(pad, (next) => {
      setThumb(next);
      if (next && (next.dx || next.dy)) setSteered(true);
    });
    return () => {
      window.removeEventListener("keydown", onKey);
      stop();
    };
  }, []);

  // The knob stays on the ring however far the thumb goes.
  const far = thumb ? Math.max(1, Math.hypot(thumb.dx, thumb.dy) / REACH) : 1;
  return (
    <>
      <div ref={padRef} className="drive-stick" aria-hidden="true">
        <span
          className={thumb ? "ring held" : "ring"}
          style={
            thumb
              ? {
                  left: thumb.x,
                  top: thumb.y - (padRef.current?.offsetTop ?? 0),
                }
              : undefined
          }
        >
          <span
            className="knob"
            style={
              thumb
                ? { translate: `${thumb.dx / far}px ${thumb.dy / far}px` }
                : undefined
            }
          />
        </span>
      </div>
      {!steered && (
        <p className="drive-help">
          {byThumb
            ? "Thumb below: up drives, sideways steers"
            : "Arrows or WASD drive, Esc leaves"}
        </p>
      )}
    </>
  );
}
