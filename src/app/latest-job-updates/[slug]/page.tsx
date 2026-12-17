import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import ExamlyApp from "@/components/ExamlyApp";
import { SESSION_COOKIE } from "@/lib/auth";
import { buildBreadcrumbJsonLd, buildOrganizationJsonLd, getSiteUrl } from "@/lib/seo";
import { getGuestWorkspaceData, getPostBySlug, slugify } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPostBySlug(slug);
  if (!post) {
    return { title: "Notification Not Found" };
  }
  const canonicalSlug = post.slug || slugify(post.titleEn);
  const seoTitle = post.seoTitle?.trim() || post.titleEn;
  const seoDescription = post.seoDescription?.trim() || post.summaryEn;
  const keywords =
    post.seoKeywords && post.seoKeywords.length > 0
      ? post.seoKeywords
      : [
          post.organizationEn,
          post.category.replace(/_/g, " "),
          "latest government exam updates",
          "sarkari exam notification",
          "mock test preparation",
        ];

  return {
    title: seoTitle,
    description: seoDescription,
    keywords,
    alternates: { canonical: `/latest-job-updates/${canonicalSlug}` },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
    openGraph: {
      type: "article",
      locale: "en_IN",
      siteName: "AllIndiamocktest",
      title: `${seoTitle} | AllIndiamocktest`,
      description: seoDescription,
      url: `/latest-job-updates/${canonicalSlug}`,
      publishedTime: post.publishedAt ? new Date(post.publishedAt).toISOString() : undefined,
      images: [
        {
          url: "/og-image.png",
          width: 1200,
          height: 630,
          alt: seoTitle,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: seoTitle,
      description: seoDescription,
      images: ["/og-image.png"],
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
  const siteUrl = getSiteUrl();
  const linkedExam = post.examId ? initialData.exams.find((e) => e.id === post.examId) : null;
  const linkedExamSlug = linkedExam ? linkedExam.slug || slugify(linkedExam.name) : null;
  const publishedIso = post.publishedAt ? new Date(post.publishedAt).toISOString() : new Date().toISOString();

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      buildOrganizationJsonLd(siteUrl),
      buildBreadcrumbJsonLd(
        [
          { name: "Home", path: "/" },
          { name: "Latest Job Updates", path: "/latest-job-updates" },
          { name: post.titleEn, path: `/latest-job-updates/${canonicalSlug}` },
        ],
        siteUrl
      ),
      {
        "@type": "NewsArticle",
        headline: post.seoTitle?.trim() || post.titleEn,
        description: post.seoDescription?.trim() || post.summaryEn,
        datePublished: publishedIso,
        dateModified: publishedIso,
        articleSection: post.category.replace(/_/g, " "),
        keywords: post.seoKeywords?.length ? post.seoKeywords.join(", ") : `${post.organizationEn}, ${post.titleEn}`,
        image: [`${siteUrl}/og-image.png`],
        author: { "@type": "Organization", name: "AllIndiamocktest", url: siteUrl },
        publisher: { "@id": `${siteUrl}/#organization` },
        mainEntityOfPage: `${siteUrl}/latest-job-updates/${canonicalSlug}`,
        inLanguage: ["en", "hi"],
      },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <article className="sr-only" aria-label={post.titleEn}>
        <h1>{post.titleEn}</h1>
        <p>{post.organizationEn} · {post.vacancies} · {post.applyDeadline} · {post.examDateLabel}</p>
        <p>{post.summaryEn}</p>
        <p>{post.bodyEn}</p>
        <p>Eligibility: {post.eligibilityEn}</p>
        {post.applicationFeeEn && <p>Application Fee: {post.applicationFeeEn}</p>}
        {post.ageLimitEn && <p>Age Limit: {post.ageLimitEn}</p>}
        {post.selectionProcessEn && <p>Selection Process: {post.selectionProcessEn}</p>}
        {post.importantDates.length > 0 && (
          <section>
            <h2>Important Dates</h2>
            <ul>
              {post.importantDates.map((d, idx) => (
                <li key={idx}>{d.labelEn}: {d.dateEn}</li>
              ))}
            </ul>
          </section>
        )}
        {post.vacancyBreakdown.length > 0 && (
          <section>
            <h2>Vacancy Breakdown</h2>
            <ul>
              {post.vacancyBreakdown.map((v, idx) => (
                <li key={idx}>{v.postEn} ({v.count}) — {v.eligibilityEn}</li>
              ))}
            </ul>
          </section>
        )}
        {post.syllabus.length > 0 && (
          <section>
            <h2>Syllabus</h2>
            {post.syllabus.map((st, idx) => (
              <div key={idx}>
                <h3>{st.stageEn}</h3>
                <ul>
                  {st.subjects.map((s, j) => (
                    <li key={j}>{s.nameEn} ({s.marks}): {s.topicsEn.join(", ")}</li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}
        <nav aria-label="Post navigation">
          <Link href="/latest-job-updates" prefetch={false}>Back to Latest Job Updates</Link>
          {linkedExam && linkedExamSlug && (
            <Link href={`/exams/${linkedExamSlug}`} prefetch={false}>Go to {linkedExam.name} Exam</Link>
          )}
        </nav>
      </article>
      <ExamlyApp initialData={initialData} initialPage="Exam Updates" initialPostSlug={canonicalSlug} pendingAuthSync={hasSession} />
    </>
  );
}
