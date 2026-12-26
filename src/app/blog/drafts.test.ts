import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import sitemap from "../sitemap";
import BlogPage, { posts } from "./page";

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

  it("shows drafts in development", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(listPage()).toContain(draft.slug);
    expect(sitemapUrls().join()).toContain(draft.slug);
  });
});
