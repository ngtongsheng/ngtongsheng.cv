import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  // The strict CSP blocks the dev badge's inline styles, so it renders as a blank box over the logo.
  devIndicators: false,
  // The design library ships its parts as TSX source, which Next only compiles for packages named here.
  transpilePackages: ["@ngtongsheng/design-system"],
  // The blog page reads its article from disk at runtime; make sure the file ships with the route.
  outputFileTracingIncludes: {
    "/blog/agent-harness-for-support-tickets": ["./src/app/blog/agent-harness-for-support-tickets/article.html"],
    "/blog/how-i-automate-my-work": ["./src/app/blog/how-i-automate-my-work/article.html"],
    "/blog/how-our-agentic-setup-works": ["./src/app/blog/how-our-agentic-setup-works/article.html"],
    "/blog/from-singing-to-rust-apps": ["./src/app/blog/from-singing-to-rust-apps/article.html"],
  },
  async headers() {
    return [
      {
        // The Content-Security-Policy is per request (it carries a nonce), so src/proxy.ts sets it.
        source: "/:path*",
        headers: [
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
          },
        ],
      },
      {
        // The export script puts a hash of the content in these names, so a changed file gets a new address.
        // The manifests carry no hash and keep the default, which asks the server every time.
        source: "/scene/:set/:file([^/]+\\.[0-9a-f]{10}\\.[^/]+)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        // Company links are private: keep them out of search results and out of Referer headers.
        // The pattern also matches unknown links, which render the public page, so the two look the same (and the two-segment API paths, where the headers do no harm). Blog posts are also two segments, so they are excluded.
        // Listed after the rule above so its no-referrer replaces the default.
        source: "/:company((?!blog(?:/|$))[^/]+)/:role",
        headers: [
          { key: "X-Robots-Tag", value: "noindex" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
};

export default config;
