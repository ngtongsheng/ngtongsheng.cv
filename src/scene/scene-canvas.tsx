"use client";

import { useEffect, useRef, useState } from "react";
import type { CornerScene } from "./create-scene";
import type { DeviceHints } from "./quality";

interface SceneCanvasProps {
  /** True while an answer streams. */
  answering?: boolean;
  /** Company name for the cafe sign; null shows the cafe's own name. */
  cafeSign?: string | null;
  /** A camera of the layout to start at rest on; null plays the opening. */
  start?: string | null;
  /** The camera to glide to; null and unknown names keep the camera where it is. */
  view?: string | null;
}

function supportsWebGL2(): boolean {
  return document.createElement("canvas").getContext("webgl2") !== null;
}

/** The hour the pre-paint script in the root layout chose, so the scene matches the backdrop. */
function visitHour(): number {
  const stamped = Number(document.documentElement.dataset.hour);
  if (Number.isFinite(stamped)) return stamped;
  const now = new Date();
  return now.getHours() + now.getMinutes() / 60;
}

function deviceHints(): DeviceHints {
  const hints: DeviceHints = {
    coarsePointer: window.matchMedia("(pointer: coarse)").matches,
    hardwareConcurrency: navigator.hardwareConcurrency,
  };
  if (
    "deviceMemory" in navigator &&
    typeof navigator.deviceMemory === "number"
  ) {
    hints.deviceMemory = navigator.deviceMemory;
  }
  if (
    "connection" in navigator &&
    typeof navigator.connection === "object" &&
    navigator.connection !== null &&
    "saveData" in navigator.connection
  ) {
    hints.saveData = navigator.connection.saveData === true;
  }
  return hints;
}

export function SceneCanvas({
  answering = false,
  cafeSign = null,
  start = null,
  view = null,
}: SceneCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState<CornerScene | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !supportsWebGL2()) return;
    const abort = new AbortController();
    let started: CornerScene | null = null;
    // Loaded after hydration, in its own chunk, so the page and conversation never wait on 3D.
    // The canvas fades in only once the first frame is drawn.
    import("./create-scene")
      .then(({ createScene }) =>
        createScene(canvas, {
          reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)")
            .matches,
          device: deviceHints(),
          hour: visitHour(),
          start,
          signal: abort.signal,
        }),
      )
      .then((built) => {
        // The effect may have been cleaned up while the last frame was being prepared.
        if (abort.signal.aborted) return built.dispose();
        started = built;
        setScene(built);
      })
      .catch((error: unknown) => {
        if (abort.signal.aborted) return;
        // The plain backdrop stays in place; the conversation works without the scene.
        console.error("The scene could not start", error);
      });
    return () => {
      abort.abort();
      started?.dispose();
    };
  }, [start]);

  useEffect(() => {
    scene?.setAnswering(answering);
  }, [scene, answering]);

  useEffect(() => {
    scene?.setCafeSign(cafeSign);
  }, [scene, cafeSign]);

  useEffect(() => {
    if (view !== null) scene?.show(view);
  }, [scene, view]);

  return (
    // The backdrop gradient lives in globals.css, keyed on <html data-phase>.
    <div aria-hidden="true" className="island">
      <canvas ref={canvasRef} data-ready={scene ? "" : undefined} />
    </div>
  );
}
