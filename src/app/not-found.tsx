import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Compass, GraduationCap, Home } from "lucide-react";
import { buildSeoMetadata } from "@/lib/seo";
import { RAJASTHAN_HUB_SLUG } from "@/lib/rajasthan-seo";

export const metadata: Metadata = buildSeoMetadata({
  title: "Page Not Found (404) | AllIndiamocktest",
  description:
    "The page you requested could not be found on AllIndiamocktest. Explore free Rajasthan and All-India government exam mock tests.",
  path: "/404",
  noIndex: true,
});

export default function NotFound() {
  return (
    <main className="rj-notfound-wrap">
      <section className="rj-notfound card" aria-labelledby="notfound-title">
        <div className="rj-notfound-icon" aria-hidden="true">
          <GraduationCap size={26} />
        </div>
        <span className="tag danger">HTTP 404 — Page Not Found</span>
        <h1 id="notfound-title">We couldn&apos;t find that page</h1>
        <p>
          The mock test or guide URL may have moved or been mistyped. Jump directly into our free online
          mock tests, Rajasthan GK practice hub, or exam directory below.
        </p>

        <div className="rj-cta-row rj-notfound-actions">
          <Link href="/" className="btn btn-primary">
            <Home size={16} /> Back to Home
          </Link>
          <Link href={`/${RAJASTHAN_HUB_SLUG}`} className="btn btn-outline">
            <Compass size={16} /> Rajasthan Free Mock Tests
          </Link>
          <Link href="/exams" className="btn btn-outline">
            Explore All Exams <ArrowRight size={15} />
          </Link>
          <Link href="/practice" className="btn btn-outline">
            Practice Zone
          </Link>
        </div>
      </section>
    </main>
  );
}
