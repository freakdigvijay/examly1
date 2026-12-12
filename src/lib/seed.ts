import { db, getD1Binding, isD1Configured } from "@/db";
import { users, testAttempts, DEFAULT_USER_STATS } from "@/db/schema";
import { eq } from "drizzle-orm";
import { hashPassword } from "@/lib/auth";
import { getStaticCatalog, getStaticQuestions, slugify } from "@/lib/static-data";
import { questionIdToIntId } from "@/lib/question-ids";

export { slugify };

const D1_BOOTSTRAP_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS "users" ("id" TEXT PRIMARY KEY NOT NULL, "name" TEXT NOT NULL, "email" TEXT NOT NULL UNIQUE, "mobile" TEXT UNIQUE, "password_hash" TEXT NOT NULL, "role" TEXT NOT NULL DEFAULT 'student', "theme" TEXT NOT NULL DEFAULT 'light', "membership_tier" TEXT NOT NULL DEFAULT 'free', "membership_expires_at" INTEGER, "google_id" TEXT UNIQUE, "avatar" TEXT, "stats" TEXT NOT NULL DEFAULT '{"tests_attempted":0,"questions_solved":0,"correct_answers":0,"time_invested_sec":0,"streak_days":0,"last_active_date":null,"score_sum":0,"max_score_sum":0}', "bookmark_ids" TEXT NOT NULL DEFAULT '[]', "mistake_ids" TEXT NOT NULL DEFAULT '[]', "bookmark_notes" TEXT NOT NULL DEFAULT '{}', "created_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000))`,
  `CREATE INDEX IF NOT EXISTS "users_role_idx" ON "users" ("role")`,
  `CREATE INDEX IF NOT EXISTS "users_created_at_idx" ON "users" ("created_at")`,
  `CREATE TABLE IF NOT EXISTS "sessions" ("id" TEXT PRIMARY KEY NOT NULL, "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE, "token_hash" TEXT NOT NULL UNIQUE, "expires_at" INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS "sessions_user_idx" ON "sessions" ("user_id")`,
  `CREATE INDEX IF NOT EXISTS "sessions_expires_idx" ON "sessions" ("expires_at")`,
  `CREATE TABLE IF NOT EXISTS "password_resets" ("id" TEXT PRIMARY KEY NOT NULL, "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE, "token_hash" TEXT NOT NULL UNIQUE, "expires_at" INTEGER NOT NULL, "used_at" INTEGER, "created_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000))`,
  `CREATE INDEX IF NOT EXISTS "password_resets_user_idx" ON "password_resets" ("user_id")`,
  `CREATE TABLE IF NOT EXISTS "questions" ("id" TEXT PRIMARY KEY NOT NULL, "numeric_id" INTEGER, "topic_seq" INTEGER NOT NULL DEFAULT 0, "subject_seq" INTEGER NOT NULL DEFAULT 0, "global_seq" INTEGER NOT NULL DEFAULT 0, "exam_id" TEXT, "question_code" TEXT, "subject_id" TEXT NOT NULL, "topic_id" TEXT, "subtopic" TEXT, "content" TEXT NOT NULL, "image" TEXT, "type" TEXT NOT NULL DEFAULT 'single', "correct_answers" TEXT NOT NULL, "explanation" TEXT NOT NULL, "solution_image" TEXT, "difficulty" TEXT NOT NULL DEFAULT 'Medium', "marks" INTEGER NOT NULL DEFAULT 1, "negative_marks" INTEGER NOT NULL DEFAULT 0, "language" TEXT NOT NULL DEFAULT 'English', "source" TEXT, "import_sheet" TEXT, "year" INTEGER, "tags" TEXT NOT NULL DEFAULT '[]', "active" INTEGER NOT NULL DEFAULT 1, "deleted" INTEGER NOT NULL DEFAULT 0, "created_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000), "updated_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000))`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "questions_numeric_id_idx" ON "questions" ("numeric_id")`,
  `CREATE INDEX IF NOT EXISTS "idx_questions_numeric_lookup" ON "questions" ("numeric_id", "deleted", "active")`,
  `CREATE INDEX IF NOT EXISTS "idx_questions_id_lookup" ON "questions" ("id", "deleted", "active")`,
  `CREATE INDEX IF NOT EXISTS "idx_questions_deleted_subject_updated" ON "questions" ("deleted", "subject_id", "updated_at")`,
  `CREATE INDEX IF NOT EXISTS "questions_topic_seq_idx" ON "questions" ("topic_id", "deleted", "active", "topic_seq")`,
  `CREATE INDEX IF NOT EXISTS "questions_subject_seq_idx" ON "questions" ("subject_id", "deleted", "active", "topic_seq")`,
  `CREATE INDEX IF NOT EXISTS "idx_questions_global_seq" ON "questions" ("deleted", "active", "language", "global_seq")`,
  `CREATE INDEX IF NOT EXISTS "idx_questions_subject_seq_v2" ON "questions" ("subject_id", "deleted", "active", "language", "subject_seq")`,
  `CREATE INDEX IF NOT EXISTS "idx_questions_topic_seq_v2" ON "questions" ("topic_id", "deleted", "active", "language", "topic_seq")`,
  `CREATE INDEX IF NOT EXISTS "questions_exam_idx" ON "questions" ("exam_id", "deleted", "active")`,
  `CREATE INDEX IF NOT EXISTS "questions_active_deleted_seq_idx" ON "questions" ("deleted", "active", "topic_seq")`,
  `CREATE INDEX IF NOT EXISTS "questions_updated_at_idx" ON "questions" ("updated_at")`,
  `CREATE INDEX IF NOT EXISTS "questions_deleted_active_updated_idx" ON "questions" ("deleted", "active", "updated_at")`,
  `CREATE INDEX IF NOT EXISTS "questions_deleted_exam_subject_active_idx" ON "questions" ("deleted", "exam_id", "subject_id", "active")`,
  `CREATE INDEX IF NOT EXISTS "questions_import_sheet_idx" ON "questions" ("import_sheet")`,
  `CREATE INDEX IF NOT EXISTS "questions_source_idx" ON "questions" ("source")`,
  `CREATE TABLE IF NOT EXISTS "exam_questions" ("id" TEXT PRIMARY KEY NOT NULL, "exam_id" TEXT NOT NULL, "question_id" TEXT NOT NULL, "question_order" INTEGER NOT NULL DEFAULT 1, "marks_override" INTEGER, "negative_marks_override" INTEGER, "deleted" INTEGER NOT NULL DEFAULT 0, "created_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000))`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "exam_question_unique_idx" ON "exam_questions" ("exam_id", "question_id")`,
  `CREATE INDEX IF NOT EXISTS "exam_questions_question_idx" ON "exam_questions" ("question_id")`,
  `CREATE INDEX IF NOT EXISTS "exam_questions_exam_deleted_order_idx" ON "exam_questions" ("exam_id", "deleted", "question_order")`,
  `CREATE TABLE IF NOT EXISTS "test_attempts" ("id" TEXT PRIMARY KEY NOT NULL, "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE, "exam_id" TEXT, "title" TEXT NOT NULL, "mode" TEXT NOT NULL DEFAULT 'practice', "status" TEXT NOT NULL DEFAULT 'completed', "question_ids" TEXT NOT NULL, "responses" TEXT NOT NULL DEFAULT '{}', "duration" INTEGER NOT NULL DEFAULT 30, "negative_marking" INTEGER NOT NULL DEFAULT 1, "negative_mark_ratio" REAL NOT NULL DEFAULT 0.25, "score" REAL NOT NULL DEFAULT 0, "max_score" REAL NOT NULL DEFAULT 0, "correct" INTEGER NOT NULL DEFAULT 0, "incorrect" INTEGER NOT NULL DEFAULT 0, "time_spent" INTEGER NOT NULL DEFAULT 0, "started_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000), "completed_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000))`,
  `CREATE INDEX IF NOT EXISTS "test_attempts_user_completed_idx" ON "test_attempts" ("user_id", "completed_at")`,
  `CREATE TABLE IF NOT EXISTS "newsletter_subscribers" ("id" TEXT PRIMARY KEY NOT NULL, "email" TEXT NOT NULL UNIQUE, "language" TEXT NOT NULL DEFAULT 'both', "categories" TEXT NOT NULL DEFAULT '[]', "created_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000))`,
  `CREATE TABLE IF NOT EXISTS "payment_orders" ("id" TEXT PRIMARY KEY NOT NULL, "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE, "order_code" TEXT NOT NULL UNIQUE, "plan_id" TEXT NOT NULL, "amount_inr" INTEGER NOT NULL, "currency" TEXT NOT NULL DEFAULT 'INR', "provider" TEXT NOT NULL DEFAULT 'youpi_pg', "gateway_session_id" TEXT, "checkout_url" TEXT, "upi_intent_url" TEXT NOT NULL, "utr_number" TEXT, "settlement_state" TEXT NOT NULL DEFAULT 'PENDING', "status" TEXT NOT NULL DEFAULT 'pending', "created_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000), "paid_at" INTEGER)`,
  `CREATE INDEX IF NOT EXISTS "payment_orders_user_created_idx" ON "payment_orders" ("user_id", "created_at")`,
  `CREATE INDEX IF NOT EXISTS "payment_orders_utr_idx" ON "payment_orders" ("utr_number")`,
  `CREATE INDEX IF NOT EXISTS "payment_orders_status_created_idx" ON "payment_orders" ("status", "created_at")`,
  `CREATE TABLE IF NOT EXISTS "payment_settings" ("id" TEXT PRIMARY KEY NOT NULL, "key" TEXT NOT NULL UNIQUE DEFAULT 'default', "upi_vpa" TEXT NOT NULL, "payee_name" TEXT NOT NULL, "custom_qr_data_url" TEXT, "updated_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000))`,
  `CREATE TABLE IF NOT EXISTS "system_settings" ("id" TEXT PRIMARY KEY NOT NULL, "key" TEXT NOT NULL UNIQUE DEFAULT 'default', "default_test_duration" INTEGER NOT NULL DEFAULT 30, "default_question_count" INTEGER NOT NULL DEFAULT 25, "default_negative_marking" INTEGER NOT NULL DEFAULT 1, "default_negative_mark_ratio" REAL NOT NULL DEFAULT 0.25, "default_difficulty" TEXT NOT NULL DEFAULT 'Medium', "updated_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000))`,
  `CREATE TABLE IF NOT EXISTS "mock_tests" ("id" TEXT PRIMARY KEY NOT NULL, "title" TEXT NOT NULL, "description" TEXT, "exam_id" TEXT, "subject_ids" TEXT NOT NULL DEFAULT '[]', "topic_ids" TEXT NOT NULL DEFAULT '[]', "default_duration" INTEGER NOT NULL DEFAULT 30, "question_count" INTEGER NOT NULL DEFAULT 25, "easy_count" INTEGER NOT NULL DEFAULT 8, "medium_count" INTEGER NOT NULL DEFAULT 12, "hard_count" INTEGER NOT NULL DEFAULT 5, "negative_marking" INTEGER NOT NULL DEFAULT 1, "negative_mark_ratio" REAL NOT NULL DEFAULT 0.25, "active" INTEGER NOT NULL DEFAULT 1, "created_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000), "updated_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000))`,
  `CREATE INDEX IF NOT EXISTS "mock_tests_active_created_idx" ON "mock_tests" ("active", "created_at")`,
  `CREATE INDEX IF NOT EXISTS "mock_tests_created_at_idx" ON "mock_tests" ("created_at")`,
  `CREATE TABLE IF NOT EXISTS "ai_usage_logs" ("id" TEXT PRIMARY KEY NOT NULL, "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE, "usage_date" TEXT NOT NULL, "count" INTEGER NOT NULL DEFAULT 0, "updated_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000))`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "ai_usage_user_date_idx" ON "ai_usage_logs" ("user_id", "usage_date")`,
  `CREATE TABLE IF NOT EXISTS "support_threads" ("id" TEXT PRIMARY KEY NOT NULL, "user_id" TEXT NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE CASCADE, "status" TEXT NOT NULL DEFAULT 'open', "updated_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000))`,
  `CREATE INDEX IF NOT EXISTS "support_threads_status_updated_idx" ON "support_threads" ("status", "updated_at")`,
  `CREATE INDEX IF NOT EXISTS "support_threads_updated_idx" ON "support_threads" ("updated_at")`,
  `CREATE TABLE IF NOT EXISTS "support_messages" ("id" TEXT PRIMARY KEY NOT NULL, "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE, "sender_role" TEXT NOT NULL DEFAULT 'student', "sender_id" TEXT NOT NULL, "sender_name" TEXT NOT NULL, "message" TEXT NOT NULL, "read_by_admin" INTEGER NOT NULL DEFAULT 0, "read_by_student" INTEGER NOT NULL DEFAULT 0, "created_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000))`,
  `CREATE INDEX IF NOT EXISTS "support_messages_user_created_idx" ON "support_messages" ("user_id", "created_at")`,
  `CREATE INDEX IF NOT EXISTS "support_messages_unread_admin_idx" ON "support_messages" ("sender_role", "read_by_admin", "created_at")`,
  `CREATE TABLE IF NOT EXISTS "catalog_documents" ("key" TEXT PRIMARY KEY NOT NULL, "data" TEXT NOT NULL, "updated_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000))`,
  `CREATE INDEX IF NOT EXISTS "catalog_documents_updated_idx" ON "catalog_documents" ("updated_at")`,
  `CREATE TABLE IF NOT EXISTS "app_stats" ("id" INTEGER PRIMARY KEY NOT NULL CHECK ("id" = 1), "total_questions" INTEGER NOT NULL DEFAULT 0, "total_users" INTEGER NOT NULL DEFAULT 0, "updated_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000))`,
  `INSERT OR IGNORE INTO "app_stats" ("id", "total_questions", "total_users", "updated_at") VALUES (1, 0, 0, (unixepoch() * 1000))`,
];

async function bootstrapD1SchemaIfMissing(): Promise<boolean> {
  const binding = getD1Binding();
  if (!binding) return false;
  try {
    const prepared = D1_BOOTSTRAP_STATEMENTS.map((stmt) => binding.prepare(stmt));
    await binding.batch(prepared);
    return true;
  } catch (err) {
    console.warn("[seed] Unable to bootstrap D1 schema:", err instanceof Error ? err.message : err);
    return false;
  }
}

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
      const msg = err instanceof Error ? err.message : String(err);
      if (/no such table/i.test(msg)) {
        const created = await bootstrapD1SchemaIfMissing();
        if (!created) return;
      } else {
        console.warn("[seed] Unable to query users table during startup check:", msg);
        return;
      }
    }
  }

  let existingUsers: Array<{ id: string }> = [];
  try {
    existingUsers = await db.select({ id: users.id }).from(users).limit(1);
  } catch (err) {
    console.warn("[seed] Unable to query users table:", err instanceof Error ? err.message : err);
    return;
  }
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
