import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import ExamlyApp from "@/components/ExamlyApp";
import { SESSION_COOKIE } from "@/lib/auth";
import { getGuestWorkspaceData } from "@/lib/workspace";
import { getStaticUpdates } from "@/lib/static-data";

export const dynamic = "force-dynamic";

const rawSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
const siteUrl = rawSiteUrl && /^https?:\/\//i.test(rawSiteUrl) ? rawSiteUrl.replace(/\/+$/, "") : "https://allindiamocktest.com";

export const metadata: Metadata = {
  title: "Latest Job Updates, Admit Cards, Results & Answer Keys",
  description:
    "Check latest government job notifications, Rajasthan CET, SSC CGL, RRB NTPC, IBPS PO admit cards, results, answer keys, application fees, and syllabus in Hindi & English.",
  alternates: { canonical: "/latest-job-updates" },
  openGraph: {
    title: "Latest Job Updates, Admit Cards & Results | AllIndiamocktest",
    description:
      "Bilingual Sarkari job notifications, admit cards, results, answer keys & exam syllabus boards.",
    url: "/latest-job-updates",
  },
};

export default async function LatestJobUpdatesPage() {
  const hasSession = (await cookies()).has(SESSION_COOKIE);
  const [initialData, staticPosts] = await Promise.all([getGuestWorkspaceData(), getStaticUpdates()]);
  const seoPosts = initialData.posts.length ? initialData.posts : staticPosts;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Latest Job Updates, Admit Cards & Results",
    url: `${siteUrl}/latest-job-updates`,
    description: "Tayari-style bilingual government job alerts, admit cards, results, answer keys, and syllabus.",
    mainEntity: {
      "@type": "ItemList",
      itemListElement: seoPosts.map((p, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: `${siteUrl}/latest-job-updates/${p.slug}`,
        name: p.titleEn,
      })),
    },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <article className="sr-only" aria-label="Latest Sarkari job updates index">
        <h1>Latest Job Updates, Admit Cards, Results & Answer Keys — AllIndiamocktest</h1>
        <ul>
          {seoPosts.map((post) => (
            <li key={post.id}>
              <Link href={`/latest-job-updates/${post.slug}`} prefetch={false}>
                {post.titleEn} ({post.vacancies}) — Apply / Status: {post.applyDeadline}
              </Link>
            </li>
          ))}
        </ul>
      </article>
      <ExamlyApp initialData={initialData} initialPage="Exam Updates" pendingAuthSync={hasSession} />
    </>
  );
}
