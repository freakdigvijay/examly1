import { db } from "@/db";
import {
  users,
  exams,
  subjects,
  topics,
  questions,
  attempts,
  bookmarks,
  examPosts,
  newsletterSubscribers,
  paymentOrders,
} from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { ensureSeed } from "@/lib/seed";
import { getUser } from "@/lib/auth";
import { isGoogleConfigured } from "@/lib/google";
import {
  getDefaultPaymentSettings,
  getPaymentSettings,
  isUserAdFree,
  isYoupiExternalConfigured,
} from "@/lib/youpi";
import { AI_DAILY_LIMIT, getAiQuotaStatus } from "@/lib/gemini";
import {
  getStaticAllQuestions,
  getStaticCatalog,
  getStaticDailyCa,
  getStaticExamBySlug,
  getStaticPostBySlug,
  getStaticUpdates,
  slugify,
} from "@/lib/static-data";

export { slugify };

export function safeUser(u: typeof users.$inferSelect | null | undefined) {
  if (!u) return null;
  const expiresAt = u.membershipExpiresAt ? new Date(u.membershipExpiresAt).toISOString() : null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    mobile: u.mobile,
    avatar: u.avatar,
    role: u.role,
    theme: u.theme === "dark" ? ("dark" as const) : ("light" as const),
    membershipTier: u.membershipTier ?? "free",
    membershipExpiresAt: expiresAt,
    isAdFree: isUserAdFree(u),
  };
}

export type QuestionLike = {
  id: string;
  examId: string;
  subjectId: string;
  topicId: string | null;
  text: string;
  textHi: string | null;
  image: string | null;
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
  year: number | null;
  active?: boolean;
};

export function safeQuestion(q: QuestionLike) {
  return {
    id: q.id,
    examId: q.examId,
    subjectId: q.subjectId,
    topicId: q.topicId,
    text: q.text,
    textHi: q.textHi,
    image: q.image,
    type: q.type,
    options: q.options,
    optionsHi: q.optionsHi,
    difficulty: q.difficulty,
    marks: q.marks,
    negativeMarks: q.negativeMarks,
    language: q.language,
    year: q.year,
  };
}

export async function getWorkspaceData() {
  const actual = await getUser();
  const [staticCatalog, staticAllQuestions, staticDailyCa] = await Promise.all([
    getStaticCatalog(),
    getStaticAllQuestions(),
    getStaticDailyCa(),
  ]);

  // Keep Neon asleep when anonymous users browse static exams or job boards
  if (!actual) {
    const defaultUpi = getDefaultPaymentSettings();
    return {
      authOptions: { google: isGoogleConfigured() },
      youpiConfigured: isYoupiExternalConfigured(),
      upiSettings: {
        ...defaultUpi,
        previewQrDataUrl: defaultUpi.customQrDataUrl || "",
      },
      aiQuota: { used: 0, remaining: AI_DAILY_LIMIT, limit: AI_DAILY_LIMIT },
      dailyCaCount: staticDailyCa.length,
      todayTopicCount: 0,
      mockCategoriesUsed: [] as string[],
      isAdFree: false,
      user: null,
      previewUser: null,
      exams: [],
      subjects: [],
      topics: [],
      posts: [],
      newsletter: { subscribers: 0, subscribed: false },
      paymentOrders: [],
      attempts: [],
      bookmarks: [],
      bookmarkQuestions: [],
      mistakeQuestions: [],
      summary: { totalTests: 0, totalQuestions: 0, accuracy: 0, averageScore: 0, studyMinutes: 0, streak: 0 },
      admin: null,
      counts: { questions: staticAllQuestions.length, users: 0 },
    };
  }

  await ensureSeed();

  const isAdmin = actual.role === "admin";
  const [recent, saved, userOrders, upiSettings, aiQuota, userSub, dbCustomQuestions, dbCustomExams, dbCustomSubjects, dbCustomTopics, dbCustomPosts, allUsers] = await Promise.all([
    db.select().from(attempts).where(eq(attempts.userId, actual.id)).orderBy(desc(attempts.startedAt)).limit(50),
    db.select().from(bookmarks).where(eq(bookmarks.userId, actual.id)).orderBy(desc(bookmarks.createdAt)),
    db.select().from(paymentOrders).where(eq(paymentOrders.userId, actual.id)).orderBy(desc(paymentOrders.createdAt)).limit(20),
    getPaymentSettings(),
    getAiQuotaStatus(actual.id),
    db.select({ id: newsletterSubscribers.id }).from(newsletterSubscribers).where(eq(newsletterSubscribers.email, actual.email)).limit(1),
    db.select().from(questions),
    db.select().from(exams).orderBy(exams.name),
    db.select().from(subjects),
    db.select().from(topics),
    db.select().from(examPosts).orderBy(desc(examPosts.publishedAt)),
    isAdmin ? db.select({ id: users.id }).from(users) : Promise.resolve([]),
  ]);

  const completed = recent.filter((a) => a.status === "completed");
  const summary = {
    totalTests: completed.length,
    totalQuestions: completed.reduce((n, a) => n + a.questionIds.length, 0),
    accuracy: completed.length
      ? Math.round((completed.reduce((n, a) => n + (a.correct ?? 0), 0) / Math.max(1, completed.reduce((n, a) => n + a.questionIds.length, 0))) * 100)
      : 0,
    averageScore: completed.length
      ? Math.round(completed.reduce((n, a) => n + ((a.score ?? 0) / Math.max(1, a.maxScore ?? 1)) * 100, 0) / completed.length)
      : 0,
    studyMinutes: Math.round(completed.reduce((n, a) => n + a.timeSpent, 0) / 60),
    streak: completed.length ? Math.min(7, new Set(completed.map((a) => new Date(a.completedAt ?? a.startedAt).toISOString().slice(0, 10))).size) : 0,
  };

  const safeActual = safeUser(actual);

  const mergedQuestions: QuestionLike[] = [...staticAllQuestions, ...dbCustomQuestions];
  const mergedExams = [...staticCatalog.exams, ...dbCustomExams.map((e) => ({ ...e, slug: e.slug || slugify(e.name), createdAt: e.createdAt ? new Date(e.createdAt).toISOString() : new Date().toISOString() }))];
  const mergedSubjects = [...staticCatalog.subjects, ...dbCustomSubjects];
  const mergedTopics = [...staticCatalog.topics, ...dbCustomTopics];

  const qById = new Map(mergedQuestions.map((q) => [q.id, q]));
  const subById = new Map(mergedSubjects.map((s) => [s.id, s]));
  const topicById = new Map(mergedTopics.map((tp) => [tp.id, tp]));
  const examById = new Map(mergedExams.map((ex) => [ex.id, ex]));

  const mistakeMap = new Map<string, { q: QuestionLike; wrongCount: number; lastWrongAt: string }>();
  for (const att of completed) {
    for (const [qId, resp] of Object.entries(att.responses || {})) {
      const q = qById.get(qId);
      if (!q || !resp?.selected?.length) continue;
      const isRight = JSON.stringify([...resp.selected].sort()) === JSON.stringify([...q.correctAnswers].sort());
      if (!isRight) {
        const existing = mistakeMap.get(qId);
        const at = new Date(att.completedAt ?? att.startedAt).toISOString();
        if (existing) existing.wrongCount += 1;
        else mistakeMap.set(qId, { q, wrongCount: 1, lastWrongAt: at });
      }
    }
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const todayTopicCount = completed
    .filter((a) => new Date(a.startedAt).toISOString().slice(0, 10) === todayIso && (a.mode === "practice" || a.mode === "speed"))
    .reduce((n, a) => n + a.questionIds.length, 0);

  const mockCategoriesUsed = Array.from(
    new Set(
      completed
        .filter((a) => a.mode === "mock" && a.examId)
        .map((a) => examById.get(a.examId!)?.category)
        .filter((c): c is string => Boolean(c))
    )
  );

  const bookmarkSet = new Set(saved.map((b) => b.questionId));

  return {
    authOptions: { google: isGoogleConfigured() },
    youpiConfigured: isYoupiExternalConfigured(),
    upiSettings: {
      ...upiSettings,
      previewQrDataUrl: upiSettings.customQrDataUrl || "",
    },
    aiQuota,
    dailyCaCount: staticDailyCa.length,
    todayTopicCount,
    mockCategoriesUsed,
    isAdFree: Boolean(safeActual?.isAdFree),
    user: safeActual,
    previewUser: null,
    exams: dbCustomExams.map((e) => ({
      ...e,
      slug: e.slug || slugify(e.name),
      createdAt: e.createdAt ? new Date(e.createdAt).toISOString() : new Date().toISOString(),
    })),
    subjects: dbCustomSubjects,
    topics: dbCustomTopics,
    posts: dbCustomPosts.map((p) => ({
      ...p,
      slug: p.slug || slugify(p.titleEn),
      publishedAt: p.publishedAt ? new Date(p.publishedAt).toISOString() : new Date().toISOString(),
    })),
    newsletter: { subscribers: 0, subscribed: userSub.length > 0 },
    paymentOrders: userOrders.map((o) => ({
      ...o,
      createdAt: o.createdAt ? new Date(o.createdAt).toISOString() : new Date().toISOString(),
      paidAt: o.paidAt ? new Date(o.paidAt).toISOString() : null,
    })),
    attempts: recent.map((a) => ({
      ...a,
      startedAt: new Date(a.startedAt).toISOString(),
      completedAt: a.completedAt ? new Date(a.completedAt).toISOString() : null,
    })),
    bookmarks: saved.map((b) => ({
      ...b,
      createdAt: b.createdAt ? new Date(b.createdAt).toISOString() : new Date().toISOString(),
    })),
    bookmarkQuestions: mergedQuestions
      .filter((q) => bookmarkSet.has(q.id))
      .map((q) => ({
        ...safeQuestion(q),
        correctAnswers: q.correctAnswers,
        explanation: q.explanation,
        explanationHi: q.explanationHi,
      })),
    mistakeQuestions: Array.from(mistakeMap.values()).map(({ q, wrongCount, lastWrongAt }) => ({
      ...safeQuestion(q),
      correctAnswers: q.correctAnswers,
      explanation: q.explanation,
      explanationHi: q.explanationHi,
      examName: examById.get(q.examId)?.name ?? "",
      subjectName: subById.get(q.subjectId)?.name ?? "",
      topicName: q.topicId ? topicById.get(q.topicId)?.name ?? "" : "",
      wrongCount,
      lastWrongAt,
    })),
    summary,
    admin: isAdmin
      ? {
          users: allUsers.length,
          questions: mergedQuestions.map((q) => ({
            ...q,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          })),
          activeUsers: new Set(recent.map((a) => a.userId)).size,
        }
      : null,
    counts: { questions: mergedQuestions.filter((q) => q.active !== false).length, users: allUsers.length },
  };
}

export async function getExamBySlug(slug: string) {
  const staticExam = await getStaticExamBySlug(slug);
  if (staticExam) return staticExam;
  const all = await db.select().from(exams);
  return all.find((e) => (e.slug || slugify(e.name)) === slug || e.id === slug) ?? null;
}

export async function getPostBySlug(slug: string) {
  const staticPost = await getStaticPostBySlug(slug);
  if (staticPost) return staticPost;
  const all = await db.select().from(examPosts);
  return all.find((p) => (p.slug || slugify(p.titleEn)) === slug || p.id === slug) ?? null;
}

export { getStaticCatalog, getStaticUpdates };
