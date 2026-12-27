"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { SceneCanvas } from "@/scene/scene-canvas";

/** How long the scene behaves as if an answer were streaming. */
const PRETEND_ANSWER_MS = 5000;

/**
 * The chat box as the home page lays it out, with the same class names. It sends nothing: Enter
 * only shows the answering motion. It imports nothing from the conversation, so that the workbench changes nothing the home page downloads.
 */
export function PreviewTalk({ cafeSign, view }: { cafeSign: string | null; view: string | null }) {
  const [answering, setAnswering] = useState(false);
  const [playing, setPlaying] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!answering) return;
    const timer = setTimeout(() => setAnswering(false), PRETEND_ANSWER_MS);
    return () => clearTimeout(timer);
  }, [answering]);

  function ask(event: FormEvent) {
    event.preventDefault();
    const input = inputRef.current;
    if (!input || answering) return;
    setAnswering(true);
    input.value = "";
  }

  return (
    <>
      <SceneCanvas answering={answering} cafeSign={cafeSign} start={view} playing={playing} onPlaying={setPlaying} />
      <section className="talk" inert={playing}>
        <div className="messages" role="log" aria-live="polite" aria-label="Conversation">
          <div className="bubble">
            <p>
              Hi, I'm the AI guide to Tong Sheng, a{" "}
              <strong>Staff Engineer for Agentic Engineering, AI Automation & Internal Platforms</strong>. Ask me
              anything about what he's built and how he works, or paste a job post and I'll tell you honestly how well
              he fits.
            </p>
          </div>
        </div>
        <div className="bot-check" />
        <form onSubmit={ask}>
          <input type="file" hidden />
          <button
            type="button"
            className="job-post-upload"
            disabled={answering}
            aria-label="Upload a job post PDF"
            title="Upload a job post PDF"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
              <path d="M14 3v5h5M12 18v-6M9 15l3-3 3 3" />
            </svg>
          </button>
          <input
            ref={inputRef}
            placeholder="Ask anything about Tong Sheng"
            aria-label="Your question"
            autoComplete="off"
          />
          <button type="submit" className="send" aria-disabled={answering} aria-label="Send" title="Send">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 19V6M6 11.5L12 5.5l6 6" />
            </svg>
          </button>
        </form>
      </section>
      <p className="notice">Preview: nothing you type here is sent or saved, and nothing answers.</p>
    </>
  );
}
