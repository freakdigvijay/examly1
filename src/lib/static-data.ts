import fs from "node:fs";
import path from "node:path";
import type { ExamDateItem, VacancyRow, SyllabusSection } from "@/db/schema";

export type StaticExam = {
  id: string;
  name: string;
  slug: string;
  category: string;
  description: string | null;
  icon: string;
  color: string;
  active: boolean;
  createdAt: string;
};

export type StaticSubject = {
  id: string;
  examId: string | null;
  name: string;
};

export type StaticTopic = {
  id: string;
  subjectId: string;
  name: string;
  subtopics?: string[];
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
  year: number | null;
  tags: string[];
  active: boolean;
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
  featured: boolean;
  publishedAt: string;
};

type RawExamsEn = { exams: StaticExam[]; subjects: StaticSubject[]; topics: StaticTopic[] };
type RawQuestionEn = Omit<StaticQuestion, "textHi" | "optionsHi" | "explanationHi" | "questionCode" | "subtopic" | "solutionImage" | "createdAt"> & {
  questionCode?: string;
  subtopic?: string | null;
  solutionImage?: string | null;
  createdAt?: string;
};
type RawQuestionHiMap = Record<string, { textHi: string; optionsHi: string[]; explanationHi: string }>;

type RawPostEn = {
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
  syllabus: Array<{ stageEn: string; subjects: Array<{ nameEn: string; marks: string; topicsEn: string[] }> }>;
  featured: boolean;
  publishedAt: string;
};

type RawPostHiMap = Record<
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
    syllabusHi: Array<{ stageHi: string; subjectsHi: Array<{ nameHi: string; topicsHi: string[] }> }>;
  }
>;

const dataDir = path.join(process.cwd(), "public", "data");
const cache = new Map<string, unknown>();

function readJson<T>(filename: string, fallback: T): T {
  if (cache.has(filename)) return cache.get(filename) as T;
  try {
    const raw = fs.readFileSync(path.join(dataDir, filename), "utf8");
    const parsed = JSON.parse(raw) as T;
    cache.set(filename, parsed);
    return parsed;
  } catch (err) {
    console.warn(`[static-data] Failed reading ${filename}:`, err instanceof Error ? err.message : err);
    return fallback;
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

export async function getStaticCatalog(): Promise<RawExamsEn> {
  return readJson<RawExamsEn>("exams-en.json", { exams: [], subjects: [], topics: [] });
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
  const enList = readJson<RawQuestionEn[]>("questions-en.json", []);
  const hiMap = readJson<RawQuestionHiMap>("questions-hi.json", {});
  return mergeQuestions(enList, hiMap, "Q");
}

export async function getStaticDailyCa(): Promise<StaticQuestion[]> {
  const enList = readJson<RawQuestionEn[]>("daily-ca-en.json", []);
  const hiMap = readJson<RawQuestionHiMap>("daily-ca-hi.json", {});
  return mergeQuestions(enList, hiMap, "CA");
}

export async function getStaticAllQuestions(): Promise<StaticQuestion[]> {
  const [practice, dailyCa] = await Promise.all([getStaticQuestions(), getStaticDailyCa()]);
  return [...practice, ...dailyCa];
}

export async function getStaticUpdates(): Promise<StaticExamPost[]> {
  const enList = readJson<RawPostEn[]>("updates-en.json", []);
  const hiMap = readJson<RawPostHiMap>("updates-hi.json", {});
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
      importantDates: p.importantDates.map((d, idx) => ({
        labelEn: d.labelEn,
        dateEn: d.dateEn,
        labelHi: hi?.importantDatesHi?.[idx]?.labelHi ?? d.labelEn,
        dateHi: hi?.importantDatesHi?.[idx]?.dateHi ?? d.dateEn,
      })),
      vacancyBreakdown: p.vacancyBreakdown.map((v, idx) => ({
        postEn: v.postEn,
        count: v.count,
        eligibilityEn: v.eligibilityEn,
        postHi: hi?.vacancyBreakdownHi?.[idx]?.postHi ?? v.postEn,
        eligibilityHi: hi?.vacancyBreakdownHi?.[idx]?.eligibilityHi ?? v.eligibilityEn,
      })),
      syllabus: p.syllabus.map((st, sIdx) => {
        const stHi = hi?.syllabusHi?.[sIdx];
        return {
          stageEn: st.stageEn,
          stageHi: stHi?.stageHi ?? st.stageEn,
          subjects: st.subjects.map((sub, subIdx) => {
            const subHi = stHi?.subjectsHi?.[subIdx];
            return {
              nameEn: sub.nameEn,
              marks: sub.marks,
              topicsEn: sub.topicsEn,
              nameHi: subHi?.nameHi ?? sub.nameEn,
              topicsHi: subHi?.topicsHi ?? sub.topicsEn,
            };
          }),
        };
      }),
      featured: p.featured,
      publishedAt: p.publishedAt,
    };
  });
}

export async function getStaticExamBySlug(slug: string): Promise<StaticExam | null> {
  const { exams } = await getStaticCatalog();
  return exams.find((e) => (e.slug || slugify(e.name)) === slug || e.id === slug) ?? null;
}

export async function getStaticPostBySlug(slug: string): Promise<StaticExamPost | null> {
  const posts = await getStaticUpdates();
  return posts.find((p) => (p.slug || slugify(p.titleEn)) === slug || p.id === slug) ?? null;
}
