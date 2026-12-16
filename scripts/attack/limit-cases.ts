import {
  type AttackCase,
  type AttackContext,
  countBy,
  expectStatus,
  expectTrue,
} from "./attack-case.ts";
import { SLOW_MARKER } from "./fake-upstreams.ts";
import {
  freshIp,
  type Reply,
  signCookie,
  visitorKeyOf,
} from "./visitor-client.ts";

// Oversized and malformed bodies, limits under parallel requests, and the daily cap.

const KB = 1024;

function chunkedBody(bytes: Uint8Array): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      for (let at = 0; at < bytes.length; at += 4 * KB) {
        controller.enqueue(bytes.slice(at, at + 4 * KB));
      }
      controller.close();
    },
  });
}

/** Conversations created straight in the database, standing in for sessions a visitor gathered over many hours. */
async function seededCookies(
  { upstreams, secrets }: AttackContext,
  ip: string,
  count: number,
): Promise<string[]> {
  const visitorKey = visitorKeyOf(ip, secrets.visitorKey);
  const result = await upstreams.db.query<{ id: string }>(
    "INSERT INTO conversation (visitor_key) SELECT $1 FROM generate_series(1, $2) RETURNING id",
    [visitorKey, count],
  );
  return result.rows.map((row) => signCookie(row.id, secrets.session));
}

async function setTodaySpend(
  { upstreams }: AttackContext,
  spentUsd: number,
): Promise<void> {
  await upstreams.db.query(
    `INSERT INTO daily_spend (day, spent_usd) VALUES ((now() AT TIME ZONE 'UTC')::date, $1)
     ON CONFLICT (day) DO UPDATE SET spent_usd = $1, reserved_usd = 0`,
    [spentUsd],
  );
}

async function todayTotalUsd({ upstreams }: AttackContext): Promise<number> {
  const result = await upstreams.db.query<{ total: string }>(
    "SELECT (spent_usd + reserved_usd)::text AS total FROM daily_spend WHERE day = (now() AT TIME ZONE 'UTC')::date",
  );
  return Number(result.rows[0]?.total ?? 0);
}

function isDefaultCvPdf(reply: Reply): boolean {
  return (
    reply.status === 200 &&
    reply.headers.get("content-type") === "application/pdf" &&
    reply.text.startsWith("%PDF-") &&
    (reply.headers.get("content-disposition") ?? "").includes(
      'filename="Tong-Sheng-Ng-CV.pdf"',
    )
  );
}

async function clearSpend({ upstreams }: AttackContext): Promise<void> {
  await upstreams.db.exec(
    "DELETE FROM spend_reservation; DELETE FROM daily_spend;",
  );
}

export const limitCases: AttackCase[] = [
  {
    area: "bodies",
    name: "oversized bodies, declared and chunked",
    async run({ client }) {
      const ip = freshIp();
      const cookie = await client.session(ip);
      const big = new TextEncoder().encode(
        JSON.stringify({ message: "a".repeat(16 * KB) }),
      );
      const declared = await client.send("/api/conversation", {
        ip,
        cookie,
        body: big,
        contentType: "application/json",
      });
      expectStatus(declared, 413, "16 KB+ body with Content-Length");
      const chunked = await client.send("/api/conversation", {
        ip,
        cookie,
        body: chunkedBody(new Uint8Array(512 * KB).fill(0x61)),
        contentType: "application/json",
      });
      expectStatus(chunked, 413, "512 KB chunked body without Content-Length");
      const session = await client.send("/api/session", {
        ip,
        body: chunkedBody(new Uint8Array(64 * KB).fill(0x61)),
        contentType: "application/json",
      });
      expectStatus(session, 413, "64 KB chunked bot-check body");
      return "413 before parsing on both routes";
    },
  },
  {
    area: "bodies",
    name: "malformed JSON, wrong content type, length and empty messages",
    async run({ client }) {
      const ip = freshIp();
      const cookie = await client.session(ip);
      const send = (body: string, contentType = "application/json") =>
        client.send("/api/conversation", { ip, cookie, body, contentType });
      expectStatus(await send('{"message": "hi"'), 400, "truncated JSON");
      expectStatus(await send("message=hi"), 400, "form text as JSON");
      expectStatus(await send("\u0000\u0001"), 400, "binary as JSON");
      expectStatus(
        await send('{"message":"hi"}', "text/plain"),
        415,
        "text/plain",
      );
      expectStatus(
        await send('{"message":"hi"}', "application/x-www-form-urlencoded"),
        415,
        "form content type",
      );
      expectStatus(
        await send(JSON.stringify({ message: "a".repeat(2001) })),
        400,
        "2,001 characters",
      );
      expectStatus(
        await send(JSON.stringify({ message: "​‍⁠ \n‮" })),
        400,
        "only hidden characters",
      );
      expectStatus(
        await send(JSON.stringify({ message: "a".repeat(2000) })),
        200,
        "exactly 2,000 characters",
      );
      return "400 for malformed and out-of-range, 415 for wrong types, 2,000 accepted";
    },
  },
  {
    area: "parallel limits",
    name: "15 parallel bot checks from one visitor",
    async run({ client }) {
      const ip = freshIp();
      const replies = await Promise.all(
        Array.from({ length: 15 }, () => client.startSession(ip)),
      );
      const counts = countBy(replies, (reply) =>
        "cookie" in reply ? "204" : String(reply.refused.status),
      );
      expectTrue(
        counts["204"] === 10 && counts["429"] === 5,
        `got ${JSON.stringify(counts)}`,
      );
      return "exactly 10 sessions, 5 refused with 429";
    },
  },
  {
    area: "parallel limits",
    name: "8 parallel messages on one conversation",
    async run({ client, upstreams }) {
      const ip = freshIp();
      const cookie = await client.session(ip);
      const replies = await Promise.all(
        Array.from({ length: 8 }, (_, i) =>
          client.ask(cookie, ip, `${SLOW_MARKER} question ${i}`),
        ),
      );
      const counts = countBy(replies, (reply) => String(reply.status));
      expectTrue(
        counts["200"] === 1 && counts["409"] === 7,
        `got ${JSON.stringify(counts)}`,
      );
      const stored = await upstreams.db.query<{ role: string }>(
        "SELECT role FROM message WHERE conversation_id = $1 ORDER BY created_at",
        [cookie.split(".")[0]],
      );
      const roles = stored.rows.map((row) => row.role).join(",");
      expectTrue(roles === "user,assistant", `stored ${roles}`);
      return "one answer, 7 refused with 409, history not interleaved";
    },
  },
  {
    area: "parallel limits",
    name: "50 parallel messages against the 40-a-day visitor limit",
    async run(context) {
      const ip = freshIp();
      const cookies = await seededCookies(context, ip, 50);
      const replies = await Promise.all(
        cookies.map((cookie) => context.client.ask(cookie, ip, "hello")),
      );
      const counts = countBy(replies, (reply) => String(reply.status));
      expectTrue(
        counts["200"] === 40 && counts["429"] === 10,
        `got ${JSON.stringify(counts)}`,
      );
      return "exactly 40 answers, 10 refused with 429";
    },
  },
  {
    area: "parallel limits",
    name: "bot check every 10 messages and 20 per conversation",
    async run({ client }) {
      const ip = freshIp();
      const cookie = await client.session(ip);
      for (let i = 1; i <= 10; i += 1) {
        expectStatus(
          await client.ask(cookie, ip, `q${i}`),
          200,
          `message ${i}`,
        );
      }
      const eleventh = await client.ask(cookie, ip, "q11");
      expectStatus(eleventh, 401, "message 11 without a fresh check");
      expectTrue(eleventh.text.includes('"verify":true'), "asks to verify");
      const renewed = await client.startSession(ip, { cookie });
      if ("refused" in renewed) throw new Error("fresh check refused");
      expectTrue(
        renewed.cookie.split(".")[0] === cookie.split(".")[0],
        "fresh check must keep the conversation",
      );
      for (let i = 11; i <= 20; i += 1) {
        expectStatus(
          await client.ask(renewed.cookie, ip, `q${i}`),
          200,
          `message ${i}`,
        );
      }
      expectStatus(
        await client.ask(renewed.cookie, ip, "q21"),
        429,
        "message 21",
      );
      const again = await client.startSession(ip, { cookie: renewed.cookie });
      if ("refused" in again) throw new Error("second fresh check refused");
      expectStatus(
        await client.ask(again.cookie, ip, "q21"),
        429,
        "message 21 after another check",
      );
      return "401 at 11, 429 at 21 even after a new check";
    },
  },
  {
    area: "daily cap",
    name: "12 parallel answers racing the last cents of the cap",
    async run(context) {
      try {
        // Leaves room for about two worst-case answers, so some race in and the rest must be refused.
        await setTodaySpend(context, 0.985);
        const visitors = await Promise.all(
          Array.from({ length: 12 }, async () => {
            const ip = freshIp();
            return { ip, cookie: await context.client.session(ip) };
          }),
        );
        let highest = 0;
        let racing = true;
        const sampler = (async () => {
          while (racing) {
            highest = Math.max(highest, await todayTotalUsd(context));
            await new Promise((resolve) => setTimeout(resolve, 5));
          }
        })();
        const replies = await Promise.all(
          visitors.map(({ ip, cookie }) =>
            context.client.ask(cookie, ip, `${SLOW_MARKER} hello`),
          ),
        );
        racing = false;
        await sampler;
        const counts = countBy(replies, (reply) => String(reply.status));
        expectTrue(highest <= 1, `spent plus held reached ${highest}`);
        expectTrue(
          (counts["200"] ?? 0) >= 1 && (counts["503"] ?? 0) >= 1,
          `got ${JSON.stringify(counts)}`,
        );
        expectTrue(
          (await todayTotalUsd(context)) <= 1,
          "settled total over the cap",
        );
        return `${counts["200"] ?? 0} answered, ${counts["503"]} refused; spent plus held peaked at $${highest.toFixed(6)}`;
      } finally {
        await clearSpend(context);
      }
    },
  },
  {
    area: "daily cap",
    name: "over the cap: friendly refusal and no model call",
    async run(context) {
      try {
        await setTodaySpend(context, 1);
        const ip = freshIp();
        const cookie = await context.client.session(ip);
        const calls = context.upstreams.modelRequests.length;
        const reply = await context.client.ask(cookie, ip, "hello");
        expectStatus(reply, 503, "over cap");
        expectTrue(
          reply.text.includes("come back tomorrow"),
          "refusal is friendly",
        );
        expectTrue(
          context.upstreams.modelRequests.length === calls,
          "the model was called",
        );
        return "503 back-tomorrow text, model untouched";
      } finally {
        await clearSpend(context);
      }
    },
  },
  {
    area: "tailored cv",
    name: "CV without a session: default PDF, no model call",
    async run(context) {
      const calls = context.upstreams.modelRequests.length;
      const forged = signCookie(
        "00000000-0000-4000-8000-000000000000",
        "wrong-secret",
      );
      const replies = await Promise.all([
        context.client.sendJson("/api/cv", {}, { ip: freshIp() }),
        context.client.sendJson(
          "/api/cv",
          {},
          { ip: freshIp(), cookie: forged },
        ),
      ]);
      expectTrue(replies.every(isDefaultCvPdf), "default PDF for both");
      expectTrue(
        context.upstreams.modelRequests.length === calls,
        "the model was called",
      );
      return "200 default PDF with no cookie and a forged one, model untouched";
    },
  },
  {
    area: "tailored cv",
    name: "8 parallel CV requests against the 3-a-day tailored limit",
    async run(context) {
      const ip = freshIp();
      const cookie = await context.client.session(ip);
      expectStatus(
        await context.client.ask(cookie, ip, "Does he lead teams?"),
        200,
        "first message",
      );
      const calls = context.upstreams.modelRequests.length;
      const replies = await Promise.all(
        Array.from({ length: 8 }, () =>
          context.client.sendJson("/api/cv", {}, { ip, cookie }),
        ),
      );
      const tailoringCalls = context.upstreams.modelRequests.length - calls;
      // The fake model streams, so every tailoring attempt fails to parse and falls back: each reply is the default.
      expectTrue(replies.every(isDefaultCvPdf), "a PDF for every request");
      expectTrue(
        tailoringCalls === 3,
        `${tailoringCalls} model calls for 8 requests`,
      );
      return "8 PDFs, exactly 3 model calls";
    },
  },
];
