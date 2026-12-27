import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import { Article } from "../article";

export const metadata: Metadata = {
  title: "An agent harness for support tickets, built on the Temporal engine we already run",
  description:
    "An agent harness on Temporal works support tickets across live markets. The model proposes; code, gates and people decide what runs.",
};

// Read once per server process; the file ships with the deploy through file tracing.
const article = readFileSync(
  join(process.cwd(), "src/app/blog/agent-harness-for-support-tickets/article.html"),
  "utf8",
);

export default function Page() {
  return <Article slug="agent-harness-for-support-tickets" html={article} />;
}
