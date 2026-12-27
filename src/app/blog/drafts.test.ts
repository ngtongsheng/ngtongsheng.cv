import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import sitemap from "../sitemap";
import BlogPage from "./page";
import { neighbours, posts } from "./posts";

// An own draft, so the test still holds after every real post is published.
const draft = {
  slug: "unfinished-post",
  title: "Unfinished post",
  summary: "Not ready.",
  description: "Not ready.",
  draft: true,
};

const listPage = () => renderToStaticMarkup(createElement(BlogPage));
const sitemapUrls = () => sitemap().map(({ url }) => url);

describe("blog drafts", () => {
  beforeAll(() => {
    posts.push(draft);
  });

  afterAll(() => {
    posts.pop();
    vi.unstubAllEnvs();
  });

  it("leaves drafts out of the list and the sitemap in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(listPage()).not.toContain(draft.slug);
    expect(sitemapUrls().join()).not.toContain(draft.slug);
  });

  it("links a post to its neighbours in the list, past drafts", () => {
    vi.stubEnv("NODE_ENV", "production");
    const listed = posts.filter((post) => !post.draft);
    expect(listed[0]?.pinned).toBe(true);
    expect(neighbours(listed[0]?.slug ?? "")).toEqual({ previous: undefined, next: listed[1] });
    expect(neighbours(listed.at(-1)?.slug ?? "")).toEqual({ previous: listed.at(-2), next: undefined });
    expect(neighbours(draft.slug)).toEqual({});
  });

  it("shows drafts in development", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(listPage()).toContain(draft.slug);
    expect(sitemapUrls().join()).toContain(draft.slug);
  });
});
