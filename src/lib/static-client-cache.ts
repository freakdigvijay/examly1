import type { CategoryItem, Exam, Question, Subject, Topic } from "@/components/types";

export type RawExamsEn = { exams: Exam[]; subjects: Subject[]; topics: Topic[] };

export type RawExamsHi = {
  exams: Record<string, { nameHi: string; categoryHi: string; descriptionHi: string }>;
  subjects: Record<string, string>;
  topics: Record<string, string>;
};

export type RawQuestionHiMap = Record<string, { textHi: string; optionsHi: string[]; explanationHi: string }>;

export type RawPostEn = {
  id: string;
  slug: string;
  examId: string | null;
  category: string;
  organizationEn: string;
  titleEn: string;
  summaryEn: string;
  bodyEn: string;
  vacancies: string;
  eligibilityEn: string;
  applicationFeeEn?: string | null;
  ageLimitEn?: string | null;
  selectionProcessEn?: string | null;
  officialUrl?: string | null;
  statusBadgeEn?: string | null;
  applyDeadline: string;
  examDateLabel: string;
  importantDates: Array<{ labelEn: string; dateEn: string }>;
  vacancyBreakdown: Array<{ postEn: string; count: string; eligibilityEn: string }>;
  syllabus: Array<{
    stageEn: string;
    durationEn?: string;
    negativeMarkingEn?: string;
    modeEn?: string;
    totalQuestions?: number | null;
    totalMarks?: number | null;
    subjects: Array<{
      nameEn: string;
      questionCount?: number | null;
      totalMarks?: number | null;
      durationEn?: string;
      marks: string;
      topicsEn: string[];
    }>;
  }>;
  faqs?: Array<{ questionEn: string; answerEn: string }>;
  seoTitle?: string | null;
  seoDescription?: string | null;
  seoKeywords?: string[];
  focusKeyword?: string | null;
  canonicalUrl?: string | null;
  ogImage?: string | null;
  noIndex?: boolean;
  featured: boolean;
  publishedAt: string;
  updatedAt?: string;
};

export type RawUpdatesHi = Record<
  string,
  {
    organizationHi: string;
    titleHi: string;
    summaryHi: string;
    bodyHi: string;
    eligibilityHi: string;
    applicationFeeHi?: string | null;
    ageLimitHi?: string | null;
    selectionProcessHi?: string | null;
    statusBadgeHi?: string | null;
    importantDatesHi?: Array<{ labelHi: string; dateHi: string }>;
    vacancyBreakdownHi?: Array<{ postHi: string; eligibilityHi: string }>;
    syllabusHi?: Array<{
      stageHi: string;
      durationHi?: string;
      negativeMarkingHi?: string;
      modeHi?: string;
      subjectsHi: Array<{ nameHi: string; topicsHi: string[] }>;
    }>;
    faqsHi?: Array<{ questionHi: string; answerHi: string }>;
  }
>;

export type StaticCatalogBundle = {
  categories: CategoryItem[] | null;
  catalog: RawExamsEn | null;
  updates: RawPostEn[] | null;
};

export type StaticHindiBundle = {
  exHi: RawExamsHi | null;
  upHi: RawUpdatesHi | null;
  qMap: RawQuestionHiMap;
};

let catalogBundleCache: StaticCatalogBundle | null = null;
let catalogBundlePromise: Promise<StaticCatalogBundle> | null = null;

let hindiBundleCache: StaticHindiBundle | null = null;
let hindiBundlePromise: Promise<StaticHindiBundle> | null = null;

let dailyCaCache: Question[] | null = null;
let dailyCaPromise: Promise<Question[]> | null = null;

let questionsPoolCache: Question[] | null = null;
let questionsPoolPromise: Promise<Question[]> | null = null;

export function peekStaticCatalogBundle(): StaticCatalogBundle | null {
  return catalogBundleCache;
}

export function invalidateStaticCatalogCache() {
  catalogBundleCache = null;
  catalogBundlePromise = null;
}

export function updateStaticCatalogCache(patch: Partial<StaticCatalogBundle>): StaticCatalogBundle {
  const next: StaticCatalogBundle = {
    categories: patch.categories !== undefined ? patch.categories : (catalogBundleCache?.categories ?? null),
    catalog: patch.catalog !== undefined ? patch.catalog : (catalogBundleCache?.catalog ?? null),
    updates: patch.updates !== undefined ? patch.updates : (catalogBundleCache?.updates ?? null),
  };
  catalogBundleCache = next;
  return next;
}

export function updateStaticUpdatesHiCache(updatesHi: RawUpdatesHi): void {
  if (hindiBundleCache) {
    hindiBundleCache = { ...hindiBundleCache, upHi: updatesHi };
  }
}

export async function getStaticCatalogBundle(): Promise<StaticCatalogBundle> {
  if (catalogBundleCache) {
    return catalogBundleCache;
  }
  if (catalogBundlePromise) {
    return catalogBundlePromise;
  }

  const pending = Promise.all([
    fetch("/api/catalog/categories.json"),
    fetch("/api/catalog/exams-en.json"),
    fetch("/api/catalog/updates-en.json"),
  ])
    .then(async ([catRes, exRes, upRes]) => {
      const [catJson, exJson, upJson] = await Promise.all([
        catRes.ok ? catRes.json() : null,
        exRes.ok ? exRes.json() : null,
        upRes.ok ? upRes.json() : null,
      ]);
      const bundle: StaticCatalogBundle = {
        categories: Array.isArray(catJson) ? (catJson as CategoryItem[]) : null,
        catalog: exJson ? (exJson as RawExamsEn) : null,
        updates: Array.isArray(upJson) ? (upJson as RawPostEn[]) : null,
      };
      catalogBundleCache = bundle;
      return bundle;
    })
    .finally(() => {
      catalogBundlePromise = null;
    });

  catalogBundlePromise = pending;
  return pending;
}

export function peekStaticHindiBundle(): StaticHindiBundle | null {
  return hindiBundleCache;
}

export async function getStaticHindiBundle(): Promise<StaticHindiBundle> {
  if (hindiBundleCache) {
    return hindiBundleCache;
  }
  if (hindiBundlePromise) {
    return hindiBundlePromise;
  }

  const pending = Promise.all([
    fetch("/api/catalog/exams-hi.json"),
    fetch("/api/catalog/updates-hi.json"),
    fetch("/data/questions-hi.json"),
    fetch("/data/daily-ca-hi.json"),
  ])
    .then(async ([exRes, upRes, qRes, caRes]) => {
      const [exHi, upHi, qHi, caHi] = await Promise.all([
        exRes.ok ? exRes.json() : null,
        upRes.ok ? upRes.json() : null,
        qRes.ok ? qRes.json() : {},
        caRes.ok ? caRes.json() : {},
      ]);
      const bundle: StaticHindiBundle = {
        exHi: exHi as RawExamsHi | null,
        upHi: upHi as RawUpdatesHi | null,
        qMap: { ...(qHi as RawQuestionHiMap), ...(caHi as RawQuestionHiMap) },
      };
      hindiBundleCache = bundle;
      return bundle;
    })
    .finally(() => {
      hindiBundlePromise = null;
    });

  hindiBundlePromise = pending;
  return pending;
}

export async function getDailyCaBundle(): Promise<Question[]> {
  if (dailyCaCache) {
    return dailyCaCache;
  }
  if (dailyCaPromise) {
    return dailyCaPromise;
  }

  const pending = fetch("/data/daily-ca-en.json")
    .then(async (res) => {
      if (!res.ok) {
        throw new Error("Daily Current Affairs quiz is currently unavailable.");
      }
      const list = (await res.json()) as Question[];
      dailyCaCache = list;
      return list;
    })
    .finally(() => {
      dailyCaPromise = null;
    });

  dailyCaPromise = pending;
  return pending;
}

export async function getStaticQuestionsBundle(): Promise<Question[]> {
  if (questionsPoolCache && questionsPoolCache.length > 0) {
    return questionsPoolCache;
  }
  if (questionsPoolPromise) {
    return questionsPoolPromise;
  }

  const pending = Promise.all([fetch("/data/questions-en.json"), getDailyCaBundle().catch(() => [] as Question[])])
    .then(async ([qRes, caList]) => {
      const qList = qRes.ok ? ((await qRes.json()) as Question[]) : [];
      const combined = [...qList, ...caList];
      questionsPoolCache = combined;
      return combined;
    })
    .finally(() => {
      questionsPoolPromise = null;
    });

  questionsPoolPromise = pending;
  return pending;
}
