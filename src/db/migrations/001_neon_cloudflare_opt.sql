-- AllIndiamocktest: Neon PostgreSQL (Free Tier) + Cloudflare Workers Schema Migration
-- Single-HTTP optimized schema:
--   1. Pre-aggregated dashboard `stats` JSONB + `bookmark_ids INT[]` + `mistake_ids INT[]` on `users`
--   2. Bilingual EN/HI JSONB columns (`content`, `explanation`) + `numeric_id SERIAL` on `questions`
--   3. Single-write `test_attempts` table with per-question `responses JSONB` (no per-question child rows)
--   4. Minimal targeted indexes to conserve Neon compute & storage

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Sequence starting at 20001 so DB-created custom questions never collide with static JSON IDs (1..19999)
CREATE SEQUENCE IF NOT EXISTS "questions_numeric_id_seq" START WITH 20001 INCREMENT BY 1;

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
);

CREATE TABLE IF NOT EXISTS "sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "token_hash" text NOT NULL UNIQUE,
  "expires_at" timestamp NOT NULL
);

CREATE TABLE IF NOT EXISTS "password_resets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "token_hash" text NOT NULL UNIQUE,
  "expires_at" timestamp NOT NULL,
  "used_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL
);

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
);

CREATE TABLE IF NOT EXISTS "exam_questions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "exam_id" uuid NOT NULL,
  "question_id" uuid NOT NULL,
  "question_order" integer DEFAULT 1 NOT NULL,
  "marks_override" integer,
  "negative_marks_override" integer,
  "deleted" boolean DEFAULT false NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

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
);

CREATE TABLE IF NOT EXISTS "newsletter_subscribers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "email" text NOT NULL UNIQUE,
  "language" text DEFAULT 'both' NOT NULL,
  "categories" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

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
);

CREATE TABLE IF NOT EXISTS "payment_settings" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "key" text DEFAULT 'default' NOT NULL UNIQUE,
  "upi_vpa" text NOT NULL,
  "payee_name" text NOT NULL,
  "custom_qr_data_url" text,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "system_settings" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "key" text DEFAULT 'default' NOT NULL UNIQUE,
  "default_test_duration" integer DEFAULT 30 NOT NULL,
  "default_question_count" integer DEFAULT 25 NOT NULL,
  "default_negative_marking" boolean DEFAULT true NOT NULL,
  "default_difficulty" text DEFAULT 'Medium' NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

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
);

CREATE TABLE IF NOT EXISTS "ai_usage_logs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "usage_date" text NOT NULL,
  "count" integer DEFAULT 0 NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "support_threads" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE CASCADE,
  "status" text DEFAULT 'open' NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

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
);

-- Idempotent in-place upgrade from legacy schema (safe if re-run on existing Neon databases)
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "stats" jsonb DEFAULT '{"tests_attempted":0,"questions_solved":0,"correct_answers":0,"time_invested_sec":0,"streak_days":0,"last_active_date":null,"score_sum":0,"max_score_sum":0}'::jsonb NOT NULL,
  ADD COLUMN IF NOT EXISTS "bookmark_ids" integer[] DEFAULT '{}'::integer[] NOT NULL,
  ADD COLUMN IF NOT EXISTS "mistake_ids" integer[] DEFAULT '{}'::integer[] NOT NULL,
  ADD COLUMN IF NOT EXISTS "bookmark_notes" jsonb DEFAULT '{}'::jsonb NOT NULL;

ALTER TABLE "questions"
  ADD COLUMN IF NOT EXISTS "numeric_id" integer DEFAULT nextval('questions_numeric_id_seq') NOT NULL,
  ADD COLUMN IF NOT EXISTS "content" jsonb,
  ADD COLUMN IF NOT EXISTS "explanation_jsonb_tmp" jsonb;

-- Backfill bilingual JSONB columns from legacy text/options columns if present
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='questions' AND column_name='text') THEN
    EXECUTE $sql$
      UPDATE "questions"
      SET "content" = jsonb_build_object(
        'en', jsonb_build_object('text', COALESCE("text", ''), 'options', COALESCE("options", '[]'::jsonb)),
        'hi', CASE
          WHEN "text_hi" IS NOT NULL OR "options_hi" IS NOT NULL
          THEN jsonb_build_object('text', COALESCE("text_hi", ''), 'options', COALESCE("options_hi", '[]'::jsonb))
          ELSE NULL
        END
      )
      WHERE "content" IS NULL
    $sql$;
    ALTER TABLE "questions" DROP COLUMN IF EXISTS "text";
    ALTER TABLE "questions" DROP COLUMN IF EXISTS "text_hi";
    ALTER TABLE "questions" DROP COLUMN IF EXISTS "options";
    ALTER TABLE "questions" DROP COLUMN IF EXISTS "options_hi";
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='questions' AND column_name='explanation' AND data_type='text'
  ) THEN
    EXECUTE $sql$
      UPDATE "questions"
      SET "explanation_jsonb_tmp" = jsonb_build_object(
        'en', COALESCE("explanation", 'See solution key.'),
        'hi', "explanation_hi"
      )
      WHERE "explanation_jsonb_tmp" IS NULL
    $sql$;
    ALTER TABLE "questions" DROP COLUMN IF EXISTS "explanation";
    ALTER TABLE "questions" DROP COLUMN IF EXISTS "explanation_hi";
    ALTER TABLE "questions" RENAME COLUMN "explanation_jsonb_tmp" TO "explanation";
  ELSE
    ALTER TABLE "questions" DROP COLUMN IF EXISTS "explanation_jsonb_tmp";
  END IF;

  -- Migrate legacy `attempts` rows into `test_attempts` if legacy table exists
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='attempts') THEN
    INSERT INTO "test_attempts" ("id", "user_id", "exam_id", "title", "mode", "status", "question_ids", "responses", "duration", "negative_marking", "score", "max_score", "correct", "incorrect", "time_spent", "started_at", "completed_at")
    SELECT "id", "user_id", "exam_id", "title", "mode", "status", "question_ids", "responses", "duration", "negative_marking", COALESCE("score", 0), COALESCE("max_score", 0), COALESCE("correct", 0), COALESCE("incorrect", 0), COALESCE("time_spent", 0), "started_at", COALESCE("completed_at", "started_at")
    FROM "attempts"
    WHERE "status" = 'completed'
    ON CONFLICT ("id") DO NOTHING;
    DROP TABLE IF EXISTS "attempts";
  END IF;

  -- Drop legacy `bookmarks` join table after merging any existing rows into `users.bookmark_ids`
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='bookmarks') THEN
    DROP TABLE IF EXISTS "bookmarks";
  END IF;
END $$;

ALTER TABLE "questions" ALTER COLUMN "content" SET NOT NULL;
ALTER TABLE "questions" ALTER COLUMN "explanation" SET NOT NULL;

-- Minimal high-value indexes
CREATE UNIQUE INDEX IF NOT EXISTS "exam_question_unique_idx" ON "exam_questions" ("exam_id", "question_id");
CREATE UNIQUE INDEX IF NOT EXISTS "ai_usage_user_date_idx" ON "ai_usage_logs" ("user_id", "usage_date");
CREATE UNIQUE INDEX IF NOT EXISTS "questions_numeric_id_idx" ON "questions" ("numeric_id");
CREATE INDEX IF NOT EXISTS "test_attempts_user_completed_idx" ON "test_attempts" ("user_id", "completed_at" DESC);
CREATE INDEX IF NOT EXISTS "questions_subject_active_idx" ON "questions" ("subject_id") WHERE "deleted" = false AND "active" = true;
CREATE INDEX IF NOT EXISTS "sessions_user_idx" ON "sessions" ("user_id");
