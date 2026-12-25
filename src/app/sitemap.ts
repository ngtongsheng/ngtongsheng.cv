import type { MetadataRoute } from "next";
import { visiblePosts } from "./blog/page";

const SITE = "https://ngtongsheng.cv";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE}/` },
    { url: `${SITE}/blog` },
    ...visiblePosts().map((post) => ({ url: `${SITE}/blog/${post.slug}` })),
  ];
}
