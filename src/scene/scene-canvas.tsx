"use client";

import { useEffect, useRef, useState } from "react";
import type { CornerScene } from "./create-scene";
import type { ZoomLimit } from "./orbit";
import { PlayButton } from "./play-button";
import type { DeviceHints } from "./quality";
import { visibleTimeout } from "./visible-timeout";
import { ZoomControls } from "./zoom-controls";

interface SceneCanvasProps {
  /** True while an answer streams. */
  answering?: boolean;
  /** Company name for the cafe sign; null shows the cafe's own name. */
  cafeSign?: string | null;
  /** A camera of the layout to rest on; null and unknown names circle the island. */
  start?: string | null;
  /** True while the visitor drives the rider. Whoever shows the chat folds it away then. */
  playing: boolean;
  /** True from sending a question until its first words. */
  playBlocked?: boolean;
  onPlaying(playing: boolean): void;
}

/** A start with no first frame by then shows the still picture. */
const START_LIMIT_MS = 45_000;

/** Why the still picture stands in for the island. */
type Failure = "no-webgl" | "start" | "lost" | "timeout";

/** The scene is drawn in light, not in screen colours, so WebGL 2 alone is not enough: some devices show only black. */
function canDrawLight(): boolean {
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) return false;
  // Either one allows it, but only once it has been asked for.
  gl.getExtension("EXT_color_buffer_float");
  gl.getExtension("EXT_color_buffer_half_float");
  const picture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, picture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, 4, 4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, picture, 0);
  return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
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
  if ("deviceMemory" in navigator && typeof navigator.deviceMemory === "number") {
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
  playing,
  playBlocked = false,
  onPlaying,
}: SceneCanvasProps) {
  const islandRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState<CornerScene | null>(null);
  const [zoomLimit, setZoomLimit] = useState<ZoomLimit>(null);
  const [failure, setFailure] = useState<Failure | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!canDrawLight()) {
      console.warn("The scene cannot be drawn on this device (no-webgl)");
      setFailure("no-webgl");
      return;
    }
    setFailure(null);
    // The start goes on after the limit: a late island still takes over.
    const cancelTimeout = visibleTimeout(
      () => {
        console.warn(`The scene drew nothing in ${START_LIMIT_MS / 1000} seconds (timeout)`);
        setFailure("timeout");
      },
      START_LIMIT_MS,
      document,
    );
    const abort = new AbortController();
    let started: CornerScene | null = null;
    const end = () => {
      cancelTimeout();
      canvas.removeEventListener("webglcontextlost", onLost);
      abort.abort();
      started?.dispose();
      started = null;
      onPlaying(false);
    };
    // The graphics card gave up on the page. The still picture takes over for the rest of the visit.
    const onLost = () => {
      console.warn("The scene lost its graphics context and ended (lost)");
      end();
      setScene(null);
      setFailure("lost");
    };
    canvas.addEventListener("webglcontextlost", onLost);
    // Loaded after hydration, in its own chunk, so the page and conversation never wait on 3D.
    // The canvas fades in only once the first frame is drawn.
    import("./create-scene")
      .then(({ createScene }) =>
        createScene(canvas, {
          reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
          device: deviceHints(),
          hour: visitHour(),
          start,
          onZoomLimit: setZoomLimit,
          onPlayEnd: () => onPlaying(false),
          signal: abort.signal,
        }),
      )
      .then((built) => {
        // The effect may have been cleaned up while the last frame was being prepared.
        if (abort.signal.aborted) return built.dispose();
        cancelTimeout();
        // A "timeout" marker stays: the canvas fades in over the picture, not over the plain backdrop.
        started = built;
        setZoomLimit(null);
        setScene(built);
      })
      .catch((error: unknown) => {
        if (abort.signal.aborted) return;
        // The conversation works without the scene.
        console.error("The scene could not start (start)", error);
        cancelTimeout();
        setFailure("start");
      });
    return end;
  }, [start, onPlaying]);

  useEffect(() => {
    scene?.setAnswering(answering);
  }, [scene, answering]);

  useEffect(() => {
    scene?.setCafeSign(cafeSign);
  }, [scene, cafeSign]);

  // So that the keys go to the island, and the question box lets go of the screen keyboard.
  useEffect(() => {
    if (playing) islandRef.current?.focus({ preventScroll: true });
  }, [playing]);

  return (
    <>
      {/* The backdrop gradient and the still pictures live in globals.css, keyed on <html data-phase>. */}
      <div
        ref={islandRef}
        className="island"
        data-failed={failure ?? undefined}
        {...(playing
          ? {
              role: "application",
              "aria-label": "Island drive. Arrows or W, A, S, D drive; Escape leaves.",
              tabIndex: -1,
            }
          : { "aria-hidden": true })}
      >
        <canvas ref={canvasRef} data-ready={scene ? "" : undefined} />
      </div>
      {/* A fixed camera of the workbench neither zooms nor turns, and nobody drives there. */}
      {scene && start === null && (
        <>
          <ZoomControls scene={scene} limit={zoomLimit} />
          <PlayButton scene={scene} playing={playing} blocked={playBlocked} onPlaying={onPlaying} />
        </>
      )}
    </>
  );
}
