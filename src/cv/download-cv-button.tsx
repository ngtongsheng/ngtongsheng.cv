"use client";

import { useState } from "react";

const DEFAULT_CV_URL = "/api/cv";
const DEFAULT_FILENAME = "Tong-Sheng-Ng-CV.pdf";
// Longer than the server's 15-second model limit plus rendering, so only a stuck network ends up here.
const REQUEST_TIMEOUT_MS = 30_000;

/** The company link's route segments; the server looks the company up again from them. */
type CompanyLinkParams = { company: string; role: string };

function saveFile(href: string, filename: string): void {
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
}

function filenameOf(response: Response): string {
  return (
    /filename="([^"]+)"/.exec(
      response.headers.get("content-disposition") ?? "",
    )?.[1] ?? DEFAULT_FILENAME
  );
}

/**
 * Asks for the tailored CV and saves it. The server already falls back to the default on any failure, so the only
 * failure left here is the network or the server itself, which saves the default CV instead. Never shows an error.
 */
async function downloadCv(link: CompanyLinkParams | undefined): Promise<void> {
  try {
    const response = await fetch(DEFAULT_CV_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(link ? { link } : {}),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (
      !response.ok ||
      response.headers.get("content-type") !== "application/pdf"
    ) {
      throw new Error("No PDF");
    }
    const url = URL.createObjectURL(await response.blob());
    saveFile(url, filenameOf(response));
    // Revoked on the next task, after the browser has started the download.
    setTimeout(() => URL.revokeObjectURL(url));
  } catch {
    saveFile(DEFAULT_CV_URL, DEFAULT_FILENAME);
  }
}

export function DownloadCvButton({ link }: { link?: CompanyLinkParams }) {
  const [preparing, setPreparing] = useState(false);

  async function download() {
    setPreparing(true);
    await downloadCv(link);
    setPreparing(false);
  }

  return (
    <button
      type="button"
      className="cv-download"
      onClick={download}
      disabled={preparing}
      aria-live="polite"
    >
      {preparing ? "Preparing…" : "Download CV"}
    </button>
  );
}
