import fs from "node:fs";
import path from "node:path";
import { cache as reactCache } from "react";
import { revalidateTag, unstable_cache } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { catalogDocuments, type ExamDateItem, type VacancyRow, type SyllabusSection } from "@/db/schema";
import categoriesBundle from "../../public/data/categories.json";
import examsEnBundle from "../../public/data/exams-en.json";
import examsHiBundle from "../../public/data/exams-hi.json";
import questionsEnBundle from "../../public/data/questions-en.json";
import questionsHiBundle from "../../public/data/questions-hi.json";
import dailyCaEnBundle from "../../public/data/daily-ca-en.json";
import dailyCaHiBundle from "../../public/data/daily-ca-hi.json";
import updatesEnBundle from "../../public/data/updates-en.json";
import updatesHiBundle from "../../public/data/updates-hi.json";

export type StaticCategory = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  active: boolean;
  deleted?: boolean;
};

export type ExamSubjectWeightage = {
  subjectId: string;
  percentage: number;
  excludedSubtopics?: string[];
};

export type StaticExam = {
  id: string;
  name: string;
  slug: string;
  category: string;
  description: string | null;
  icon: string;
  color: string;
  defaultNegativeMark?: number;
  subjectWeightages?: ExamSubjectWeightage[];
  syllabus?: SyllabusSection[];
  active: boolean;
  deleted?: boolean;
  createdAt: string;
};

export type StaticSubject = {
  id: string;
  examId: string | null;
  name: string;
  deleted?: boolean;
};

export type StaticTopic = {
  id: string;
  subjectId: string;
  name: string;
  subtopics?: string[];
  deleted?: boolean;
};

export type StaticQuestion = {
  id: string;
  examId: string;
  questionCode: string;
  subjectId: string;
  topicId: string | null;
  subtopic: string | null;
  text: string;
  textHi: string | null;
  image: string | null;
  solutionImage: string | null;
  type: string;
  options: string[];
  optionsHi: string[] | null;
  correctAnswers: number[];
  explanation: string;
  explanationHi: string | null;
  difficulty: string;
  marks: number;
  negativeMarks: number;
  language: string;
  source: string | null;
  importSheet?: string | null;
  year: number | null;
  tags: string[];
  active: boolean;
  deleted?: boolean;
  createdAt: string;
};

export type StaticExamPost = {
  id: string;
  slug: string;
  examId: string | null;
  category: string;
  organizationEn: string;
  organizationHi: string;
  titleEn: string;
  titleHi: string;
  summaryEn: string;
  summaryHi: string;
  bodyEn: string;
  bodyHi: string;
  vacancies: string;
  eligibilityEn: string;
  eligibilityHi: string;
  applicationFeeEn: string | null;
  applicationFeeHi: string | null;
  ageLimitEn: string | null;
  ageLimitHi: string | null;
  selectionProcessEn: string | null;
  selectionProcessHi: string | null;
  officialUrl: string | null;
  statusBadgeEn: string | null;
  statusBadgeHi: string | null;
  applyDeadline: string;
  examDateLabel: string;
  importantDates: ExamDateItem[];
  vacancyBreakdown: VacancyRow[];
  syllabus: SyllabusSection[];
  faqs?: Array<{ questionEn: string; questionHi: string; answerEn: string; answerHi: string }>;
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

export type RawExamsEn = { exams: StaticExam[]; subjects: StaticSubject[]; topics: StaticTopic[] };
export type RawExamsHi = {
  exams: Record<string, { nameHi: string; categoryHi: string; descriptionHi: string }>;
  subjects: Record<string, string>;
  topics: Record<string, string>;
};

type RawQuestionEn = Omit<StaticQuestion, "textHi" | "optionsHi" | "explanationHi" | "questionCode" | "subtopic" | "solutionImage" | "createdAt"> & {
  questionCode?: string;
  subtopic?: string | null;
  solutionImage?: string | null;
  createdAt?: string;
};
type RawQuestionHiMap = Record<string, { textHi: string; optionsHi: string[]; explanationHi: string }>;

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
  applicationFeeEn: string | null;
  ageLimitEn: string | null;
  selectionProcessEn: string | null;
  officialUrl: string | null;
  statusBadgeEn: string | null;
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

export type RawPostHiMap = Record<
  string,
  {
    organizationHi: string;
    titleHi: string;
    summaryHi: string;
    bodyHi: string;
    eligibilityHi: string;
    applicationFeeHi: string | null;
    ageLimitHi: string | null;
    selectionProcessHi: string | null;
    statusBadgeHi: string | null;
    importantDatesHi: Array<{ labelHi: string; dateHi: string }>;
    vacancyBreakdownHi: Array<{ postHi: string; eligibilityHi: string }>;
    syllabusHi: Array<{
      stageHi: string;
      durationHi?: string;
      negativeMarkingHi?: string;
      modeHi?: string;
      subjectsHi: Array<{ nameHi: string; topicsHi: string[] }>;
    }>;
    faqsHi?: Array<{ questionHi: string; answerHi: string }>;
  }
>;

const bundledJsonMap: Record<string, unknown> = {
  "categories.json": categoriesBundle,
  "exams-en.json": examsEnBundle,
  "exams-hi.json": examsHiBundle,
  "questions-en.json": questionsEnBundle,
  "questions-hi.json": questionsHiBundle,
  "daily-ca-en.json": dailyCaEnBundle,
  "daily-ca-hi.json": dailyCaHiBundle,
  "updates-en.json": updatesEnBundle,
  "updates-hi.json": updatesHiBundle,
};

const WRITABLE_JSON_FILES = new Set([
  "categories.json",
  "exams-en.json",
  "exams-hi.json",
  "updates-en.json",
  "updates-hi.json",
]);

const CATALOG_DOC_KEYS: Record<string, string> = {
  "categories.json": "categories",
  "exams-en.json": "exams-en",
  "exams-hi.json": "exams-hi",
  "updates-en.json": "updates-en",
  "updates-hi.json": "updates-hi",
};

const cache = new Map<string, unknown>();

export class StaticCatalogReadOnlyError extends Error {
  constructor(message = "Static JSON catalog (/public/data/*.json) is read-only in Cloudflare Workers runtime.") {
    super(message);
    this.name = "StaticCatalogReadOnlyError";
  }
}

function resolveStaticDataFile(filename: string): string {
  const baseDir = path.resolve(process.cwd(), "public", "data");
  const resolved = path.resolve(baseDir, filename);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error(`Invalid static JSON path: ${filename}`);
  }
  return resolved;
}


function readBundleFallback<T>(filename: string, fallback: T, useMemoryCache = true): T {
  if (useMemoryCache && cache.has(filename)) return cache.get(filename) as T;
  // Prefer local disk JSON when running on Node.js so local dev edits persist across reloads;
  // fall back cleanly to ES-bundled JSON in Cloudflare Workers runtime.
  try {
    const resolved = resolveStaticDataFile(filename);
    if (fs.existsSync(resolved)) {
      const raw = fs.readFileSync(resolved, "utf8");
      const parsed = JSON.parse(raw) as T;
      if (useMemoryCache) cache.set(filename, parsed);
      return parsed;
    }
  } catch {
    // Expected inside edge Worker isolates without filesystem access
  }
  const bundled = bundledJsonMap[filename];
  if (bundled !== undefined) {
    if (useMemoryCache) cache.set(filename, bundled);
    return bundled as T;
  }
  return fallback;
}

const readCatalogDocCached = unstable_cache(
  async (filename: string, docKey: string): Promise<{ found: boolean; data: unknown }> => {
    try {
      const rows = await db
        .select({ data: catalogDocuments.data })
        .from(catalogDocuments)
        .where(eq(catalogDocuments.key, docKey))
        .limit(1);
      const raw = rows[0]?.data;
      if (raw !== undefined && raw !== null) {
        const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
        return { found: true, data: parsed };
      }
    } catch {
      // Table may not exist yet or D1 unavailable; fall through cleanly
    }
    return { found: false, data: null };
  },
  ["static-catalog-doc-v1"],
  { revalidate: 3600, tags: ["catalog", "workspace-public"] }
);

async function readCatalogDoc<T>(filename: string, fallback: T): Promise<T> {
  const docKey = CATALOG_DOC_KEYS[filename];
  if (docKey) {
    const cached = await readCatalogDocCached(filename, docKey);
    if (cached.found && cached.data !== null && cached.data !== undefined) {
      return cached.data as T;
    }
  }
  return readBundleFallback<T>(filename, fallback, false);
}

async function writeCatalogDoc<T>(filename: string, payload: T): Promise<void> {
  if (!WRITABLE_JSON_FILES.has(filename)) {
    throw new Error(`Disallowed static JSON write target: ${filename}`);
  }
  const docKey = CATALOG_DOC_KEYS[filename];
  if (!docKey) {
    throw new Error(`Missing catalog key for: ${filename}`);
  }

  await db
    .insert(catalogDocuments)
    .values({ key: docKey, data: payload, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: catalogDocuments.key,
      set: { data: payload, updatedAt: new Date() },
    });

  bundledJsonMap[filename] = payload;
  cache.set(filename, payload);

  // Best-effort local disk sync for Node.js dev (Cloudflare Workers filesystem is read-only)
  try {
    const resolved = resolveStaticDataFile(filename);
    fs.writeFileSync(resolved, JSON.stringify(payload, null, 2) + "\n", "utf8");
  } catch {
    // Ignore read-only filesystem errors in Cloudflare Workers
  }

  for (const tag of ["catalog", "workspace-public"]) {
    try {
      revalidateTag(tag, { expire: 0 });
    } catch {
      // Ignore outside Next.js request lifecycle
    }
  }
}

export function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/\+/g, " plus ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 96) || "item"
  );
}

export const getStaticCategories = reactCache(async (): Promise<StaticCategory[]> => {
  const list = await readCatalogDoc<StaticCategory[]>("categories.json", []);
  return Array.isArray(list) ? list.filter((c) => !c.deleted) : [];
});

export async function saveStaticCategories(categories: StaticCategory[]): Promise<void> {
  await writeCatalogDoc("categories.json", categories.filter((c) => !c.deleted));
}

export const getStaticCatalog = reactCache(async (): Promise<RawExamsEn> => {
  const raw = await readCatalogDoc<RawExamsEn>("exams-en.json", { exams: [], subjects: [], topics: [] });
  return {
    exams: (raw.exams ?? []).filter((e) => !e.deleted),
    subjects: (raw.subjects ?? []).filter((s) => !s.deleted),
    topics: (raw.topics ?? []).filter((tp) => !tp.deleted),
  };
});

export const getStaticCatalogHi = reactCache(async (): Promise<RawExamsHi> => {
  return readCatalogDoc<RawExamsHi>("exams-hi.json", { exams: {}, subjects: {}, topics: {} });
});

export async function saveStaticCatalog(catalog: RawExamsEn, hiCatalog?: RawExamsHi): Promise<void> {
  await writeCatalogDoc("exams-en.json", catalog);
  if (hiCatalog) {
    await writeCatalogDoc("exams-hi.json", hiCatalog);
  }
}

function mergeQuestions(enList: RawQuestionEn[], hiMap: RawQuestionHiMap, prefix = "Q"): StaticQuestion[] {
  return enList.map((q, index) => {
    const hi = hiMap[q.id];
    const num = String(index + 1).padStart(3, "0");
    return {
      ...q,
      questionCode: q.questionCode || `${prefix}-${num}`,
      subtopic: q.subtopic ?? null,
      solutionImage: q.solutionImage ?? null,
      createdAt: q.createdAt || "2026-10-01T00:00:00.000Z",
      textHi: hi?.textHi ?? null,
      optionsHi: hi?.optionsHi ?? null,
      explanationHi: hi?.explanationHi ?? null,
    };
  });
}

export async function getStaticQuestions(): Promise<StaticQuestion[]> {
  const enList = readBundleFallback<RawQuestionEn[]>("questions-en.json", []);
  const hiMap = readBundleFallback<RawQuestionHiMap>("questions-hi.json", {});
  return mergeQuestions(enList, hiMap, "Q");
}

export async function getStaticDailyCa(): Promise<StaticQuestion[]> {
  const enList = readBundleFallback<RawQuestionEn[]>("daily-ca-en.json", []);
  const hiMap = readBundleFallback<RawQuestionHiMap>("daily-ca-hi.json", {});
  return mergeQuestions(enList, hiMap, "CA");
}

export async function getStaticAllQuestions(): Promise<StaticQuestion[]> {
  const [practice, dailyCa] = await Promise.all([getStaticQuestions(), getStaticDailyCa()]);
  return [...practice, ...dailyCa];
}

export const getStaticUpdatesRaw = reactCache(async (): Promise<{ en: RawPostEn[]; hi: RawPostHiMap }> => {
  const [en, hi] = await Promise.all([
    readCatalogDoc<RawPostEn[]>("updates-en.json", []),
    readCatalogDoc<RawPostHiMap>("updates-hi.json", {}),
  ]);
  return {
    en: Array.isArray(en) ? en : [],
    hi: hi && typeof hi === "object" ? hi : {},
  };
});

export async function saveStaticUpdates(enList: RawPostEn[], hiMap: RawPostHiMap): Promise<void> {
  await Promise.all([
    writeCatalogDoc("updates-en.json", enList),
    writeCatalogDoc("updates-hi.json", hiMap),
  ]);
}

export const getStaticUpdates = reactCache(async (): Promise<StaticExamPost[]> => {
  const { en: enList, hi: hiMap } = await getStaticUpdatesRaw();
  return enList.map((p) => {
    const hi = hiMap[p.id];
    return {
      id: p.id,
      slug: p.slug,
      examId: p.examId,
      category: p.category,
      organizationEn: p.organizationEn,
      organizationHi: hi?.organizationHi ?? p.organizationEn,
      titleEn: p.titleEn,
      titleHi: hi?.titleHi ?? p.titleEn,
      summaryEn: p.summaryEn,
      summaryHi: hi?.summaryHi ?? p.summaryEn,
      bodyEn: p.bodyEn,
      bodyHi: hi?.bodyHi ?? p.bodyEn,
      vacancies: p.vacancies,
      eligibilityEn: p.eligibilityEn,
      eligibilityHi: hi?.eligibilityHi ?? p.eligibilityEn,
      applicationFeeEn: p.applicationFeeEn,
      applicationFeeHi: hi?.applicationFeeHi ?? p.applicationFeeEn,
      ageLimitEn: p.ageLimitEn,
      ageLimitHi: hi?.ageLimitHi ?? p.ageLimitEn,
      selectionProcessEn: p.selectionProcessEn,
      selectionProcessHi: hi?.selectionProcessHi ?? p.selectionProcessEn,
      officialUrl: p.officialUrl,
      statusBadgeEn: p.statusBadgeEn,
      statusBadgeHi: hi?.statusBadgeHi ?? p.statusBadgeEn,
      applyDeadline: p.applyDeadline,
      examDateLabel: p.examDateLabel,
      importantDates: (p.importantDates ?? []).map((d, idx) => ({
        labelEn: d.labelEn,
        dateEn: d.dateEn,
        labelHi: hi?.importantDatesHi?.[idx]?.labelHi ?? d.labelEn,
        dateHi: hi?.importantDatesHi?.[idx]?.dateHi ?? d.dateEn,
      })),
      vacancyBreakdown: (p.vacancyBreakdown ?? []).map((v, idx) => ({
        postEn: v.postEn,
        count: v.count,
        eligibilityEn: v.eligibilityEn,
        postHi: hi?.vacancyBreakdownHi?.[idx]?.postHi ?? v.postEn,
        eligibilityHi: hi?.vacancyBreakdownHi?.[idx]?.eligibilityHi ?? v.eligibilityEn,
      })),
      syllabus: (p.syllabus ?? []).map((st, sIdx) => {
        const stHi = hi?.syllabusHi?.[sIdx];
        return {
          stageEn: st.stageEn,
          stageHi: stHi?.stageHi ?? st.stageEn,
          ...(st.durationEn ? { durationEn: st.durationEn } : {}),
          ...(stHi?.durationHi || st.durationEn ? { durationHi: stHi?.durationHi ?? st.durationEn } : {}),
          ...(st.negativeMarkingEn ? { negativeMarkingEn: st.negativeMarkingEn } : {}),
          ...(stHi?.negativeMarkingHi || st.negativeMarkingEn ? { negativeMarkingHi: stHi?.negativeMarkingHi ?? st.negativeMarkingEn } : {}),
          ...(st.modeEn ? { modeEn: st.modeEn } : {}),
          ...(stHi?.modeHi || st.modeEn ? { modeHi: stHi?.modeHi ?? st.modeEn } : {}),
          ...(st.totalQuestions !== undefined ? { totalQuestions: st.totalQuestions } : {}),
          ...(st.totalMarks !== undefined ? { totalMarks: st.totalMarks } : {}),
          subjects: (st.subjects ?? []).map((sub, subIdx) => {
            const subHi = stHi?.subjectsHi?.[subIdx];
            return {
              nameEn: sub.nameEn,
              ...(sub.questionCount !== undefined ? { questionCount: sub.questionCount } : {}),
              ...(sub.totalMarks !== undefined ? { totalMarks: sub.totalMarks } : {}),
              ...(sub.durationEn ? { durationEn: sub.durationEn } : {}),
              marks: sub.marks,
              topicsEn: sub.topicsEn,
              nameHi: subHi?.nameHi ?? sub.nameEn,
              topicsHi: subHi?.topicsHi ?? sub.topicsEn,
            };
          }),
        };
      }),
      faqs: (p.faqs ?? []).map((fq, idx) => ({
        questionEn: fq.questionEn,
        answerEn: fq.answerEn,
        questionHi: hi?.faqsHi?.[idx]?.questionHi ?? fq.questionEn,
        answerHi: hi?.faqsHi?.[idx]?.answerHi ?? fq.answerEn,
      })),
      seoTitle: p.seoTitle ?? null,
      seoDescription: p.seoDescription ?? null,
      seoKeywords: Array.isArray(p.seoKeywords) ? p.seoKeywords : [],
      focusKeyword: p.focusKeyword ?? null,
      canonicalUrl: p.canonicalUrl ?? null,
      ogImage: p.ogImage ?? null,
      noIndex: Boolean(p.noIndex),
      featured: p.featured,
      publishedAt: p.publishedAt,
      updatedAt: p.updatedAt ?? p.publishedAt,
    };
  });
});

export const getStaticExamBySlug = reactCache(async (slug: string): Promise<StaticExam | null> => {
  const { exams } = await getStaticCatalog();
  return exams.find((e) => (e.slug || slugify(e.name)) === slug || e.id === slug) ?? null;
});

export const getStaticPostBySlug = reactCache(async (slug: string): Promise<StaticExamPost | null> => {
  const posts = await getStaticUpdates();
  return posts.find((p) => (p.slug || slugify(p.titleEn)) === slug || p.id === slug) ?? null;
});
