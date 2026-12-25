import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { visiblePosts } from "../page";

// Also called from the metadata: without that, the 404 reply would still carry the title of a draft.
function requirePost() {
  const post = visiblePosts().find(
    ({ slug }) => slug === "from-singing-to-rust-apps",
  );
  if (!post) notFound();
  return post;
}

export function generateMetadata(): Metadata {
  const { title, description, draft } = requirePost();
  return { title, description, ...(draft && { robots: { index: false } }) };
}

// Read once per server process; the file ships with the deploy through file tracing.
const article = readFileSync(
  join(process.cwd(), "src/app/blog/from-singing-to-rust-apps/article.html"),
  "utf8",
);

export default function Page() {
  requirePost();
  // Raw injection, not JSX: the article's HTML comments hold design notes for readers who view
  // source, and React drops comments from JSX but keeps them in dangerouslySetInnerHTML.
  return (
    // biome-ignore lint/security/noDangerouslySetInnerHtml: a checked-in article, never user input
    <div className="post" dangerouslySetInnerHTML={{ __html: article }} />
  );
}
