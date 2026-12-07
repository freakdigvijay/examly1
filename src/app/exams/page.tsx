import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import ExamlyApp from "@/components/ExamlyApp";
import { SESSION_COOKIE } from "@/lib/auth";
import { getGuestWorkspaceData } from "@/lib/workspace";
import { getStaticCatalog } from "@/lib/static-data";

export const dynamic = "force-dynamic";

const rawSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
const siteUrl = rawSiteUrl && /^https?:\/\//i.test(rawSiteUrl) ? rawSiteUrl.replace(/\/+$/, "") : "https://allindiamocktest.com";

export const metadata: Metadata = {
  title: "Explore Government Exams & Bilingual Mock Tests",
  description:
    "Browse SSC CGL, SSC CHSL, UPSC CSE, IBPS PO, SBI PO, Railway RRB NTPC, State PSC, and Police Recruitment bilingual mock tests on AllIndiamocktest.",
  alternates: { canonical: "/exams" },
  openGraph: {
    title: "Explore Government Exams | AllIndiamocktest",
    description:
      "Browse SSC CGL, UPSC CSE, IBPS PO, RRB NTPC, State PSC, and Police bilingual mock tests and syllabus.",
    url: "/exams",
  },
};

export default async function ExamsPage() {
  const hasSession = (await cookies()).has(SESSION_COOKIE);
  const [initialData, catalog] = await Promise.all([getGuestWorkspaceData(), getStaticCatalog()]);
  const seoExams = initialData.exams.length ? initialData.exams : catalog.exams.filter((e) => e.active);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Explore Competitive & Government Exams",
    url: `${siteUrl}/exams`,
    description: "Directory of central and state competitive exam mock tests on AllIndiamocktest.",
    hasPart: seoExams.map((e) => ({
      "@type": "Course",
      name: `${e.name} Bilingual Mock Test Series`,
      description: e.description ?? e.category,
      url: `${siteUrl}/exams/${e.slug}`,
      provider: { "@type": "Organization", name: "AllIndiamocktest" },
    })),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <article className="sr-only" aria-label="Competitive exams catalog">
        <h1>Competitive Government Examinations — AllIndiamocktest</h1>
        <ul>
          {seoExams.map((exam) => (
            <li key={exam.id}>
              <Link href={`/exams/${exam.slug}`} prefetch={false}>{exam.name} ({exam.category}) — {exam.description}</Link>
            </li>
          ))}
        </ul>
      </article>
      <ExamlyApp initialData={initialData} initialPage="Explore Exams" pendingAuthSync={hasSession} />
    </>
  );
}
