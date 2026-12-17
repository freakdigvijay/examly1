import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import ExamlyApp from "@/components/ExamlyApp";
import { SESSION_COOKIE } from "@/lib/auth";
import { getExamBySlug, getGuestWorkspaceData, slugify } from "@/lib/workspace";
import { getStaticCatalog } from "@/lib/static-data";

export const dynamic = "force-dynamic";

const rawSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
const siteUrl = rawSiteUrl && /^https?:\/\//i.test(rawSiteUrl) ? rawSiteUrl.replace(/\/+$/, "") : "https://allindiamocktest.com";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const exam = await getExamBySlug(slug);
  if (!exam) {
    return { title: "Exam Not Found" };
  }
  const canonicalSlug = exam.slug || slugify(exam.name);
  const title = `${exam.name} Mock Tests, Previous Papers & Syllabus`;
  const description = `Practice bilingual Hindi & English ${exam.name} (${exam.category}) mock tests, topic quizzes, and latest notifications on AllIndiamocktest.`;

  return {
    title,
    description,
    alternates: { canonical: `/exams/${canonicalSlug}` },
    openGraph: {
      title: `${title} | AllIndiamocktest`,
      description,
      url: `/exams/${canonicalSlug}`,
    },
  };
}

export default async function ExamDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const exam = await getExamBySlug(slug);
  if (!exam) notFound();

  const hasSession = (await cookies()).has(SESSION_COOKIE);
  const [initialData, catalog] = await Promise.all([getGuestWorkspaceData(), getStaticCatalog()]);
  const allSubjects = initialData.subjects.length ? initialData.subjects : catalog.subjects;
  const examSubjects = allSubjects.filter((s) => s.examId === exam.id);
  const canonicalSlug = exam.slug || slugify(exam.name);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: `${exam.name} Bilingual Preparation & Mock Tests`,
    description: exam.description || `${exam.name} (${exam.category}) mock tests and practice questions.`,
    url: `${siteUrl}/exams/${canonicalSlug}`,
    provider: { "@type": "Organization", name: "AllIndiamocktest", url: siteUrl },
    inLanguage: ["en", "hi"],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <article className="sr-only" aria-label={`${exam.name} preparation details`}>
        <h1>{exam.name} — {exam.category} Mock Tests & Syllabus</h1>
        <p>{exam.description}</p>
        <h2>Subjects Covered</h2>
        <ul>
          {examSubjects.map((s) => (
            <li key={s.id}>{s.name}</li>
          ))}
        </ul>
        {Array.isArray(exam.syllabus) && exam.syllabus.length > 0 && (
          <section>
            <h2>Detailed Exam Pattern &amp; Syllabus</h2>
            {exam.syllabus.map((st, idx) => (
              <div key={idx}>
                <h3>
                  {st.stageEn}
                  {st.durationEn ? ` · ${st.durationEn}` : ""}
                  {st.totalQuestions ? ` · ${st.totalQuestions} Questions` : ""}
                  {st.totalMarks ? ` · ${st.totalMarks} Total Marks` : ""}
                </h3>
                {st.negativeMarkingEn && <p>Negative Marking: {st.negativeMarkingEn}</p>}
                <ul>
                  {(st.subjects ?? []).map((s, j) => (
                    <li key={j}>
                      {s.nameEn} ({s.marks}): {(s.topicsEn ?? []).join(", ")}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}
        <Link href="/exams" prefetch={false}>All Examinations</Link>
        <Link href="/latest-job-updates" prefetch={false}>Latest Job Updates</Link>
      </article>
      <ExamlyApp initialData={initialData} initialPage="Explore Exams" initialExamSlug={canonicalSlug} pendingAuthSync={hasSession} />
    </>
  );
}
