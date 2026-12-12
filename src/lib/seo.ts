import type { Metadata } from "next";

export function getSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (raw && /^https?:\/\//i.test(raw)) {
    return raw.replace(/\/+$/, "");
  }
  return "https://allindiamocktest.com";
}

export interface SeoMetadataInput {
  title: string;
  description: string;
  path: string;
  keywords?: string[];
  noIndex?: boolean;
  locale?: string;
}

export function buildSeoMetadata({
  title,
  description,
  path,
  keywords,
  noIndex = false,
  locale = "en_IN",
}: SeoMetadataInput): Metadata {
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return {
    title: { absolute: title },
    description,
    keywords,
    alternates: { canonical: cleanPath },
    robots: noIndex
      ? { index: false, follow: true }
      : {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            "max-image-preview": "large",
            "max-snippet": -1,
          },
        },
    openGraph: {
      type: "website",
      locale,
      url: cleanPath,
      siteName: "AllIndiamocktest",
      title,
      description,
      images: [
        {
          url: "/og-image.png",
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/og-image.png"],
    },
  };
}

export function buildOrganizationJsonLd(siteUrl = getSiteUrl()) {
  return {
    "@type": "Organization",
    "@id": `${siteUrl}/#organization`,
    name: "AllIndiamocktest",
    url: siteUrl,
    logo: {
      "@type": "ImageObject",
      url: `${siteUrl}/og-image.png`,
      width: 1200,
      height: 630,
    },
  };
}

export function buildWebsiteJsonLd(siteUrl = getSiteUrl()) {
  return {
    "@type": "WebSite",
    "@id": `${siteUrl}/#website`,
    name: "AllIndiamocktest",
    url: siteUrl,
    inLanguage: ["en-IN", "hi-IN"],
    publisher: { "@id": `${siteUrl}/#organization` },
  };
}

export function buildBreadcrumbJsonLd(
  items: Array<{ name: string; path: string }>,
  siteUrl = getSiteUrl()
) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: item.path === "/" ? siteUrl : `${siteUrl}${item.path.startsWith("/") ? item.path : `/${item.path}`}`,
    })),
  };
}

export function buildWebPageJsonLd(
  {
    title,
    description,
    path,
    inLanguage = ["en-IN", "hi-IN"],
  }: { title: string; description: string; path: string; inLanguage?: string[] },
  siteUrl = getSiteUrl()
) {
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  const fullUrl = cleanPath === "/" ? siteUrl : `${siteUrl}${cleanPath}`;
  return {
    "@type": "WebPage",
    "@id": `${fullUrl}#webpage`,
    url: fullUrl,
    name: title,
    description,
    inLanguage,
    isPartOf: { "@id": `${siteUrl}/#website` },
    about: { "@id": `${siteUrl}/#organization` },
  };
}

export function buildFaqJsonLd(faqs: Array<{ question: string; answer: string }>) {
  return {
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };
}

export function buildQuizJsonLd(
  {
    name,
    description,
    path,
    educationalAlignment,
    inLanguage = ["en-IN", "hi-IN"],
    hasPart,
  }: {
    name: string;
    description: string;
    path: string;
    educationalAlignment?: string;
    inLanguage?: string[];
    hasPart?: Array<{ name: string; text: string }>;
  },
  siteUrl = getSiteUrl()
) {
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  const fullUrl = `${siteUrl}${cleanPath}`;
  return {
    "@type": "Quiz",
    "@id": `${fullUrl}#quiz`,
    name,
    description,
    url: fullUrl,
    inLanguage,
    isAccessibleForFree: true,
    provider: { "@id": `${siteUrl}/#organization` },
    ...(educationalAlignment ? { educationalAlignment } : {}),
    ...(hasPart && hasPart.length > 0
      ? {
          hasPart: hasPart.map((q) => ({
            "@type": "Question",
            name: q.name,
            text: q.text,
          })),
        }
      : {}),
  };
}
