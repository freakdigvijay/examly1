import { db } from "@/db";
import { users, attempts, questions, examQuestions } from "@/db/schema";
import { sql } from "drizzle-orm";
import { hashPassword } from "@/lib/auth";
import { getStaticCatalog, getStaticQuestions, slugify } from "@/lib/static-data";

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
  if (process.env.DATABASE_URL) {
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
      CREATE TABLE IF NOT EXISTS "exams" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "name" text NOT NULL UNIQUE,
        "slug" text,
        "category" text NOT NULL,
        "description" text,
        "icon" text DEFAULT 'book' NOT NULL,
        "color" text DEFAULT 'blue' NOT NULL,
        "active" boolean DEFAULT true NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "subjects" (
        "id" text PRIMARY KEY NOT NULL,
        "exam_id" text,
        "name" text NOT NULL,
        "deleted" boolean DEFAULT false NOT NULL
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "topics" (
        "id" text PRIMARY KEY NOT NULL,
        "subject_id" text NOT NULL,
        "name" text NOT NULL,
        "subtopics" jsonb DEFAULT '[]'::jsonb NOT NULL,
        "deleted" boolean DEFAULT false NOT NULL
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "questions" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "exam_id" text,
        "subject_id" text NOT NULL,
        "topic_id" text,
        "text" text NOT NULL,
        "text_hi" text,
        "image" text,
        "type" text DEFAULT 'single' NOT NULL,
        "options" jsonb NOT NULL,
        "options_hi" jsonb,
        "correct_answers" jsonb NOT NULL,
        "explanation" text NOT NULL,
        "explanation_hi" text,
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
      CREATE TABLE IF NOT EXISTS "attempts" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "exam_id" uuid,
        "title" text NOT NULL,
        "mode" text DEFAULT 'practice' NOT NULL,
        "status" text DEFAULT 'in_progress' NOT NULL,
        "question_ids" jsonb NOT NULL,
        "responses" jsonb DEFAULT '{}'::jsonb NOT NULL,
        "duration" integer DEFAULT 30 NOT NULL,
        "negative_marking" boolean DEFAULT true NOT NULL,
        "score" integer,
        "max_score" integer,
        "correct" integer,
        "incorrect" integer,
        "time_spent" integer DEFAULT 0 NOT NULL,
        "started_at" timestamp DEFAULT now() NOT NULL,
        "completed_at" timestamp
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "bookmarks" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "question_id" uuid NOT NULL,
        "note" text,
        "collection" text DEFAULT 'Saved questions' NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "exam_categories" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "name" text NOT NULL UNIQUE,
        "slug" text,
        "description" text,
        "active" boolean DEFAULT true NOT NULL,
        "deleted" boolean DEFAULT false NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL
      )
    `);
    await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS "bookmark_user_question_idx" ON "bookmarks" ("user_id", "question_id")`);
    await db.execute(sql`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "theme" text DEFAULT 'light' NOT NULL`);
    await db.execute(sql`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "membership_tier" text DEFAULT 'free' NOT NULL`);
    await db.execute(sql`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "membership_expires_at" timestamp`);
    await db.execute(sql`ALTER TABLE "exam_categories" ADD COLUMN IF NOT EXISTS "deleted" boolean DEFAULT false NOT NULL`);
    await db.execute(sql`ALTER TABLE "exams" ADD COLUMN IF NOT EXISTS "slug" text`);
    await db.execute(sql`ALTER TABLE "exams" ADD COLUMN IF NOT EXISTS "deleted" boolean DEFAULT false NOT NULL`);
    await db.execute(sql`ALTER TABLE "subjects" ADD COLUMN IF NOT EXISTS "deleted" boolean DEFAULT false NOT NULL`);
    await db.execute(sql`ALTER TABLE "subjects" ALTER COLUMN "exam_id" DROP NOT NULL`);
    await db.execute(sql`ALTER TABLE "topics" ADD COLUMN IF NOT EXISTS "subtopics" jsonb DEFAULT '[]'::jsonb NOT NULL`);
    await db.execute(sql`ALTER TABLE "topics" ADD COLUMN IF NOT EXISTS "deleted" boolean DEFAULT false NOT NULL`);
    await db.execute(sql`ALTER TABLE "questions" ALTER COLUMN "exam_id" DROP NOT NULL`);
    await db.execute(sql`ALTER TABLE "questions" ADD COLUMN IF NOT EXISTS "question_code" text`);
    await db.execute(sql`ALTER TABLE "questions" ADD COLUMN IF NOT EXISTS "subtopic" text`);
    await db.execute(sql`ALTER TABLE "questions" ADD COLUMN IF NOT EXISTS "text_hi" text`);
    await db.execute(sql`ALTER TABLE "questions" ADD COLUMN IF NOT EXISTS "options_hi" jsonb`);
    await db.execute(sql`ALTER TABLE "questions" ADD COLUMN IF NOT EXISTS "explanation_hi" text`);
    await db.execute(sql`ALTER TABLE "questions" ADD COLUMN IF NOT EXISTS "import_sheet" text`);
    await db.execute(sql`ALTER TABLE "questions" ADD COLUMN IF NOT EXISTS "deleted" boolean DEFAULT false NOT NULL`);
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
    await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS "exam_question_unique_idx" ON "exam_questions" ("exam_id", "question_id")`);
    await db.execute(sql`
      DO $$
      DECLARE r record;
      BEGIN
        FOR r IN
          SELECT tc.table_name, tc.constraint_name
          FROM information_schema.table_constraints tc
          JOIN information_schema.key_column_usage kcu
            ON tc.constraint_name = kcu.constraint_name
            AND tc.table_schema = kcu.table_schema
          WHERE tc.constraint_type = 'FOREIGN KEY'
            AND tc.table_schema = 'public'
            AND (
              tc.table_name IN ('subjects', 'topics', 'questions', 'exam_questions', 'exam_posts')
              OR (tc.table_name IN ('attempts', 'bookmarks') AND kcu.column_name <> 'user_id')
            )
        LOOP
          EXECUTE format('ALTER TABLE %I DROP CONSTRAINT IF EXISTS %I', r.table_name, r.constraint_name);
        END LOOP;
      END $$;
    `);
    await db.execute(sql`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='subjects' AND column_name='id' AND data_type='uuid') THEN
          ALTER TABLE "subjects" ALTER COLUMN "id" TYPE text USING "id"::text;
        END IF;
        IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='subjects' AND column_name='exam_id' AND data_type='uuid') THEN
          ALTER TABLE "subjects" ALTER COLUMN "exam_id" TYPE text USING "exam_id"::text;
        END IF;
        IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='topics' AND column_name='id' AND data_type='uuid') THEN
          ALTER TABLE "topics" ALTER COLUMN "id" TYPE text USING "id"::text;
        END IF;
        IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='topics' AND column_name='subject_id' AND data_type='uuid') THEN
          ALTER TABLE "topics" ALTER COLUMN "subject_id" TYPE text USING "subject_id"::text;
        END IF;
        IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='questions' AND column_name='exam_id' AND data_type='uuid') THEN
          ALTER TABLE "questions" ALTER COLUMN "exam_id" TYPE text USING "exam_id"::text;
        END IF;
        IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='questions' AND column_name='subject_id' AND data_type='uuid') THEN
          ALTER TABLE "questions" ALTER COLUMN "subject_id" TYPE text USING "subject_id"::text;
        END IF;
        IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='questions' AND column_name='topic_id' AND data_type='uuid') THEN
          ALTER TABLE "questions" ALTER COLUMN "topic_id" TYPE text USING "topic_id"::text;
        END IF;
      END $$;
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "exam_posts" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "slug" text,
        "exam_id" uuid,
        "category" text DEFAULT 'latest_jobs' NOT NULL,
        "organization_en" text NOT NULL,
        "organization_hi" text NOT NULL,
        "title_en" text NOT NULL,
        "title_hi" text NOT NULL,
        "summary_en" text NOT NULL,
        "summary_hi" text NOT NULL,
        "body_en" text NOT NULL,
        "body_hi" text NOT NULL,
        "vacancies" text NOT NULL,
        "eligibility_en" text NOT NULL,
        "eligibility_hi" text NOT NULL,
        "application_fee_en" text,
        "application_fee_hi" text,
        "age_limit_en" text,
        "age_limit_hi" text,
        "selection_process_en" text,
        "selection_process_hi" text,
        "official_url" text,
        "status_badge_en" text,
        "status_badge_hi" text,
        "apply_deadline" text NOT NULL,
        "exam_date_label" text NOT NULL,
        "important_dates" jsonb DEFAULT '[]'::jsonb NOT NULL,
        "vacancy_breakdown" jsonb DEFAULT '[]'::jsonb NOT NULL,
        "syllabus" jsonb DEFAULT '[]'::jsonb NOT NULL,
        "featured" boolean DEFAULT false NOT NULL,
        "published_at" timestamp DEFAULT now() NOT NULL
      )
    `);
    await db.execute(sql`ALTER TABLE "exam_posts" DROP CONSTRAINT IF EXISTS "exam_posts_exam_id_exams_id_fk"`);
    await db.execute(sql`ALTER TABLE "exam_posts" ADD COLUMN IF NOT EXISTS "slug" text`);
    await db.execute(sql`ALTER TABLE "exam_posts" ADD COLUMN IF NOT EXISTS "application_fee_en" text`);
    await db.execute(sql`ALTER TABLE "exam_posts" ADD COLUMN IF NOT EXISTS "application_fee_hi" text`);
    await db.execute(sql`ALTER TABLE "exam_posts" ADD COLUMN IF NOT EXISTS "age_limit_en" text`);
    await db.execute(sql`ALTER TABLE "exam_posts" ADD COLUMN IF NOT EXISTS "age_limit_hi" text`);
    await db.execute(sql`ALTER TABLE "exam_posts" ADD COLUMN IF NOT EXISTS "selection_process_en" text`);
    await db.execute(sql`ALTER TABLE "exam_posts" ADD COLUMN IF NOT EXISTS "selection_process_hi" text`);
    await db.execute(sql`ALTER TABLE "exam_posts" ADD COLUMN IF NOT EXISTS "official_url" text`);
    await db.execute(sql`ALTER TABLE "exam_posts" ADD COLUMN IF NOT EXISTS "status_badge_en" text`);
    await db.execute(sql`ALTER TABLE "exam_posts" ADD COLUMN IF NOT EXISTS "status_badge_hi" text`);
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
    await db.execute(sql`ALTER TABLE "attempts" ADD COLUMN IF NOT EXISTS "negative_marking" boolean DEFAULT true NOT NULL`);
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

  // Only seed relational user accounts & demo attempts if users table is empty.
  // Static exams, practice questions, Daily Current Affairs, and Job Updates live in public/data/*.json.
  const existingUsers = await db.select({ id: users.id }).from(users).limit(1);
  if (!existingUsers.length) {
    const [demo] = await db
      .insert(users)
      .values({
        name: "Alex Morgan",
        email: "demo@examly.com",
        mobile: "9999999999",
        passwordHash: hashPassword("Demo@123"),
      })
      .returning();

    await db.insert(users).values({
      name: "Platform Admin",
      email: "admin@examly.com",
      mobile: "9000000000",
      passwordHash: hashPassword("Admin@123"),
      role: "admin",
    });

    const [{ exams: staticExams }, staticQuestions] = await Promise.all([
      getStaticCatalog(),
      getStaticQuestions(),
    ]);
    const firstExamId = staticExams[0]?.id ?? null;
    const sampleIds = staticQuestions.filter((q) => q.examId === firstExamId).map((q) => q.id);

    for (let i = 0; i < 7; i++) {
      const ids = sampleIds.slice(i, i + 10);
      if (!ids.length) break;
      const date = new Date(Date.now() - i * 86400000);
      await db.insert(attempts).values({
        userId: demo.id,
        examId: firstExamId,
        title: i % 2 ? "SSC CGL Topic Practice" : "SSC CGL Mock Test",
        mode: i % 2 ? "practice" : "mock",
        status: "completed",
        questionIds: ids,
        responses: {},
        duration: 30,
        score: 6 + (i % 4),
        maxScore: ids.length,
        correct: 6 + (i % 4),
        incorrect: Math.max(0, ids.length - (6 + (i % 4))),
        timeSpent: 820 + i * 95,
        startedAt: date,
        completedAt: date,
      });
    }
  }

  // Safely backfill exam_questions mappings for any existing DB questions with examId that aren't mapped yet
  try {
    const [dbQs, existingMappings] = await Promise.all([
      db.select({ id: questions.id, examId: questions.examId, deleted: questions.deleted }).from(questions),
      db.select({ examId: examQuestions.examId, questionId: examQuestions.questionId }).from(examQuestions),
    ]);
    const mappedKeys = new Set(existingMappings.map((m) => `${m.examId}:${m.questionId}`));
    const orderByExam = new Map<string, number>();
    for (const m of existingMappings) {
      orderByExam.set(m.examId, (orderByExam.get(m.examId) ?? 0) + 1);
    }
    const toBackfill: Array<typeof examQuestions.$inferInsert> = [];
    for (const q of dbQs) {
      if (!q.examId || q.deleted) continue;
      const key = `${q.examId}:${q.id}`;
      if (!mappedKeys.has(key)) {
        mappedKeys.add(key);
        const nextOrd = (orderByExam.get(q.examId) ?? 0) + 1;
        orderByExam.set(q.examId, nextOrd);
        toBackfill.push({
          examId: q.examId,
          questionId: q.id,
          questionOrder: nextOrd,
          deleted: false,
        });
      }
    }
    for (let i = 0; i < toBackfill.length; i += 100) {
      await db.insert(examQuestions).values(toBackfill.slice(i, i + 100));
    }
  } catch (err) {
    console.warn("[seed] exam_questions backfill skipped:", err instanceof Error ? err.message : err);
  }
}
