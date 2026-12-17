import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import ExamlyApp from "@/components/ExamlyApp";
import { SESSION_COOKIE } from "@/lib/auth";
import { buildBreadcrumbJsonLd, buildFaqJsonLd, buildOrganizationJsonLd, getSiteUrl } from "@/lib/seo";
import { getGuestWorkspaceData, getPostBySlug, slugify } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPostBySlug(slug);
  if (!post) {
    return { title: "Notification Not Found" };
  }
  const canonicalSlug = post.slug || slugify(post.titleEn);
  const canonicalTarget = post.canonicalUrl?.trim() || `/latest-job-updates/${canonicalSlug}`;
  const seoTitle = post.seoTitle?.trim() || post.titleEn;
  const seoDescription = post.seoDescription?.trim() || post.summaryEn;
  const ogImageUrl = post.ogImage?.trim() || "/og-image.png";
  const baseKeywords =
    post.seoKeywords && post.seoKeywords.length > 0
      ? post.seoKeywords
      : [
          post.organizationEn,
          post.category.replace(/_/g, " "),
          "latest government exam updates",
          "sarkari exam notification",
          "mock test preparation",
        ];
  const keywords = post.focusKeyword?.trim()
    ? Array.from(new Set([post.focusKeyword.trim(), ...baseKeywords]))
    : baseKeywords;
  const publishedIso = post.publishedAt ? new Date(post.publishedAt).toISOString() : undefined;
  const modifiedIso = post.updatedAt ? new Date(post.updatedAt).toISOString() : publishedIso;

  return {
    title: seoTitle,
    description: seoDescription,
    keywords,
    alternates: { canonical: canonicalTarget },
    robots: post.noIndex
      ? {
          index: false,
          follow: true,
          googleBot: { index: false, follow: true },
        }
      : {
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
      publishedTime: publishedIso,
      modifiedTime: modifiedIso,
      images: [
        {
          url: ogImageUrl,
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
      images: [ogImageUrl],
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
  const modifiedIso = post.updatedAt ? new Date(post.updatedAt).toISOString() : publishedIso;
  const ogImageUrl = post.ogImage?.trim();
  const resolvedImage = ogImageUrl && /^https?:\/\//i.test(ogImageUrl) ? ogImageUrl : `${siteUrl}${ogImageUrl || "/og-image.png"}`;
  const keywordsList = Array.from(
    new Set([
      ...(post.focusKeyword?.trim() ? [post.focusKeyword.trim()] : []),
      ...(post.seoKeywords ?? []),
    ])
  );
  const postFaqs = Array.isArray(post.faqs) ? post.faqs.filter((f) => f.questionEn && f.answerEn) : [];

  const graphItems: Record<string, unknown>[] = [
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
      dateModified: modifiedIso,
      articleSection: post.category.replace(/_/g, " "),
      keywords: keywordsList.length ? keywordsList.join(", ") : `${post.organizationEn}, ${post.titleEn}`,
      image: [resolvedImage],
      author: { "@type": "Organization", name: "AllIndiamocktest", url: siteUrl },
      publisher: { "@id": `${siteUrl}/#organization` },
      mainEntityOfPage: `${siteUrl}/latest-job-updates/${canonicalSlug}`,
      inLanguage: ["en", "hi"],
    },
  ];

  if (postFaqs.length > 0) {
    graphItems.push(
      buildFaqJsonLd(postFaqs.map((f) => ({ question: f.questionEn, answer: f.answerEn })))
    );
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": graphItems,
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
            <h2>Exam Pattern &amp; Detailed Syllabus</h2>
            {post.syllabus.map((st, idx) => (
              <div key={idx}>
                <h3>
                  {st.stageEn}
                  {st.durationEn ? ` · ${st.durationEn}` : ""}
                  {st.totalQuestions ? ` · ${st.totalQuestions} Questions` : ""}
                  {st.totalMarks ? ` · ${st.totalMarks} Total Marks` : ""}
                </h3>
                {st.negativeMarkingEn && <p>Negative Marking: {st.negativeMarkingEn}</p>}
                <ul>
                  {st.subjects.map((s, j) => (
                    <li key={j}>
                      {s.nameEn}
                      {s.questionCount ? ` (${s.questionCount} Qs` : " ("}
                      {s.totalMarks ? `${s.questionCount ? ", " : ""}${s.totalMarks} Marks)` : `${s.marks})`}
                      : {s.topicsEn.join(", ")}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}
        {postFaqs.length > 0 && (
          <section>
            <h2>Frequently Asked Questions</h2>
            {postFaqs.map((fq, idx) => (
              <div key={idx}>
                <h3>{fq.questionEn}</h3>
                <p>{fq.answerEn}</p>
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
