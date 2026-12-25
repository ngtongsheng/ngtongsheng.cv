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
  gl.framebufferTexture2D(
    gl.FRAMEBUFFER,
    gl.COLOR_ATTACHMENT0,
    gl.TEXTURE_2D,
    picture,
    0,
  );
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
    if (!canvas || !canDrawLight()) return;
    const abort = new AbortController();
    let started: CornerScene | null = null;
    const end = () => {
      canvas.removeEventListener("webglcontextlost", onLost);
      abort.abort();
      started?.dispose();
      started = null;
    };
    // The graphics card gave up on the page. The plain backdrop takes over for the rest of the visit.
    const onLost = () => {
      console.warn("The scene lost its graphics context and ended");
      end();
      setScene(null);
    };
    canvas.addEventListener("webglcontextlost", onLost);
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
    return end;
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
