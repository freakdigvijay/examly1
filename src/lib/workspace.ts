import { unstable_cache } from "next/cache";
import { db } from "@/db";
import {
  users,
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
  getLeaderboardEntries,
  getQuestionBankStats,
  normalizeUserStats,
  resolveQuestionsByIntIds,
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

export function fullTestQuestion(q: QuestionLike) {
  return {
    ...safeQuestion(q),
    correctAnswers: q.correctAnswers,
    explanation: q.explanation,
    explanationHi: q.explanationHi ?? null,
    solutionImage: q.solutionImage ?? null,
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
    exams: [] as Array<{ id: string; name: string; slug: string; category: string; description: string | null; icon: string; color: string; defaultNegativeMark?: number; subjectWeightages?: Array<{ subjectId: string; percentage: number; excludedSubtopics?: string[] }>; active: boolean; deleted?: boolean; createdAt: string }>,
    subjects: [] as Array<{ id: string; examId: string | null; name: string; deleted?: boolean }>,
    topics: [] as Array<{ id: string; subjectId: string; name: string; subtopics?: string[]; deleted?: boolean }>,
    examQuestions: [] as Array<{ id: string; examId: string; questionId: string; questionOrder: number; marksOverride: number | null; negativeMarksOverride: number | null }>,
    examQuestionCounts: {} as Record<string, number>,
    subjectQuestionCounts: {} as Record<string, number>,
    examSubjectCounts: {} as Record<string, Record<string, number>>,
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
    leaderboard: [] as Array<never>,
    admin: null,
    counts: { questions: staticAllQuestionsCount, users: 0 },
  };
}

const cachedGuestWorkspaceBase = unstable_cache(
  async () => {
    const [staticAllQuestions, staticDailyCa, statsDoc, leaderboard] = await Promise.all([
      getStaticAllQuestions(),
      getStaticDailyCa(),
      getQuestionBankStats(),
      getLeaderboardEntries(),
    ]);
    const base = buildGuestWorkspaceData(staticAllQuestions.length, staticDailyCa.length);
    return {
      ...base,
      leaderboard,
      examQuestionCounts: statsDoc.examQuestionCounts,
      subjectQuestionCounts: statsDoc.subjectQuestionCounts,
      examSubjectCounts: statsDoc.examSubjectCounts ?? {},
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

const MOCK_TESTS_CACHE_TTL_MS = 5 * 60_000;
let activeMockTestsCache: { value: Array<typeof mockTests.$inferSelect>; expiresAt: number } | null = null;

export function invalidateActiveMockTestsCache() {
  activeMockTestsCache = null;
}

export async function getCachedMockTests(isAdmin = false): Promise<Array<typeof mockTests.$inferSelect>> {
  const fetchMockTests = async () => {
    if (isAdmin) {
      return db.select().from(mockTests).orderBy(desc(mockTests.createdAt)).limit(100);
    }
    if (activeMockTestsCache && Date.now() < activeMockTestsCache.expiresAt) {
      return activeMockTestsCache.value;
    }
    const rows = await db
      .select()
      .from(mockTests)
      .where(eq(mockTests.active, true))
      .orderBy(desc(mockTests.createdAt))
      .limit(100);
    activeMockTestsCache = { value: rows, expiresAt: Date.now() + MOCK_TESTS_CACHE_TTL_MS };
    return rows;
  };

  try {
    return await fetchMockTests();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/no such table/i.test(msg)) {
      try {
        await ensureSeed();
        return await fetchMockTests();
      } catch {
        return [];
      }
    }
    console.warn("[workspace] Unable to query mock_tests:", msg);
    return [];
  }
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
      getCachedMockTests(isAdmin),
      isAdmin ? getAppStats() : Promise.resolve({ totalQuestions: 0, totalUsers: 0 }),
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
    const examSubjectCounts: Record<string, Record<string, number>> = cachedStatsDoc?.examSubjectCounts ?? {};
    const totalActiveQuestionCount = cachedStatsDoc?.totalActive ?? staticAllQuestions.length;

    // Question rows & exam_questions mappings are loaded on-demand via filter-first admin queries
    // to prevent hundreds of automatic D1 row reads on every workspace load.
    const adminSummaryQuestions: AdminQuestionSummaryRow[] = [];
    const resolvedExamQuestions: Array<{
      id: string;
      examId: string;
      questionId: string;
      questionOrder: number;
      marksOverride: number | null;
      negativeMarksOverride: number | null;
    }> = [];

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

    const leaderboard = await getLeaderboardEntries();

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
      examSubjectCounts,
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
      leaderboard,
      admin: isAdmin
        ? {
            users: allUsersCount,
            questions: adminSummaryQuestions,
            totalQuestions: totalActiveQuestionCount,
            hasMore: totalActiveQuestionCount > 0,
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
