import type { KeyboardEvent } from "react";
import type { CornerScene } from "./create-scene";
import type { ZoomLimit } from "./orbit";

/** Radians per press of an arrow key. */
const TURN = Math.PI / 12;

/** The background's gestures as buttons and keys, for visitors without a pointer. */
export function ZoomControls({
  scene,
  limit,
}: {
  scene: CornerScene;
  limit: ZoomLimit;
}) {
  function turn(event: KeyboardEvent) {
    // With a modifier the arrows belong to the browser.
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    // As with a drag, the near side of the island goes where the arrow points.
    const way =
      event.key === "ArrowRight" ? -1 : event.key === "ArrowLeft" ? 1 : 0;
    if (!way) return;
    event.preventDefault();
    scene.turnBy(way * TURN);
  }

  return (
    <fieldset className="zoom" aria-label="Island view" onKeyDown={turn}>
      {/* aria-disabled, not disabled: the button keeps the focus at the limit. */}
      <button
        type="button"
        aria-label="Zoom in"
        aria-disabled={limit === "in"}
        aria-keyshortcuts="ArrowLeft ArrowRight"
        onClick={() => scene.zoomBy(1)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
      <button
        type="button"
        aria-label="Zoom out"
        aria-disabled={limit === "out"}
        aria-keyshortcuts="ArrowLeft ArrowRight"
        onClick={() => scene.zoomBy(-1)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12h14" />
        </svg>
      </button>
    </fieldset>
  );
}
