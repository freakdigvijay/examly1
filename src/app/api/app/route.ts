import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { users, exams, subjects, topics, questions, attempts, bookmarks, examPosts, newsletterSubscribers } from "@/db/schema";
import { eq, desc, and, inArray } from "drizzle-orm";
import { ensureSeed } from "@/lib/seed";
import { getUser, createSession, clearSession, hashPassword, verifyPassword, createPasswordReset, resetPassword } from "@/lib/auth";
import { isGoogleConfigured } from "@/lib/google";

export const dynamic = "force-dynamic";
const safeUser = (u: typeof users.$inferSelect | null) => u ? { id: u.id, name: u.name, email: u.email, mobile: u.mobile, avatar: u.avatar, role: u.role, theme: u.theme === "dark" ? "dark" : "light" } : null;
const error = (message: string, status = 400) => NextResponse.json({ error: message }, { status });
const safeQuestion = (q: typeof questions.$inferSelect) => ({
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
});

export async function GET() {
  try {
    await ensureSeed();
    const actual = await getUser();
    const demo = actual ? null : (await db.select().from(users).where(eq(users.email, "demo@examly.com")))[0];
    const u = actual ?? demo;
    const [allExams, allSubjects, allTopics, allQuestions, allUsers, recent, saved, allPosts, allSubs] = await Promise.all([
      db.select().from(exams).orderBy(exams.name),
      db.select().from(subjects),
      db.select().from(topics),
      db.select().from(questions),
      db.select({ id: users.id }).from(users),
      u ? db.select().from(attempts).where(eq(attempts.userId, u.id)).orderBy(desc(attempts.startedAt)).limit(50) : Promise.resolve([]),
      u ? db.select().from(bookmarks).where(eq(bookmarks.userId, u.id)).orderBy(desc(bookmarks.createdAt)) : Promise.resolve([]),
      db.select().from(examPosts).orderBy(desc(examPosts.publishedAt)),
      db.select({ id: newsletterSubscribers.id, email: newsletterSubscribers.email }).from(newsletterSubscribers),
    ]);
    const completed = recent.filter(a => a.status === "completed");
    const summary = {
      totalTests: completed.length,
      totalQuestions: completed.reduce((n, a) => n + a.questionIds.length, 0),
      accuracy: completed.length ? Math.round(completed.reduce((n, a) => n + (a.correct ?? 0), 0) / Math.max(1, completed.reduce((n, a) => n + a.questionIds.length, 0)) * 100) : 0,
      averageScore: completed.length ? Math.round(completed.reduce((n, a) => n + ((a.score ?? 0) / Math.max(1, a.maxScore ?? 1)) * 100, 0) / completed.length) : 0,
      studyMinutes: Math.round(completed.reduce((n, a) => n + a.timeSpent, 0) / 60),
      streak: completed.length ? Math.min(7, new Set(completed.map(a => a.completedAt?.toISOString().slice(0, 10))).size) : 0,
    };
    const isSubscribed = Boolean(actual && allSubs.some(s => s.email === actual.email));
    return NextResponse.json({
      authOptions: { google: isGoogleConfigured() },
      user: safeUser(actual),
      previewUser: safeUser(demo),
      exams: allExams,
      subjects: allSubjects,
      topics: allTopics,
      posts: allPosts,
      newsletter: { subscribers: allSubs.length, subscribed: isSubscribed },
      attempts: recent,
      bookmarks: saved,
      bookmarkQuestions: allQuestions
        .filter(q => saved.some(b => b.questionId === q.id))
        .map(q => ({ ...safeQuestion(q), correctAnswers: q.correctAnswers, explanation: q.explanation, explanationHi: q.explanationHi })),
      summary,
      admin: actual?.role === "admin" ? { users: allUsers.length, questions: allQuestions, activeUsers: new Set(recent.map(a => a.userId)).size } : null,
      counts: { questions: allQuestions.filter(q => q.active).length, users: allUsers.length },
    });
  } catch (e) { console.error(e); return error("Unable to load workspace", 500); }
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
      await createSession(u.id); return NextResponse.json({ user: safeUser(u) });
    }
    if (action === "login" || action === "demoLogin") {
      const identifier = action === "demoLogin" ? (body.admin ? "admin@examly.com" : "demo@examly.com") : String(body.email ?? "").toLowerCase().trim();
      const password = action === "demoLogin" ? (body.admin ? "Admin@123" : "Demo@123") : String(body.password ?? "");
      const found = (await db.select().from(users).where(identifier.includes("@") ? eq(users.email, identifier) : eq(users.mobile, identifier)).limit(1))[0];
      if (!found) return error("No account found for that email or mobile. Use a demo account or create one.", 401);
      if (!verifyPassword(password, found.passwordHash)) return error("Incorrect password. Use 'Forgot password?' to reset it.", 401);
      await createSession(found.id); return NextResponse.json({ user: safeUser(found) });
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
    if (action === "logout") { await clearSession(); return NextResponse.json({ ok: true }); }
    const user = await getUser();
    if (!user) return error("Please sign in to continue.", 401);
    if (action === "profile") {
      const name = String(body.name ?? "").trim(); if (name.length < 2) return error("Name must be at least 2 characters.");
      const [updated] = await db.update(users).set({ name, mobile: body.mobile ? String(body.mobile) : null, avatar: typeof body.avatar === "string" && body.avatar.startsWith("data:image/") && body.avatar.length < 350000 ? body.avatar : user.avatar }).where(eq(users.id, user.id)).returning();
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
      await db.insert(bookmarks).values({ userId: user.id, questionId, note: body.note ? String(body.note) : null }); return NextResponse.json({ saved: true });
    }
    if (action === "bookmarkNote") {
      await db.update(bookmarks).set({ note: String(body.note ?? "").slice(0, 2000), collection: String(body.collection ?? "Saved questions").slice(0, 100) }).where(and(eq(bookmarks.userId, user.id), eq(bookmarks.questionId, String(body.questionId))));
      return NextResponse.json({ ok: true });
    }
    if (action === "start") {
      const all = await db.select().from(questions).where(eq(questions.active, true));
      const previous = await db.select().from(attempts).where(eq(attempts.userId, user.id));
      const saved = await db.select().from(bookmarks).where(eq(bookmarks.userId, user.id));
      const attemptedIds = new Set(previous.flatMap(a => a.questionIds));
      const wrongIds = new Set(previous.flatMap(a => Object.entries(a.responses).filter(([id, r]) => { const q = all.find(q => q.id === id); return q && r.selected.length && JSON.stringify([...r.selected].sort()) !== JSON.stringify([...q.correctAnswers].sort()); }).map(([id]) => id)));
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
      if (body.includeBookmarked) available = [...available.filter(q => saved.some(b => b.questionId === q.id)), ...available.filter(q => !saved.some(b => b.questionId === q.id))];
      else if (body.order !== "sequential") available = available.sort(() => Math.random() - 0.5);
      const picked = available.slice(0, Math.min(100, Math.max(1, Number(body.count) || 10)));
      if (!picked.length) return error("No questions match these filters. Try broadening your selection.");
      const exam = (await db.select().from(exams).where(eq(exams.id, String(body.examId ?? picked[0].examId))).limit(1))[0];
      const duration = Math.min(180, Math.max(0, Number(body.duration) || 0));
      const [attempt] = await db.insert(attempts).values({ userId: user.id, examId: exam?.id, title: `${exam?.name ?? "Custom"} ${body.mode === "mock" ? "Mock Test" : "Practice"}`, mode: body.mode === "mock" ? "mock" : "practice", questionIds: picked.map(q => q.id), duration, maxScore: picked.reduce((n, q) => n + q.marks, 0) }).returning();
      return NextResponse.json({ attempt, questions: picked.map(safeQuestion) });
    }
    if (action === "submit") {
      const [attempt] = await db.select().from(attempts).where(and(eq(attempts.id, String(body.attemptId)), eq(attempts.userId, user.id))).limit(1);
      if (!attempt) return error("Test not found.", 404);
      if (attempt.status === "completed") return error("This test has already been submitted.");
      const selectedQuestions = await db.select().from(questions).where(inArray(questions.id, attempt.questionIds));
      const incoming = typeof body.responses === "object" && body.responses !== null ? body.responses as Record<string, { selected?: number[]; review?: boolean; time?: number }> : {};
      const responses: Record<string, { selected: number[]; review: boolean; time: number }> = {};
      let score = 0, correct = 0, incorrect = 0;
      for (const q of selectedQuestions) {
        const r = incoming[q.id]; const selected = Array.isArray(r?.selected) ? r.selected.filter((n: unknown) => Number.isInteger(n) && Number(n) >= 0 && Number(n) < q.options.length) : [];
        responses[q.id] = { selected, review: !!r?.review, time: Math.max(0, Math.min(100000, Number(r?.time) || 0)) };
        if (selected.length) {
          if (JSON.stringify([...selected].sort()) === JSON.stringify([...q.correctAnswers].sort())) { correct++; score += q.marks; }
          else { incorrect++; score -= q.negativeMarks; }
        }
      }
      const elapsed = Math.max(1, Math.round((Date.now() - attempt.startedAt.getTime()) / 1000));
      const [updated] = await db.update(attempts).set({ responses, status: "completed", score, correct, incorrect, timeSpent: elapsed, completedAt: new Date() }).where(eq(attempts.id, attempt.id)).returning();
      return NextResponse.json({
        attempt: updated,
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
        const name = String(body.name ?? "").trim(); if (!name) return error("Exam name is required.");
        if (body.id) await db.update(exams).set({ name, category: String(body.category || "Other Exams"), description: String(body.description || ""), active: body.active !== false }).where(eq(exams.id, String(body.id)));
        else await db.insert(exams).values({ name, category: String(body.category || "Other Exams"), description: String(body.description || "") });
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
        const [created] = await db.insert(examPosts).values({
          examId: body.examId ? String(body.examId) : null,
          category: ["upcoming", "vacancy", "syllabus"].includes(String(body.category)) ? String(body.category) : "upcoming",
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
    }
    return error("Unknown action.");
  } catch (e) { console.error(e); return error("Something went wrong. Please check your input and try again.", 500); }
}
