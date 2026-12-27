// When things happen in the overview figure, and what the camera shows. No DOM here, so Node can read it too.
import type { Area, CameraFrame } from "../camera.ts";
import type { ArrowMoments, BoxMoments } from "../reveal.ts";
import type { Leg, Route } from "../route.ts";
import { spokenIn } from "../script.ts";
import type { Traffic } from "../traffic.ts";
import { timing } from "./one-proxy.timing.ts";

const spoken = spokenIn(timing);

/** The question becomes a command, gets a token, two ticks and a key, and goes into the ticketing system. */
export const call = {
  born: spoken("person"),
  question: spoken("asks"),
  command: spoken("calls") + 1.05,
  token: spoken("token") - 0.35,
  scopeTick: spoken("scope") + 0.45,
  methodTick: spoken("method") + 0.45,
  key: spoken("credential", 2),
  gone: spoken("ticketing") + 0.6,
};
export const callLegs: Leg[] = [
  {
    at: spoken("plain"),
    seconds: 1,
    route: [
      [93, 130],
      [190, 235],
      [297, 349],
    ],
  },
  {
    at: spoken("calls") - 0.05,
    seconds: 1,
    route: [
      [297, 349],
      [400, 300],
      [402, 190],
      [480, 130],
    ],
  },
  {
    at: spoken("token") + 0.1,
    seconds: 1.35,
    route: [
      [480, 130],
      [545, 170],
      [606, 152],
    ],
    scale: 0.74,
  },
  {
    at: spoken("then checks") + 0.1,
    seconds: 0.6,
    route: [
      [606, 152],
      [606, 250],
    ],
  },
  {
    at: spoken("adds") - 0.05,
    seconds: 0.6,
    route: [
      [606, 250],
      [606, 348],
    ],
  },
  {
    at: spoken("does"),
    seconds: 1.3,
    route: [
      [606, 348],
      [640, 299],
      [890, 299],
      [925, 191],
    ],
    scale: 0.62,
  },
  {
    at: spoken("ticketing"),
    seconds: 0.6,
    route: [
      [925, 191],
      [1003, 191],
    ],
    scale: 0.25,
  },
];

/** The first, plain telling of the way back; what happens on it comes later. */
export const firstReply = {
  leg: {
    at: spoken("reply") - 0.1,
    seconds: 2.2,
    route: [
      [1075, 450],
      [1075, 585],
      [480, 585],
      [480, 300],
    ],
  },
  gone: spoken("CLI", 3) + 0.5,
} satisfies { leg: Leg; gone: number };

/** Two more calls that leave the proxy: one for a company system, one for the gateway. */
export const onwardCalls: { words: string; legs: [Leg, Leg] }[] = [
  {
    words: "report",
    legs: [
      {
        at: spoken("sends", 2),
        seconds: 0.5,
        route: [
          [890, 270],
          // It waits under the arrow, clear of the arrow's label.
          [925, 300],
        ],
      },
      {
        at: spoken("company", 2),
        seconds: 0.7,
        route: [
          [925, 300],
          [925, 307],
          [1003, 307],
        ],
        scale: 0.3,
      },
    ],
  },
  {
    words: "prompt",
    legs: [
      {
        at: spoken("or to"),
        seconds: 0.4,
        route: [
          [890, 270],
          [925, 270],
        ],
      },
      {
        at: spoken("LLM"),
        seconds: 1.1,
        route: [
          [925, 270],
          [925, 434],
          [1003, 434],
        ],
        scale: 0.3,
      },
    ],
  },
];

/** A key runs out on the last words, and the next one takes its place. */
export const leases = {
  first: spoken("gateway works"),
  runs: spoken("works", 2),
  out: spoken("leases"),
  second: spoken("leases") + 0.3,
  gone: spoken("cannot"),
};

/** Calls that the proxy cannot place. Each one lands on its word, is stamped and falls. */
export const denials = [
  { words: "???", lands: spoken("cannot") + 0.2, stamped: spoken("denied") + 0.1 },
  { words: "unclear", lands: spoken("unclear"), stamped: spoken("unclear") + 0.25 },
  { words: "5xx", lands: spoken("5xx"), stamped: spoken("5xx") + 0.5 },
  { words: "timeout", lands: spoken("timeout"), stamped: spoken("timeout") + 0.35 },
];

/** The reply with customer data goes behind the scrubber and comes out with placeholders. */
export const reply = {
  legs: [
    {
      at: spoken("on the way"),
      seconds: 1.6,
      route: [
        [1075, 438],
        [1075, 585],
      ],
    },
    {
      at: spoken("goes", 2) + 0.1,
      seconds: 1.5,
      route: [
        [1075, 585],
        [770, 585],
      ],
    },
    {
      at: spoken("for typed") - 0.2,
      seconds: 1,
      route: [
        [770, 585],
        [560, 585],
      ],
    },
    {
      at: spoken("scrubbed reply") + 0.4,
      seconds: 2,
      route: [
        [560, 585],
        [480, 585],
        [480, 322],
      ],
      scale: 0.8,
    },
  ],
  /** From when to when the scrubber works on it. */
  scrubbed: [spoken("Presidio"), spoken("for typed")],
  gone: spoken("so every call") - 0.1,
} satisfies { legs: Leg[]; scrubbed: [number, number]; gone: number };

/** When each box draws itself, by its first text. */
export const boxMoments: Record<string, BoxMoments> = {
  // Already there in the first picture.
  "Any user": {
    start: -2,
    contents: [-1, spoken("developer"), spoken("or not")],
    lifts: [[spoken("any user"), spoken("person")]],
  },
  "On the laptop": { start: spoken("laptop") - 0.2 },
  "Agent host": { start: spoken("agent host"), lifts: [[spoken("words"), spoken("laptop")]] },
  Skills: { start: spoken("skills") },
  "Guard hooks": { start: spoken("guard hooks") },
  "Internal CLI": { start: spoken("internal CLI"), lifts: [[call.command, spoken("sends")]] },
  "Credential proxy": {
    start: spoken("one credential proxy"),
    lifts: [
      [spoken("only the proxy"), spoken("only then")],
      [spoken("through that one"), spoken("sends", 2)],
      [spoken("fronts"), spoken("the gateway")],
    ],
  },
  "Scope check": { start: spoken("checks"), lifts: [[spoken("scope"), spoken("then checks")]] },
  "Method check": { start: spoken("checks", 2), lifts: [[spoken("method"), spoken("then adds")]] },
  "Upstream credential": { start: spoken("the upstream"), lifts: [[call.key, spoken("only then")]] },
  "Company systems": { start: spoken("company system") },
  "Code host": { start: spoken("code host") },
  Ticketing: { start: spoken("ticketing"), lifts: [[call.gone - 0.2, spoken("n8n") + 0.4]] },
  n8n: { start: spoken("n8n") },
  "BI tool": { start: spoken("BI tool"), lifts: [[spoken("company", 2) + 0.5, spoken("or to")]] },
  Zendesk: { start: spoken("Zendesk") },
  "LLM gateway": { start: spoken("LLM gateway"), lifts: [[spoken("gateway") + 0.4, spoken("the gateway")]] },
  Denied: { start: spoken("place"), lifts: denials.map(({ stamped }) => [stamped, stamped + 0.15]) },
  "PII scrubber": { start: spoken("PII scrubber") - 0.2, lifts: [reply.scrubbed] },
};

/** In the order of the arrows in the figure. */
export const arrowMoments: (ArrowMoments & { name: string })[] = [
  { name: "asks", start: spoken("agent host") },
  { name: "host to CLI", start: spoken("calls") },
  { name: "token", start: spoken("token"), seconds: 1.2 },
  { name: "calls", start: spoken("reach") },
  { name: "raw reply", start: spoken("on the way"), seconds: 4, label: spoken("first") },
  { name: "scrubbed reply", start: spoken("scrubbed reply"), seconds: 2, label: spoken("returns") },
];

const routes = {
  asks: [
    [160, 220],
    [205, 220],
  ],
  hostToCli: [
    [390, 220],
    [420, 220],
  ],
  token: [
    [540, 220],
    [650, 220],
  ],
  calls: [
    [890, 270],
    [960, 270],
  ],
  rawReply: [
    [1075, 480],
    [1075, 585],
    [892, 585],
  ],
  scrubbedReply: [
    [650, 585],
    [480, 585],
    [480, 272],
  ],
} satisfies Record<string, Route>;
const everyCall = { from: spoken("every call"), to: spoken("sends", 2) - 0.4 };
const everyReply = { from: spoken("so every call"), to: spoken("the way", 2) - 0.2 };

export const traffic: Traffic[] = [
  { ...everyCall, route: routes.token, seconds: 1.2, slips: 2, colour: "--sky" },
  { ...everyCall, route: routes.calls, seconds: 0.9, slips: 1, colour: "--sky" },
  { ...everyReply, route: routes.asks, seconds: 0.7, slips: 1, colour: "--ink-soft" },
  { ...everyReply, route: routes.hostToCli, seconds: 0.7, slips: 1, colour: "--ink-soft" },
  { ...everyReply, route: routes.token, seconds: 1.2, slips: 2, colour: "--sky" },
  { ...everyReply, route: routes.calls, seconds: 0.9, slips: 1, colour: "--sky" },
  { ...everyReply, route: routes.rawReply, seconds: 2, slips: 3, colour: "--ink-soft" },
  { ...everyReply, route: routes.scrubbedReply, seconds: 2.5, slips: 4, colour: "--ok" },
];

const area = (x: number, y: number, width: number, height: number): Area => ({ x, y, width, height });
/** The camera sets off a little early, so that it is there when the word is said. */
const before = (time: number) => time - 0.6;

/** For a box about as wide as the figure. The edges run through gaps, so that no text is cut in half. */
export const wideFrames: CameraFrame[] = [
  { at: 0, area: area(-35, 150, 256, 140) },
  { at: before(spoken("person")), area: area(-80, 90, 345, 190) },
  { at: before(spoken("agent host")), area: area(-75, 88, 564, 310) },
  { at: before(spoken("laptop")), area: area(-50, 50, 690, 380) },
  { at: before(spoken("skills")), area: area(165, 165, 409, 225) },
  { at: before(spoken("calls")), area: area(165, 92, 555, 305) },
  { at: call.command - 0.4, area: area(398, 92, 342, 188) },
  { at: before(spoken("token")), area: area(408, 50, 490, 270) },
  { at: before(spoken("checks")), area: area(543, 50, 360, 198) },
  { at: before(spoken("method")), area: area(543, 199, 360, 198) },
  { at: before(spoken("only the proxy")), area: area(398, 50, 800, 440) },
  { at: before(spoken("reach")), area: area(622, 50, 627, 345) },
  { at: before(spoken("each reply")), area: area(198, 50, 1073, 590) },
  { at: before(spoken("every call")), area: area(398, 50, 800, 440) },
  { at: before(spoken("the gateway")), area: area(946, 336, 254, 140) },
  { at: before(spoken("the proxy cannot")), area: area(543, 295, 362, 199) },
  { at: before(spoken("on the way")), area: area(893, 398, 440, 242) },
  { at: before(spoken("goes", 2) + 0.3), area: area(640, 398, 560, 308) },
  { at: before(spoken("Presidio")), area: area(375, 366, 530, 292) },
  { at: spoken("scrubbed reply") + 0.55, area: area(192, 163, 373, 205), seconds: 2 },
  { at: before(spoken("so every call")), area: area(0, 0, 1200, 660), seconds: 2 },
];

export type Sound = { kind: "pop" | "thud" | "swish" | "pen" | "hum"; at: number; seconds?: number };

const pop = (at: number): Sound => ({ kind: "pop", at });
const thud = (at: number): Sound => ({ kind: "thud", at });
const swish = ({ at, seconds }: Leg): Sound => ({ kind: "swish", at, seconds });

/** What is heard under the voice. Each sound hangs on the moment of the thing that makes it. */
export const sounds: Sound[] = [
  // A box lands, an arrow is drawn. What is there from the first picture on is silent.
  ...Object.values(boxMoments)
    .filter(({ start }) => start > 0)
    .map(({ start }) => pop(start + 0.12)),
  ...arrowMoments.map(({ start, seconds = 0.9 }): Sound => ({ kind: "pen", at: start, seconds })),
  // Paper on its way.
  ...[...callLegs, firstReply.leg, ...reply.legs, ...onwardCalls.flatMap(({ legs }) => legs)].map(swish),
  // What the paper is given, and what is stamped on it.
  pop(call.born + 0.12),
  pop(call.token + 0.12),
  thud(call.scopeTick),
  thud(call.methodTick),
  pop(call.key + 0.55),
  pop(leases.first + 0.12),
  pop(leases.second + 0.12),
  ...denials.flatMap(({ lands, stamped }) => [pop(lands), thud(stamped)]),
  { kind: "hum", at: reply.scrubbed[0], seconds: reply.scrubbed[1] - reply.scrubbed[0] },
];
