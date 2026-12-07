import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import ExamlyApp from "@/components/ExamlyApp";
import { SESSION_COOKIE } from "@/lib/auth";
import { getGuestWorkspaceData } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Practice Zone — Custom Bilingual Mock Tests & Speed Quizzes",
  description:
    "Create custom bilingual Hindi & English MCQ mock tests by exam, subject, topic, difficulty, and timer on AllIndiamocktest.",
  alternates: { canonical: "/practice" },
  openGraph: {
    title: "Practice Zone | AllIndiamocktest",
    description: "Custom bilingual MCQ mock tests, daily quizzes, speed tests, and bookmarked revision.",
    url: "/practice",
  },
};

export default async function PracticePage() {
  const hasSession = (await cookies()).has(SESSION_COOKIE);
  const initialData = await getGuestWorkspaceData();

  return (
    <>
      <article className="sr-only" aria-label="AllIndiamocktest Practice Zone">
        <h1>Practice Zone — Build Custom Bilingual Mock Tests</h1>
        <p>
          Choose from Topic Practice, Full Mock Test, Daily Quiz, Speed Test, Bookmarked Questions, and Incorrect Question
          revision modes on AllIndiamocktest.
        </p>
        <Link href="/exams" prefetch={false}>Explore Exams</Link>
        <Link href="/latest-job-updates" prefetch={false}>Latest Job Updates</Link>
      </article>
      <ExamlyApp initialData={initialData} initialPage="Practice Zone" pendingAuthSync={hasSession} />
    </>
  );
}
