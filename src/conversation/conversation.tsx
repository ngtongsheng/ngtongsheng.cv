"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { siteConfig } from "@/config/site";
import type { ViewName } from "@/scene/camera";
import { SceneCanvas } from "@/scene/scene-canvas";
import { viewForMessage } from "@/scene/topics";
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

function bubbleClass(message: Message): string {
  return message.from === "visitor" ? "bubble asked" : "bubble";
}

const FAILURE_TEXT = `Something went wrong and I could not answer. Please try again in a moment, or write to ${siteConfig.contactEmail}.`;
const BUSY_TEXT =
  "I am still answering the last question. Please wait a moment.";

const VERIFY_TEXT = "Please confirm you are a person to keep talking.";
// Refusals whose plain text the server writes for the visitor: limits, daily cap, bot check and PDF problems.
const PLAIN_REFUSALS = new Set([401, 403, 413, 415, 422, 429, 503]);

function hasErrorText(body: unknown): body is { error: string } {
  return (
    typeof body === "object" &&
    body !== null &&
    "error" in body &&
    typeof body.error === "string"
  );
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
  const response = await postJson(
    "/api/session",
    { token, link, newConversation: !session.started },
    signal,
  );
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
    const reader = response.body
      .pipeThrough(new TextDecoderStream())
      .getReader();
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

export function Conversation({
  company,
}: {
  company?: CompanyContext & { link: CompanyLinkParams };
}) {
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
  // Where the camera was last sent; null until a question names a place, so the opening plays out.
  const [view, setView] = useState<ViewName | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const botCheckRef = useRef<HTMLDivElement>(null);
  const stopStream = useRef<AbortController | null>(null);
  const nextId = useRef(1);
  const session = useRef<PageSession>({ started: false });

  // Keep the newest words in view while the list scrolls inside its own box.
  useEffect(() => {
    const list = listRef.current;
    if (list && messages.length > 0) list.scrollTop = list.scrollHeight;
  }, [messages]);

  useEffect(() => () => stopStream.current?.abort(), []);

  function showGuideText(text: string) {
    const id = nextId.current;
    nextId.current += 1;
    setMessages((current) => [
      ...current,
      { id, from: "guide", text, markdown: false },
    ]);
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
        current.map((message) =>
          message.id === answerId ? { ...message, ...changes } : message,
        ),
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
    // Moves on sending, not on the answer, so it moves when the server refuses too.
    const topic = viewForMessage(question);
    if (topic) setView(topic);
    // Closes a screen keyboard. A fine pointer keeps the focus, so keyboard users keep their place.
    if (window.matchMedia("(pointer: coarse)").matches) {
      inputRef.current?.blur();
    }
  }

  function uploadJobPost(file: File) {
    if (startTurn(`Job post: ${file.name}`, sendJobPost(file))) {
      setView("workshop");
    }
  }

  return (
    <>
      <SceneCanvas
        answering={answering}
        cafeSign={company?.company ?? null}
        view={view}
      />
      <section className="talk">
        <div
          ref={listRef}
          className="messages"
          role="log"
          aria-live="polite"
          aria-label="Conversation"
        >
          {messages.map((message) => (
            <div key={message.id} className={bubbleClass(message)}>
              {message.markdown ? (
                <MessageText text={message.text} />
              ) : (
                <PlainText message={message} />
              )}
            </div>
          ))}
        </div>
        <div ref={botCheckRef} className="bot-check" />
        <form onSubmit={ask}>
          {/* Company links already carry their job post, so they get no upload; the server refuses them too. */}
          {company ? null : (
            <JobPostUpload
              disabled={answering}
              onChoose={uploadJobPost}
              onRefuse={showGuideText}
            />
          )}
          <input
            ref={inputRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={MAX_MESSAGE_LENGTH}
            placeholder="Ask anything about Tong Sheng"
            aria-label="Your question"
            autoComplete="off"
          />
        </form>
      </section>
      {/* Outside .talk: its transform would pin a fixed child to the conversation instead of the page. */}
      <p className="notice">
        Conversations are saved for 90 days and handled by an AI provider.
      </p>
    </>
  );
}
