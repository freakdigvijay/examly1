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
import { ensureSeed, slugify } from "@/lib/seed";
import { getUser } from "@/lib/auth";
import { isGoogleConfigured } from "@/lib/google";
import { buildUpiIntentUrl, generateUpiQrDataUrl, getPaymentSettings, isUserAdFree, isYoupiExternalConfigured } from "@/lib/youpi";
import { AI_DAILY_LIMIT, getAiQuotaStatus } from "@/lib/gemini";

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

export function safeQuestion(q: typeof questions.$inferSelect) {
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
  await ensureSeed();
  const actual = await getUser();
  const demo = actual ? null : (await db.select().from(users).where(eq(users.email, "demo@examly.com")).limit(1))[0] ?? null;
  const u = actual ?? demo;

  const [allExams, allSubjects, allTopics, allQuestions, allUsers, recent, saved, allPosts, allSubs, userOrders, upiSettings, aiQuota] = await Promise.all([
    db.select().from(exams).orderBy(exams.name),
    db.select().from(subjects),
    db.select().from(topics),
    db.select().from(questions),
    db.select({ id: users.id }).from(users),
    u ? db.select().from(attempts).where(eq(attempts.userId, u.id)).orderBy(desc(attempts.startedAt)).limit(50) : Promise.resolve([]),
    u ? db.select().from(bookmarks).where(eq(bookmarks.userId, u.id)).orderBy(desc(bookmarks.createdAt)) : Promise.resolve([]),
    db.select().from(examPosts).orderBy(desc(examPosts.publishedAt)),
    db.select({ id: newsletterSubscribers.id, email: newsletterSubscribers.email }).from(newsletterSubscribers),
    actual ? db.select().from(paymentOrders).where(eq(paymentOrders.userId, actual.id)).orderBy(desc(paymentOrders.createdAt)).limit(20) : Promise.resolve([]),
    getPaymentSettings(),
    actual ? getAiQuotaStatus(actual.id) : Promise.resolve({ used: 0, remaining: AI_DAILY_LIMIT, limit: AI_DAILY_LIMIT }),
  ]);

  const previewQrDataUrl = upiSettings.customQrDataUrl || (await generateUpiQrDataUrl(buildUpiIntentUrl({
    orderCode: "PREVIEW",
    amountInr: 299,
    note: "AllIndiamocktest Membership",
    vpa: upiSettings.upiVpa,
    payeeName: upiSettings.payeeName,
  })));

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

  const isSubscribed = Boolean(actual && allSubs.some((s) => s.email === actual.email));
  const safeActual = safeUser(actual);

  const qById = new Map(allQuestions.map((q) => [q.id, q]));
  const subById = new Map(allSubjects.map((s) => [s.id, s]));
  const topicById = new Map(allTopics.map((tp) => [tp.id, tp]));
  const examById = new Map(allExams.map((ex) => [ex.id, ex]));

  const mistakeMap = new Map<string, { q: typeof questions.$inferSelect; wrongCount: number; lastWrongAt: string }>();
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

  const dailyCaCount = allQuestions.filter((q) => q.active && (q.source === "Daily Current Affairs" || q.tags?.includes("daily-ca"))).length;

  return {
    authOptions: { google: isGoogleConfigured() },
    youpiConfigured: isYoupiExternalConfigured(),
    upiSettings: {
      ...upiSettings,
      previewQrDataUrl,
    },
    aiQuota,
    dailyCaCount,
    todayTopicCount,
    mockCategoriesUsed,
    isAdFree: Boolean(safeActual?.isAdFree),
    user: safeActual,
    previewUser: safeUser(demo),
    exams: allExams.map((e) => ({
      ...e,
      slug: e.slug || slugify(e.name),
      createdAt: e.createdAt ? new Date(e.createdAt).toISOString() : new Date().toISOString(),
    })),
    subjects: allSubjects,
    topics: allTopics,
    posts: allPosts.map((p) => ({
      ...p,
      slug: p.slug || slugify(p.titleEn),
      publishedAt: p.publishedAt ? new Date(p.publishedAt).toISOString() : new Date().toISOString(),
    })),
    newsletter: { subscribers: allSubs.length, subscribed: isSubscribed },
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
    bookmarkQuestions: allQuestions
      .filter((q) => saved.some((b) => b.questionId === q.id))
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
    admin:
      actual?.role === "admin"
        ? {
            users: allUsers.length,
            questions: allQuestions.map((q) => ({
              ...q,
              createdAt: q.createdAt ? new Date(q.createdAt).toISOString() : new Date().toISOString(),
              updatedAt: q.updatedAt ? new Date(q.updatedAt).toISOString() : new Date().toISOString(),
            })),
            activeUsers: new Set(recent.map((a) => a.userId)).size,
          }
        : null,
    counts: { questions: allQuestions.filter((q) => q.active).length, users: allUsers.length },
  };
}

export async function getExamBySlug(slug: string) {
  await ensureSeed();
  const all = await db.select().from(exams);
  return all.find((e) => (e.slug || slugify(e.name)) === slug || e.id === slug) ?? null;
}

export async function getPostBySlug(slug: string) {
  await ensureSeed();
  const all = await db.select().from(examPosts);
  return all.find((p) => (p.slug || slugify(p.titleEn)) === slug || p.id === slug) ?? null;
}
