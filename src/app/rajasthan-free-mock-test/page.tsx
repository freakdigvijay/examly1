import type { Metadata } from "next";
import { notFound } from "next/navigation";
import RajasthanLandingPage from "@/components/seo/RajasthanLandingPage";
import { getRajasthanConfigBySlug, getRajasthanLandingData } from "@/lib/rajasthan-seo";
import { buildSeoMetadata } from "@/lib/seo";

const SLUG = "rajasthan-free-mock-test";
const config = getRajasthanConfigBySlug(SLUG)!;

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildSeoMetadata({
  title: config.seoTitle,
  description: config.metaDescription,
  path: `/${SLUG}`,
  keywords: config.keywords,
});

export default async function RajasthanFreeMockTestPage() {
  const data = await getRajasthanLandingData(SLUG);
  if (!data) notFound();
  return <RajasthanLandingPage data={data} />;
}
