import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import ExamlyApp from "@/components/ExamlyApp";
import { SESSION_COOKIE } from "@/lib/auth";
import { getGuestWorkspaceData, getPostBySlug, slugify } from "@/lib/workspace";

export const dynamic = "force-dynamic";

const rawSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
const siteUrl = rawSiteUrl && /^https?:\/\//i.test(rawSiteUrl) ? rawSiteUrl.replace(/\/+$/, "") : "https://allindiamocktest.com";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPostBySlug(slug);
  if (!post) {
    return { title: "Notification Not Found" };
  }
  const canonicalSlug = post.slug || slugify(post.titleEn);

  return {
    title: post.titleEn,
    description: post.summaryEn,
    alternates: { canonical: `/latest-job-updates/${canonicalSlug}` },
    openGraph: {
      type: "article",
      title: `${post.titleEn} | AllIndiamocktest`,
      description: post.summaryEn,
      url: `/latest-job-updates/${canonicalSlug}`,
      publishedTime: post.publishedAt ? new Date(post.publishedAt).toISOString() : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: post.titleEn,
      description: post.summaryEn,
    },
  };
}

export default async function LatestJobPostDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getPostBySlug(slug);
  if (!post) notFound();

  const hasSession = (await cookies()).has(SESSION_COOKIE);
  const initialData = await getGuestWorkspaceData();
  const canonicalSlug = post.slug || slugify(post.titleEn);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: post.titleEn,
    description: post.summaryEn,
    datePublished: post.publishedAt ? new Date(post.publishedAt).toISOString() : new Date().toISOString(),
    author: { "@type": "Organization", name: "AllIndiamocktest" },
    publisher: { "@type": "Organization", name: "AllIndiamocktest", url: siteUrl },
    mainEntityOfPage: `${siteUrl}/latest-job-updates/${canonicalSlug}`,
    inLanguage: ["en", "hi"],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <article className="sr-only" aria-label={post.titleEn}>
        <h1>{post.titleEn}</h1>
        <p>{post.organizationEn} · {post.vacancies} · {post.applyDeadline}</p>
        <p>{post.summaryEn}</p>
        <p>{post.bodyEn}</p>
        {post.applicationFeeEn && <p>Application Fee: {post.applicationFeeEn}</p>}
        {post.ageLimitEn && <p>Age Limit: {post.ageLimitEn}</p>}
        <Link href="/latest-job-updates" prefetch={false}>Back to Latest Job Updates</Link>
      </article>
      <ExamlyApp initialData={initialData} initialPage="Exam Updates" initialPostSlug={canonicalSlug} pendingAuthSync={hasSession} />
    </>
  );
}
