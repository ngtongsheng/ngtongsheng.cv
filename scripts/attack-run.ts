import { type ChildProcess, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";
import { PNG_BYTES } from "../src/server/test-logo.ts";
import type {
  AttackCase,
  AttackContext,
  CompanyFixture,
} from "./attack/attack-case.ts";
import { contentCases } from "./attack/content-cases.ts";
import {
  type FakeUpstreams,
  startFakeUpstreams,
} from "./attack/fake-upstreams.ts";
import { limitCases } from "./attack/limit-cases.ts";
import { sessionCases } from "./attack/session-cases.ts";
import { surfaceCases } from "./attack/surface-cases.ts";
import { createVisitorClient, type Secrets } from "./attack/visitor-client.ts";

// Part A of the attack test run: starts the production build (`pnpm start`) against local fakes for Neon, DeepSeek
// and Turnstile, attacks it over HTTP and prints a pass or fail per case. Run `pnpm build` first.

const root = path.join(import.meta.dirname, "..");
const READY_TIMEOUT_MS = 60_000;

const cases: AttackCase[] = [
  ...sessionCases,
  ...limitCases,
  ...contentCases,
  ...surfaceCases,
];

function secret(): string {
  return randomBytes(32).toString("base64url");
}

async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  await new Promise((resolve) => server.close(resolve));
  if (typeof address !== "object" || address === null) {
    throw new Error("no free port");
  }
  return address.port;
}

async function seedCompanyPages(
  upstreams: FakeUpstreams,
): Promise<{ activeLink: CompanyFixture; inactiveLink: CompanyFixture }> {
  const activeLink = {
    company: "acme",
    role: "platform-engineer-k7q2",
    name: "Acme Attack Fixture",
  };
  const inactiveLink = {
    company: "globex",
    role: "staff-engineer-p3x9",
    name: "Globex Retired Fixture",
  };
  for (const [link, active] of [
    [activeLink, true],
    [inactiveLink, false],
  ] as const) {
    await upstreams.db.query(
      `INSERT INTO company_page
         (company_slug, role_slug, code, company_name, role_title, job_description, company_context, active, logo, logo_type)
       VALUES ($1, $2, $3, $4, 'Engineer', 'Build things.', '', $5, $6, 'image/png')`,
      [
        link.company,
        link.role.slice(0, -5),
        link.role.slice(-4),
        link.name,
        active,
        PNG_BYTES,
      ],
    );
  }
  return { activeLink, inactiveLink };
}

function startServer(
  port: number,
  upstreams: FakeUpstreams,
  secrets: Secrets,
  log: string[],
): ChildProcess {
  const server = spawn("pnpm", ["start", "--port", String(port)], {
    cwd: root,
    detached: true,
    env: {
      ...process.env,
      NODE_OPTIONS: `--import ${path.join(import.meta.dirname, "attack/fetch-redirect.ts")}`,
      ATTACK_UPSTREAM_URL: upstreams.url,
      DATABASE_URL: "postgres://attack:attack@ep-attack.local.test/island",
      DEEPSEEK_API_KEY: "attack-run-fake-key",
      TURNSTILE_SECRET_KEY: "attack-run-fake-secret",
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: "attack-run-fake-site-key",
      SESSION_SECRET: secrets.session,
      VISITOR_KEY_SECRET: secrets.visitorKey,
      CRON_SECRET: secrets.cron,
    },
  });
  for (const stream of [server.stdout, server.stderr]) {
    stream?.on("data", (chunk: Buffer) => log.push(chunk.toString("utf8")));
  }
  return server;
}

async function waitUntilReady(baseUrl: string, server: ChildProcess) {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error("server exited early");
    try {
      if ((await fetch(`${baseUrl}/`)).ok) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("server did not start in time");
}

function stopServer(server: ChildProcess): void {
  // `pnpm start` runs Next in a child; signalling the group stops both.
  if (server.pid !== undefined && server.exitCode === null) {
    process.kill(-server.pid, "SIGTERM");
  }
}

async function runCases(context: AttackContext): Promise<number> {
  let failures = 0;
  for (const attack of cases) {
    try {
      const evidence = await attack.run(context);
      console.log(`PASS  [${attack.area}] ${attack.name}\n      ${evidence}`);
    } catch (error) {
      failures += 1;
      const reason = error instanceof Error ? error.message : String(error);
      console.log(`FAIL  [${attack.area}] ${attack.name}\n      ${reason}`);
    }
  }
  return failures;
}

async function main(): Promise<void> {
  if (!existsSync(path.join(root, ".next/BUILD_ID"))) {
    throw new Error("No production build. Run `pnpm build` first.");
  }
  const upstreams = await startFakeUpstreams();
  const secrets: Secrets = {
    session: secret(),
    visitorKey: secret(),
    cron: secret(),
  };
  const port = await freePort();
  const baseUrl = `http://localhost:${port}`;
  const log: string[] = [];
  const server = startServer(port, upstreams, secrets, log);
  try {
    await waitUntilReady(baseUrl, server);
    const failures = await runCases({
      client: createVisitorClient(baseUrl),
      upstreams,
      secrets,
      ...(await seedCompanyPages(upstreams)),
      serverLog: () => log.join(""),
    });
    console.log(
      `\n${cases.length - failures} of ${cases.length} Part A cases passed.`,
    );
    if (failures > 0) process.exitCode = 1;
  } finally {
    stopServer(server);
    await upstreams.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
