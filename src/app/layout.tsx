import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://examly.app";
const title = "Examly — Learn. Practice. Succeed.";
const description = "Prepare smarter for SSC, UPSC, Banking, Railway and other competitive exams with personalized MCQ practice, mock tests, and detailed performance analytics.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: title, template: "%s | Examly" },
  description,
  applicationName: "Examly",
  keywords: ["government exam preparation", "online MCQ practice", "SSC CGL mock test", "UPSC practice questions", "IBPS PO test", "RRB NTPC mock test", "competitive exam analytics"],
  authors: [{ name: "Examly" }],
  alternates: { canonical: "/" },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "/",
    siteName: "Examly",
    title,
    description,
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "Examly — Learn, practice and succeed" }],
  },
  twitter: { card: "summary_large_image", title, description, images: ["/og-image.png"] },
  icons: { icon: "/favicon.svg" },
  category: "Education",
};

const structuredData = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Examly",
  applicationCategory: "EducationalApplication",
  operatingSystem: "Web browser",
  description,
  url: siteUrl,
  image: `${siteUrl}/og-image.png`,
  offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
  featureList: ["Custom MCQ mock tests", "Topic-wise practice", "Previous year questions", "Performance analytics", "Bookmarked questions", "Admin question bank management"],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
        {children}
      </body>
    </html>
  );
}
