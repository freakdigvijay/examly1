import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import ExamlyApp from "@/components/ExamlyApp";
import { SESSION_COOKIE } from "@/lib/auth";
import { getGuestWorkspaceData } from "@/lib/workspace";

export const dynamic = "force-dynamic";

const rawSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
const siteUrl = rawSiteUrl && /^https?:\/\//i.test(rawSiteUrl) ? rawSiteUrl.replace(/\/+$/, "") : "https://allindiamocktest.com";

export const metadata: Metadata = {
  title: "Ad-Free Membership via YouPI-PG Free UPI Payment",
  description:
    "Remove all ads across mock tests and Latest Job Updates on AllIndiamocktest using zero-fee direct UPI payments powered by YouPI-PG.",
  alternates: { canonical: "/membership" },
  openGraph: {
    title: "Pro Membership via YouPI-PG UPI | AllIndiamocktest",
    description:
      "Upgrade to AllIndiamocktest Pro starting at ₹29/month (₹179 / 6 months, ₹299 / year) via zero-fee YouPI-PG UPI checkout.",
    url: "/membership",
  },
};

export default async function MembershipPage() {
  const hasSession = (await cookies()).has(SESSION_COOKIE);
  const initialData = await getGuestWorkspaceData();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: "AllIndiamocktest Pro Membership",
    description: "Zero-fee YouPI-PG UPI membership unlocking unlimited TCS iON mock tests, AI explanations, Mistake Notebook, and ad-free prep.",
    url: `${siteUrl}/membership`,
    offers: {
      "@type": "AggregateOffer",
      lowPrice: "29",
      highPrice: "299",
      priceCurrency: "INR",
    },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <article className="sr-only" aria-label="Pro Membership">
        <h1>AllIndiamocktest Pro Membership via YouPI-PG UPI</h1>
        <p>
          Unlock unlimited TCS iON mock tests, AI step-by-step solutions, Weak-Topic AI Quiz Generator, Mistake Notebook,
          and ad-free prep using zero-fee UPI payments (Monthly ₹29 for 30 days, 6 Months ₹179, Annual ₹299).
        </p>
        <Link href="/exams" prefetch={false}>Explore Exams</Link>
        <Link href="/latest-job-updates" prefetch={false}>Latest Job Updates</Link>
      </article>
      <ExamlyApp initialData={initialData} initialPage="Membership" pendingAuthSync={hasSession} />
    </>
  );
}
