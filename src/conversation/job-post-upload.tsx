"use client";

import { type ChangeEvent, useRef } from "react";

// Mirrors the server limit so an oversized file is refused without uploading it; the server still checks.
const MAX_JOB_POST_BYTES = 2 * 1024 * 1024;
const TOO_LARGE_TEXT =
  "That PDF is over 2 MB. Please choose a smaller file or paste the job post instead.";

/** Small icon button beside the question box that picks a PDF job post. */
export function JobPostUpload({
  disabled,
  onChoose,
  onRefuse,
}: {
  disabled: boolean;
  onChoose: (file: File) => void;
  onRefuse: (text: string) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Cleared so choosing the same file again still fires a change.
    event.target.value = "";
    if (!file) return;
    if (file.size > MAX_JOB_POST_BYTES) onRefuse(TOO_LARGE_TEXT);
    else onChoose(file);
  }

  return (
    <>
      <input
        ref={fileInput}
        type="file"
        accept="application/pdf,.pdf"
        onChange={choose}
        hidden
      />
      <button
        type="button"
        className="job-post-upload"
        onClick={() => fileInput.current?.click()}
        disabled={disabled}
        aria-label="Upload a job post PDF"
        title="Upload a job post PDF"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
          <path d="M14 3v5h5M12 18v-6M9 15l3-3 3 3" />
        </svg>
      </button>
    </>
  );
}
