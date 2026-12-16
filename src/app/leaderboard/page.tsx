import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import ExamlyApp from "@/components/ExamlyApp";
import { SESSION_COOKIE } from "@/lib/auth";
import { getGuestWorkspaceData } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Daily Leaderboard — Top Aspirants Ranking",
  description:
    "View the live daily leaderboard of logged-in aspirants ranked by total correct answers on AllIndiamocktest.",
  alternates: { canonical: "/leaderboard" },
  openGraph: {
    title: "Daily Leaderboard | AllIndiamocktest",
    description: "Live daily rankings of logged-in aspirants ranked by total correct answers.",
    url: "/leaderboard",
  },
};

export default async function LeaderboardPage() {
  const hasSession = (await cookies()).has(SESSION_COOKIE);
  const initialData = await getGuestWorkspaceData();

  return (
    <>
      <article className="sr-only" aria-label="AllIndiamocktest Daily Leaderboard">
        <h1>Daily Leaderboard — Top Aspirants Ranking</h1>
        <p>
          Live daily rankings of logged-in aspirants ranked by total correct answers on AllIndiamocktest.
        </p>
        <Link href="/exams" prefetch={false}>Explore Exams</Link>
        <Link href="/practice" prefetch={false}>Practice Zone</Link>
      </article>
      <ExamlyApp initialData={initialData} initialPage="Leaderboard" pendingAuthSync={hasSession} />
    </>
  );
}
