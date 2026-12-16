import ReactMarkdown from "react-markdown";
import { siteConfig } from "@/config/site";

const allowedLink = `mailto:${siteConfig.contactEmail}`;

/**
 * Model text is untrusted. Raw HTML is dropped, images are removed, and the only
 * link that stays clickable is the contact email; any other link keeps its words
 * but loses its destination.
 */
export function MessageText({ text }: { text: string }) {
  return (
    <ReactMarkdown
      skipHtml
      disallowedElements={["img"]}
      components={{
        a: ({ href, children }) =>
          href === allowedLink ? <a href={href}>{children}</a> : children,
      }}
    >
      {text}
    </ReactMarkdown>
  );
}
