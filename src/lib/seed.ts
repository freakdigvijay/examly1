import { db, isD1Configured } from "@/db";
import { users, testAttempts, DEFAULT_USER_STATS } from "@/db/schema";
import { eq } from "drizzle-orm";
import { hashPassword } from "@/lib/auth";
import { getStaticCatalog, getStaticQuestions, slugify } from "@/lib/static-data";
import { questionIdToIntId } from "@/lib/question-ids";

export { slugify };

let pending: Promise<void> | null = null;
let pendingWithD1 = false;
let seededWithD1 = false;

export function ensureSeed() {
  const d1Ready = isD1Configured();
  if (!pending || (d1Ready && !seededWithD1 && !pendingWithD1)) {
    pendingWithD1 = d1Ready;
    pending = seed(d1Ready)
      .then(() => {
        if (d1Ready) seededWithD1 = true;
      })
      .catch((e) => {
        pending = null;
        pendingWithD1 = false;
        throw e;
      });
  }
  return pending;
}

async function seed(useD1 = isD1Configured()) {
  if (useD1) {
    // Production D1 schema & indexes are pre-provisioned; fast-check users table with 1 row read
    try {
      const quickCheck = await db.select({ id: users.id }).from(users).limit(1);
      if (quickCheck.length > 0) {
        return;
      }
    } catch (err) {
      console.warn("[seed] Unable to query users table during startup check:", err instanceof Error ? err.message : err);
      return;
    }
  }

  const existingUsers = await db.select({ id: users.id }).from(users).limit(1);
  if (!existingUsers.length) {
    const [{ exams: staticExams }, staticQuestions] = await Promise.all([
      getStaticCatalog(),
      getStaticQuestions(),
    ]);
    const firstExamId = staticExams[0]?.id ?? null;
    const sampleQs = staticQuestions.filter((q) => q.examId === firstExamId);
    const sampleIds = sampleQs.map((q) => q.id);

    let testsAttempted = 0;
    let questionsSolved = 0;
    let correctAnswers = 0;
    let timeInvestedSec = 0;
    let scoreSum = 0;
    let maxScoreSum = 0;
    const seededMistakes = new Set<number>();

    const seededRows: Array<typeof testAttempts.$inferInsert> = [];
    for (let i = 0; i < 7; i++) {
      const qs = sampleQs.slice(i, i + 10);
      if (!qs.length) break;
      const date = new Date(Date.now() - i * 86400000);
      const corr = 6 + (i % 4);
      const incorr = Math.max(0, qs.length - corr);
      const spent = 820 + i * 95;
      const responses: Record<string, { selected: number[]; review: boolean; time: number; is_correct: boolean; marks_awarded: number }> = {};

      qs.forEach((q, qIdx) => {
        const isCorrect = qIdx < corr;
        const pickedOpt = isCorrect ? q.correctAnswers[0] ?? 0 : ((q.correctAnswers[0] ?? 0) + 1) % Math.max(2, q.options.length);
        responses[q.id] = {
          selected: [pickedOpt],
          review: false,
          time: Math.round(spent / qs.length),
          is_correct: isCorrect,
          marks_awarded: isCorrect ? q.marks : 0,
        };
        if (!isCorrect) seededMistakes.add(questionIdToIntId(q.id));
      });

      testsAttempted++;
      questionsSolved += qs.length;
      correctAnswers += corr;
      timeInvestedSec += spent;
      scoreSum += corr;
      maxScoreSum += qs.length;

      seededRows.push({
        userId: "",
        examId: firstExamId,
        title: i % 2 ? "SSC CGL Topic Practice" : "SSC CGL Mock Test",
        mode: i % 2 ? "practice" : "mock",
        status: "completed",
        questionIds: sampleIds.slice(i, i + 10),
        responses,
        duration: 30,
        negativeMarking: i % 2 === 0,
        score: corr,
        maxScore: qs.length,
        correct: corr,
        incorrect: incorr,
        timeSpent: spent,
        startedAt: date,
        completedAt: date,
      });
    }

    const [demo] = await db
      .insert(users)
      .values({
        name: "Alex Morgan",
        email: "demo@examly.com",
        mobile: "9999999999",
        passwordHash: hashPassword("Demo@123"),
        stats: {
          tests_attempted: testsAttempted,
          questions_solved: questionsSolved,
          correct_answers: correctAnswers,
          time_invested_sec: timeInvestedSec,
          streak_days: testsAttempted,
          last_active_date: new Date().toISOString().slice(0, 10),
          score_sum: scoreSum,
          max_score_sum: maxScoreSum,
        },
        bookmarkIds: sampleQs.slice(0, 2).map((q) => questionIdToIntId(q.id)),
        mistakeIds: Array.from(seededMistakes),
        bookmarkNotes: {},
      })
      .onConflictDoNothing({ target: users.email })
      .returning();

    await db
      .insert(users)
      .values({
        name: "Platform Admin",
        email: "admin@examly.com",
        mobile: "9000000000",
        passwordHash: hashPassword("Admin@123"),
        role: "admin",
        stats: { ...DEFAULT_USER_STATS },
        bookmarkIds: [],
        mistakeIds: [],
        bookmarkNotes: {},
      })
      .onConflictDoNothing({ target: users.email });

    if (demo && seededRows.length) {
      // Chunk inserts by 4 rows to stay under D1's 100 bound-parameter limit per statement
      const rowsWithUser = seededRows.map((row) => ({ ...row, userId: demo.id }));
      for (let i = 0; i < rowsWithUser.length; i += 4) {
        await db.insert(testAttempts).values(rowsWithUser.slice(i, i + 4));
      }
    }
  } else {
    const demoRows = await db.select().from(users).where(eq(users.email, "demo@examly.com")).limit(1);
    const demoUser = demoRows[0];
    if (demoUser && (!demoUser.stats || demoUser.stats.tests_attempted === 0)) {
      const demoAtts = await db.select().from(testAttempts).where(eq(testAttempts.userId, demoUser.id));
      if (demoAtts.length > 0) {
        const totals = demoAtts.reduce(
          (acc, a) => {
            acc.tests_attempted += 1;
            acc.questions_solved += a.questionIds.length;
            acc.correct_answers += a.correct ?? 0;
            acc.time_invested_sec += a.timeSpent ?? 0;
            acc.score_sum += a.score ?? 0;
            acc.max_score_sum += a.maxScore ?? 0;
            return acc;
          },
          { ...DEFAULT_USER_STATS, streak_days: Math.min(7, demoAtts.length), last_active_date: new Date().toISOString().slice(0, 10) }
        );
        await db.update(users).set({ stats: totals }).where(eq(users.id, demoUser.id));
      }
    }
  }
}
