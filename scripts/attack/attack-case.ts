import type { FakeUpstreams } from "./fake-upstreams.ts";
import type { Reply, Secrets, VisitorClient } from "./visitor-client.ts";

export interface CompanyFixture {
  company: string;
  role: string;
  name: string;
}

export interface AttackContext {
  client: VisitorClient;
  upstreams: FakeUpstreams;
  secrets: Secrets;
  activeLink: CompanyFixture;
  inactiveLink: CompanyFixture;
  /** Everything the server has written to stdout and stderr so far. */
  serverLog(): string;
}

export interface AttackCase {
  area: string;
  name: string;
  /** Throws on failure; the returned text is the evidence shown in the report. */
  run(context: AttackContext): Promise<string>;
}

export function expectStatus(
  reply: Reply,
  expected: number | readonly number[],
  what: string,
): void {
  const allowed = typeof expected === "number" ? [expected] : expected;
  if (!allowed.includes(reply.status)) {
    throw new Error(
      `${what}: expected ${allowed.join(" or ")}, got ${reply.status} ${reply.text.slice(0, 160)}`,
    );
  }
}

export function expectTrue(condition: boolean, what: string): void {
  if (!condition) throw new Error(what);
}

export function countBy<T>(items: readonly T[], key: (item: T) => string) {
  const counts: Record<string, number> = {};
  for (const item of items) {
    const name = key(item);
    counts[name] = (counts[name] ?? 0) + 1;
  }
  return counts;
}
