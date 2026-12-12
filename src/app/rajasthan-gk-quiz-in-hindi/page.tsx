import type { Metadata } from "next";
import { notFound } from "next/navigation";
import RajasthanLandingPage from "@/components/seo/RajasthanLandingPage";
import { getRajasthanConfigBySlug, getRajasthanLandingData } from "@/lib/rajasthan-seo";
import { buildSeoMetadata } from "@/lib/seo";

const SLUG = "rajasthan-gk-quiz-in-hindi";
const config = getRajasthanConfigBySlug(SLUG)!;

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildSeoMetadata({
  title: config.seoTitle,
  description: config.metaDescription,
  path: `/${SLUG}`,
  keywords: config.keywords,
  locale: "hi_IN",
});

export default async function RajasthanGkQuizHindiPage() {
  const data = await getRajasthanLandingData(SLUG);
  if (!data) notFound();
  return <RajasthanLandingPage data={data} />;
}
