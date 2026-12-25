import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Blog",
  description: "Notes on agentic systems and automation.",
};

type Post = {
  slug: string;
  eyebrow: string;
  title: string;
  description: string;
  // A draft shows under `next dev` only. Delete the flag to publish the post.
  draft?: boolean;
};

export const posts: Post[] = [
  {
    slug: "from-singing-to-rust-apps",
    draft: true,
    eyebrow: "Side projects",
    title: "From singing online to my own suite of Rust apps",
    description:
      "I sing online and needed karaoke tracks. That led to my first vibe-coded app, a mixer controller, a stem splitter and a new sing app in Rust. The journey, and how the parts fit together.",
  },
  {
    slug: "agent-harness-for-support-tickets",
    eyebrow: "Support automation",
    title:
      "An agent harness for support tickets, built on the Temporal engine we already run",
    description:
      "An agent harness on Temporal works support tickets across live markets. The model proposes; code, gates and people decide what runs.",
  },
  {
    slug: "how-our-agentic-setup-works",
    eyebrow: "Agentic setup",
    title: "How our agentic setup works",
    description:
      "A developer wants an agent that can reach company systems. A support analyst wants the same, with no toolchain and no keys. Both get one safe path, opened to non-developers first and shared with everyone else.",
  },
  {
    slug: "how-i-automate-my-work",
    eyebrow: "Personal system",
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
  const listed = visiblePosts();
  return (
    <div className="post">
      <div className="page blog-index">
        <header className="hero">
          <div className="wrap">
            <p className="eyebrow">Writing</p>
            <h1>Notes on building with agents</h1>
            <p className="lede">
              How I design agentic systems, automate real work, and keep the
              risky parts under control.
            </p>
          </div>
        </header>
        <main className="wrap">
          <section className="sec">
            <div className="sec-head">
              <span className="sec-n">
                {String(listed.length).padStart(2, "0")}
              </span>
              <h2>Posts</h2>
            </div>
            <ul className="post-list">
              {listed.map((post, index) => (
                <li key={post.slug}>
                  <Link className="post-card" href={`/blog/${post.slug}`}>
                    <div className="post-card-meta">
                      <span className="post-card-n">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className="post-card-eyebrow">{post.eyebrow}</span>
                    </div>
                    <h2 className="post-card-title">{post.title}</h2>
                    <p className="post-card-desc">{post.description}</p>
                    <span className="post-card-cta" aria-hidden="true">
                      Read
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </main>
      </div>
    </div>
  );
}
