import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

const rawSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
const siteUrl = rawSiteUrl && /^https?:\/\//i.test(rawSiteUrl) ? rawSiteUrl.replace(/\/+$/, "") : "https://allindiamocktest.com";
const title = "AllIndiamocktest — Bilingual Mock Tests & Latest Job Updates";
const description = "Prepare smarter for SSC CGL, CHSL, UPSC, IBPS PO, RRB NTPC, Rajasthan CET & State PSC exams with bilingual Hindi-English mock tests, Latest Job Updates, Admit Cards, Results & Ad-Free UPI membership.";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#4868ed" },
    { media: "(prefers-color-scheme: dark)", color: "#101827" },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: title, template: "%s | AllIndiamocktest" },
  description,
  applicationName: "AllIndiamocktest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "AllIndiamocktest",
  },
  keywords: [
    "AllIndiamocktest",
    "latest job updates",
    "sarkari result admit card",
    "SSC CGL mock test",
    "Rajasthan CET mock test",
    "UPSC practice questions",
    "IBPS PO test",
    "RRB NTPC mock test",
    "bilingual Hindi English mock test",
  ],
  authors: [{ name: "AllIndiamocktest" }],
  alternates: { canonical: "/" },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: "/",
    siteName: "AllIndiamocktest",
    title,
    description,
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "AllIndiamocktest — Learn, Practice, Succeed" }],
  },
  twitter: { card: "summary_large_image", title, description, images: ["/og-image.png"] },
  icons: { icon: "/favicon.svg" },
  category: "Education",
};

const structuredData = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "AllIndiamocktest",
  applicationCategory: "EducationalApplication",
  operatingSystem: "Web browser",
  description,
  url: siteUrl,
  offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
  featureList: [
    "Bilingual Hindi and English MCQ mock tests",
    "Latest Job Updates, Admit Cards, Results & Answer Keys",
    "Official Exam Syllabus & Vacancy Breakdowns",
    "Performance Analytics & Bookmarks",
    "Zero-fee UPI Ad-Free Membership via YouPI-PG",
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <script async src="https://www.googletagmanager.com/gtm.js?id=GTM-KLRKJNKQ"></script>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', 'GTM-KLRKJNKQ');
            `,
          }}
        />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
        {children}
      </body>
    </html>
  );
}
