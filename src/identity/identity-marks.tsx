import { siteConfig } from "@/config/site";
import { DownloadCvButton } from "@/cv/download-cv-button";
import { MusicButton } from "./music-button";

/**
 * `cvLink` is the company link the visitor is on, so the CV can be tailored to that company.
 * `homeHref` makes the logo a link; only pages off the island pass it, since company pages must keep the visitor.
 */
export function IdentityMarks({ cvLink, homeHref }: { cvLink?: { company: string; role: string }; homeHref?: string }) {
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
        {/* A plain <a>, not next/link: a full load drops the island's route CSS, which a client
            navigation would carry onto the blog. */}
        <a className="blog-link" href="/blog">
          Writing
        </a>
        <DownloadCvButton link={cvLink} />
        {siteConfig.linkedinUrl !== "" && (
          <a className="linkedin" href={siteConfig.linkedinUrl}>
            <svg viewBox="0 0 24 24">
              <title>LinkedIn</title>
              <path d="M5 10v9M5 5.5v.01M10 19v-9M10 14c0-5 8-6 8 0v5" />
            </svg>
          </a>
        )}
        <MusicButton />
      </div>
    </div>
  );
}
