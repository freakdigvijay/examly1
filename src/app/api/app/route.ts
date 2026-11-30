import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { users, exams, subjects, topics, questions, attempts, bookmarks, examPosts, newsletterSubscribers } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { ensureSeed, slugify } from "@/lib/seed";
import { getUser, createSession, clearSession, hashPassword, verifyPassword, createPasswordReset, resetPassword } from "@/lib/auth";
import { getWorkspaceData, safeUser, safeQuestion, type QuestionLike } from "@/lib/workspace";
import { savePaymentSettings, validateCustomQrInput, validateUpiVpa } from "@/lib/youpi";
import { getStaticAllQuestions, getStaticCatalog, getStaticDailyCa } from "@/lib/static-data";

export const dynamic = "force-dynamic";
const error = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

const ALLOWED_POST_CATEGORIES = ["latest_jobs", "admit_card", "result", "answer_key", "syllabus"] as const;

function sanitizeHttpsUrl(raw: unknown): string | null {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  try {
    const u = new URL(value);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export async function GET() {
  try {
    const data = await getWorkspaceData();
    return NextResponse.json(data);
  } catch (e) {
    console.error(e);
    return error("Unable to load workspace", 500);
  }
}

async function getCombinedQuestions(): Promise<QuestionLike[]> {
  const [staticAll, dbAll] = await Promise.all([
    getStaticAllQuestions(),
    db.select().from(questions).where(eq(questions.active, true)),
  ]);
  return [...staticAll, ...dbAll];
}

export async function POST(request: NextRequest) {
  try {
    await ensureSeed();
    const body = await request.json();
    const action = String(body.action ?? "");

    if (action === "subscribeNewsletter") {
      const email = String(body.email ?? "").trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(email)) return error("Please enter a valid email address.");
      const language = ["en", "hi", "both"].includes(String(body.language)) ? String(body.language) : "both";
      const categories = Array.isArray(body.categories) ? body.categories.map(String).slice(0, 10) : ["SSC Exams", "Banking Exams", "Civil Services", "Railway Exams"];
      const existing = (await db.select().from(newsletterSubscribers).where(eq(newsletterSubscribers.email, email)).limit(1))[0];
      if (existing) {
        await db.update(newsletterSubscribers).set({ language, categories }).where(eq(newsletterSubscribers.id, existing.id));
      } else {
        await db.insert(newsletterSubscribers).values({ email, language, categories });
      }
      const total = await db.select({ id: newsletterSubscribers.id }).from(newsletterSubscribers);
      return NextResponse.json({ ok: true, subscribers: total.length });
    }

    if (action === "register") {
      const name = String(body.name ?? "").trim(), email = String(body.email ?? "").trim().toLowerCase(), password = String(body.password ?? "");
      if (name.length < 2 || !/^\S+@\S+\.\S+$/.test(email) || password.length < 8) return error("Enter a name, valid email, and password of at least 8 characters.");
      if (await db.select().from(users).where(eq(users.email, email)).limit(1).then(r => r.length)) return error("An account with this email already exists.");
      const u = (await db.insert(users).values({ name, email, mobile: body.mobile ? String(body.mobile) : null, passwordHash: hashPassword(password) }).returning())[0];
      await createSession(u.id);
      return NextResponse.json({ user: safeUser(u) });
    }

    if (action === "login" || action === "demoLogin") {
      const identifier = action === "demoLogin" ? (body.admin ? "admin@examly.com" : "demo@examly.com") : String(body.email ?? "").toLowerCase().trim();
      const password = action === "demoLogin" ? (body.admin ? "Admin@123" : "Demo@123") : String(body.password ?? "");
      const found = (await db.select().from(users).where(identifier.includes("@") ? eq(users.email, identifier) : eq(users.mobile, identifier)).limit(1))[0];
      if (!found) return error("No account found for that email or mobile. Use a demo account or create one.", 401);
      if (!verifyPassword(password, found.passwordHash)) return error("Incorrect password. Use 'Forgot password?' to reset it.", 401);
      await createSession(found.id);
      return NextResponse.json({ user: safeUser(found) });
    }

    if (action === "forgot") {
      const result = await createPasswordReset(String(body.email ?? ""));
      if (!result) return error("No account matches that email or mobile number.");
      return NextResponse.json({ ...result, message: "Reset link created. It expires in 30 minutes and can be used once." });
    }

    if (action === "reset") {
      const ok = await resetPassword(String(body.token ?? ""), String(body.newPassword ?? ""));
      if (!ok) return error("This reset link is invalid, expired, or already used. New passwords need at least 8 characters.");
      return NextResponse.json({ ok: true });
    }

    if (action === "logout") {
      await clearSession();
      return NextResponse.json({ ok: true });
    }

    const user = await getUser();
    if (!user) return error("Please sign in to continue.", 401);

    if (action === "profile") {
      const name = String(body.name ?? "").trim();
      if (name.length < 2) return error("Name must be at least 2 characters.");
      const [updated] = await db.update(users).set({
        name,
        mobile: body.mobile ? String(body.mobile) : null,
        avatar: typeof body.avatar === "string" && body.avatar.startsWith("data:image/") && body.avatar.length < 350000 ? body.avatar : user.avatar,
      }).where(eq(users.id, user.id)).returning();
      return NextResponse.json({ user: safeUser(updated) });
    }

    if (action === "theme") {
      const theme = body.theme === "dark" ? "dark" : body.theme === "light" ? "light" : null;
      if (!theme) return error("Invalid theme preference.");
      const [updated] = await db.update(users).set({ theme }).where(eq(users.id, user.id)).returning();
      return NextResponse.json({ ok: true, user: safeUser(updated) });
    }

    if (action === "password") {
      if (!verifyPassword(String(body.currentPassword ?? ""), user.passwordHash)) return error("Current password is incorrect.");
      if (String(body.newPassword ?? "").length < 8) return error("New password must be at least 8 characters.");
      await db.update(users).set({ passwordHash: hashPassword(String(body.newPassword)) }).where(eq(users.id, user.id));
      return NextResponse.json({ ok: true });
    }

    if (action === "bookmark") {
      const questionId = String(body.questionId ?? "");
      const existing = (await db.select().from(bookmarks).where(and(eq(bookmarks.userId, user.id), eq(bookmarks.questionId, questionId))).limit(1))[0];
      if (existing) { await db.delete(bookmarks).where(eq(bookmarks.id, existing.id)); return NextResponse.json({ saved: false }); }
      await db.insert(bookmarks).values({ userId: user.id, questionId, note: body.note ? String(body.note) : null });
      return NextResponse.json({ saved: true });
    }

    if (action === "bookmarkNote") {
      await db.update(bookmarks).set({ note: String(body.note ?? "").slice(0, 2000), collection: String(body.collection ?? "Saved questions").slice(0, 100) }).where(and(eq(bookmarks.userId, user.id), eq(bookmarks.questionId, String(body.questionId))));
      return NextResponse.json({ ok: true });
    }

    if (action === "startDailyCA") {
      const picked = (await getStaticDailyCa()).slice(0, 20);
      if (!picked.length) return error("Daily Current Affairs quiz is currently unavailable.");
      const [attempt] = await db.insert(attempts).values({
        userId: user.id,
        examId: picked[0].examId,
        title: "Daily Current Affairs Quiz (20 MCQs)",
        mode: "daily_ca",
        questionIds: picked.map(q => q.id),
        duration: 15,
        negativeMarking: false,
        maxScore: picked.reduce((n, q) => n + q.marks, 0),
      }).returning();
      return NextResponse.json({ attempt, questions: picked.map(safeQuestion) });
    }

    if (action === "startWeeklyMock") {
      const all = await getCombinedQuestions();
      const picked = [...all].sort(() => Math.random() - 0.5).slice(0, 25);
      if (!picked.length) return error("Weekly mock questions are unavailable.");
      const [attempt] = await db.insert(attempts).values({
        userId: user.id,
        examId: picked[0].examId,
        title: "All-India Live Weekly Mock",
        mode: "weekly_mock",
        questionIds: picked.map(q => q.id),
        duration: 30,
        negativeMarking: body.negativeMarking !== false,
        maxScore: picked.reduce((n, q) => n + q.marks, 0),
      }).returning();
      return NextResponse.json({ attempt, questions: picked.map(safeQuestion) });
    }

    if (action === "startWrongQuestions") {
      const all = await getCombinedQuestions();
      const requestedIds = Array.isArray(body.questionIds) ? body.questionIds.map(String) : [];
      let picked = requestedIds.length ? all.filter(q => requestedIds.includes(q.id)) : [];
      if (!picked.length) {
        const previous = await db.select().from(attempts).where(eq(attempts.userId, user.id));
        const wrongIds = new Set(previous.flatMap(a => Object.entries(a.responses || {}).filter(([id, r]) => {
          const q = all.find(item => item.id === id);
          return q && r.selected?.length && JSON.stringify([...r.selected].sort()) !== JSON.stringify([...q.correctAnswers].sort());
        }).map(([id]) => id)));
        picked = all.filter(q => wrongIds.has(q.id));
      }
      if (!picked.length) return error("No wrong questions found yet. Complete a test first!");
      const sliced = picked.slice(0, 25);
      const [attempt] = await db.insert(attempts).values({
        userId: user.id,
        examId: sliced[0].examId,
        title: `Mistake Re-attempt (${sliced.length} Qs)`,
        mode: "practice",
        questionIds: sliced.map(q => q.id),
        duration: Math.max(10, sliced.length),
        negativeMarking: body.negativeMarking === true,
        maxScore: sliced.reduce((n, q) => n + q.marks, 0),
      }).returning();
      return NextResponse.json({ attempt, questions: sliced.map(safeQuestion) });
    }

    if (action === "start") {
      const [all, staticCatalog, dbExams, previous, saved] = await Promise.all([
        getCombinedQuestions(),
        getStaticCatalog(),
        db.select().from(exams),
        db.select().from(attempts).where(eq(attempts.userId, user.id)),
        db.select().from(bookmarks).where(eq(bookmarks.userId, user.id)),
      ]);
      const attemptedIds = new Set(previous.flatMap(a => a.questionIds));
      const wrongIds = new Set(previous.flatMap(a => Object.entries(a.responses).filter(([id, r]) => { const q = all.find(item => item.id === id); return q && r.selected.length && JSON.stringify([...r.selected].sort()) !== JSON.stringify([...q.correctAnswers].sort()); }).map(([id]) => id)));
      const subjectIds = Array.isArray(body.subjectIds) ? body.subjectIds : [];
      const topicIds = Array.isArray(body.topicIds) ? body.topicIds : [];
      let available = all.filter(q =>
        (!body.examId || q.examId === body.examId) &&
        (!subjectIds.length || subjectIds.includes(q.subjectId)) &&
        (!topicIds.length || topicIds.includes(q.topicId)) &&
        (!body.difficulty || body.difficulty === "Mixed" || q.difficulty === body.difficulty) &&
        (!body.language || body.language === "All" || body.language === "Bilingual" || q.language === "Bilingual" || q.language === body.language)
      );
      if (body.source === "bookmarked") available = available.filter(q => saved.some(b => b.questionId === q.id));
      if (body.source === "incorrect") available = available.filter(q => wrongIds.has(q.id));
      if (body.source === "unattempted") available = available.filter(q => !attemptedIds.has(q.id));
      if (body.source === "attempted") available = available.filter(q => attemptedIds.has(q.id));
      const requestedCount = Math.min(100, Math.max(1, Number(body.count) || 10));
      if (body.mode === "mock" && available.length < requestedCount && available.length > 0) {
        const usedIds = new Set(available.map(q => q.id));
        const extra = all.filter(q => !usedIds.has(q.id)).sort(() => Math.random() - 0.5);
        available = [...available, ...extra];
      }
      if (body.includeBookmarked) available = [...available.filter(q => saved.some(b => b.questionId === q.id)), ...available.filter(q => !saved.some(b => b.questionId === q.id))];
      else if (body.order !== "sequential") available = available.sort(() => Math.random() - 0.5);
      const picked = available.slice(0, requestedCount);
      if (!picked.length) return error("No questions match these filters. Try broadening your selection.");
      const allExams = [...staticCatalog.exams, ...dbExams];
      const exam = allExams.find((e) => e.id === String(body.examId ?? picked[0].examId));
      const duration = Math.min(180, Math.max(0, Number(body.duration) || 0));
      const negativeMarking = body.negativeMarking !== false;
      const [attempt] = await db.insert(attempts).values({ userId: user.id, examId: exam?.id, title: String(body.customTitle || `${exam?.name ?? "Custom"} ${body.mode === "mock" ? "Full Mock Test" : "Practice"}`), mode: body.mode === "mock" ? "mock" : body.mode === "speed" ? "speed" : "practice", questionIds: picked.map(q => q.id), duration, negativeMarking, maxScore: picked.reduce((n, q) => n + q.marks, 0) }).returning();
      return NextResponse.json({ attempt, questions: picked.map(safeQuestion) });
    }

    if (action === "submit") {
      const [attempt] = await db.select().from(attempts).where(and(eq(attempts.id, String(body.attemptId)), eq(attempts.userId, user.id))).limit(1);
      if (!attempt) return error("Test not found.", 404);
      if (attempt.status === "completed") return error("This test has already been submitted.");
      const combined = await getCombinedQuestions();
      const qMap = new Map(combined.map((q) => [q.id, q]));
      const selectedQuestions = attempt.questionIds.map((id) => qMap.get(id)).filter((q): q is QuestionLike => Boolean(q));
      const incoming = typeof body.responses === "object" && body.responses !== null ? body.responses as Record<string, { selected?: number[]; review?: boolean; time?: number }> : {};
      const responses: Record<string, { selected: number[]; review: boolean; time: number }> = {};
      const useNegativeMarking = typeof body.negativeMarking === "boolean" ? body.negativeMarking : attempt.negativeMarking;
      let score = 0, correct = 0, incorrect = 0;
      for (const q of selectedQuestions) {
        const r = incoming[q.id];
        const selected = Array.isArray(r?.selected) ? r.selected.filter((n: unknown) => Number.isInteger(n) && Number(n) >= 0 && Number(n) < q.options.length) : [];
        responses[q.id] = { selected, review: !!r?.review, time: Math.max(0, Math.min(100000, Number(r?.time) || 0)) };
        if (selected.length) {
          if (JSON.stringify([...selected].sort()) === JSON.stringify([...q.correctAnswers].sort())) { correct++; score += q.marks; }
          else { incorrect++; if (useNegativeMarking) score -= q.negativeMarks; }
        }
      }
      const elapsed = Math.max(1, Math.round((Date.now() - attempt.startedAt.getTime()) / 1000));
      const [updated] = await db.update(attempts).set({ responses, status: "completed", negativeMarking: useNegativeMarking, score, correct, incorrect, timeSpent: elapsed, completedAt: new Date() }).where(eq(attempts.id, attempt.id)).returning();
      return NextResponse.json({
        attempt: updated,
        negativePenalty: useNegativeMarking ? Number((incorrect * 0.25).toFixed(2)) : 0,
        questions: selectedQuestions.map(q => ({
          ...safeQuestion(q),
          correctAnswers: q.correctAnswers,
          explanation: q.explanation,
          explanationHi: q.explanationHi,
          subjectName: "",
          topicName: "",
        })),
      });
    }

    if (action.startsWith("admin")) {
      if (user.role !== "admin") return error("Administrator access required.", 403);
      if (action === "adminExam") {
        const name = String(body.name ?? "").trim();
        if (!name) return error("Exam name is required.");
        const slug = slugify(name);
        if (body.id) await db.update(exams).set({ name, slug, category: String(body.category || "Other Exams"), description: String(body.description || ""), active: body.active !== false }).where(eq(exams.id, String(body.id)));
        else await db.insert(exams).values({ name, slug, category: String(body.category || "Other Exams"), description: String(body.description || "") });
        return NextResponse.json({ ok: true });
      }
      if (action === "adminSubject") { await db.insert(subjects).values({ examId: String(body.examId), name: String(body.name).trim() }); return NextResponse.json({ ok: true }); }
      if (action === "adminTopic") { await db.insert(topics).values({ subjectId: String(body.subjectId), name: String(body.name).trim() }); return NextResponse.json({ ok: true }); }
      if (action === "adminQuestion") {
        const options = Array.isArray(body.options) ? body.options.map(String).filter(Boolean) : [];
        const optionsHi = Array.isArray(body.optionsHi) ? body.optionsHi.map(String).filter(Boolean) : [];
        const correctAnswers = Array.isArray(body.correctAnswers) ? body.correctAnswers.map(Number) : [Number(body.correctAnswer)];
        if (!body.text || options.length < 2 || !correctAnswers.length || correctAnswers.some((n: number) => n < 0 || n >= options.length)) return error("Provide a question, options, and a valid answer.");
        const values = {
          examId: String(body.examId),
          subjectId: String(body.subjectId),
          topicId: body.topicId || null,
          text: String(body.text),
          textHi: body.textHi ? String(body.textHi) : null,
          options,
          optionsHi: optionsHi.length === options.length ? optionsHi : null,
          correctAnswers,
          explanation: String(body.explanation ?? ""),
          explanationHi: body.explanationHi ? String(body.explanationHi) : null,
          difficulty: String(body.difficulty ?? "Medium"),
          language: String(body.language ?? "Bilingual"),
          type: String(body.type ?? "single"),
          marks: Number(body.marks) || 1,
          negativeMarks: Number(body.negativeMarks) || 0,
          active: body.active !== false,
          updatedAt: new Date(),
        };
        if (body.id) await db.update(questions).set(values).where(eq(questions.id, String(body.id)));
        else await db.insert(questions).values(values);
        return NextResponse.json({ ok: true });
      }
      if (action === "adminDeleteQuestion") { await db.delete(questions).where(eq(questions.id, String(body.id))); return NextResponse.json({ ok: true }); }
      if (action === "adminToggleExam") { await db.update(exams).set({ active: !!body.active }).where(eq(exams.id, String(body.id))); return NextResponse.json({ ok: true }); }
      if (action === "adminPost") {
        const titleEn = String(body.titleEn ?? "").trim();
        const titleHi = String(body.titleHi ?? "").trim() || titleEn;
        if (!titleEn) return error("Article title is required.");
        const rawCategory = String(body.category ?? "latest_jobs");
        const category = (ALLOWED_POST_CATEGORIES as readonly string[]).includes(rawCategory) ? rawCategory : "latest_jobs";
        const baseSlug = slugify(titleEn);
        const existingSlug = await db.select({ id: examPosts.id }).from(examPosts).where(eq(examPosts.slug, baseSlug)).limit(1);
        const slug = existingSlug.length ? `${baseSlug}-${Date.now().toString(36).slice(-4)}` : baseSlug;

        const [created] = await db.insert(examPosts).values({
          slug,
          examId: body.examId ? String(body.examId) : null,
          category,
          organizationEn: String(body.organizationEn || "Government Exam Commission"),
          organizationHi: String(body.organizationHi || body.organizationEn || "सरकारी परीक्षा आयोग"),
          titleEn,
          titleHi,
          summaryEn: String(body.summaryEn || titleEn),
          summaryHi: String(body.summaryHi || body.summaryEn || titleHi),
          bodyEn: String(body.bodyEn || body.summaryEn || titleEn),
          bodyHi: String(body.bodyHi || body.summaryHi || titleHi),
          vacancies: String(body.vacancies || "To be announced"),
          eligibilityEn: String(body.eligibilityEn || "Graduate / 12th Pass"),
          eligibilityHi: String(body.eligibilityHi || "स्नातक / 12वीं पास"),
          applicationFeeEn: body.applicationFeeEn ? String(body.applicationFeeEn) : "As per Official Notification",
          applicationFeeHi: body.applicationFeeHi ? String(body.applicationFeeHi) : "आधिकारिक अधिसूचना के अनुसार",
          ageLimitEn: body.ageLimitEn ? String(body.ageLimitEn) : "18–32 Years (Govt Relaxation)",
          ageLimitHi: body.ageLimitHi ? String(body.ageLimitHi) : "18–32 वर्ष (सरकारी छूट)",
          selectionProcessEn: body.selectionProcessEn ? String(body.selectionProcessEn) : "Written Exam → Skill / DV",
          selectionProcessHi: body.selectionProcessHi ? String(body.selectionProcessHi) : "लिखित परीक्षा → कौशल / दस्तावेज़ सत्यापन",
          officialUrl: sanitizeHttpsUrl(body.officialUrl),
          statusBadgeEn: body.statusBadgeEn ? String(body.statusBadgeEn) : "New Update",
          statusBadgeHi: body.statusBadgeHi ? String(body.statusBadgeHi) : "नया अपडेट",
          applyDeadline: String(body.applyDeadline || "Upcoming"),
          examDateLabel: String(body.examDateLabel || "Upcoming"),
          importantDates: Array.isArray(body.importantDates) ? body.importantDates : [],
          vacancyBreakdown: Array.isArray(body.vacancyBreakdown) ? body.vacancyBreakdown : [],
          syllabus: Array.isArray(body.syllabus) ? body.syllabus : [],
          featured: Boolean(body.featured),
        }).returning();
        return NextResponse.json({ ok: true, post: created });
      }
      if (action === "adminDeletePost") { await db.delete(examPosts).where(eq(examPosts.id, String(body.id))); return NextResponse.json({ ok: true }); }
      if (action === "adminPaymentSettings") {
        const upiVpa = validateUpiVpa(body.upiVpa);
        if (!upiVpa) return error("Enter a valid UPI ID (e.g. yourname@okaxis or merchant@paytm).");
        const payeeName = String(body.payeeName ?? "").trim();
        if (payeeName.length < 2 || payeeName.length > 60) return error("Payee display name must be between 2 and 60 characters.");
        const qrValidation = validateCustomQrInput(body.customQrDataUrl);
        if (!qrValidation.ok) return error(qrValidation.error);
        const saved = await savePaymentSettings({
          upiVpa,
          payeeName,
          customQrDataUrl: qrValidation.value,
        });
        return NextResponse.json({
          ok: true,
          upiSettings: { ...saved, previewQrDataUrl: saved.customQrDataUrl || "" },
        });
      }
    }

    return error("Unknown action.");
  } catch (e) {
    console.error(e);
    const causeText = e instanceof Error && e.cause ? String((e.cause as Error).message ?? e.cause) : "";
    const msgText = e instanceof Error ? e.message : "";
    if (`${msgText} ${causeText}`.toLowerCase().includes("endpoint has been disabled")) {
      return error("Database endpoint is disabled in Neon. Please enable the Neon endpoint and retry.", 503);
    }
    return error("Something went wrong. Please check your input and try again.", 500);
  }
}
