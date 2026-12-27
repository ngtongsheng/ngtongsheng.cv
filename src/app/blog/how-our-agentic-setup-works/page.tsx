import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import { Article } from "../article";

export const metadata: Metadata = {
  title: "How our agentic setup works",
  description:
    "A developer wants an agent that can reach company systems. A support analyst wants the same, with no toolchain and no keys. Both get one safe path, opened to non-developers first and shared with everyone else.",
};

// Read once per server process; the file ships with the deploy through file tracing.
const article = readFileSync(join(process.cwd(), "src/app/blog/how-our-agentic-setup-works/article.html"), "utf8");

export default function Page() {
  return <Article slug="how-our-agentic-setup-works" html={article} />;
}
