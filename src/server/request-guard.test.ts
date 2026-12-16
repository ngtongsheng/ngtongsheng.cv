import { describe, expect, it } from "vitest";
import { readJsonPost, readPostBody } from "./request-guard";

const URL_ = "https://site.test/api/conversation";

function post(
  body: BodyInit | null,
  headers: Record<string, string> = {},
): Request {
  return new Request(URL_, {
    method: "POST",
    headers: {
      origin: "https://site.test",
      "content-type": "application/json",
      ...headers,
    },
    body,
  });
}

async function statusOf(result: { refusal: Response } | object) {
  return "refusal" in result ? result.refusal.status : null;
}

describe("readJsonPost", () => {
  it("returns the parsed JSON for a same-origin JSON post", async () => {
    expect(await readJsonPost(post('{"a":1}'), 100)).toEqual({
      json: { a: 1 },
    });
  });

  it("refuses another origin and a look-alike origin", async () => {
    for (const origin of ["https://evil.test", "https://site.test.evil"]) {
      const result = await readJsonPost(post("{}", { origin }), 100);
      expect(await statusOf(result)).toBe(403);
    }
  });

  it("refuses a post with no origin", async () => {
    const request = post("{}");
    request.headers.delete("origin");
    expect(await statusOf(await readJsonPost(request, 100))).toBe(403);
  });

  it("refuses a body that is not JSON", async () => {
    const result = await readJsonPost(
      post("{}", { "content-type": "text/plain" }),
      100,
    );
    expect(await statusOf(result)).toBe(415);
  });

  it("refuses an oversized body by declared length", async () => {
    const result = await readJsonPost(post("x".repeat(101)), 100);
    expect(await statusOf(result)).toBe(413);
  });

  it("refuses an oversized body that declares no length", async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("x".repeat(60)));
        controller.enqueue(new TextEncoder().encode("x".repeat(60)));
        controller.close();
      },
    });
    const request = new Request(URL_, {
      method: "POST",
      headers: {
        origin: "https://site.test",
        "content-type": "application/json",
      },
      body: stream,
      duplex: "half",
    } as RequestInit);
    expect(await statusOf(await readJsonPost(request, 100))).toBe(413);
  });

  it("refuses malformed JSON", async () => {
    expect(await statusOf(await readJsonPost(post("{nope"), 100))).toBe(400);
  });
});

describe("readPostBody", () => {
  it("uses the route's own refusal texts and content type", async () => {
    const rules = {
      contentType: "application/pdf",
      maxBytes: 4,
      wrongTypeText: "PDF only",
      tooLargeText: "Too big",
    };
    const wrong = await readPostBody(post("%PDF"), rules);
    expect("refusal" in wrong && (await wrong.refusal.json())).toMatchObject({
      error: "PDF only",
    });
    const large = await readPostBody(
      post("%PDF-1", { "content-type": "application/pdf" }),
      rules,
    );
    expect("refusal" in large && (await large.refusal.json())).toMatchObject({
      error: "Too big",
    });
    const ok = await readPostBody(
      post("%PDF", { "content-type": "application/pdf" }),
      rules,
    );
    expect("bytes" in ok && ok.bytes.byteLength).toBe(4);
  });
});
