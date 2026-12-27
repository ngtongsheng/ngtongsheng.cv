import Link from "next/link";
import { neighbours } from "./posts";
import { BlogScrollSpy } from "./scroll-spy";

/** One post: its article, then the links to the posts beside it in the list. */
export function Article({ slug, html }: { slug: string; html: string }) {
  const { previous, next } = neighbours(slug);
  return (
    <div className="post">
      {/* Raw injection, not JSX: the article's HTML comments hold design notes for readers who view
          source, and React drops comments from JSX but keeps them in dangerouslySetInnerHTML. */}
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: a checked-in article, never user input */}
      <div dangerouslySetInnerHTML={{ __html: html }} />
      {(previous || next) && (
        <nav className="pager" aria-label="More posts">
          {previous && (
            <Link className="pager-previous" href={`/blog/${previous.slug}`}>
              <span>Previous post</span>
              {previous.title}
            </Link>
          )}
          {next && (
            <Link className="pager-next" href={`/blog/${next.slug}`}>
              <span>Next post</span>
              {next.title}
            </Link>
          )}
        </nav>
      )}
      {/* Here and not in the layout, which stays when a reader moves from the list to a post. */}
      <BlogScrollSpy />
    </div>
  );
}
