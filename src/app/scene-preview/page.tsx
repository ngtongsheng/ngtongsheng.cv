import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PreviewTalk } from "./preview-talk";

export const metadata: Metadata = {
  title: "Scene preview",
  robots: { index: false, follow: false },
};

/** The new island's cafe corner, kept off the live site until the switch. */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ company?: string | string[] }>;
}) {
  if (process.env.VERCEL_ENV === "production") notFound();
  // ?company= tries a name on the cafe sign.
  const { company } = await searchParams;
  return (
    <main>
      <PreviewTalk cafeSign={typeof company === "string" ? company : null} />
    </main>
  );
}
