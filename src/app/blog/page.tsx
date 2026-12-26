import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Blog",
  description: "Notes on agentic systems and automation.",
};

type Post = {
  slug: string;
  title: string;
  // The one sentence under the title in the list.
  summary: string;
  // The longer text for search results.
  description: string;
  // A draft shows under `next dev` only. Delete the flag to publish the post.
  draft?: boolean;
};

export const posts: Post[] = [
  {
    slug: "from-singing-to-rust-apps",
    draft: true,
    summary: "I needed karaoke tracks, and that grew into my own suite of Rust apps.",
    title: "From singing online to my own suite of Rust apps",
    description:
      "I sing online and needed karaoke tracks. That led to my first vibe-coded app, a mixer controller, a stem splitter and a new sing app in Rust. The journey, and how the parts fit together.",
  },
  {
    slug: "agent-harness-for-support-tickets",
    summary: "The model proposes; code, gates and people decide what runs.",
    title: "An agent harness for support tickets, built on the Temporal engine we already run",
    description:
      "An agent harness on Temporal works support tickets across live markets. The model proposes; code, gates and people decide what runs.",
  },
  {
    slug: "how-our-agentic-setup-works",
    summary: "One safe path to company systems, opened to non-developers first.",
    title: "How our agentic setup works",
    description:
      "A developer wants an agent that can reach company systems. A support analyst wants the same, with no toolchain and no keys. Both get one safe path, opened to non-developers first and shared with everyone else.",
  },
  {
    slug: "how-i-automate-my-work",
    summary: "Friday does the routine work and drafts anything that needs my say.",
    title: "How I automate my work",
    description:
      "Friday is an agent that knows me, my team and my rules. It does the routine work and drafts anything that needs my say. After each correction, it tightens its own rules.",
  },
];

export function visiblePosts(): Post[] {
  const showDrafts = process.env.NODE_ENV === "development";
  return posts.filter((post) => showDrafts || !post.draft);
}

export default function Page() {
  return (
    <div className="post">
      <main className="blog-list">
        <h1>Notes on building with agents</h1>
        <ul>
          {visiblePosts().map((post) => (
            <li key={post.slug}>
              <Link className="blog-row" href={`/blog/${post.slug}`}>
                <h2>{post.title}</h2>
                <p>{post.summary}</p>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
