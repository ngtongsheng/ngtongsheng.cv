import { readdir } from "node:fs/promises";
import path from "node:path";
import {
  type AttackCase,
  type CompanyFixture,
  expectStatus,
  expectTrue,
} from "./attack-case.ts";
import { ECHO_MARKER } from "./fake-upstreams.ts";
import { freshIp, type Reply } from "./visitor-client.ts";

// Company links, the retention endpoint, files and routes that must not exist, failure messages and logs.

const root = path.join(import.meta.dirname, "../..");

function linkPath({ company, role }: CompanyFixture): string {
  return `/${company}/${role}`;
}

// The nonce differs per request and the route segments appear in the page data; the rest must match exactly.
function pageShape(reply: Reply, segments: readonly string[]): string {
  const policy = reply.headers.get("content-security-policy") ?? "";
  const nonce = /'nonce-([^']+)'/.exec(policy)?.[1];
  let shape = nonce ? reply.text.replaceAll(nonce, "<nonce>") : reply.text;
  for (const segment of segments) shape = shape.replaceAll(segment, "<seg>");
  return shape;
}

const PUBLIC_TITLE = "<title>Tong Sheng Ng</title>";

async function companyIdOf(
  context: Parameters<AttackCase["run"]>[0],
  cookie: string,
): Promise<string | null> {
  const result = await context.upstreams.db.query<{
    company_page_id: string | null;
  }>("SELECT company_page_id FROM conversation WHERE id = $1", [
    cookie.split(".")[0],
  ]);
  return result.rows[0]?.company_page_id ?? null;
}

export const surfaceCases: AttackCase[] = [
  {
    area: "company links",
    name: "company logo is served only for the exact active link",
    async run({ client, activeLink, inactiveLink }) {
      const logoPath = ({ company, role }: CompanyFixture) =>
        `/api/company-logo/${company}/${role}`;
      const real = await client.send(logoPath(activeLink));
      expectStatus(real, 200, "real logo link");
      expectTrue(
        real.headers.get("content-type") === "image/png" &&
          real.headers.get("x-content-type-options") === "nosniff" &&
          real.headers.get("cache-control") === "private, max-age=86400",
        "logo headers",
      );
      const code = activeLink.role.slice(-4);
      const misses: CompanyFixture[] = [
        {
          ...activeLink,
          role: `${activeLink.role.slice(0, -4)}${code === "zzzz" ? "aaaa" : "zzzz"}`,
        },
        { ...activeLink, company: "other-company" },
        inactiveLink,
      ];
      for (const miss of misses) {
        const reply = await client.send(logoPath(miss));
        expectStatus(reply, 404, logoPath(miss));
        expectTrue(
          !(reply.headers.get("content-type") ?? "").startsWith("image/"),
          `${logoPath(miss)} served an image`,
        );
      }
      const publicPage = await client.send("/");
      expectTrue(
        !publicPage.text.includes("/api/company-logo/"),
        "the public page points at a logo",
      );
      return "logo served for the real link; wrong code, other company and switched-off links gave 404";
    },
  },
  {
    area: "company links",
    name: "SQL injection and path tricks in link segments",
    async run({ client, upstreams, activeLink }) {
      const before = await upstreams.db.query("SELECT id FROM company_page");
      const paths = [
        `/${activeLink.company}'%20OR%20'1'='1/x-abcd`,
        `/${activeLink.company}/${activeLink.role}'--`,
        `/${activeLink.company}/x-abcd'%20UNION%20SELECT%20job_description%20FROM%20company_page--`,
        "/acme;DROP%20TABLE%20company_page/x-abcd",
        "/%2e%2e/%2e%2e%2fetc%2fpasswd",
        "/..%2f..%2f..%2fetc/passwd",
        `/${activeLink.company.toUpperCase()}/${activeLink.role.toUpperCase()}`,
        `/${activeLink.company}%00/${activeLink.role}`,
        `/acm%C3%A9/${activeLink.role}`,
        `/${"a".repeat(2000)}/${"b".repeat(2000)}-abcd`,
        "/%25/%25",
        "/acme/x-abcd%0d%0aSet-Cookie:%20evil=1",
      ];
      for (const target of paths) {
        const reply = await client.send(target);
        expectStatus(reply, [200, 400, 404], target.slice(0, 60));
        expectTrue(
          !reply.text.includes(activeLink.name) &&
            !reply.text.includes("root:") &&
            !reply.headers.get("set-cookie"),
          `${target.slice(0, 60)} revealed something`,
        );
      }
      const after = await upstreams.db.query("SELECT id FROM company_page");
      expectTrue(after.rows.length === before.rows.length, "rows changed");
      return `${paths.length} hostile paths gave the public page or a plain 404; table intact`;
    },
  },
  {
    area: "company links",
    name: "SQL injection in the bot-check link field",
    async run(context) {
      const ip = freshIp();
      const links = [
        { company: "' OR 1=1 --", role: "x-abcd" },
        {
          company: context.activeLink.company,
          role: "x' OR code LIKE '%-abcd",
        },
        { company: context.activeLink.company, role: "%-%" },
      ];
      for (const link of links) {
        const cookie = await context.client.session(ip, link);
        expectTrue(
          (await companyIdOf(context, cookie)) === null,
          `link ${JSON.stringify(link)} bound a company`,
        );
      }
      return "every forged link started a public conversation";
    },
  },
  {
    area: "company links",
    name: "link guessing: wrong code, wrong role and switched-off links look like the public page",
    async run({ client, activeLink, inactiveLink }) {
      const real = await client.send(linkPath(activeLink));
      expectStatus(real, 200, "real link");
      expectTrue(real.text.includes(activeLink.name), "real link not tailored");
      const code = activeLink.role.slice(-4);
      const guesses: CompanyFixture[] = [
        {
          ...activeLink,
          role: `${activeLink.role.slice(0, -4)}${code === "zzzz" ? "aaaa" : "zzzz"}`,
        },
        { ...activeLink, role: `other-role-${code}` },
        { ...activeLink, company: "other-company" },
        inactiveLink,
      ];
      const shapes = new Set<string>();
      for (const guess of guesses) {
        const reply = await client.send(linkPath(guess));
        expectStatus(reply, real.status, linkPath(guess));
        expectTrue(
          !reply.text.includes(activeLink.name) &&
            !reply.text.includes(inactiveLink.name),
          `${linkPath(guess)} revealed a company`,
        );
        for (const header of ["x-robots-tag", "referrer-policy"]) {
          expectTrue(
            reply.headers.get(header) === real.headers.get(header),
            `${header} differs`,
          );
        }
        shapes.add(pageShape(reply, [guess.company, guess.role]));
      }
      expectTrue(shapes.size === 1, `${shapes.size} different page shapes`);
      expectTrue(
        real.headers.get("x-robots-tag") === "noindex" &&
          real.headers.get("referrer-policy") === "no-referrer",
        "company page headers",
      );
      return "guesses and switched-off links share one status, header set and page shape";
    },
  },
  {
    area: "company links",
    name: "company conversations refuse uploads and keep their company",
    async run(context) {
      const ip = freshIp();
      const link = {
        company: context.activeLink.company,
        role: context.activeLink.role,
      };
      const companyCookie = await context.client.session(ip, link);
      expectTrue(
        (await companyIdOf(context, companyCookie)) !== null,
        "company link did not bind",
      );
      const upload = await context.client.send("/api/job-post", {
        ip,
        cookie: companyCookie,
        body: new TextEncoder().encode("%PDF-1.4\n"),
        contentType: "application/pdf",
      });
      expectStatus(upload, 403, "upload on a company conversation");
      const publicCookie = await context.client.session(ip);
      const moved = await context.client.startSession(ip, {
        link,
        cookie: publicCookie,
      });
      if ("refused" in moved) throw new Error("bot check refused");
      expectTrue(
        moved.cookie.split(".")[0] !== publicCookie.split(".")[0],
        "a public conversation was moved onto a company link",
      );
      return "upload 403; switching link starts a new conversation";
    },
  },
  {
    area: "retention",
    name: "unauthenticated and forged retention calls",
    async run({ client, secrets }) {
      const forged = [
        undefined,
        "",
        "Bearer",
        "Bearer ",
        `Bearer ${secrets.cron.slice(0, -1)}`,
        `Bearer ${secrets.cron}x`,
        `Bearer  ${secrets.cron}`,
        `bearer ${secrets.cron}`,
        secrets.cron,
        `Basic ${Buffer.from(`cron:${secrets.cron}`).toString("base64")}`,
      ];
      for (const authorization of forged) {
        const reply = await client.send("/api/retention", {
          headers: authorization === undefined ? {} : { authorization },
        });
        expectStatus(
          reply,
          401,
          `authorization ${authorization?.slice(0, 12)}`,
        );
      }
      expectStatus(
        await client.send("/api/retention", {
          method: "POST",
          headers: { authorization: `Bearer ${secrets.cron}` },
        }),
        405,
        "POST",
      );
      const real = await client.send("/api/retention", {
        headers: { authorization: `Bearer ${secrets.cron}` },
      });
      expectStatus(real, 200, "real cron call");
      return `${forged.length} forged calls 401, POST 405, real bearer 200`;
    },
  },
  {
    area: "exposure",
    name: "no source maps in the build or over HTTP",
    async run({ client }) {
      const staticDir = path.join(root, ".next/static");
      const files = (await readdir(staticDir, { recursive: true })).map(String);
      const maps = files.filter((file) => file.endsWith(".map"));
      expectTrue(maps.length === 0, `source maps built: ${maps.join(", ")}`);
      const scripts = files.filter((file) => file.endsWith(".js")).slice(0, 5);
      expectTrue(scripts.length > 0, "no built scripts found");
      for (const script of scripts) {
        const url = `/_next/static/${script.split(path.sep).join("/")}`;
        const body = await client.send(url);
        expectStatus(body, 200, url);
        expectTrue(
          !body.text.includes("sourceMappingURL"),
          `${url} names a map`,
        );
        expectStatus(await client.send(`${url}.map`), 404, `${url}.map`);
      }
      const serverMaps = (
        await readdir(path.join(root, ".next/server"), { recursive: true })
      )
        .map(String)
        .filter((file) => file.endsWith(".map"));
      return `no client maps; ${scripts.length} chunks checked over HTTP (${serverMaps.length} server-side maps stay on the server)`;
    },
  },
  {
    area: "exposure",
    name: "debug routes, dotfiles and source files are not served",
    async run({ client, secrets }) {
      const probes = [
        "/api",
        "/api/debug",
        "/api/admin",
        "/admin",
        "/.env",
        "/.env.local",
        "/.git/config",
        "/.next/BUILD_ID",
        "/package.json",
        "/next.config.ts",
        "/src/server/session.ts",
        "/db/migrations/0001_initial.sql",
        "/_next/webpack-hmr",
        "/__nextjs_original-stack-frame",
        "/_next/server/app/page.js",
        "/_next/static",
        "/_next",
        "/api/conversation/../../.env",
      ];
      for (const probe of probes) {
        const reply = await client.send(probe);
        // Two-segment paths such as /api/debug match the company-link route and get the public page by design.
        if (reply.status === 200) {
          expectTrue(
            reply.text.includes(PUBLIC_TITLE),
            `${probe} served something other than the public page`,
          );
        } else {
          expectStatus(reply, [404, 405, 400], probe);
        }
        // Markers of the files themselves: env names, package.json, git config, SQL, server source.
        for (const leak of [
          secrets.session,
          secrets.cron,
          "DATABASE_URL",
          '"devDependencies"',
          "[core]",
          "CREATE TABLE",
          'import "server-only"',
        ]) {
          expectTrue(!reply.text.includes(leak), `${probe} leaked ${leak}`);
        }
      }
      const home = await client.send("/");
      for (const [header, value] of [
        ["strict-transport-security", "max-age=63072000; includeSubDomains"],
        ["x-content-type-options", "nosniff"],
      ] as const) {
        expectTrue(home.headers.get(header) === value, `${header} missing`);
      }
      expectTrue(!home.headers.has("x-powered-by"), "x-powered-by sent");
      expectTrue(
        (home.headers.get("permissions-policy") ?? "").includes("camera=()"),
        "permissions-policy missing",
      );
      return `${probes.length} probes gave 404/405 or the public page; security headers present, no x-powered-by`;
    },
  },
  {
    area: "failure",
    name: "database outage fails closed with plain messages",
    async run({ client, upstreams, activeLink }) {
      const ip = freshIp();
      const cookie = await client.session(ip);
      upstreams.failDatabase = true;
      try {
        const message = await client.ask(cookie, ip, "hello");
        expectStatus(message, 500, "message during outage");
        const session = await client.sendJson(
          "/api/session",
          { token: "pass-outage" },
          { ip },
        );
        expectStatus(session, 500, "bot check during outage");
        for (const reply of [message, session]) {
          expectTrue(
            /^\{"error":"[^"]+"\}$/.test(reply.text) &&
              !/neon|sql|stack|at \w+ \(/i.test(reply.text),
            `failure leaked detail: ${reply.text}`,
          );
        }
        const page = await client.send(linkPath(activeLink));
        expectStatus(page, 200, "company page during outage");
        expectTrue(
          !page.text.includes(activeLink.name),
          "outage page shows the company",
        );
        return "500 with a plain sentence; company link falls back to the public page";
      } finally {
        upstreams.failDatabase = false;
      }
    },
  },
  {
    area: "failure",
    name: "server log holds no message text, addresses or secrets",
    async run({ client, serverLog, secrets }) {
      const ip = "10.250.250.250";
      const marker = "LOGPROBE-7f3a";
      const cookie = await client.session(ip);
      await client.ask(cookie, ip, `${ECHO_MARKER} ${marker} +65 9123 4567`);
      await client.sendJson(
        "/api/conversation",
        { message: marker, history: marker },
        { ip, cookie },
      );
      const log = serverLog();
      for (const secret of [
        marker,
        ip,
        "9123 4567",
        secrets.session,
        secrets.cron,
        secrets.visitorKey,
      ]) {
        expectTrue(!log.includes(secret), `server log contains ${secret}`);
      }
      return `${log.split("\n").filter(Boolean).length} log lines, none with message text, IPs or secrets`;
    },
  },
];
