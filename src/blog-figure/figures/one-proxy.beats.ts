// When things happen in the overview figure, and what the camera shows. No DOM here, so Node can read it too.
import type { Area, CameraFrame } from "../camera.ts";
import { spokenIn } from "../script.ts";
import { timing } from "./one-proxy.timing.ts";

const spoken = spokenIn(timing);

/** When each box starts to draw itself, by its first text. */
export const boxStarts = {
  "Any user": 0,
  "On the laptop": spoken("person"),
  "Agent host": spoken("agent host"),
  Skills: spoken("skills"),
  "Guard hooks": spoken("guard hooks"),
  "Internal CLI": spoken("internal CLI"),
  "Credential proxy": spoken("credential proxy"),
  "Scope check": spoken("scope"),
  "Method check": spoken("method"),
  "Upstream credential": spoken("upstream credential"),
  "Company systems": spoken("company system"),
  "Code host": spoken("code host"),
  Ticketing: spoken("ticketing"),
  n8n: spoken("n8n"),
  "BI tool": spoken("BI tool"),
  Zendesk: spoken("Zendesk"),
  "LLM gateway": spoken("LLM gateway"),
  Denied: spoken("denied"),
  "PII scrubber": spoken("PII scrubber"),
};

/** In the order of the arrows in the figure. */
export const arrowStarts = [
  { name: "asks", at: spoken("asks") },
  { name: "host to CLI", at: spoken("calls") },
  { name: "token", at: spoken("token") },
  { name: "calls", at: spoken("reach") },
  { name: "raw reply", at: spoken("raw reply") },
  { name: "scrubbed reply", at: spoken("scrubbed reply") },
];

const area = (x: number, y: number, width: number, height: number): Area => ({ x, y, width, height });
/** The camera sets off a little early, so that it is there when the word is said. */
const before = (time: number) => time - 0.6;

export const wideFrames: CameraFrame[] = [
  { at: 0, area: area(-40, 120, 270, 200) },
  { at: before(spoken("asks")), area: area(0, 80, 400, 320) },
  { at: before(spoken("skills")), area: area(195, 175, 205, 150) },
  { at: before(spoken("internal CLI")), area: area(360, 140, 200, 160) },
  { at: before(spoken("token")), area: area(410, 50, 490, 250) },
  { at: before(spoken("scope")), area: area(640, 85, 250, 125) },
  { at: before(spoken("method")), area: area(640, 185, 250, 125) },
  { at: before(spoken("upstream credential")), area: area(640, 285, 250, 125) },
  { at: before(spoken("reach")), area: area(640, 50, 560, 310) },
  { at: before(spoken("code host")), area: area(950, 50, 250, 345) },
  { at: before(spoken("each reply")), area: area(400, 50, 800, 440) },
  { at: before(spoken("every call goes")), area: area(630, 50, 280, 440) },
  { at: before(spoken("sends a call")), area: area(640, 50, 560, 440) },
  { at: before(spoken("LLM gateway")), area: area(950, 390, 250, 95) },
  { at: before(spoken("cannot place")), area: area(640, 390, 260, 95) },
  { at: before(spoken("raw reply")), area: area(640, 390, 560, 250) },
  { at: before(spoken("PII scrubber")), area: area(630, 525, 280, 120) },
  { at: before(spoken("scrubbed reply")), area: area(410, 150, 500, 490) },
  { at: before(spoken("so every call")), area: area(0, 0, 1200, 660), seconds: 2 },
];
