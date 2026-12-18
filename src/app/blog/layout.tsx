import type { ReactNode } from "react";
import { IdentityMarks } from "@/identity/identity-marks";
import { BlogScrollSpy } from "./scroll-spy";
import "./post.css";

// The site header band and post stylesheet are shared by every blog post, so a post page only renders its article.
export default function BlogLayout({ children }: { children: ReactNode }) {
  return (
    <div className="blog-page">
      <IdentityMarks homeHref="/" />
      {children}
      <BlogScrollSpy />
    </div>
  );
}
