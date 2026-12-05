import { db } from "@/db";
import {
  users,
  examCategories,
  exams,
  subjects,
  topics,
  questions,
  examQuestions,
  attempts,
  bookmarks,
  examPosts,
  newsletterSubscribers,
  paymentOrders,
  mockTests,
} from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { ensureSeed } from "@/lib/seed";
import { getUser } from "@/lib/auth";
import { isGoogleConfigured } from "@/lib/google";
import {
  getDefaultPaymentSettings,
  getPaymentSettings,
  getSystemSettings,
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
  examId: string | null;
  questionCode?: string | null;
  subjectId: string;
  topicId: string | null;
  subtopic?: string | null;
  text: string;
  textHi: string | null;
  image: string | null;
  solutionImage?: string | null;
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
  source?: string | null;
  importSheet?: string | null;
  tags?: string[];
  year: number | null;
  active?: boolean;
  deleted?: boolean;
  createdAt?: Date | string | null;
  updatedAt?: Date | string | null;
};

export function safeQuestion(q: QuestionLike) {
  return {
    id: q.id,
    examId: q.examId,
    questionCode: q.questionCode ?? null,
    subjectId: q.subjectId,
    topicId: q.topicId,
    subtopic: q.subtopic ?? null,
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

function buildGuestWorkspaceData(staticAllQuestionsCount: number, staticDailyCaCount: number) {
  const defaultUpi = getDefaultPaymentSettings();
  return {
    authOptions: { google: isGoogleConfigured() },
    youpiConfigured: isYoupiExternalConfigured(),
    upiSettings: {
      ...defaultUpi,
      previewQrDataUrl: defaultUpi.customQrDataUrl || "",
    },
    systemSettings: { defaultTestDuration: 30, defaultQuestionCount: 25, defaultNegativeMarking: true, defaultDifficulty: "Medium" },
    mockTests: [] as Array<{
      id: string;
      title: string;
      description: string | null;
      examId: string | null;
      subjectIds: string[];
      topicIds: string[];
      defaultDuration: number;
      questionCount: number;
      easyCount: number;
      mediumCount: number;
      hardCount: number;
      negativeMarking: boolean;
      active: boolean;
      createdAt: string;
      updatedAt: string;
    }>,
    aiQuota: { used: 0, remaining: AI_DAILY_LIMIT, limit: AI_DAILY_LIMIT },
    dailyCaCount: staticDailyCaCount,
    todayTopicCount: 0,
    mockCategoriesUsed: [] as string[],
    isAdFree: false,
    user: null,
    previewUser: null,
    categories: [] as Array<{ id: string; name: string; slug: string; description: string | null; active: boolean; deleted?: boolean }>,
    exams: [] as Array<{ id: string; name: string; slug: string; category: string; description: string | null; icon: string; color: string; active: boolean; deleted?: boolean; createdAt: string }>,
    subjects: [] as Array<{ id: string; examId: string | null; name: string; deleted?: boolean }>,
    topics: [] as Array<{ id: string; subjectId: string; name: string; subtopics?: string[]; deleted?: boolean }>,
    examQuestions: [] as Array<{ id: string; examId: string; questionId: string; questionOrder: number; marksOverride: number | null; negativeMarksOverride: number | null }>,
    examQuestionCounts: {} as Record<string, number>,
    subjectQuestionCounts: {} as Record<string, number>,
    posts: [] as Array<{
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
      importantDates: Array<{ labelEn: string; labelHi: string; dateEn: string; dateHi: string }>;
      vacancyBreakdown: Array<{ postEn: string; postHi: string; count: string; eligibilityEn: string; eligibilityHi: string }>;
      syllabus: Array<{ stageEn: string; stageHi: string; subjects: Array<{ nameEn: string; nameHi: string; marks: string; topicsEn: string[]; topicsHi: string[] }> }>;
      featured: boolean;
      publishedAt: string;
    }>,
    newsletter: { subscribers: 0, subscribed: false },
    paymentOrders: [] as Array<never>,
    attempts: [] as Array<never>,
    bookmarks: [] as Array<never>,
    bookmarkQuestions: [] as Array<never>,
    mistakeQuestions: [] as Array<never>,
    summary: { totalTests: 0, totalQuestions: 0, accuracy: 0, averageScore: 0, studyMinutes: 0, streak: 0 },
    admin: null,
    counts: { questions: staticAllQuestionsCount, users: 0 },
  };
}

export async function getWorkspaceData() {
  const [staticCatalog, staticAllQuestions, staticDailyCa] = await Promise.all([
    getStaticCatalog(),
    getStaticAllQuestions(),
    getStaticDailyCa(),
  ]);

  const actual = await getUser();

  // Keep Neon asleep when anonymous users browse static exams or job boards
  if (!actual) {
    return buildGuestWorkspaceData(staticAllQuestions.length, staticDailyCa.length);
  }

  try {
    await ensureSeed();

    const isAdmin = actual.role === "admin";
    const [recent, saved, userOrders, upiSettings, systemSettingsVal, aiQuota, userSub, dbCategories, dbCustomQuestions, dbCustomExams, dbCustomSubjects, dbCustomTopics, dbExamQuestions, dbCustomPosts, dbMockTests, allUsers] = await Promise.all([
      db.select().from(attempts).where(eq(attempts.userId, actual.id)).orderBy(desc(attempts.startedAt)).limit(50),
      db.select().from(bookmarks).where(eq(bookmarks.userId, actual.id)).orderBy(desc(bookmarks.createdAt)),
      db.select().from(paymentOrders).where(eq(paymentOrders.userId, actual.id)).orderBy(desc(paymentOrders.createdAt)).limit(20),
      getPaymentSettings(),
      getSystemSettings(),
      getAiQuotaStatus(actual.id),
      db.select({ id: newsletterSubscribers.id }).from(newsletterSubscribers).where(eq(newsletterSubscribers.email, actual.email)).limit(1),
      db.select().from(examCategories).orderBy(examCategories.name),
      db.select().from(questions),
      db.select().from(exams).orderBy(exams.name),
      db.select().from(subjects),
      db.select().from(topics),
      db.select().from(examQuestions).orderBy(examQuestions.questionOrder),
      db.select().from(examPosts).orderBy(desc(examPosts.publishedAt)),
      db.select().from(mockTests).orderBy(desc(mockTests.createdAt)),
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

    const questionOverlay = new Map<string, QuestionLike>();
    for (const q of staticAllQuestions) questionOverlay.set(q.id, q);
    for (const q of dbCustomQuestions) {
      questionOverlay.set(q.id, {
        ...q,
        questionCode: q.questionCode || `QB-${q.id.slice(0, 6).toUpperCase()}`,
      });
    }
    const mergedQuestions: QuestionLike[] = Array.from(questionOverlay.values()).filter((q) => !q.deleted);

    const examOverlay = new Map<string, typeof staticCatalog.exams[number] & { deleted?: boolean }>();
    for (const e of staticCatalog.exams) examOverlay.set(e.id, e);
    for (const e of dbCustomExams) {
      examOverlay.set(e.id, {
        ...e,
        slug: e.slug || slugify(e.name),
        createdAt: e.createdAt ? new Date(e.createdAt).toISOString() : new Date().toISOString(),
      });
    }
    const mergedExams = Array.from(examOverlay.values()).filter((e) => !e.deleted);

    const subjectOverlay = new Map<string, { id: string; examId: string | null; name: string; deleted?: boolean }>();
    for (const s of staticCatalog.subjects) subjectOverlay.set(s.id, s);
    for (const s of dbCustomSubjects) subjectOverlay.set(s.id, s);
    const mergedSubjects = Array.from(subjectOverlay.values()).filter((s) => !s.deleted);

    const topicOverlay = new Map<string, { id: string; subjectId: string; name: string; subtopics?: string[]; deleted?: boolean }>();
    for (const tp of staticCatalog.topics) topicOverlay.set(tp.id, tp);
    for (const tp of dbCustomTopics) topicOverlay.set(tp.id, tp);
    const mergedTopics = Array.from(topicOverlay.values()).filter((tp) => !tp.deleted);

    const qById = new Map(mergedQuestions.map((q) => [q.id, q]));
    const subById = new Map(mergedSubjects.map((s) => [s.id, s]));
    const topicById = new Map(mergedTopics.map((tp) => [tp.id, tp]));
    const examById = new Map(mergedExams.map((ex) => [ex.id, ex]));

    const resolvedExamQuestions: Array<{
      id: string;
      examId: string;
      questionId: string;
      questionOrder: number;
      marksOverride: number | null;
      negativeMarksOverride: number | null;
    }> = [];
    const seenExamQuestionKeys = new Set<string>();
    const maxOrderByExam = new Map<string, number>();

    for (const eqRow of dbExamQuestions) {
      const key = `${eqRow.examId}:${eqRow.questionId}`;
      seenExamQuestionKeys.add(key);
      if (eqRow.deleted) continue;
      if (!examById.has(eqRow.examId) || !qById.has(eqRow.questionId)) continue;
      resolvedExamQuestions.push({
        id: eqRow.id,
        examId: eqRow.examId,
        questionId: eqRow.questionId,
        questionOrder: eqRow.questionOrder,
        marksOverride: eqRow.marksOverride,
        negativeMarksOverride: eqRow.negativeMarksOverride,
      });
      maxOrderByExam.set(eqRow.examId, Math.max(maxOrderByExam.get(eqRow.examId) ?? 0, eqRow.questionOrder));
    }

    for (const q of mergedQuestions) {
      if (!q.examId || !examById.has(q.examId)) continue;
      const key = `${q.examId}:${q.id}`;
      if (seenExamQuestionKeys.has(key)) continue;
      seenExamQuestionKeys.add(key);
      const nextOrder = (maxOrderByExam.get(q.examId) ?? 0) + 1;
      maxOrderByExam.set(q.examId, nextOrder);
      resolvedExamQuestions.push({
        id: `virtual:${q.examId}:${q.id}`,
        examId: q.examId,
        questionId: q.id,
        questionOrder: nextOrder,
        marksOverride: null,
        negativeMarksOverride: null,
      });
    }

    const examQuestionCounts: Record<string, number> = {};
    for (const mapping of resolvedExamQuestions) {
      examQuestionCounts[mapping.examId] = (examQuestionCounts[mapping.examId] ?? 0) + 1;
    }

    const subjectQuestionCounts: Record<string, number> = {};
    for (const q of mergedQuestions) {
      if (q.subjectId) {
        subjectQuestionCounts[q.subjectId] = (subjectQuestionCounts[q.subjectId] ?? 0) + 1;
      }
    }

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
      .filter((a) => new Date(a.startedAt).toISOString().slice(0, 10) === todayIso && (a.mode === "practice" || a.mode === "speed" || a.mode === "subject"))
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
      systemSettings: systemSettingsVal,
      mockTests: dbMockTests.map((mt) => ({
        id: mt.id,
        title: mt.title,
        description: mt.description ?? null,
        examId: mt.examId ?? null,
        subjectIds: Array.isArray(mt.subjectIds) ? mt.subjectIds : [],
        topicIds: Array.isArray(mt.topicIds) ? mt.topicIds : [],
        defaultDuration: mt.defaultDuration,
        questionCount: mt.questionCount,
        easyCount: mt.easyCount,
        mediumCount: mt.mediumCount,
        hardCount: mt.hardCount,
        negativeMarking: mt.negativeMarking,
        active: mt.active,
        createdAt: mt.createdAt ? new Date(mt.createdAt).toISOString() : new Date().toISOString(),
        updatedAt: mt.updatedAt ? new Date(mt.updatedAt).toISOString() : new Date().toISOString(),
      })),
      aiQuota,
      dailyCaCount: staticDailyCa.length,
      todayTopicCount,
      mockCategoriesUsed,
      isAdFree: Boolean(safeActual?.isAdFree),
      user: safeActual,
      previewUser: null,
      categories: dbCategories.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug || slugify(c.name),
        description: c.description,
        active: c.active,
        deleted: c.deleted,
      })),
      exams: dbCustomExams.map((e) => ({
        ...e,
        slug: e.slug || slugify(e.name),
        createdAt: e.createdAt ? new Date(e.createdAt).toISOString() : new Date().toISOString(),
      })),
      subjects: dbCustomSubjects,
      topics: dbCustomTopics,
      examQuestions: resolvedExamQuestions,
      examQuestionCounts,
      subjectQuestionCounts,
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
        examName: q.examId ? examById.get(q.examId)?.name ?? "" : "Question Bank",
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
              questionCode: q.questionCode || `QB-${q.id.slice(0, 6).toUpperCase()}`,
              subtopic: q.subtopic ?? null,
              solutionImage: q.solutionImage ?? null,
              tags: q.tags ?? [],
              source: q.source ?? null,
              importSheet: q.importSheet ?? null,
              createdAt: q.createdAt ? new Date(q.createdAt).toISOString() : "2026-10-01T00:00:00.000Z",
              updatedAt: q.updatedAt ? new Date(q.updatedAt).toISOString() : "2026-10-01T00:00:00.000Z",
            })),
            activeUsers: new Set(recent.map((a) => a.userId)).size,
          }
        : null,
      counts: { questions: mergedQuestions.filter((q) => q.active !== false).length, users: allUsers.length },
    };
  } catch (err) {
    console.warn("[workspace] Database unreachable or uninitialized; falling back to static JSON data:", err instanceof Error ? err.message : err);
    return buildGuestWorkspaceData(staticAllQuestions.length, staticDailyCa.length);
  }
}

export async function getExamBySlug(slug: string) {
  const staticExam = await getStaticExamBySlug(slug);
  try {
    const all = await db.select().from(exams);
    const dbMatch = all.find((e) => (e.slug || slugify(e.name)) === slug || e.id === slug || (staticExam && e.id === staticExam.id));
    if (dbMatch) return dbMatch.deleted ? null : dbMatch;
  } catch (err) {
    console.warn("[workspace] getExamBySlug DB fallback:", err instanceof Error ? err.message : err);
  }
  return staticExam;
}

export async function getPostBySlug(slug: string) {
  const staticPost = await getStaticPostBySlug(slug);
  if (staticPost) return staticPost;
  try {
    const all = await db.select().from(examPosts);
    return all.find((p) => (p.slug || slugify(p.titleEn)) === slug || p.id === slug) ?? null;
  } catch (err) {
    console.warn("[workspace] getPostBySlug DB fallback:", err instanceof Error ? err.message : err);
    return null;
  }
}

export { getStaticCatalog, getStaticUpdates };
