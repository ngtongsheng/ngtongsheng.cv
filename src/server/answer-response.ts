import "server-only";
import { after } from "next/server";
import { siteConfig } from "@/config/site";
import type { AnswerOutcome, Refusal } from "./conversation";
import { reply } from "./request-guard";

export const VERIFY_TEXT = "Please confirm you are a person to keep talking.";
export const NO_IP_TEXT =
  "I could not check your connection. Please try again in a moment.";
export const FAILURE_TEXT = `Something went wrong and I could not answer. Please try again in a moment, or write to ${siteConfig.contactEmail}.`;

// `verify` tells the client to run the bot check and send the message again.
const refusals: Record<
  Refusal,
  { status: number; text: string; verify?: true }
> = {
  "verify-again": { status: 401, text: VERIFY_TEXT, verify: true },
  "conversation-full": {
    status: 429,
    text: `That is as many questions as one conversation can take. Please write to ${siteConfig.contactEmail} to keep talking.`,
  },
  "visitor-day": {
    status: 429,
    text: `That is all the questions I can take from you today. Please come back tomorrow, or write to ${siteConfig.contactEmail}.`,
  },
  "daily-cap": {
    status: 503,
    text: `I have answered all the questions I can for today. Please come back tomorrow, or write to ${siteConfig.contactEmail}.`,
  },
};

/** The response for an answered visitor turn, typed or uploaded: the streamed answer or a plain refusal. */
export function answerResponse(outcome: AnswerOutcome): Response {
  if (outcome.kind === "busy") {
    return reply(409, "Still answering the previous question");
  }
  if (outcome.kind === "refused") {
    const { status, text, verify } = refusals[outcome.reason];
    return reply(status, text, verify ? { verify } : {});
  }
  // Keeps the function alive until the cost is settled, even when the visitor closes the page mid-answer.
  after(() => outcome.finished);
  return new Response(outcome.stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
