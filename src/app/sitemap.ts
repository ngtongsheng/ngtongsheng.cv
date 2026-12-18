import type { MetadataRoute } from "next";
import { posts } from "./blog/page";

const SITE = "https://ngtongsheng.cv";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE}/` },
    { url: `${SITE}/blog` },
    ...posts.map((post) => ({ url: `${SITE}/blog/${post.slug}` })),
  ];
}
