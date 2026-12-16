import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title:
    "An agent harness for support tickets, built on the Temporal engine we already run",
  description:
    "An agent harness on Temporal works support tickets across live markets. The model proposes; code, gates and people decide what runs.",
  robots: { index: false, follow: false },
};

// Read once per server process; the file ships with the deploy through file tracing.
const article = readFileSync(
  join(
    process.cwd(),
    "src/app/blog/agent-harness-for-support-tickets/article.html",
  ),
  "utf8",
);

export default function Page() {
  // Raw injection, not JSX: the article's HTML comments hold design notes for readers who view
  // source, and React drops comments from JSX but keeps them in dangerouslySetInnerHTML.
  return (
    // biome-ignore lint/security/noDangerouslySetInnerHtml: a checked-in article, never user input
    <div className="post" dangerouslySetInnerHTML={{ __html: article }} />
  );
}
