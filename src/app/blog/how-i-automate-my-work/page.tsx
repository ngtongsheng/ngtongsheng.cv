import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import { Article } from "../article";

export const metadata: Metadata = {
  title: "How I automate my work",
  description:
    "Friday is an agent that knows me, my team and my rules. It does the routine work and drafts anything that needs my say. After each correction, it tightens its own rules.",
};

// Read once per server process; the file ships with the deploy through file tracing.
const article = readFileSync(join(process.cwd(), "src/app/blog/how-i-automate-my-work/article.html"), "utf8");

export default function Page() {
  return <Article slug="how-i-automate-my-work" html={article} />;
}
