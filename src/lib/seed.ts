import { db, isNeonConfigured } from "@/db";
import { users, testAttempts, DEFAULT_USER_STATS } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { hashPassword } from "@/lib/auth";
import { getStaticCatalog, getStaticQuestions, slugify } from "@/lib/static-data";
import { questionIdToIntId } from "@/lib/question-ids";

export { slugify };

let pending: Promise<void> | null = null;

export function ensureSeed() {
  if (!pending) {
    pending = seed().catch((e) => {
      pending = null;
      throw e;
    });
  }
  return pending;
}

async function seed() {
  if (isNeonConfigured()) {
    // Fast path for warm Cloudflare Worker isolates: skip all 20+ DDL roundtrips if schema & users already exist
    try {
      const quickCheck = await db.select({ id: users.id, stats: users.stats }).from(users).limit(1);
      if (quickCheck.length > 0 && quickCheck[0].stats !== undefined) {
        return;
      }
    } catch {
      // Schema not yet initialized; fall through to idempotent bootstrap below
    }

    await db.execute(sql`CREATE SEQUENCE IF NOT EXISTS "questions_numeric_id_seq" START WITH 20001 INCREMENT BY 1`);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "users" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "name" text NOT NULL,
        "email" text NOT NULL UNIQUE,
        "mobile" text UNIQUE,
        "password_hash" text NOT NULL,
        "role" text DEFAULT 'student' NOT NULL,
        "theme" text DEFAULT 'light' NOT NULL,
        "membership_tier" text DEFAULT 'free' NOT NULL,
        "membership_expires_at" timestamp,
        "google_id" text UNIQUE,
        "avatar" text,
        "stats" jsonb DEFAULT '{"tests_attempted":0,"questions_solved":0,"correct_answers":0,"time_invested_sec":0,"streak_days":0,"last_active_date":null,"score_sum":0,"max_score_sum":0}'::jsonb NOT NULL,
        "bookmark_ids" integer[] DEFAULT '{}'::integer[] NOT NULL,
        "mistake_ids" integer[] DEFAULT '{}'::integer[] NOT NULL,
        "bookmark_notes" jsonb DEFAULT '{}'::jsonb NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "sessions" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "token_hash" text NOT NULL UNIQUE,
        "expires_at" timestamp NOT NULL
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "password_resets" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "token_hash" text NOT NULL UNIQUE,
        "expires_at" timestamp NOT NULL,
        "used_at" timestamp,
        "created_at" timestamp DEFAULT now() NOT NULL
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "questions" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "numeric_id" integer DEFAULT nextval('questions_numeric_id_seq') NOT NULL UNIQUE,
        "exam_id" text,
        "question_code" text,
        "subject_id" text NOT NULL,
        "topic_id" text,
        "subtopic" text,
        "content" jsonb NOT NULL,
        "image" text,
        "type" text DEFAULT 'single' NOT NULL,
        "correct_answers" jsonb NOT NULL,
        "explanation" jsonb NOT NULL,
        "solution_image" text,
        "difficulty" text DEFAULT 'Medium' NOT NULL,
        "marks" integer DEFAULT 1 NOT NULL,
        "negative_marks" integer DEFAULT 0 NOT NULL,
        "language" text DEFAULT 'English' NOT NULL,
        "source" text,
        "import_sheet" text,
        "year" integer,
        "tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
        "active" boolean DEFAULT true NOT NULL,
        "deleted" boolean DEFAULT false NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL,
        "updated_at" timestamp DEFAULT now() NOT NULL
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "exam_questions" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "exam_id" uuid NOT NULL,
        "question_id" uuid NOT NULL,
        "question_order" integer DEFAULT 1 NOT NULL,
        "marks_override" integer,
        "negative_marks_override" integer,
        "deleted" boolean DEFAULT false NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "test_attempts" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "exam_id" uuid,
        "title" text NOT NULL,
        "mode" text DEFAULT 'practice' NOT NULL,
        "status" text DEFAULT 'completed' NOT NULL,
        "question_ids" jsonb NOT NULL,
        "responses" jsonb DEFAULT '{}'::jsonb NOT NULL,
        "duration" integer DEFAULT 30 NOT NULL,
        "negative_marking" boolean DEFAULT true NOT NULL,
        "score" integer DEFAULT 0 NOT NULL,
        "max_score" integer DEFAULT 0 NOT NULL,
        "correct" integer DEFAULT 0 NOT NULL,
        "incorrect" integer DEFAULT 0 NOT NULL,
        "time_spent" integer DEFAULT 0 NOT NULL,
        "started_at" timestamp DEFAULT now() NOT NULL,
        "completed_at" timestamp DEFAULT now() NOT NULL
      )
    `);

    await db.execute(sql`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "theme" text DEFAULT 'light' NOT NULL`);
    await db.execute(sql`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "membership_tier" text DEFAULT 'free' NOT NULL`);
    await db.execute(sql`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "membership_expires_at" timestamp`);
    await db.execute(sql`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "stats" jsonb DEFAULT '{"tests_attempted":0,"questions_solved":0,"correct_answers":0,"time_invested_sec":0,"streak_days":0,"last_active_date":null,"score_sum":0,"max_score_sum":0}'::jsonb NOT NULL`);
    await db.execute(sql`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "bookmark_ids" integer[] DEFAULT '{}'::integer[] NOT NULL`);
    await db.execute(sql`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "mistake_ids" integer[] DEFAULT '{}'::integer[] NOT NULL`);
    await db.execute(sql`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "bookmark_notes" jsonb DEFAULT '{}'::jsonb NOT NULL`);

    await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS "exam_question_unique_idx" ON "exam_questions" ("exam_id", "question_id")`);
    await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS "questions_numeric_id_idx" ON "questions" ("numeric_id")`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS "test_attempts_user_completed_idx" ON "test_attempts" ("user_id", "completed_at" DESC)`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS "sessions_user_idx" ON "sessions" ("user_id")`);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "newsletter_subscribers" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "email" text NOT NULL UNIQUE,
        "language" text DEFAULT 'both' NOT NULL,
        "categories" jsonb DEFAULT '[]'::jsonb NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "payment_orders" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "order_code" text NOT NULL UNIQUE,
        "plan_id" text NOT NULL,
        "amount_inr" integer NOT NULL,
        "currency" text DEFAULT 'INR' NOT NULL,
        "provider" text DEFAULT 'youpi_pg' NOT NULL,
        "gateway_session_id" text,
        "checkout_url" text,
        "upi_intent_url" text NOT NULL,
        "utr_number" text,
        "settlement_state" text DEFAULT 'PENDING' NOT NULL,
        "status" text DEFAULT 'pending' NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL,
        "paid_at" timestamp
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "payment_settings" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "key" text DEFAULT 'default' NOT NULL UNIQUE,
        "upi_vpa" text NOT NULL,
        "payee_name" text NOT NULL,
        "custom_qr_data_url" text,
        "updated_at" timestamp DEFAULT now() NOT NULL
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "system_settings" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "key" text DEFAULT 'default' NOT NULL UNIQUE,
        "default_test_duration" integer DEFAULT 30 NOT NULL,
        "default_question_count" integer DEFAULT 25 NOT NULL,
        "default_negative_marking" boolean DEFAULT true NOT NULL,
        "default_difficulty" text DEFAULT 'Medium' NOT NULL,
        "updated_at" timestamp DEFAULT now() NOT NULL
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "mock_tests" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "title" text NOT NULL,
        "description" text,
        "exam_id" text,
        "subject_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
        "topic_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
        "default_duration" integer DEFAULT 30 NOT NULL,
        "question_count" integer DEFAULT 25 NOT NULL,
        "easy_count" integer DEFAULT 8 NOT NULL,
        "medium_count" integer DEFAULT 12 NOT NULL,
        "hard_count" integer DEFAULT 5 NOT NULL,
        "negative_marking" boolean DEFAULT true NOT NULL,
        "active" boolean DEFAULT true NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL,
        "updated_at" timestamp DEFAULT now() NOT NULL
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "ai_usage_logs" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "usage_date" text NOT NULL,
        "count" integer DEFAULT 0 NOT NULL,
        "updated_at" timestamp DEFAULT now() NOT NULL
      )
    `);
    await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS "ai_usage_user_date_idx" ON "ai_usage_logs" ("user_id", "usage_date")`);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "support_threads" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "user_id" uuid NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE CASCADE,
        "status" text DEFAULT 'open' NOT NULL,
        "updated_at" timestamp DEFAULT now() NOT NULL
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "support_messages" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "sender_role" text DEFAULT 'student' NOT NULL,
        "sender_id" uuid NOT NULL,
        "sender_name" text NOT NULL,
        "message" text NOT NULL,
        "read_by_admin" boolean DEFAULT false NOT NULL,
        "read_by_student" boolean DEFAULT false NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL
      )
    `);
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
      .returning();

    await db.insert(users).values({
      name: "Platform Admin",
      email: "admin@examly.com",
      mobile: "9000000000",
      passwordHash: hashPassword("Admin@123"),
      role: "admin",
      stats: { ...DEFAULT_USER_STATS },
      bookmarkIds: [],
      mistakeIds: [],
      bookmarkNotes: {},
    });

    if (seededRows.length) {
      await db.insert(testAttempts).values(seededRows.map((row) => ({ ...row, userId: demo.id })));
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
