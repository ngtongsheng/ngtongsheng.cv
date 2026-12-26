import type { ReactNode } from "react";
import { IdentityMarks } from "@/identity/identity-marks";
import { BlogScrollSpy } from "./scroll-spy";
// This order: the library's page defaults, the site's own values, then the rules that use both.
import "@ngtongsheng/design-system/base.css";
import "./tokens.css";
import "./post.css";
import "./figure.css";
import "./diagram.css";
import "./header.css";
import "./list.css";

// The site header and the blog stylesheets are shared by every blog post, so a post page only renders its article.
export default function BlogLayout({ children }: { children: ReactNode }) {
  return (
    <div className="blog-page">
      <IdentityMarks homeHref="/" />
      {children}
      <BlogScrollSpy />
    </div>
  );
}
