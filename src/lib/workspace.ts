import { unstable_cache } from "next/cache";
import { db } from "@/db";
import {
  users,
  questions,
  examQuestions,
  newsletterSubscribers,
  paymentOrders,
  mockTests,
} from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { ensureSeed } from "@/lib/seed";
import { getUser } from "@/lib/auth";
import { isGoogleConfigured, isGoogleConfiguredAsync } from "@/lib/google";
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
  getStaticCategories,
  getStaticCatalog,
  getStaticDailyCa,
  getStaticExamBySlug,
  getStaticPostBySlug,
  getStaticUpdates,
  slugify,
} from "@/lib/static-data";
import {
  fetchUserDashboard,
  getAppStats,
  getQuestionBankStats,
  normalizeUserStats,
  queryAdminDbQuestionSummaries,
  resolveQuestionsByIntIds,
  toQuestionSummaryDto,
  type AdminQuestionSummaryRow,
  type QuestionLike,
} from "@/lib/data-service";
import { questionIdToIntId } from "@/lib/question-ids";

export { slugify };
export type { QuestionLike };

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
    stats: normalizeUserStats(u.stats),
  };
}

export function safeQuestion(q: QuestionLike) {
  return {
    id: q.id,
    numericId: q.numericId ?? questionIdToIntId(q.id),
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

export function buildGuestWorkspaceData(
  staticAllQuestionsCount: number,
  staticDailyCaCount: number,
  googleConfigured?: boolean
) {
  const defaultUpi = getDefaultPaymentSettings();
  return {
    authOptions: { google: googleConfigured ?? isGoogleConfigured() },
    youpiConfigured: isYoupiExternalConfigured(),
    upiSettings: {
      ...defaultUpi,
      previewQrDataUrl: defaultUpi.customQrDataUrl || "",
    },
    systemSettings: {
      defaultTestDuration: 30,
      defaultQuestionCount: 25,
      defaultNegativeMarking: true,
      defaultNegativeMarkRatio: 0.25,
      defaultDifficulty: "Medium",
    },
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
      negativeMarkRatio: number;
      active: boolean;
      createdAt: string;
      updatedAt: string;
    }>,
    aiQuota: { used: 0, remaining: AI_DAILY_LIMIT, limit: AI_DAILY_LIMIT },
    dailyCaCount: staticDailyCaCount,
    todayTopicCount: 0,
    weeklyMockUsedCount: 0,
    weeklyMockLimit: 1,
    weeklyMockNextAt: null as string | null,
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

const cachedGuestWorkspaceBase = unstable_cache(
  async () => {
    const [staticAllQuestions, staticDailyCa, statsDoc] = await Promise.all([
      getStaticAllQuestions(),
      getStaticDailyCa(),
      getQuestionBankStats(),
    ]);
    const base = buildGuestWorkspaceData(staticAllQuestions.length, staticDailyCa.length);
    return {
      ...base,
      examQuestionCounts: statsDoc.examQuestionCounts,
      subjectQuestionCounts: statsDoc.subjectQuestionCounts,
      counts: {
        ...base.counts,
        questions: statsDoc.totalActive,
      },
    };
  },
  ["guest-workspace-data-v2"],
  { revalidate: 3600, tags: ["workspace-public", "question-counts", "questions", "catalog"] }
);

export async function getGuestWorkspaceData() {
  const [cached, googleConfigured] = await Promise.all([
    cachedGuestWorkspaceBase(),
    isGoogleConfiguredAsync(),
  ]);
  return {
    ...cached,
    authOptions: { google: googleConfigured },
  };
}

export async function getWorkspaceData() {
  // Check session first so anonymous guests reuse unstable_cache and never trigger per-request D1 reads
  const actual = await getUser();
  if (!actual) {
    return getGuestWorkspaceData();
  }

  const [staticAllQuestions, staticDailyCa, googleConfigured] = await Promise.all([
    getStaticAllQuestions(),
    getStaticDailyCa(),
    isGoogleConfiguredAsync(),
  ]);

  try {
    await ensureSeed();

    const isAdmin = actual.role === "admin";
    const canSeeProLists = isUserAdFree(actual) || isAdmin;
    const needsCatalogDoc = isAdmin || canSeeProLists;

    const [
      staticCategories,
      staticCatalog,
      dashboard,
      userOrders,
      upiSettings,
      systemSettingsVal,
      aiQuota,
      userSub,
      dbMockTests,
      appStatsRow,
      dbSummaryResult,
      dbDeletedStaticRows,
      dbExamQuestions,
      cachedStatsDoc,
      adminPosts,
    ] = await Promise.all([
      isAdmin ? getStaticCategories() : Promise.resolve([]),
      needsCatalogDoc ? getStaticCatalog() : Promise.resolve({ exams: [], subjects: [], topics: [] }),
      fetchUserDashboard(actual.id, actual),
      db.select().from(paymentOrders).where(eq(paymentOrders.userId, actual.id)).orderBy(desc(paymentOrders.createdAt)).limit(20),
      getPaymentSettings({ allowCache: true }),
      getSystemSettings({ allowCache: true }),
      getAiQuotaStatus(actual.id),
      db.select({ id: newsletterSubscribers.id }).from(newsletterSubscribers).where(eq(newsletterSubscribers.email, actual.email)).limit(1),
      isAdmin
        ? db.select().from(mockTests).orderBy(desc(mockTests.createdAt)).limit(100)
        : db.select().from(mockTests).where(eq(mockTests.active, true)).orderBy(desc(mockTests.createdAt)).limit(100),
      isAdmin ? getAppStats() : Promise.resolve({ totalQuestions: 0, totalUsers: 0 }),
      isAdmin ? queryAdminDbQuestionSummaries({ limit: 100, offset: 0 }) : Promise.resolve({ rows: [], hasMore: false }),
      isAdmin
        ? db.select({ id: questions.id }).from(questions).where(eq(questions.deleted, true)).limit(300)
        : Promise.resolve([]),
      isAdmin
        ? db
            .select({
              id: examQuestions.id,
              examId: examQuestions.examId,
              questionId: examQuestions.questionId,
              questionOrder: examQuestions.questionOrder,
              marksOverride: examQuestions.marksOverride,
              negativeMarksOverride: examQuestions.negativeMarksOverride,
              deleted: examQuestions.deleted,
            })
            .from(examQuestions)
            .orderBy(examQuestions.questionOrder)
            .limit(500)
        : Promise.resolve([]),
      getQuestionBankStats(staticAllQuestions),
      isAdmin ? getStaticUpdates() : Promise.resolve([]),
    ]);

    const recent = dashboard.recentAttempts;
    const completed = recent.filter((a) => a.status === "completed");
    const safeActual = safeUser({ ...actual, stats: dashboard.stats });
    const allUsersCount = appStatsRow.totalUsers;

    const staticExams = staticCatalog.exams.filter((e) => !e.deleted);
    const staticSubjects = staticCatalog.subjects.filter((s) => !s.deleted);
    const staticTopics = staticCatalog.topics.filter((tp) => !tp.deleted);
    const subById = new Map(staticSubjects.map((s) => [s.id, s]));
    const topicById = new Map(staticTopics.map((tp) => [tp.id, tp]));
    const examById = new Map(staticExams.map((ex) => [ex.id, ex]));

    const examQuestionCounts: Record<string, number> = cachedStatsDoc?.examQuestionCounts ?? {};
    const subjectQuestionCounts: Record<string, number> = cachedStatsDoc?.subjectQuestionCounts ?? {};
    const totalActiveQuestionCount = cachedStatsDoc?.totalActive ?? staticAllQuestions.length;

    let adminSummaryQuestions: AdminQuestionSummaryRow[] = [];
    const resolvedExamQuestions: Array<{
      id: string;
      examId: string;
      questionId: string;
      questionOrder: number;
      marksOverride: number | null;
      negativeMarksOverride: number | null;
    }> = [];

    if (isAdmin) {
      const deletedIds = new Set(dbDeletedStaticRows.map((r) => r.id));
      const summaryOverlay = new Map<string, AdminQuestionSummaryRow>();
      for (const q of staticAllQuestions) {
        if (!deletedIds.has(q.id)) {
          summaryOverlay.set(q.id, toQuestionSummaryDto({ ...q, numericId: questionIdToIntId(q.id) }));
        }
      }
      for (const row of dbSummaryResult.rows) {
        summaryOverlay.set(row.id, row);
      }

      adminSummaryQuestions = Array.from(summaryOverlay.values())
        .filter((q) => !q.deleted)
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

      const knownSummaryIds = new Set(adminSummaryQuestions.map((q) => q.id));
      const seenExamQuestionKeys = new Set<string>();
      const maxOrderByExam = new Map<string, number>();

      for (const eqRow of dbExamQuestions) {
        const key = `${eqRow.examId}:${eqRow.questionId}`;
        seenExamQuestionKeys.add(key);
        if (eqRow.deleted) continue;
        if (!examById.has(eqRow.examId) || deletedIds.has(eqRow.questionId)) continue;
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

      for (const q of adminSummaryQuestions) {
        if (!q.examId || !examById.has(q.examId) || !knownSummaryIds.has(q.id)) continue;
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
    }

    let qByIntId = new Map<number, QuestionLike>();
    const qById = new Map<string, QuestionLike>();
    if (canSeeProLists && (dashboard.bookmarkIds.length > 0 || dashboard.mistakeIds.length > 0)) {
      qByIntId = await resolveQuestionsByIntIds(
        [...dashboard.bookmarkIds, ...dashboard.mistakeIds],
        staticAllQuestions
      );
      for (const q of qByIntId.values()) {
        qById.set(q.id, q);
      }
    }

    // Resolve saved bookmarks directly from users.bookmark_ids + users.bookmark_notes
    const resolvedBookmarkQuestions: QuestionLike[] = [];
    const bookmarkItems: Array<{ id: string; questionId: string; note: string | null; collection: string }> = [];
    if (canSeeProLists) {
      for (const intId of dashboard.bookmarkIds) {
        const q = qByIntId.get(intId);
        if (!q) continue;
        const noteEntry = dashboard.bookmarkNotes[String(intId)];
        resolvedBookmarkQuestions.push(q);
        bookmarkItems.push({
          id: `bm:${intId}`,
          questionId: q.id,
          note: noteEntry?.note ?? null,
          collection: noteEntry?.collection ?? "Saved questions",
        });
      }
    }

    const mistakeMetaByQId = new Map<string, { wrongCount: number; lastWrongAt: string }>();
    if (canSeeProLists) {
      for (const att of completed) {
        for (const [qId, resp] of Object.entries(att.responses || {})) {
          const q = qById.get(qId);
          if (!q || !resp?.selected?.length) continue;
          const isRight = JSON.stringify([...resp.selected].sort()) === JSON.stringify([...q.correctAnswers].sort());
          if (!isRight) {
            const existing = mistakeMetaByQId.get(qId);
            const at = new Date(att.completedAt ?? att.startedAt).toISOString();
            if (existing) existing.wrongCount += 1;
            else mistakeMetaByQId.set(qId, { wrongCount: 1, lastWrongAt: at });
          }
        }
      }
    }

    const mistakeList: Array<ReturnType<typeof safeQuestion> & {
      correctAnswers: number[];
      explanation: string;
      explanationHi: string | null;
      examName: string;
      subjectName: string;
      topicName: string;
      wrongCount: number;
      lastWrongAt: string;
    }> = [];
    if (canSeeProLists) {
      const seenMistakeQIds = new Set<string>();
      for (const intId of dashboard.mistakeIds) {
        const q = qByIntId.get(intId);
        if (!q || seenMistakeQIds.has(q.id)) continue;
        seenMistakeQIds.add(q.id);
        const meta = mistakeMetaByQId.get(q.id);
        mistakeList.push({
          ...safeQuestion(q),
          correctAnswers: q.correctAnswers,
          explanation: q.explanation,
          explanationHi: q.explanationHi,
          examName: q.examId ? examById.get(q.examId)?.name ?? "" : "Question Bank",
          subjectName: subById.get(q.subjectId)?.name ?? "",
          topicName: q.topicId ? topicById.get(q.topicId)?.name ?? "" : "",
          wrongCount: meta?.wrongCount ?? 1,
          lastWrongAt: meta?.lastWrongAt ?? new Date().toISOString(),
        });
      }
    }

    const nowMs = Date.now();
    const weekCutoffMs = nowMs - 7 * 24 * 60 * 60 * 1000;
    const todayIso = new Date(nowMs).toISOString().slice(0, 10);
    const todayTopicCount = completed
      .filter((a) => new Date(a.startedAt).toISOString().slice(0, 10) === todayIso && (a.mode === "practice" || a.mode === "speed" || a.mode === "subject"))
      .reduce((n, a) => n + a.questionIds.length, 0);

    const weeklyMockTimestamps = completed
      .filter((a) => (a.mode === "mock" || a.mode === "weekly_mock") && new Date(a.startedAt).getTime() >= weekCutoffMs)
      .map((a) => new Date(a.startedAt).getTime())
      .filter((ts) => Number.isFinite(ts));
    const weeklyMockUsedCount = weeklyMockTimestamps.length;
    const weeklyMockLimit = 1;
    const weeklyMockNextAt = weeklyMockTimestamps.length > 0
      ? new Date(Math.min(...weeklyMockTimestamps) + 7 * 24 * 60 * 60 * 1000).toISOString()
      : null;

    return {
      authOptions: { google: googleConfigured },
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
        negativeMarking: (mt.negativeMarkRatio ?? (mt.negativeMarking ? 0.25 : 0)) > 0,
        negativeMarkRatio: mt.negativeMarkRatio ?? (mt.negativeMarking ? 0.25 : 0),
        active: mt.active,
        createdAt: mt.createdAt ? new Date(mt.createdAt).toISOString() : new Date().toISOString(),
        updatedAt: mt.updatedAt ? new Date(mt.updatedAt).toISOString() : new Date().toISOString(),
      })),
      aiQuota,
      dailyCaCount: staticDailyCa.length,
      todayTopicCount,
      weeklyMockUsedCount,
      weeklyMockLimit,
      weeklyMockNextAt,
      isAdFree: Boolean(safeActual?.isAdFree),
      user: safeActual,
      previewUser: null,
      catalogAuthoritative: isAdmin,
      categories: staticCategories,
      exams: isAdmin ? staticExams : ([] as typeof staticExams),
      subjects: isAdmin ? staticSubjects : ([] as typeof staticSubjects),
      topics: isAdmin ? staticTopics : ([] as typeof staticTopics),
      examQuestions: resolvedExamQuestions,
      examQuestionCounts,
      subjectQuestionCounts,
      posts: isAdmin ? adminPosts : ([] as typeof adminPosts),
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
      bookmarks: canSeeProLists ? bookmarkItems : [],
      bookmarkQuestions: canSeeProLists
        ? resolvedBookmarkQuestions.map((q) => ({
            ...safeQuestion(q),
            correctAnswers: q.correctAnswers,
            explanation: q.explanation,
            explanationHi: q.explanationHi,
          }))
        : [],
      mistakeQuestions: canSeeProLists ? mistakeList : [],
      summary: dashboard.summary,
      admin: isAdmin
        ? {
            users: allUsersCount,
            questions: adminSummaryQuestions,
            totalQuestions: totalActiveQuestionCount,
            hasMore: dbSummaryResult.hasMore,
            activeUsers: new Set(recent.map((a) => a.userId)).size,
          }
        : null,
      counts: { questions: totalActiveQuestionCount, users: allUsersCount },
    };
  } catch (err) {
    console.warn("[workspace] Database unreachable or uninitialized; falling back to static JSON data:", err instanceof Error ? err.message : err);
    return buildGuestWorkspaceData(staticAllQuestions.length, staticDailyCa.length, googleConfigured);
  }
}

export async function getExamBySlug(slug: string) {
  return getStaticExamBySlug(slug);
}

export async function getPostBySlug(slug: string) {
  return getStaticPostBySlug(slug);
}

export { getStaticCatalog, getStaticUpdates };
