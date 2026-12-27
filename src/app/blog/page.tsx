import type { Metadata } from "next";
import Link from "next/link";
import { visiblePosts } from "./posts";

export const metadata: Metadata = {
  title: "Blog",
  description: "Notes on agentic systems and automation.",
};

export default function Page() {
  return (
    <div className="post">
      <main className="blog-list">
        <h1>Notes on building with agents</h1>
        <ul>
          {visiblePosts().map((post) => (
            <li key={post.slug}>
              <Link className="blog-row" href={`/blog/${post.slug}`}>
                <h2>
                  {post.pinned && (
                    <svg className="pin" viewBox="0 0 24 24" role="img" aria-label="Pinned">
                      <path d="M9 3h6l-1 6 3 4H7l3-4zM12 13v8" />
                    </svg>
                  )}
                  {post.title}
                </h2>
                <p>{post.summary}</p>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
