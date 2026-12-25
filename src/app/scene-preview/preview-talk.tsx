"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { SceneCanvas } from "@/scene/scene-canvas";
import { viewForMessage } from "@/scene/topics";
import styles from "./preview-talk.module.css";

/** How long the scene behaves as if an answer were streaming. */
const PRETEND_ANSWER_MS = 5000;

/**
 * The chat box as the home page lays it out, with the same class names. It sends nothing: Enter
 * only shows the answering motion and takes the camera to the place the question is about. It imports
 * nothing from the conversation, so that the home page's script files stay as they are.
 */
export function PreviewTalk({
  cafeSign,
  view: start,
}: {
  cafeSign: string | null;
  view: string | null;
}) {
  const [answering, setAnswering] = useState(false);
  const [view, setView] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!answering) return;
    const timer = setTimeout(() => setAnswering(false), PRETEND_ANSWER_MS);
    return () => clearTimeout(timer);
  }, [answering]);

  function ask(event: FormEvent) {
    event.preventDefault();
    const input = inputRef.current;
    if (!input) return;
    setAnswering(true);
    const topic = viewForMessage(input.value);
    if (topic) setView(topic);
    input.value = "";
    // The backdrop stays blurred while the box has the focus.
    input.blur();
  }

  return (
    <>
      <SceneCanvas
        answering={answering}
        cafeSign={cafeSign}
        start={start}
        view={view}
      />
      <section className="talk">
        <div className="messages">
          <div className="bubble">
            <p>
              Hi, I'm the AI guide to Tong Sheng. Ask me anything about what
              he's built and how he works.
            </p>
          </div>
        </div>
        <form onSubmit={ask}>
          <button
            type="button"
            className="job-post-upload"
            disabled={answering}
            aria-label="Upload a job post PDF"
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
        </form>
      </section>
      <p className={`notice ${styles.note}`}>
        Preview: nothing you type here is sent or saved.
      </p>
    </>
  );
}
