import { useEffect } from "react";
import type { CornerScene } from "./create-scene";

/** Beside the zoom buttons. While playing it is the way out, and so is Escape. */
export function PlayButton({
  scene,
  playing,
  onPlaying,
}: {
  scene: CornerScene;
  playing: boolean;
  onPlaying(playing: boolean): void;
}) {
  useEffect(() => {
    if (!playing) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      scene.stopPlaying();
      onPlaying(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [scene, playing, onPlaying]);

  if (playing)
    return (
      <button
        type="button"
        className="play leave"
        aria-keyshortcuts="Escape"
        onClick={() => {
          scene.stopPlaying();
          onPlaying(false);
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
        Leave
      </button>
    );
  return (
    <button
      type="button"
      className="play"
      onClick={() => {
        scene.play();
        onPlaying(true);
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M8 5v14l11-7z" />
      </svg>
      Play
    </button>
  );
}
