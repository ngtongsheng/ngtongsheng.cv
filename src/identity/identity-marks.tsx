import { siteConfig } from "@/config/site";
import { DownloadCvButton } from "@/cv/download-cv-button";
import { MusicButton } from "./music-button";

/**
 * `cvLink` is the company link the visitor is on, so the CV can be tailored to that company.
 * `homeHref` makes the logo a link; only pages off the island pass it, since company pages must keep the visitor.
 * `blogHref` adds the Writing link; only the island passes it, since company pages must keep the visitor.
 */
export function IdentityMarks({
  cvLink,
  homeHref,
  blogHref,
}: {
  cvLink?: { company: string; role: string };
  homeHref?: string;
  blogHref?: string;
}) {
  const logo = (
    <svg
      className="logo"
      viewBox="0 0 40 40"
      role="img"
      aria-label="TS"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
    >
      <path d="M4 8H20M12 8V32" />
      <path d="M36 8H27a6 6 0 0 0 0 12h4a6 6 0 0 1 0 12H22" />
    </svg>
  );
  return (
    <div className="identity">
      {homeHref === undefined ? (
        logo
      ) : (
        // A plain <a>, not next/link: a full load drops the blog's route CSS, which a client
        // navigation would carry onto the island.
        <a className="logo-link" href={homeHref} aria-label="Home">
          {logo}
        </a>
      )}
      <div className="top-right">
        {blogHref !== undefined && (
          // A plain <a>, not next/link: a full load drops the island's route CSS, which a client
          // navigation would carry onto the blog.
          <a className="blog-link" href={blogHref}>
            Writing
          </a>
        )}
        <DownloadCvButton link={cvLink} />
        {siteConfig.linkedinUrl !== "" && (
          <a className="linkedin" href={siteConfig.linkedinUrl}>
            <svg viewBox="0 0 24 24">
              <title>LinkedIn</title>
              <rect x="3.8" y="9.5" width="3.4" height="10.7" />
              <circle cx="5.5" cy="5.6" r="2" />
              <path d="M10 9.5h3.2V11c.6-1 1.8-1.8 3.4-1.8 3 0 4 1.9 4 4.7v6.3h-3.4v-5.6c0-1.3-.4-2.3-1.7-2.3-1.4 0-2.1 1-2.1 2.4v5.5H10z" />
            </svg>
          </a>
        )}
        <MusicButton />
      </div>
    </div>
  );
}
