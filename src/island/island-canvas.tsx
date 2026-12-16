"use client";

import { useEffect, useRef, useState } from "react";
import type { Island } from "./create-island";
import type { DeviceHints } from "./quality";

interface IslandCanvasProps {
  /** True while an answer streams. */
  answering?: boolean;
  /** Company name for the cafe sign; null hides it. */
  cafeSign?: string | null;
}

function supportsWebGL2(): boolean {
  return document.createElement("canvas").getContext("webgl2") !== null;
}

/** The hour the pre-paint script in the root layout chose, so the island matches the backdrop. */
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
  return hints;
}

export function IslandCanvas({
  answering = false,
  cafeSign = null,
}: IslandCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [island, setIsland] = useState<Island | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !supportsWebGL2()) return;
    const abort = new AbortController();
    let started: Island | null = null;
    // Loaded after hydration, in its own chunk, and built in yielding chunks, so the page and
    // conversation never wait on 3D. The canvas fades in only once the first frame is drawn.
    import("./create-island")
      .then(({ createIsland }) =>
        createIsland(canvas, {
          reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)")
            .matches,
          device: deviceHints(),
          hour: visitHour(),
          signal: abort.signal,
        }),
      )
      .then((island) => {
        started = island;
        setIsland(island);
      })
      .catch((error: unknown) => {
        if (abort.signal.aborted) return;
        // The plain backdrop stays in place; the conversation works without the island.
        console.error("The island could not start", error);
      });
    return () => {
      abort.abort();
      started?.dispose();
    };
  }, []);

  useEffect(() => {
    island?.setAnswering(answering);
  }, [island, answering]);

  useEffect(() => {
    island?.setCafeSign(cafeSign);
  }, [island, cafeSign]);

  return (
    // The backdrop gradient lives in globals.css, keyed on <html data-phase>.
    <div aria-hidden="true" className="island">
      <canvas ref={canvasRef} data-ready={island ? "" : undefined} />
    </div>
  );
}
