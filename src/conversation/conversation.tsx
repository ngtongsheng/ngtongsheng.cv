"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { siteConfig } from "@/config/site";
import { SceneCanvas } from "@/scene/scene-canvas";
import { JobPostUpload } from "./job-post-upload";
import { MessageText } from "./message-text";
import { runBotCheck } from "./turnstile";
import { type CompanyContext, HEADLINE, welcomeText } from "./welcome";

type Message = {
  id: number;
  from: "visitor" | "guide";
  text: string;
  /** Fixed and visitor text is shown as typed; only model answers are read as markdown. */
  markdown: boolean;
};

const MAX_MESSAGE_LENGTH = 2000;
const WELCOME_ID = 0;

/** Plain text as typed, except the headline in the welcome, which is bold. */
function PlainText({ message }: { message: Message }) {
  if (message.id !== WELCOME_ID) return <p>{message.text}</p>;
  const [before, after] = message.text.split(HEADLINE);
  return (
    <p>
      {before}
      <strong>{HEADLINE}</strong>
      {after}
    </p>
  );
}

/** Keeps the newest words in view in the scrolling list. The welcome alone is read from its first line. */
function showNewestWords(list: HTMLElement) {
  list.scrollTop = list.childElementCount > 1 ? list.scrollHeight : 0;
}

/** Fills the answer's bubble until its first words arrive. The words are for screen readers. */
function Waiting() {
  return (
    <p className="waiting">
      <span>Writing an answer</span>
    </p>
  );
}

function BubbleText({ message }: { message: Message }) {
  if (!message.markdown) return <PlainText message={message} />;
  return message.text === "" ? <Waiting /> : <MessageText text={message.text} />;
}

function bubbleClass(message: Message): string {
  return message.from === "visitor" ? "bubble asked" : "bubble";
}

const FAILURE_TEXT = `Something went wrong and I could not answer. Please try again in a moment, or write to ${siteConfig.contactEmail}.`;
const BUSY_TEXT = "I am still answering the last question. Please wait a moment.";

const VERIFY_TEXT = "Please confirm you are a person to keep talking.";
// Refusals whose plain text the server writes for the visitor: limits, daily cap, bot check and PDF problems.
const PLAIN_REFUSALS = new Set([401, 403, 413, 415, 422, 429, 503]);

function hasErrorText(body: unknown): body is { error: string } {
  return typeof body === "object" && body !== null && "error" in body && typeof body.error === "string";
}

async function refusalText(response: Response): Promise<string> {
  if (!PLAIN_REFUSALS.has(response.status)) return FAILURE_TEXT;
  const body: unknown = await response.json().catch(() => null);
  return hasErrorText(body) ? body.error : FAILURE_TEXT;
}

function postJson(url: string, body: unknown, signal: AbortSignal) {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
}

/** The company link's route segments; the server looks the company up again from them. */
type CompanyLinkParams = { company: string; role: string };

/** Sends one visitor turn; called again with the same content after a bot check. */
type SendTurn = (signal: AbortSignal) => Promise<Response>;

const sendQuestion =
  (message: string): SendTurn =>
  (signal) =>
    postJson("/api/conversation", { message }, signal);

// The file is sent as is; the server reads only its text and never keeps it.
const sendJobPost =
  (file: File): SendTurn =>
  (signal) =>
    fetch("/api/job-post", {
      method: "POST",
      headers: { "Content-Type": "application/pdf" },
      body: file,
      signal,
    });

/** Whether this page load already has its own conversation on the server. */
type PageSession = { started: boolean };

// The bot check runs when the visitor first sends a message on this page, and again whenever the server asks.
// The first one starts a new conversation, so the model only remembers what this page shows.
async function startSession(
  botCheckBox: HTMLElement,
  signal: AbortSignal,
  link: CompanyLinkParams | undefined,
  session: PageSession,
): Promise<string | null> {
  const token = await runBotCheck(botCheckBox);
  if (token === null) return VERIFY_TEXT;
  const response = await postJson("/api/session", { token, link, newConversation: !session.started }, signal);
  if (response.ok) session.started = true;
  return response.ok ? null : refusalText(response);
}

/**
 * Sends the visitor turn and hands the answer text to onText as it streams in.
 * Resolves with a plain failure message to show instead, or null when the answer arrived.
 */
async function streamAnswer(
  send: SendTurn,
  onText: (text: string) => void,
  signal: AbortSignal,
  botCheckBox: HTMLElement,
  link: CompanyLinkParams | undefined,
  session: PageSession,
): Promise<string | null> {
  try {
    if (!session.started) {
      const failure = await startSession(botCheckBox, signal, link, session);
      if (failure !== null) return failure;
    }
    let response = await send(signal);
    if (response.status === 401) {
      const failure = await startSession(botCheckBox, signal, link, session);
      if (failure !== null) return failure;
      response = await send(signal);
    }
    if (response.status === 409) return BUSY_TEXT;
    if (!response.ok || !response.body) return refusalText(response);
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      text += value;
      onText(text);
    }
    return text === "" ? FAILURE_TEXT : null;
  } catch {
    return signal.aborted ? null : FAILURE_TEXT;
  }
}

export function Conversation({ company }: { company?: CompanyContext & { link: CompanyLinkParams } }) {
  const [messages, setMessages] = useState<Message[]>(() => [
    {
      id: WELCOME_ID,
      from: "guide",
      text: welcomeText(company),
      markdown: false,
    },
  ]);
  const [draft, setDraft] = useState("");
  const [answering, setAnswering] = useState(false);
  const [playing, setPlaying] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const botCheckRef = useRef<HTMLDivElement>(null);
  const stopStream = useRef<AbortController | null>(null);
  const nextId = useRef(1);
  const session = useRef<PageSession>({ started: false });

  useEffect(() => {
    const list = listRef.current;
    if (list && messages.length > 0) showNewestWords(list);
  }, [messages]);

  // Also when the list itself shrinks, as it does when a screen keyboard opens.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const observer = new ResizeObserver(() => showNewestWords(list));
    observer.observe(list);
    return () => observer.disconnect();
  }, []);

  useEffect(() => () => stopStream.current?.abort(), []);

  function showGuideText(text: string) {
    const id = nextId.current;
    nextId.current += 1;
    setMessages((current) => [...current, { id, from: "guide", text, markdown: false }]);
  }

  // Shows the visitor turn, then streams the answer into the bubble after it.
  function startTurn(visitorText: string, send: SendTurn): boolean {
    const botCheckBox = botCheckRef.current;
    if (answering || !botCheckBox) return false;
    const answerId = nextId.current + 1;
    setMessages((current) => [
      ...current,
      {
        id: nextId.current,
        from: "visitor",
        text: visitorText,
        markdown: false,
      },
      { id: answerId, from: "guide", text: "", markdown: true },
    ]);
    nextId.current += 2;
    setAnswering(true);
    const controller = new AbortController();
    stopStream.current = controller;
    const updateAnswer = (changes: Partial<Message>) =>
      setMessages((current) =>
        current.map((message) => (message.id === answerId ? { ...message, ...changes } : message)),
      );
    void streamAnswer(
      send,
      (text) => updateAnswer({ text }),
      controller.signal,
      botCheckBox,
      company?.link,
      session.current,
    ).then((failure) => {
      if (controller.signal.aborted) return;
      if (failure !== null) updateAnswer({ text: failure, markdown: false });
      setAnswering(false);
    });
    return true;
  }

  function ask(event: FormEvent) {
    event.preventDefault();
    const question = draft.trim();
    if (question === "" || !startTurn(question, sendQuestion(question))) return;
    setDraft("");
    // Closes a screen keyboard. A fine pointer keeps the focus, so keyboard users keep their place.
    if (window.matchMedia("(pointer: coarse)").matches) {
      inputRef.current?.blur();
    }
  }

  function uploadJobPost(file: File) {
    startTurn(`Job post: ${file.name}`, sendJobPost(file));
  }

  return (
    <>
      <SceneCanvas
        answering={answering}
        cafeSign={company?.company ?? null}
        playing={playing}
        playBlocked={answering && messages.at(-1)?.text === ""}
        onPlaying={setPlaying}
      />
      {/* Folded away in globals.css, but still there: an answer goes on streaming into it. */}
      <section className="talk" inert={playing}>
        <div ref={listRef} className="messages" role="log" aria-live="polite" aria-label="Conversation">
          {messages.map((message) => (
            <div key={message.id} className={bubbleClass(message)}>
              <BubbleText message={message} />
            </div>
          ))}
        </div>
        <div ref={botCheckRef} className="bot-check" />
        <form onSubmit={ask}>
          {/* Company links already carry their job post, so they get no upload; the server refuses them too. */}
          {company ? null : <JobPostUpload disabled={answering} onChoose={uploadJobPost} onRefuse={showGuideText} />}
          <input
            ref={inputRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={MAX_MESSAGE_LENGTH}
            placeholder="Ask anything about Tong Sheng"
            aria-label="Your question"
            autoComplete="off"
          />
          {/* aria-disabled, so that it keeps the focus while an answer streams; ask() then does nothing. */}
          <button type="submit" className="send" aria-disabled={answering} aria-label="Send" title="Send">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 19V6M6 11.5L12 5.5l6 6" />
            </svg>
          </button>
        </form>
      </section>
      {/* Outside .talk: it has its own row in the page's grid. */}
      <p className="notice">Conversations are saved for 90 days and handled by an AI provider.</p>
    </>
  );
}
