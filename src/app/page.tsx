import Link from "next/link";
import ExamlyApp from "@/components/ExamlyApp";
import { getWorkspaceData } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const initialData = await getWorkspaceData();

  return (
    <>
      <article className="sr-only" aria-label="AllIndiamocktest platform overview">
        <h1>AllIndiamocktest — Bilingual Mock Tests & Latest Government Job Updates</h1>
        <p>
          AllIndiamocktest helps students prepare for SSC CGL, SSC CHSL, UPSC CSE, IBPS PO, SBI PO, Railway RRB NTPC,
          Rajasthan CET, State PSC, and Police Recruitment with bilingual Hindi and English mock tests, detailed
          explanations, and performance analytics.
        </p>
        <nav aria-label="Primary sections">
          <Link href="/exams">Explore Government Exams</Link>
          <Link href="/latest-job-updates">Latest Job Updates, Admit Cards & Results</Link>
          <Link href="/practice">Practice Zone</Link>
          <Link href="/membership">Ad-Free Membership via YouPI-PG</Link>
        </nav>
      </article>
      <ExamlyApp initialData={initialData} initialPage="Overview" />
    </>
  );
}
