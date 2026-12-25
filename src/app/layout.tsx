import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { phaseScript } from "@/island/time-of-day";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-ui" });

export const metadata: Metadata = {
  title: "Tong Sheng Ng",
  metadataBase: new URL("https://ngtongsheng.cv"),
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Android Chrome otherwise lays the keyboard over the page, hiding the question box pinned to the bottom.
  interactiveWidget: "resizes-content",
};

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  // The Content-Security-Policy nonce is made per request in src/proxy.ts, so no page may be
  // prerendered; reading the request headers keeps every page dynamic.
  const policy = (await headers()).get("content-security-policy") ?? "";
  const nonce = /'nonce-([^']+)'/.exec(policy)?.[1];
  // The font variables sit on <html> so the :root tokens in globals.css can read them. The script
  // stamps data-phase and data-hour on <html> before first paint, so React must not flag them.
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        <script nonce={nonce}>
          {/* ?hour= picks a look, so that a preview shows all four; the live site keeps the visitor's clock. */}
          {phaseScript(process.env.VERCEL_ENV !== "production")}
        </script>
      </head>
      <body>{children}</body>
    </html>
  );
}
