import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { buildContentSecurityPolicy, config, proxy } from "./proxy";

function policyOf(response: Response): string {
  return response.headers.get("content-security-policy") ?? "";
}

describe("proxy", () => {
  it("gives every request its own nonce, in the policy sent to the browser and the one Next reads", () => {
    const first = proxy(new NextRequest("https://example.com/"));
    const second = proxy(new NextRequest("https://example.com/"));
    const nonceOf = (response: Response) =>
      /'nonce-([^']+)'/.exec(policyOf(response))?.[1];

    expect(nonceOf(first)).toBeTruthy();
    expect(nonceOf(first)).not.toBe(nonceOf(second));
    // NextResponse.next({ request }) reports the forwarded request headers through this header.
    expect(first.headers.get("x-middleware-override-headers")).toContain(
      "content-security-policy",
    );
    expect(
      first.headers.get("x-middleware-request-content-security-policy"),
    ).toBe(policyOf(first));
  });
});

describe("matcher", () => {
  const runsFor = (url: string) =>
    unstable_doesMiddlewareMatch({ config, url });

  it.each([
    "/",
    "/scene-preview",
    "/acme/engineer-a1b2",
    // Two segments under scene/ render the public page, like any unknown company link.
    "/scene",
    "/scene/engineer",
    "/scene/day.json",
  ])("gives %s a policy", (url) => {
    expect(runsFor(url)).toBe(true);
  });

  it.each(["/scene/land/day.json", "/scene/land/model.db7b2c9bc9.pglb.gz"])(
    "leaves the scene file %s alone",
    (url) => {
      expect(runsFor(url)).toBe(false);
    },
  );
});

describe("buildContentSecurityPolicy", () => {
  const production = buildContentSecurityPolicy("abc", false);

  it("allows scripts only from self, the nonce and Turnstile, and frames only Turnstile", () => {
    expect(production).toContain(
      "script-src 'self' 'nonce-abc' 'strict-dynamic' https://challenges.cloudflare.com;",
    );
    expect(production).toContain(
      "frame-src https://challenges.cloudflare.com;",
    );
    expect(production).not.toContain("unsafe-inline");
    expect(production).not.toContain("unsafe-eval");
  });

  it("forbids framing, plugins and foreign base or form targets", () => {
    for (const directive of [
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ]) {
      expect(production).toContain(directive);
    }
  });

  it("permits eval and inline styles in development only", () => {
    const development = buildContentSecurityPolicy("abc", true);
    expect(development).toContain("'unsafe-eval'");
    expect(development).toMatch(/style-src 'self' 'nonce-abc' 'unsafe-inline'/);
  });
});
