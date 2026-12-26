import type { FigureSource } from "./figures.ts";
import { type Draw, openStage, type Stage } from "./stage.ts";

export type PlayerState = {
  playing: boolean;
  /** `null`: at rest, with the still figure on the page. */
  time: number | null;
  failed: "sound" | "picture" | null;
};
export type Player = { toggle(): void; seek(time: number): void; close(): void };

export const atRest: PlayerState = { playing: false, time: null, failed: null };

/** Plays one figure in its frame. The sound is the clock: the picture only ever shows the sound's current time. */
export function createPlayer(frame: HTMLElement, figure: FigureSource, report: (state: PlayerState) => void): Player {
  const audio = document.createElement("audio");
  audio.preload = "none";
  audio.src = figure.voice;
  // In the document, so that the music button hears it play.
  frame.parentElement?.append(audio);

  let draw: Draw | null = null;
  let stage: Stage | null = null;
  let active = false;
  /** Where to start once the sound has loaded far enough to be moved. */
  let wanted = 0;
  let nextFrame = 0;

  const loaded = () => audio.readyState >= HTMLMediaElement.HAVE_METADATA;

  function update() {
    if (!active) return;
    const time = loaded() ? Math.min(audio.currentTime, figure.timing.length) : wanted;
    if (!stage && draw && loaded()) stage = openStage(frame, draw);
    stage?.seek(time);
    report({ playing: !audio.paused, time, failed: null });
  }
  function run() {
    cancelAnimationFrame(nextFrame);
    update();
    if (active && !audio.paused) nextFrame = requestAnimationFrame(run);
  }
  function rest(failed: PlayerState["failed"]) {
    if (!active) return;
    active = false;
    cancelAnimationFrame(nextFrame);
    audio.pause();
    stage?.close();
    stage = null;
    wanted = 0;
    if (loaded()) audio.currentTime = 0;
    report({ ...atRest, failed });
  }
  function activate() {
    active = true;
    if (audio.error) audio.load();
    if (draw) return;
    figure.load().then(
      (code) => {
        draw = code.draw;
        update();
      },
      () => rest("picture"),
    );
  }

  const listening = new AbortController();
  const { signal } = listening;
  audio.addEventListener("play", run, { signal });
  audio.addEventListener("pause", update, { signal });
  audio.addEventListener("seeking", update, { signal });
  audio.addEventListener("ended", () => rest(null), { signal });
  audio.addEventListener("error", () => rest("sound"), { signal });
  audio.addEventListener(
    "loadedmetadata",
    () => {
      if (wanted > 0) audio.currentTime = wanted;
      update();
    },
    { signal },
  );
  // Media events do not bubble, but they can be caught on the way down. Two voices at once help nobody.
  const pauseForOther = (event: Event) => {
    if (event.target !== audio) audio.pause();
  };
  document.addEventListener("play", pauseForOther, { capture: true, signal });
  window.addEventListener("pagehide", () => audio.pause(), { signal });

  return {
    toggle() {
      if (!audio.paused) {
        audio.pause();
        return;
      }
      activate();
      // Right here in the click: Safari refuses sound that starts any later.
      audio.play().catch((error: unknown) => {
        // A pause before the sound has started ends the wait this way.
        if (error instanceof DOMException && error.name === "AbortError") return;
        rest("sound");
      });
    },
    seek(time) {
      activate();
      wanted = time;
      if (loaded()) audio.currentTime = time;
      else if (audio.networkState !== HTMLMediaElement.NETWORK_LOADING) {
        audio.preload = "auto";
        audio.load();
      }
      update();
    },
    close() {
      listening.abort();
      rest(null);
      audio.remove();
    },
  };
}
