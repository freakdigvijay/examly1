import { cookies } from "next/headers";
import Link from "next/link";
import ExamlyApp from "@/components/ExamlyApp";
import { SESSION_COOKIE } from "@/lib/auth";
import { getGuestWorkspaceData } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const hasSession = (await cookies()).has(SESSION_COOKIE);
  const initialData = await getGuestWorkspaceData();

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
          <Link href="/exams" prefetch={false}>Explore Government Exams</Link>
          <Link href="/rajasthan-free-mock-test" prefetch={false}>Rajasthan Free Mock Tests</Link>
          <Link href="/latest-job-updates" prefetch={false}>Latest Job Updates, Admit Cards & Results</Link>
          <Link href="/practice" prefetch={false}>Practice Zone</Link>
          <Link href="/membership" prefetch={false}>Ad-Free Membership via UPI</Link>
        </nav>
      </article>
      <ExamlyApp initialData={initialData} initialPage="Overview" pendingAuthSync={hasSession} />
    </>
  );
}
