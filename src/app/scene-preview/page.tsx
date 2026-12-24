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
  searchParams: Promise<{
    company?: string | string[];
    view?: string | string[];
  }>;
}) {
  if (process.env.VERCEL_ENV === "production") notFound();
  // ?company= tries a name on the cafe sign, ?view= looks through a camera of public/scene/land/layout.json.
  const { company, view } = await searchParams;
  return (
    <main>
      <PreviewTalk
        cafeSign={typeof company === "string" ? company : null}
        view={typeof view === "string" ? view : null}
      />
    </main>
  );
}
