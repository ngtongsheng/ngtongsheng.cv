import { useEffect, useRef } from "react";
import type { CornerScene } from "./create-scene";
import { DriveStick } from "./play/drive-stick";

/** Bottom right on a wide screen, under the top row on a narrower one, not shown on a phone. While playing: the way out, which Escape is too, and what to drive with. */
export function PlayButton({
  scene,
  playing,
  blocked,
  onPlaying,
}: {
  scene: CornerScene;
  playing: boolean;
  /** A question waits for its first words; a bot check may need a click in the chat just then. */
  blocked: boolean;
  onPlaying(playing: boolean): void;
}) {
  useEffect(() => {
    if (!playing) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      // By its place on the keyboard, like the keys that drive.
      if (event.code === "KeyR") scene.backToRoad();
      if (event.key !== "Escape") return;
      scene.stopPlaying();
      onPlaying(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [scene, playing, onPlaying]);

  const playRef = useRef<HTMLButtonElement>(null);
  const wasPlaying = useRef(playing);
  // Back where the visitor started from, however play ended.
  useEffect(() => {
    if (wasPlaying.current && !playing) playRef.current?.focus({ preventScroll: true });
    wasPlaying.current = playing;
  }, [playing]);

  if (playing)
    return (
      <>
        <button
          key="leave"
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
        <button key="back" type="button" className="play back" aria-keyshortcuts="R" onClick={() => scene.backToRoad()}>
          Back to the road
        </button>
        <DriveStick key="stick" />
      </>
    );
  return (
    <button
      key="play"
      ref={playRef}
      type="button"
      className="play"
      // Not disabled: the button keeps the focus.
      aria-disabled={blocked}
      onClick={() => {
        if (blocked) return;
        scene.play();
        onPlaying(true);
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {/* A game controller: a triangle reads as playing music. */}
        <path d="M7 6h10a5 5 0 0 1 5 5l.5 5a2.7 2.7 0 0 1-4.6 2.3L15.500 16h-7l-2.4 2.3A2.7 2.7 0 0 1 1.500 16L2 11a5 5 0 0 1 5-5z" />
        <path d="M8 9v4M6 11h4M15 12h.01M18 10h.01" />
      </svg>
      Play
    </button>
  );
}
