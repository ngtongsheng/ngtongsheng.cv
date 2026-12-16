"use client";

import { useEffect, useRef, useState } from "react";
import { siteConfig } from "@/config/site";

// Background only: barely there under reading and chatting.
const MUSIC_VOLUME = 0.01;
const FIRST_TOUCH = ["pointerdown", "keydown"] as const;

function playTrack(audioRef: { current: HTMLAudioElement | null }) {
  if (!audioRef.current) {
    const audio = new Audio(siteConfig.musicTrack);
    audio.loop = true;
    audio.volume = MUSIC_VOLUME;
    audioRef.current = audio;
  }
  // A missing or unplayable file just stays silent; there is nothing to show the visitor.
  audioRef.current.play().catch(() => {});
}

/**
 * Browsers block sound until the visitor interacts, so the music starts on their first click or key press anywhere.
 * The button only mutes. A first press on the button itself counts as muting, so the music never starts.
 */
export function MusicButton() {
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (siteConfig.musicTrack === "") return;
    function start(event: Event) {
      stopListening();
      if (mutedRef.current) return;
      if (
        event.target instanceof Node &&
        buttonRef.current?.contains(event.target)
      )
        return;
      playTrack(audioRef);
    }
    function stopListening() {
      for (const type of FIRST_TOUCH) window.removeEventListener(type, start);
    }
    for (const type of FIRST_TOUCH) window.addEventListener(type, start);
    return () => {
      stopListening();
      audioRef.current?.pause();
    };
  }, []);

  if (siteConfig.musicTrack === "") return null;

  function toggle() {
    const next = !muted;
    mutedRef.current = next;
    setMuted(next);
    if (next) audioRef.current?.pause();
    else playTrack(audioRef);
  }

  return (
    <button
      ref={buttonRef}
      type="button"
      className="music"
      onClick={toggle}
      aria-pressed={muted}
      aria-label={muted ? "Unmute music" : "Mute music"}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" />
        {muted ? (
          <path d="M16 9.5l5 5M21 9.5l-5 5" />
        ) : (
          <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
        )}
      </svg>
    </button>
  );
}
