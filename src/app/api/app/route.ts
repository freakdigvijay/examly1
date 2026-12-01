import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { users, examCategories, exams, subjects, topics, questions, examQuestions, attempts, bookmarks, examPosts, newsletterSubscribers } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { ensureSeed, slugify } from "@/lib/seed";
import { getUser, createSession, clearSession, hashPassword, verifyPassword, createPasswordReset, resetPassword } from "@/lib/auth";
import { getWorkspaceData, safeUser, safeQuestion, type QuestionLike } from "@/lib/workspace";
import { savePaymentSettings, validateCustomQrInput, validateUpiVpa } from "@/lib/youpi";
import { getStaticAllQuestions, getStaticCatalog, getStaticDailyCa } from "@/lib/static-data";
import { DEFAULT_EXAM_CATEGORIES } from "@/components/types";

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

function sanitizeImageInput(raw: unknown): string | null {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i.test(value) && value.length <= 450000) {
    return value;
  }
  return sanitizeHttpsUrl(value);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function makeQuestionCode(): string {
  return `QB-${Date.now().toString(36).toUpperCase().slice(-4)}${Math.random().toString(36).toUpperCase().slice(2, 4)}`;
}

function parseTagsInput(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return Array.from(new Set(raw.map((t: unknown) => String(t ?? "").trim().slice(0, 40)).filter(Boolean))).slice(0, 20);
  }
  if (typeof raw === "string") {
    return Array.from(new Set(raw.split(/[,;|]+/).map((t) => t.trim().slice(0, 40)).filter(Boolean))).slice(0, 20);
  }
  return [];
}

async function getCombinedQuestions(): Promise<QuestionLike[]> {
  const [staticAll, dbAll] = await Promise.all([
    getStaticAllQuestions(),
    db.select().from(questions),
  ]);
  const overlay = new Map<string, QuestionLike>();
  for (const q of staticAll) overlay.set(q.id, q);
  for (const q of dbAll) {
    overlay.set(q.id, {
      ...q,
      questionCode: q.questionCode || `QB-${q.id.slice(0, 6).toUpperCase()}`,
    });
  }
  return Array.from(overlay.values()).filter((q) => q.active !== false && !q.deleted);
}

function resolveQuestionsForExam(
  examId: string,
  allQuestions: QuestionLike[],
  dbMappings: Array<typeof examQuestions.$inferSelect>
): QuestionLike[] {
  const qById = new Map(allQuestions.map((q) => [q.id, q]));
  const mappingsForExam = dbMappings
    .filter((m) => m.examId === examId)
    .sort((a, b) => a.questionOrder - b.questionOrder);

  const seenOrTombstoned = new Set<string>();
  const ordered: QuestionLike[] = [];

  for (const m of mappingsForExam) {
    seenOrTombstoned.add(m.questionId);
    if (m.deleted) continue;
    const base = qById.get(m.questionId);
    if (!base) continue;
    ordered.push({
      ...base,
      marks: m.marksOverride !== null && m.marksOverride !== undefined ? m.marksOverride : base.marks,
      negativeMarks: m.negativeMarksOverride !== null && m.negativeMarksOverride !== undefined ? m.negativeMarksOverride : base.negativeMarks,
    });
  }

  for (const q of allQuestions) {
    if (q.examId === examId && !seenOrTombstoned.has(q.id)) {
      seenOrTombstoned.add(q.id);
      ordered.push(q);
    }
  }

  return ordered;
}

async function getMergedCatalog() {
  const [staticCatalog, dbCategories, dbExams, dbSubjects, dbTopics] = await Promise.all([
    getStaticCatalog(),
    db.select().from(examCategories),
    db.select().from(exams),
    db.select().from(subjects),
    db.select().from(topics),
  ]);
  const examMap = new Map(staticCatalog.exams.map((e) => [e.id, { ...e, deleted: false }]));
  for (const e of dbExams) {
    examMap.set(e.id, {
      ...e,
      slug: e.slug || slugify(e.name),
      createdAt: e.createdAt ? new Date(e.createdAt).toISOString() : new Date().toISOString(),
    });
  }
  const subjectMap = new Map<string, { id: string; examId: string | null; name: string; deleted?: boolean }>(
    staticCatalog.subjects.map((s) => [s.id, { ...s, deleted: false }])
  );
  for (const s of dbSubjects) subjectMap.set(s.id, s);
  const topicMap = new Map<string, { id: string; subjectId: string; name: string; subtopics?: string[]; deleted?: boolean }>(
    staticCatalog.topics.map((tp) => [tp.id, { ...tp, subtopics: tp.subtopics ?? [], deleted: false }])
  );
  for (const tp of dbTopics) topicMap.set(tp.id, tp);

  return {
    staticCatalog,
    dbCategories,
    dbExams,
    dbSubjects,
    dbTopics,
    mergedExams: Array.from(examMap.values()).filter((e) => !e.deleted),
    mergedSubjects: Array.from(subjectMap.values()).filter((s) => !s.deleted),
    mergedTopics: Array.from(topicMap.values()).filter((tp) => !tp.deleted),
  };
}

function findExamsUsingQuestion(
  questionId: string,
  allQuestions: QuestionLike[],
  dbMappings: Array<typeof examQuestions.$inferSelect>,
  mergedExams: Array<{ id: string; name: string }>
): Array<{ id: string; name: string }> {
  const examNameById = new Map(mergedExams.map((e) => [e.id, e.name]));
  const activeExamIds = new Set<string>();
  const tombstonedExamIds = new Set<string>();

  for (const m of dbMappings) {
    if (m.questionId !== questionId) continue;
    if (m.deleted) tombstonedExamIds.add(m.examId);
    else if (examNameById.has(m.examId)) activeExamIds.add(m.examId);
  }

  const q = allQuestions.find((item) => item.id === questionId);
  if (q?.examId && examNameById.has(q.examId) && !tombstonedExamIds.has(q.examId)) {
    activeExamIds.add(q.examId);
  }

  return Array.from(activeExamIds).map((id) => ({ id, name: examNameById.get(id) ?? id }));
}

export async function GET() {
  try {
    const data = await getWorkspaceData();
    return NextResponse.json(data);
  } catch (e) {
    console.error("GET /api/app error:", e);
    return error("Unable to load workspace.", 500);
  }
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
      const [all, staticCatalog, dbExams, dbMappings, previous, saved] = await Promise.all([
        getCombinedQuestions(),
        getStaticCatalog(),
        db.select().from(exams),
        db.select().from(examQuestions),
        db.select().from(attempts).where(eq(attempts.userId, user.id)),
        db.select().from(bookmarks).where(eq(bookmarks.userId, user.id)),
      ]);
      const attemptedIds = new Set(previous.flatMap(a => a.questionIds));
      const wrongIds = new Set(previous.flatMap(a => Object.entries(a.responses).filter(([id, r]) => { const q = all.find(item => item.id === id); return q && r.selected.length && JSON.stringify([...r.selected].sort()) !== JSON.stringify([...q.correctAnswers].sort()); }).map(([id]) => id)));
      const subjectIds = Array.isArray(body.subjectIds) ? body.subjectIds : [];
      const topicIds = Array.isArray(body.topicIds) ? body.topicIds : [];
      const examPool = body.examId ? resolveQuestionsForExam(String(body.examId), all, dbMappings) : all;
      let available = examPool.filter(q =>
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
      const examOverlay = new Map(staticCatalog.exams.map((e) => [e.id, { ...e, deleted: false }]));
      for (const e of dbExams) examOverlay.set(e.id, { ...e, slug: e.slug || slugify(e.name), createdAt: e.createdAt ? new Date(e.createdAt).toISOString() : new Date().toISOString() });
      const allExams = Array.from(examOverlay.values()).filter((e) => !e.deleted);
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
      const [combined, examMappings] = await Promise.all([
        getCombinedQuestions(),
        attempt.examId ? db.select().from(examQuestions).where(eq(examQuestions.examId, attempt.examId)) : Promise.resolve([]),
      ]);
      const mappingByQ = new Map(examMappings.filter((m) => !m.deleted).map((m) => [m.questionId, m]));
      const qMap = new Map(combined.map((q) => [q.id, q]));
      const selectedQuestions = attempt.questionIds
        .map((id) => {
          const base = qMap.get(id);
          if (!base) return null;
          const m = mappingByQ.get(id);
          return {
            ...base,
            marks: m?.marksOverride !== null && m?.marksOverride !== undefined ? m.marksOverride : base.marks,
            negativeMarks: m?.negativeMarksOverride !== null && m?.negativeMarksOverride !== undefined ? m.negativeMarksOverride : base.negativeMarks,
          };
        })
        .filter((q): q is QuestionLike => Boolean(q));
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

      if (action === "adminCategory") {
        const name = String(body.name ?? "").trim();
        if (name.length < 2 || name.length > 80) return error("Category name must be between 2 and 80 characters.");
        const slug = slugify(name);
        const description = String(body.description ?? "").trim().slice(0, 240) || null;
        const active = body.active !== false;
        const rawId = String(body.id ?? "").trim();
        const previousNameHint = String(body.previousName ?? "").trim();
        const { staticCatalog, dbCategories, dbExams } = await getMergedCatalog();

        const existingDb = rawId && UUID_RE.test(rawId)
          ? dbCategories.find((c) => c.id === rawId)
          : dbCategories.find((c) => c.slug === slug || c.name.toLowerCase() === name.toLowerCase());
        const defaultMatch = DEFAULT_EXAM_CATEGORIES.find(
          (c) => c.id === rawId || (previousNameHint && c.name.toLowerCase() === previousNameHint.toLowerCase())
        );
        const previousName = existingDb?.name || defaultMatch?.name || previousNameHint || "";

        const collision = dbCategories.find(
          (c) => !c.deleted && c.id !== existingDb?.id && c.name.toLowerCase() === name.toLowerCase()
        );
        if (collision) return error(`A category named "${name}" already exists.`);

        if (existingDb) {
          await db
            .update(examCategories)
            .set({ name, slug, description, active, deleted: false })
            .where(eq(examCategories.id, existingDb.id));
        } else if (rawId && UUID_RE.test(rawId)) {
          await db.insert(examCategories).values({ id: rawId, name, slug, description, active, deleted: false });
        } else {
          await db.insert(examCategories).values({ name, slug, description, active, deleted: false });
        }

        if (previousName && previousName !== name) {
          await db.update(exams).set({ category: name }).where(eq(exams.category, previousName));
          const dbExamIds = new Set(dbExams.map((e) => e.id));
          for (const se of staticCatalog.exams) {
            if (se.category === previousName && !dbExamIds.has(se.id)) {
              await db.insert(exams).values({
                id: se.id,
                name: se.name,
                slug: se.slug || slugify(se.name),
                category: name,
                description: se.description ?? "",
                icon: se.icon || "book",
                color: se.color || "blue",
                active: se.active,
                deleted: false,
              });
            }
          }
        }
        return NextResponse.json({ ok: true });
      }

      if (action === "adminToggleCategory") {
        const rawId = String(body.id ?? "").trim();
        const fallbackName = String(body.name ?? "").trim();
        const active = !!body.active;
        const dbCats = await db.select().from(examCategories);
        const existingDb = UUID_RE.test(rawId)
          ? dbCats.find((c) => c.id === rawId)
          : dbCats.find((c) => c.name.toLowerCase() === fallbackName.toLowerCase());
        if (existingDb) {
          await db.update(examCategories).set({ active }).where(eq(examCategories.id, existingDb.id));
        } else {
          const def = DEFAULT_EXAM_CATEGORIES.find((c) => c.id === rawId || c.name.toLowerCase() === fallbackName.toLowerCase());
          const catName = def?.name || fallbackName;
          if (!catName) return error("Category not found.", 404);
          await db.insert(examCategories).values({
            ...(def ? { id: def.id } : UUID_RE.test(rawId) ? { id: rawId } : {}),
            name: catName,
            slug: def?.slug || slugify(catName),
            description: def?.description ?? null,
            active,
            deleted: false,
          });
        }
        return NextResponse.json({ ok: true });
      }

      if (action === "adminDeleteCategory") {
        const rawId = String(body.id ?? "").trim();
        const fallbackName = String(body.name ?? "").trim();
        const dbCats = await db.select().from(examCategories);
        const existingDb = UUID_RE.test(rawId)
          ? dbCats.find((c) => c.id === rawId)
          : dbCats.find((c) => c.name.toLowerCase() === fallbackName.toLowerCase());
        const def = DEFAULT_EXAM_CATEGORIES.find((c) => c.id === rawId || c.name.toLowerCase() === fallbackName.toLowerCase());
        if (existingDb) {
          await db.update(examCategories).set({ active: false, deleted: true }).where(eq(examCategories.id, existingDb.id));
        } else if (def) {
          await db.insert(examCategories).values({
            id: def.id,
            name: def.name,
            slug: def.slug,
            description: def.description,
            active: false,
            deleted: true,
          });
        } else if (fallbackName) {
          await db.insert(examCategories).values({
            name: fallbackName,
            slug: slugify(fallbackName),
            description: null,
            active: false,
            deleted: true,
          });
        }
        return NextResponse.json({ ok: true });
      }

      if (action === "adminExam") {
        const name = String(body.name ?? "").trim();
        if (name.length < 2 || name.length > 120) return error("Exam name must be between 2 and 120 characters.");
        const category = String(body.category || "Other Exams").trim().slice(0, 80) || "Other Exams";
        const description = String(body.description || "").trim().slice(0, 500);
        const slug = slugify(name);
        const rawId = String(body.id ?? "").trim();
        const { staticCatalog, dbExams } = await getMergedCatalog();

        if (rawId) {
          const existingDb = dbExams.find((e) => e.id === rawId);
          if (existingDb) {
            await db
              .update(exams)
              .set({ name, slug, category, description, active: body.active !== false, deleted: false })
              .where(eq(exams.id, rawId));
          } else {
            const staticExam = staticCatalog.exams.find((e) => e.id === rawId);
            await db.insert(exams).values({
              ...(UUID_RE.test(rawId) ? { id: rawId } : {}),
              name,
              slug,
              category,
              description,
              icon: staticExam?.icon || "book",
              color: staticExam?.color || "blue",
              active: body.active !== false,
              deleted: false,
            });
          }
        } else {
          const duplicate = dbExams.find((e) => !e.deleted && e.name.toLowerCase() === name.toLowerCase());
          if (duplicate) return error(`An examination named "${name}" already exists.`);
          await db.insert(exams).values({ name, slug, category, description, active: body.active !== false, deleted: false });
        }
        return NextResponse.json({ ok: true });
      }

      if (action === "adminToggleExam") {
        const rawId = String(body.id ?? "").trim();
        const active = !!body.active;
        const { staticCatalog, dbExams } = await getMergedCatalog();
        const existingDb = dbExams.find((e) => e.id === rawId);
        if (existingDb) {
          await db.update(exams).set({ active }).where(eq(exams.id, rawId));
        } else {
          const se = staticCatalog.exams.find((e) => e.id === rawId);
          if (!se) return error("Examination not found.", 404);
          await db.insert(exams).values({
            id: se.id,
            name: se.name,
            slug: se.slug || slugify(se.name),
            category: se.category,
            description: se.description ?? "",
            icon: se.icon || "book",
            color: se.color || "blue",
            active,
            deleted: false,
          });
        }
        return NextResponse.json({ ok: true });
      }

      if (action === "adminDeleteExam") {
        const rawId = String(body.id ?? "").trim();
        if (!rawId) return error("Examination ID is required.");
        const { staticCatalog, dbExams } = await getMergedCatalog();
        const staticExam = staticCatalog.exams.find((e) => e.id === rawId);
        const existingDb = dbExams.find((e) => e.id === rawId);

        if (staticExam) {
          if (existingDb) {
            await db.update(exams).set({ active: false, deleted: true }).where(eq(exams.id, rawId));
          } else {
            await db.insert(exams).values({
              id: staticExam.id,
              name: staticExam.name,
              slug: staticExam.slug || slugify(staticExam.name),
              category: staticExam.category,
              description: staticExam.description ?? "",
              icon: staticExam.icon || "book",
              color: staticExam.color || "blue",
              active: false,
              deleted: true,
            });
          }
          await db.update(subjects).set({ examId: null }).where(eq(subjects.examId, rawId));
          await db.update(examQuestions).set({ deleted: true }).where(eq(examQuestions.examId, rawId));
        } else if (existingDb) {
          await db.update(subjects).set({ examId: null }).where(eq(subjects.examId, rawId));
          await db.update(questions).set({ examId: null }).where(eq(questions.examId, rawId));
          await db.delete(examQuestions).where(eq(examQuestions.examId, rawId));
          await db.delete(exams).where(eq(exams.id, rawId));
        }
        return NextResponse.json({ ok: true });
      }

      if (action === "adminExamAddQuestions") {
        const examId = String(body.examId ?? "").trim();
        const rawIds: string[] = Array.isArray(body.questionIds)
          ? body.questionIds.map((x: unknown) => String(x ?? "").trim()).filter(Boolean)
          : [];
        if (!examId || !rawIds.length) return error("Select an exam and at least one question.");
        if (rawIds.length > 500) return error("You can add up to 500 questions at a time.");

        const { mergedExams } = await getMergedCatalog();
        if (!mergedExams.some((e) => e.id === examId)) return error("Examination not found.", 404);

        const [allQs, existingMappings] = await Promise.all([
          getCombinedQuestions(),
          db.select().from(examQuestions).where(eq(examQuestions.examId, examId)),
        ]);

        const qMap = new Map(allQs.map((q) => [q.id, q]));
        const mappingByQ = new Map(existingMappings.map((m) => [m.questionId, m]));
        const legacyActiveIds = new Set(
          allQs
            .filter((q) => q.examId === examId && !mappingByQ.get(q.id)?.deleted)
            .map((q) => q.id)
        );
        let nextOrder = existingMappings.reduce((max, m) => Math.max(max, m.questionOrder), 0) + legacyActiveIds.size;

        const marksOverride = body.marksOverride !== undefined && body.marksOverride !== null && body.marksOverride !== ""
          ? Math.min(20, Math.max(1, Math.round(Number(body.marksOverride))))
          : null;
        const negativeMarksOverride = body.negativeMarksOverride !== undefined && body.negativeMarksOverride !== null && body.negativeMarksOverride !== ""
          ? Math.min(10, Math.max(0, Math.round(Number(body.negativeMarksOverride))))
          : null;

        let addedCount = 0;
        let skippedDuplicates = 0;

        const uniqueQuestionIds: string[] = Array.from(new Set<string>(rawIds));
        for (const qId of uniqueQuestionIds) {
          if (!qMap.has(qId)) continue;
          const existing = mappingByQ.get(qId);
          if ((existing && !existing.deleted) || (!existing && legacyActiveIds.has(qId))) {
            skippedDuplicates++;
            continue;
          }
          nextOrder++;
          if (existing && existing.deleted) {
            await db
              .update(examQuestions)
              .set({
                deleted: false,
                questionOrder: nextOrder,
                marksOverride,
                negativeMarksOverride,
              })
              .where(eq(examQuestions.id, existing.id));
          } else {
            await db.insert(examQuestions).values({
              examId,
              questionId: qId,
              questionOrder: nextOrder,
              marksOverride,
              negativeMarksOverride,
              deleted: false,
            });
          }
          addedCount++;
        }

        return NextResponse.json({ ok: true, addedCount, skippedDuplicates });
      }

      if (action === "adminExamUpdateQuestion") {
        const examId = String(body.examId ?? "").trim();
        const questionId = String(body.questionId ?? "").trim();
        if (!examId || !questionId) return error("Exam ID and Question ID are required.");

        const existing = (await db.select().from(examQuestions).where(and(eq(examQuestions.examId, examId), eq(examQuestions.questionId, questionId))).limit(1))[0];
        const questionOrder = body.questionOrder !== undefined ? Math.max(1, Math.round(Number(body.questionOrder) || 1)) : existing?.questionOrder ?? 1;
        const marksOverride = body.marksOverride === null || body.marksOverride === "" || body.marksOverride === undefined
          ? null
          : Math.min(20, Math.max(1, Math.round(Number(body.marksOverride))));
        const negativeMarksOverride = body.negativeMarksOverride === null || body.negativeMarksOverride === "" || body.negativeMarksOverride === undefined
          ? null
          : Math.min(10, Math.max(0, Math.round(Number(body.negativeMarksOverride))));

        if (existing) {
          await db
            .update(examQuestions)
            .set({ questionOrder, marksOverride, negativeMarksOverride, deleted: false })
            .where(eq(examQuestions.id, existing.id));
        } else {
          await db.insert(examQuestions).values({
            examId,
            questionId,
            questionOrder,
            marksOverride,
            negativeMarksOverride,
            deleted: false,
          });
        }
        return NextResponse.json({ ok: true });
      }

      if (action === "adminExamRemoveQuestion") {
        const examId = String(body.examId ?? "").trim();
        const questionId = String(body.questionId ?? "").trim();
        if (!examId || !questionId) return error("Exam ID and Question ID are required.");

        const existing = (await db.select().from(examQuestions).where(and(eq(examQuestions.examId, examId), eq(examQuestions.questionId, questionId))).limit(1))[0];
        const allQs = await getCombinedQuestions();
        const targetQ = allQs.find((q) => q.id === questionId);

        if (targetQ && targetQ.examId === examId) {
          if (existing) {
            await db.update(examQuestions).set({ deleted: true }).where(eq(examQuestions.id, existing.id));
          } else {
            await db.insert(examQuestions).values({
              examId,
              questionId,
              questionOrder: 1,
              deleted: true,
            });
          }
          // If it's a DB question, also clear legacy examId so it remains purely in the Question Bank
          if (UUID_RE.test(questionId)) {
            const dbQ = (await db.select({ id: questions.id }).from(questions).where(eq(questions.id, questionId)).limit(1))[0];
            if (dbQ) {
              await db.update(questions).set({ examId: null }).where(eq(questions.id, questionId));
            }
          }
        } else if (existing) {
          await db.delete(examQuestions).where(eq(examQuestions.id, existing.id));
        }
        return NextResponse.json({ ok: true });
      }

      if (action === "adminSubject") {
        const examId = body.examId ? String(body.examId).trim() : null;
        const name = String(body.name ?? "").trim();
        if (name.length < 1 || name.length > 120) return error("Enter a valid subject name (1–120 characters).");
        const rawId = String(body.id ?? "").trim();
        if (rawId) {
          const existingDb = (await db.select().from(subjects).where(eq(subjects.id, rawId)).limit(1))[0];
          if (existingDb) {
            await db.update(subjects).set({ examId, name, deleted: false }).where(eq(subjects.id, rawId));
          } else {
            await db.insert(subjects).values({ ...(UUID_RE.test(rawId) ? { id: rawId } : {}), examId, name, deleted: false });
          }
        } else {
          await db.insert(subjects).values({ examId, name, deleted: false });
        }
        return NextResponse.json({ ok: true });
      }

      if (action === "adminDeleteSubject") {
        const rawId = String(body.id ?? "").trim();
        if (!rawId) return error("Subject ID is required.");
        const [{ staticCatalog, mergedTopics }, allQuestions] = await Promise.all([
          getMergedCatalog(),
          getCombinedQuestions(),
        ]);
        const dependentTopics = mergedTopics.filter((tp) => tp.subjectId === rawId);
        const dependentQuestions = allQuestions.filter((q) => q.subjectId === rawId);
        if (dependentTopics.length > 0 || dependentQuestions.length > 0) {
          return error(
            `Cannot delete subject: ${dependentTopics.length} topic(s) and ${dependentQuestions.length} question(s) still depend on it. Reassign or remove them first.`
          );
        }

        const staticSub = staticCatalog.subjects.find((s) => s.id === rawId);
        const existingDb = (await db.select().from(subjects).where(eq(subjects.id, rawId)).limit(1))[0];

        if (staticSub) {
          if (existingDb) {
            await db.update(subjects).set({ deleted: true }).where(eq(subjects.id, rawId));
          } else {
            await db.insert(subjects).values({ id: staticSub.id, examId: staticSub.examId, name: staticSub.name, deleted: true });
          }
        } else if (existingDb) {
          await db.delete(subjects).where(eq(subjects.id, rawId));
        }
        return NextResponse.json({ ok: true });
      }

      if (action === "adminTopic") {
        const subjectId = String(body.subjectId ?? "").trim();
        const name = String(body.name ?? "").trim();
        if (!subjectId || name.length < 1 || name.length > 120) return error("Select a subject and enter a valid topic name.");
        const subtopics = parseTagsInput(body.subtopics);
        const rawId = String(body.id ?? "").trim();
        if (rawId) {
          const existingDb = (await db.select().from(topics).where(eq(topics.id, rawId)).limit(1))[0];
          if (existingDb) {
            await db.update(topics).set({ subjectId, name, subtopics, deleted: false }).where(eq(topics.id, rawId));
          } else {
            await db.insert(topics).values({ ...(UUID_RE.test(rawId) ? { id: rawId } : {}), subjectId, name, subtopics, deleted: false });
          }
        } else {
          await db.insert(topics).values({ subjectId, name, subtopics, deleted: false });
        }
        return NextResponse.json({ ok: true });
      }

      if (action === "adminDeleteTopic") {
        const rawId = String(body.id ?? "").trim();
        if (!rawId) return error("Topic ID is required.");
        const [{ staticCatalog }, allQuestions] = await Promise.all([
          getMergedCatalog(),
          getCombinedQuestions(),
        ]);
        const dependentQuestions = allQuestions.filter((q) => q.topicId === rawId);
        if (dependentQuestions.length > 0) {
          return error(
            `Cannot delete topic: ${dependentQuestions.length} question(s) in the Question Bank still use it. Reassign or delete those questions first.`
          );
        }

        const staticTp = staticCatalog.topics.find((tp) => tp.id === rawId);
        const existingDb = (await db.select().from(topics).where(eq(topics.id, rawId)).limit(1))[0];

        if (staticTp) {
          if (existingDb) {
            await db.update(topics).set({ deleted: true }).where(eq(topics.id, rawId));
          } else {
            await db.insert(topics).values({ id: staticTp.id, subjectId: staticTp.subjectId, name: staticTp.name, subtopics: staticTp.subtopics ?? [], deleted: true });
          }
        } else if (existingDb) {
          await db.delete(topics).where(eq(topics.id, rawId));
        }
        return NextResponse.json({ ok: true });
      }

      if (action === "adminQuestion") {
        const options = Array.isArray(body.options) ? body.options.map((s: unknown) => String(s ?? "").trim()).filter(Boolean).slice(0, 6) : [];
        const optionsHi = Array.isArray(body.optionsHi) ? body.optionsHi.map((s: unknown) => String(s ?? "").trim()).filter(Boolean).slice(0, 6) : [];
        const rawCorrect: number[] = Array.isArray(body.correctAnswers) ? body.correctAnswers.map(Number) : [Number(body.correctAnswer)];
        const correctAnswers: number[] = Array.from(new Set<number>(rawCorrect)).filter((n: number) => Number.isInteger(n) && n >= 0 && n < options.length);
        const text = String(body.text ?? "").trim();
        if (!body.subjectId || !text || options.length < 2 || !correctAnswers.length) {
          return error("Select a subject and provide question text, at least 2 options, and a valid correct answer.");
        }
        const rawId = String(body.id ?? "").trim();
        const existingDb = rawId ? (await db.select().from(questions).where(eq(questions.id, rawId)).limit(1))[0] : undefined;
        const staticAll = rawId && !existingDb ? await getStaticAllQuestions() : [];
        const existingStatic = staticAll.find((q) => q.id === rawId);

        const resolvedExamId =
          body.examId !== undefined
            ? (body.examId ? String(body.examId).trim() : null)
            : existingDb?.examId ?? existingStatic?.examId ?? null;

        const values = {
          examId: resolvedExamId,
          questionCode: String(body.questionCode ?? "").trim().slice(0, 32) || existingDb?.questionCode || existingStatic?.questionCode || makeQuestionCode(),
          subjectId: String(body.subjectId),
          topicId: body.topicId ? String(body.topicId) : null,
          subtopic: body.subtopic ? String(body.subtopic).trim().slice(0, 120) || null : null,
          text: text.slice(0, 3000),
          textHi: body.textHi ? String(body.textHi).trim().slice(0, 3000) || null : null,
          image: sanitizeImageInput(body.image),
          solutionImage: sanitizeImageInput(body.solutionImage),
          options,
          optionsHi: optionsHi.length === options.length ? optionsHi : null,
          correctAnswers,
          explanation: String(body.explanation ?? "").trim().slice(0, 4000) || "See solution key.",
          explanationHi: body.explanationHi ? String(body.explanationHi).trim().slice(0, 4000) || null : null,
          difficulty: ["Easy", "Medium", "Hard"].includes(String(body.difficulty)) ? String(body.difficulty) : "Medium",
          language: String(body.language ?? (body.textHi ? "Bilingual" : "English")),
          type: body.type === "multiple" || correctAnswers.length > 1 ? "multiple" : "single",
          marks: Math.min(20, Math.max(1, Math.round(Number(body.marks) || 1))),
          negativeMarks: Math.min(10, Math.max(0, Math.round(Number(body.negativeMarks) || 0))),
          source: body.source ? String(body.source).trim().slice(0, 160) || null : null,
          tags: parseTagsInput(body.tags),
          active: body.active !== false,
          deleted: false,
          updatedAt: new Date(),
        };

        let savedId = rawId;
        if (rawId) {
          if (existingDb) {
            await db.update(questions).set(values).where(eq(questions.id, rawId));
          } else {
            const [inserted] = await db.insert(questions).values({ ...(UUID_RE.test(rawId) ? { id: rawId } : {}), ...values }).returning();
            savedId = inserted.id;
          }
        } else {
          const [inserted] = await db.insert(questions).values(values).returning();
          savedId = inserted.id;
        }
        return NextResponse.json({ ok: true, id: savedId });
      }

      if (action === "adminDuplicateQuestion") {
        const rawId = String(body.id ?? "").trim();
        if (!rawId) return error("Question ID is required.");
        const all = await getCombinedQuestions();
        const src = all.find((q) => q.id === rawId);
        if (!src) return error("Question not found.", 404);

        const [cloned] = await db
          .insert(questions)
          .values({
            examId: null,
            questionCode: makeQuestionCode(),
            subjectId: src.subjectId,
            topicId: src.topicId,
            subtopic: src.subtopic ?? null,
            text: `${src.text} (Copy)`.slice(0, 3000),
            textHi: src.textHi ? `${src.textHi} (प्रतिलिपि)`.slice(0, 3000) : null,
            image: src.image,
            solutionImage: src.solutionImage ?? null,
            type: src.type,
            options: src.options,
            optionsHi: src.optionsHi,
            correctAnswers: src.correctAnswers,
            explanation: src.explanation,
            explanationHi: src.explanationHi,
            difficulty: src.difficulty,
            marks: src.marks,
            negativeMarks: src.negativeMarks,
            language: src.language,
            source: src.source ?? null,
            tags: src.tags ?? [],
            active: true,
            deleted: false,
            updatedAt: new Date(),
          })
          .returning();

        return NextResponse.json({ ok: true, id: cloned.id });
      }

      if (action === "adminDeleteQuestion") {
        const rawId = String(body.id ?? "").trim();
        if (!rawId) return error("Question ID is required.");
        const force = body.force === true;

        const [allQuestions, dbMappings, { mergedExams }] = await Promise.all([
          getCombinedQuestions(),
          db.select().from(examQuestions),
          getMergedCatalog(),
        ]);

        const inUseExams = findExamsUsingQuestion(rawId, allQuestions, dbMappings, mergedExams);
        if (inUseExams.length > 0 && !force) {
          return NextResponse.json(
            {
              error: `Question is currently used in ${inUseExams.length} exam(s): ${inUseExams.map((e) => e.name).slice(0, 3).join(", ")}${inUseExams.length > 3 ? "..." : ""}. Remove it from those exams first or choose Force Unlink & Delete.`,
              inUseExams,
              requiresForce: true,
            },
            { status: 409 }
          );
        }

        if (inUseExams.length > 0 && force) {
          await db.update(examQuestions).set({ deleted: true }).where(eq(examQuestions.questionId, rawId));
        }

        const staticAll = await getStaticAllQuestions();
        const staticQ = staticAll.find((q) => q.id === rawId);
        const existingDb = (await db.select({ id: questions.id }).from(questions).where(eq(questions.id, rawId)).limit(1))[0];
        if (staticQ) {
          if (existingDb) {
            await db.update(questions).set({ active: false, deleted: true, updatedAt: new Date() }).where(eq(questions.id, rawId));
          } else {
            await db.insert(questions).values({
              id: staticQ.id,
              examId: staticQ.examId,
              questionCode: staticQ.questionCode,
              subjectId: staticQ.subjectId,
              topicId: staticQ.topicId,
              subtopic: staticQ.subtopic,
              text: staticQ.text,
              textHi: staticQ.textHi,
              options: staticQ.options,
              optionsHi: staticQ.optionsHi,
              correctAnswers: staticQ.correctAnswers,
              explanation: staticQ.explanation,
              explanationHi: staticQ.explanationHi,
              difficulty: staticQ.difficulty,
              marks: staticQ.marks,
              negativeMarks: staticQ.negativeMarks,
              language: staticQ.language,
              active: false,
              deleted: true,
            });
          }
        } else if (existingDb) {
          await db.delete(questions).where(eq(questions.id, rawId));
        }
        return NextResponse.json({ ok: true });
      }

      if (action === "adminBulkDeleteQuestions") {
        const ids: string[] = Array.isArray(body.ids)
          ? Array.from(new Set<string>(body.ids.map((x: unknown) => String(x ?? "").trim()).filter(Boolean))).slice(0, 200)
          : [];
        if (!ids.length) return error("Select at least one question.");
        const force = body.force === true;

        const [allQuestions, dbMappings, { mergedExams }, staticAll] = await Promise.all([
          getCombinedQuestions(),
          db.select().from(examQuestions),
          getMergedCatalog(),
          getStaticAllQuestions(),
        ]);

        let deletedCount = 0;
        const blocked: Array<{ id: string; exams: string[] }> = [];

        for (const qId of ids) {
          const inUse = findExamsUsingQuestion(qId, allQuestions, dbMappings, mergedExams);
          if (inUse.length > 0 && !force) {
            blocked.push({ id: qId, exams: inUse.map((e) => e.name) });
            continue;
          }
          if (inUse.length > 0 && force) {
            await db.update(examQuestions).set({ deleted: true }).where(eq(examQuestions.questionId, qId));
          }
          const staticQ = staticAll.find((q) => q.id === qId);
          const existingDb = (await db.select({ id: questions.id }).from(questions).where(eq(questions.id, qId)).limit(1))[0];
          if (staticQ) {
            if (existingDb) {
              await db.update(questions).set({ active: false, deleted: true, updatedAt: new Date() }).where(eq(questions.id, qId));
            } else {
              await db.insert(questions).values({
                id: staticQ.id,
                examId: staticQ.examId,
                questionCode: staticQ.questionCode,
                subjectId: staticQ.subjectId,
                topicId: staticQ.topicId,
                text: staticQ.text,
                textHi: staticQ.textHi,
                options: staticQ.options,
                optionsHi: staticQ.optionsHi,
                correctAnswers: staticQ.correctAnswers,
                explanation: staticQ.explanation,
                explanationHi: staticQ.explanationHi,
                difficulty: staticQ.difficulty,
                marks: staticQ.marks,
                negativeMarks: staticQ.negativeMarks,
                language: staticQ.language,
                active: false,
                deleted: true,
              });
            }
          } else if (existingDb) {
            await db.delete(questions).where(eq(questions.id, qId));
          }
          deletedCount++;
        }

        return NextResponse.json({
          ok: true,
          deletedCount,
          blockedCount: blocked.length,
          blocked,
        });
      }

      if (action === "adminBulkQuestions") {
        const rawRows = Array.isArray(body.rows) ? body.rows : [];
        if (!rawRows.length) return error("Provide at least 1 parsed row to import.");
        if (rawRows.length > 500) return error("Bulk upload supports up to 500 questions per batch. Split larger files into smaller batches.");

        const defaultExamId = String(body.defaultExamId ?? "").trim();
        const defaultSubjectId = String(body.defaultSubjectId ?? "").trim();
        const defaultTopicId = String(body.defaultTopicId ?? "").trim();
        const autoCreateHierarchy = body.autoCreateHierarchy !== false;

        const { mergedExams, mergedSubjects, mergedTopics } = await getMergedCatalog();
        const examById = new Map(mergedExams.map((e) => [e.id, e]));
        const examByName = new Map(mergedExams.map((e) => [e.name.trim().toLowerCase(), e]));
        const subjectById = new Map(mergedSubjects.map((s) => [s.id, s]));
        const subjectByExamKey = new Map(mergedSubjects.map((s) => [`${s.examId ?? "global"}:${s.name.trim().toLowerCase()}`, s]));
        const subjectByName = new Map<string, (typeof mergedSubjects)[number]>();
        for (const s of mergedSubjects) {
          const k = s.name.trim().toLowerCase();
          if (!subjectByName.has(k) || s.examId === null) subjectByName.set(k, s);
        }
        const topicById = new Map(mergedTopics.map((tp) => [tp.id, tp]));
        const topicByKey = new Map(mergedTopics.map((tp) => [`${tp.subjectId}:${tp.name.trim().toLowerCase()}`, tp]));

        let createdSubjectsCount = 0;
        let createdTopicsCount = 0;
        const failedRows: Array<{ rowNumber: number; reason: string }> = [];
        const prepared: Array<{ insertRow: typeof questions.$inferInsert; linkExamId: string | null }> = [];

        for (let idx = 0; idx < rawRows.length; idx++) {
          const row = (rawRows[idx] ?? {}) as Record<string, unknown>;
          const rowNumber = Number(row.rowNumber) || idx + 1;

          const examNameRaw = String(row.exam ?? row.examName ?? "").trim();
          const resolvedExam =
            (examNameRaw ? examByName.get(examNameRaw.toLowerCase()) : undefined) ||
            (row.examId ? examById.get(String(row.examId).trim()) : undefined) ||
            (defaultExamId ? examById.get(defaultExamId) : undefined) ||
            null;

          if (examNameRaw && !resolvedExam) {
            failedRows.push({ rowNumber, reason: `Exam "${examNameRaw}" not found.` });
            continue;
          }

          const subjectNameRaw = String(row.subject ?? row.subjectName ?? "").trim();
          let resolvedSubject =
            (subjectNameRaw && resolvedExam ? subjectByExamKey.get(`${resolvedExam.id}:${subjectNameRaw.toLowerCase()}`) : undefined) ||
            (subjectNameRaw ? subjectByExamKey.get(`global:${subjectNameRaw.toLowerCase()}`) : undefined) ||
            (subjectNameRaw ? subjectByName.get(subjectNameRaw.toLowerCase()) : undefined) ||
            (row.subjectId ? subjectById.get(String(row.subjectId).trim()) : undefined) ||
            (!subjectNameRaw && defaultSubjectId ? subjectById.get(defaultSubjectId) : undefined);

          if (!resolvedSubject && subjectNameRaw && autoCreateHierarchy) {
            const [createdSub] = await db
              .insert(subjects)
              .values({ examId: null, name: subjectNameRaw.slice(0, 120), deleted: false })
              .returning();
            resolvedSubject = { id: createdSub.id, examId: null, name: createdSub.name, deleted: false };
            subjectById.set(resolvedSubject.id, resolvedSubject);
            subjectByExamKey.set(`global:${subjectNameRaw.toLowerCase()}`, resolvedSubject);
            subjectByName.set(subjectNameRaw.toLowerCase(), resolvedSubject);
            createdSubjectsCount++;
          }

          if (!resolvedSubject) {
            failedRows.push({
              rowNumber,
              reason: subjectNameRaw
                ? `Subject "${subjectNameRaw}" not found.`
                : "Missing Subject (set subject column or default subject).",
            });
            continue;
          }

          const topicNameRaw = String(row.topic ?? row.topicName ?? "").trim();
          let resolvedTopic =
            (topicNameRaw ? topicByKey.get(`${resolvedSubject.id}:${topicNameRaw.toLowerCase()}`) : undefined) ||
            (row.topicId ? topicById.get(String(row.topicId).trim()) : undefined) ||
            (!topicNameRaw && defaultTopicId ? topicById.get(defaultTopicId) : undefined);

          if (!resolvedTopic && topicNameRaw && autoCreateHierarchy) {
            const [createdTp] = await db
              .insert(topics)
              .values({ subjectId: resolvedSubject.id, name: topicNameRaw.slice(0, 120), subtopics: [], deleted: false })
              .returning();
            resolvedTopic = { id: createdTp.id, subjectId: createdTp.subjectId, name: createdTp.name, subtopics: [], deleted: false };
            topicById.set(resolvedTopic.id, resolvedTopic);
            topicByKey.set(`${resolvedSubject.id}:${topicNameRaw.toLowerCase()}`, resolvedTopic);
            createdTopicsCount++;
          }

          const text = String(row.text ?? row.question ?? "").trim().slice(0, 3000);
          const options = Array.isArray(row.options)
            ? row.options.map((s: unknown) => String(s ?? "").trim().slice(0, 500)).filter(Boolean).slice(0, 6)
            : [];
          const optionsHi = Array.isArray(row.optionsHi)
            ? row.optionsHi.map((s: unknown) => String(s ?? "").trim().slice(0, 500)).filter(Boolean).slice(0, 6)
            : [];
          const correctAnswers = Array.isArray(row.correctAnswers)
            ? Array.from(new Set(row.correctAnswers.map(Number).filter((n: number) => Number.isInteger(n) && n >= 0 && n < options.length)))
            : [];

          if (!text) {
            failedRows.push({ rowNumber, reason: "Question text is required." });
            continue;
          }
          if (options.length < 2) {
            failedRows.push({ rowNumber, reason: "At least 2 non-empty options are required." });
            continue;
          }
          if (!correctAnswers.length) {
            failedRows.push({ rowNumber, reason: "Valid correct answer (A/B/C/D or 1-6) is required." });
            continue;
          }

          const textHi = String(row.textHi ?? "").trim().slice(0, 3000) || null;
          const explanation = String(row.explanation ?? "").trim().slice(0, 4000) || "Check official solution key.";
          const explanationHi = String(row.explanationHi ?? "").trim().slice(0, 4000) || null;
          const rawDiff = String(row.difficulty ?? "Medium").trim();
          const difficulty = ["Easy", "Medium", "Hard"].includes(rawDiff) ? rawDiff : "Medium";
          const rawLang = String(row.language ?? "").trim();
          const language = ["English", "Hindi", "Bilingual"].includes(rawLang)
            ? rawLang
            : textHi
            ? "Bilingual"
            : "English";
          const marks = Math.min(20, Math.max(1, Math.round(Number(row.marks) || 1)));
          const negativeMarks = Math.min(10, Math.max(0, Math.round(Number(row.negativeMarks) || 0)));

          prepared.push({
            linkExamId: resolvedExam?.id ?? null,
            insertRow: {
              examId: null,
              questionCode: String(row.questionCode ?? "").trim().slice(0, 32) || makeQuestionCode(),
              subjectId: resolvedSubject.id,
              topicId: resolvedTopic?.subjectId === resolvedSubject.id ? resolvedTopic.id : null,
              subtopic: row.subtopic ? String(row.subtopic).trim().slice(0, 120) || null : null,
              text,
              textHi,
              image: sanitizeImageInput(row.image),
              solutionImage: sanitizeImageInput(row.solutionImage),
              options,
              optionsHi: optionsHi.length === options.length ? optionsHi : null,
              correctAnswers,
              explanation,
              explanationHi,
              difficulty,
              language,
              type: correctAnswers.length > 1 ? "multiple" : "single",
              marks,
              negativeMarks,
              source: row.source ? String(row.source).trim().slice(0, 160) || null : null,
              tags: parseTagsInput(row.tags),
              active: true,
              deleted: false,
              updatedAt: new Date(),
            },
          });
        }

        if (!prepared.length) {
          return NextResponse.json(
            {
              error: failedRows[0]?.reason || "No valid question rows found to import.",
              failedRows,
              importedCount: 0,
            },
            { status: 400 }
          );
        }

        const insertedQs: Array<typeof questions.$inferSelect> = [];
        const mappingsToCreate: Array<typeof examQuestions.$inferInsert> = [];
        try {
          for (let i = 0; i < prepared.length; i += 100) {
            const chunk = prepared.slice(i, i + 100);
            const rows = await db.insert(questions).values(chunk.map((c) => c.insertRow)).returning();
            insertedQs.push(...rows);
          }

          // Link to exam_questions if an exam was specified for those rows
          const existingMappings = await db.select().from(examQuestions);
          const maxOrderByExam = new Map<string, number>();
          for (const m of existingMappings) {
            maxOrderByExam.set(m.examId, Math.max(maxOrderByExam.get(m.examId) ?? 0, m.questionOrder));
          }
          for (let i = 0; i < insertedQs.length; i++) {
            const linkExamId = prepared[i]?.linkExamId;
            const q = insertedQs[i];
            if (linkExamId && q) {
              const ord = (maxOrderByExam.get(linkExamId) ?? 0) + 1;
              maxOrderByExam.set(linkExamId, ord);
              mappingsToCreate.push({
                examId: linkExamId,
                questionId: q.id,
                questionOrder: ord,
                deleted: false,
              });
            }
          }
          for (let i = 0; i < mappingsToCreate.length; i += 100) {
            await db.insert(examQuestions).values(mappingsToCreate.slice(i, i + 100));
          }
        } catch (dbErr) {
          console.error("adminBulkQuestions DB insert error:", dbErr);
          return error(dbErr instanceof Error ? `Database insert failed: ${dbErr.message}` : "Database insert failed.", 400);
        }

        return NextResponse.json({
          ok: true,
          importedCount: insertedQs.length,
          linkedCount: mappingsToCreate.length,
          createdSubjectsCount,
          createdTopicsCount,
          failedRows,
        });
      }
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
