-- Cloudflare D1 (SQLite) Schema for AllIndiamocktest.com
-- Paste directly into the Cloudflare D1 Console or execute via:
--   wrangler d1 execute allindiamocktest-db --remote --file=./schema.sql

CREATE TABLE IF NOT EXISTS "users" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL UNIQUE,
  "mobile" TEXT UNIQUE,
  "password_hash" TEXT NOT NULL,
  "role" TEXT NOT NULL DEFAULT 'student',
  "theme" TEXT NOT NULL DEFAULT 'light',
  "membership_tier" TEXT NOT NULL DEFAULT 'free',
  "membership_expires_at" INTEGER,
  "google_id" TEXT UNIQUE,
  "avatar" TEXT,
  "stats" TEXT NOT NULL DEFAULT '{"tests_attempted":0,"questions_solved":0,"correct_answers":0,"time_invested_sec":0,"streak_days":0,"last_active_date":null,"score_sum":0,"max_score_sum":0}',
  "bookmark_ids" TEXT NOT NULL DEFAULT '[]',
  "mistake_ids" TEXT NOT NULL DEFAULT '[]',
  "bookmark_notes" TEXT NOT NULL DEFAULT '{}',
  "created_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE INDEX IF NOT EXISTS "users_role_idx" ON "users" ("role");
CREATE INDEX IF NOT EXISTS "users_created_at_idx" ON "users" ("created_at" DESC);

CREATE TABLE IF NOT EXISTS "sessions" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "token_hash" TEXT NOT NULL UNIQUE,
  "expires_at" INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS "sessions_user_idx" ON "sessions" ("user_id");
CREATE INDEX IF NOT EXISTS "sessions_expires_idx" ON "sessions" ("expires_at");

CREATE TABLE IF NOT EXISTS "password_resets" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "token_hash" TEXT NOT NULL UNIQUE,
  "expires_at" INTEGER NOT NULL,
  "used_at" INTEGER,
  "created_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE INDEX IF NOT EXISTS "password_resets_user_idx" ON "password_resets" ("user_id");

CREATE TABLE IF NOT EXISTS "questions" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "numeric_id" INTEGER,
  "topic_seq" INTEGER NOT NULL DEFAULT 0,
  "subject_seq" INTEGER NOT NULL DEFAULT 0,
  "global_seq" INTEGER NOT NULL DEFAULT 0,
  "exam_id" TEXT,
  "question_code" TEXT,
  "subject_id" TEXT NOT NULL,
  "topic_id" TEXT,
  "subtopic" TEXT,
  "content" TEXT NOT NULL,
  "image" TEXT,
  "type" TEXT NOT NULL DEFAULT 'single',
  "correct_answers" TEXT NOT NULL,
  "explanation" TEXT NOT NULL,
  "solution_image" TEXT,
  "difficulty" TEXT NOT NULL DEFAULT 'Medium',
  "marks" INTEGER NOT NULL DEFAULT 1,
  "negative_marks" INTEGER NOT NULL DEFAULT 0,
  "language" TEXT NOT NULL DEFAULT 'English',
  "source" TEXT,
  "import_sheet" TEXT,
  "year" INTEGER,
  "tags" TEXT NOT NULL DEFAULT '[]',
  "active" INTEGER NOT NULL DEFAULT 1,
  "deleted" INTEGER NOT NULL DEFAULT 0,
  "created_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  "updated_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE UNIQUE INDEX IF NOT EXISTS "questions_numeric_id_idx" ON "questions" ("numeric_id");
CREATE INDEX IF NOT EXISTS "questions_deleted_updated_idx" ON "questions" ("deleted", "updated_at");
CREATE INDEX IF NOT EXISTS "idx_questions_deleted_subject_updated" ON "questions" ("deleted", "subject_id", "updated_at");
CREATE INDEX IF NOT EXISTS "questions_topic_seq_idx" ON "questions" ("topic_id", "deleted", "active", "topic_seq");
CREATE INDEX IF NOT EXISTS "idx_questions_subject_seq_all" ON "questions" ("subject_id", "deleted", "active", "subject_seq");
CREATE INDEX IF NOT EXISTS "idx_questions_global_seq_all" ON "questions" ("deleted", "active", "global_seq");
CREATE INDEX IF NOT EXISTS "questions_exam_idx" ON "questions" ("exam_id", "deleted", "active");
CREATE INDEX IF NOT EXISTS "questions_deleted_active_updated_idx" ON "questions" ("deleted", "active", "updated_at");
CREATE INDEX IF NOT EXISTS "questions_deleted_exam_subject_active_idx" ON "questions" ("deleted", "exam_id", "subject_id", "active");
CREATE INDEX IF NOT EXISTS "questions_import_sheet_idx" ON "questions" ("deleted", "import_sheet", "updated_at");
CREATE INDEX IF NOT EXISTS "questions_source_idx" ON "questions" ("deleted", "source", "updated_at");

CREATE TABLE IF NOT EXISTS "exam_questions" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "exam_id" TEXT NOT NULL,
  "question_id" TEXT NOT NULL,
  "question_order" INTEGER NOT NULL DEFAULT 1,
  "marks_override" INTEGER,
  "negative_marks_override" INTEGER,
  "deleted" INTEGER NOT NULL DEFAULT 0,
  "created_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE UNIQUE INDEX IF NOT EXISTS "exam_question_unique_idx" ON "exam_questions" ("exam_id", "question_id");
CREATE INDEX IF NOT EXISTS "exam_questions_question_idx" ON "exam_questions" ("question_id");
CREATE INDEX IF NOT EXISTS "exam_questions_exam_deleted_order_idx" ON "exam_questions" ("exam_id", "deleted", "question_order");

CREATE TABLE IF NOT EXISTS "test_attempts" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "exam_id" TEXT,
  "title" TEXT NOT NULL,
  "mode" TEXT NOT NULL DEFAULT 'practice',
  "status" TEXT NOT NULL DEFAULT 'completed',
  "question_ids" TEXT NOT NULL,
  "responses" TEXT NOT NULL DEFAULT '{}',
  "duration" INTEGER NOT NULL DEFAULT 30,
  "negative_marking" INTEGER NOT NULL DEFAULT 1,
  "negative_mark_ratio" REAL NOT NULL DEFAULT 0.25,
  "score" REAL NOT NULL DEFAULT 0,
  "max_score" REAL NOT NULL DEFAULT 0,
  "correct" INTEGER NOT NULL DEFAULT 0,
  "incorrect" INTEGER NOT NULL DEFAULT 0,
  "time_spent" INTEGER NOT NULL DEFAULT 0,
  "started_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  "completed_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE INDEX IF NOT EXISTS "test_attempts_user_completed_idx" ON "test_attempts" ("user_id", "completed_at" DESC);

CREATE TABLE IF NOT EXISTS "newsletter_subscribers" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "email" TEXT NOT NULL UNIQUE,
  "language" TEXT NOT NULL DEFAULT 'both',
  "categories" TEXT NOT NULL DEFAULT '[]',
  "created_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE TABLE IF NOT EXISTS "payment_orders" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "order_code" TEXT NOT NULL UNIQUE,
  "plan_id" TEXT NOT NULL,
  "amount_inr" INTEGER NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "provider" TEXT NOT NULL DEFAULT 'youpi_pg',
  "gateway_session_id" TEXT,
  "checkout_url" TEXT,
  "upi_intent_url" TEXT NOT NULL,
  "utr_number" TEXT,
  "settlement_state" TEXT NOT NULL DEFAULT 'PENDING',
  "status" TEXT NOT NULL DEFAULT 'pending',
  "created_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  "paid_at" INTEGER
);

CREATE INDEX IF NOT EXISTS "payment_orders_user_created_idx" ON "payment_orders" ("user_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "payment_orders_utr_idx" ON "payment_orders" ("utr_number");
CREATE INDEX IF NOT EXISTS "payment_orders_status_created_idx" ON "payment_orders" ("status", "created_at" DESC);

CREATE TABLE IF NOT EXISTS "payment_settings" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "key" TEXT NOT NULL UNIQUE DEFAULT 'default',
  "upi_vpa" TEXT NOT NULL,
  "payee_name" TEXT NOT NULL,
  "custom_qr_data_url" TEXT,
  "updated_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE TABLE IF NOT EXISTS "system_settings" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "key" TEXT NOT NULL UNIQUE DEFAULT 'default',
  "default_test_duration" INTEGER NOT NULL DEFAULT 30,
  "default_question_count" INTEGER NOT NULL DEFAULT 25,
  "default_negative_marking" INTEGER NOT NULL DEFAULT 1,
  "default_negative_mark_ratio" REAL NOT NULL DEFAULT 0.25,
  "default_difficulty" TEXT NOT NULL DEFAULT 'Medium',
  "updated_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE TABLE IF NOT EXISTS "mock_tests" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "exam_id" TEXT,
  "subject_ids" TEXT NOT NULL DEFAULT '[]',
  "topic_ids" TEXT NOT NULL DEFAULT '[]',
  "default_duration" INTEGER NOT NULL DEFAULT 30,
  "question_count" INTEGER NOT NULL DEFAULT 25,
  "easy_count" INTEGER NOT NULL DEFAULT 8,
  "medium_count" INTEGER NOT NULL DEFAULT 12,
  "hard_count" INTEGER NOT NULL DEFAULT 5,
  "negative_marking" INTEGER NOT NULL DEFAULT 1,
  "negative_mark_ratio" REAL NOT NULL DEFAULT 0.25,
  "active" INTEGER NOT NULL DEFAULT 1,
  "created_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  "updated_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE INDEX IF NOT EXISTS "mock_tests_active_created_idx" ON "mock_tests" ("active", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "mock_tests_created_at_idx" ON "mock_tests" ("created_at" DESC);

CREATE TABLE IF NOT EXISTS "ai_usage_logs" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "usage_date" TEXT NOT NULL,
  "count" INTEGER NOT NULL DEFAULT 0,
  "updated_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE UNIQUE INDEX IF NOT EXISTS "ai_usage_user_date_idx" ON "ai_usage_logs" ("user_id", "usage_date");

CREATE TABLE IF NOT EXISTS "support_threads" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "user_id" TEXT NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE CASCADE,
  "status" TEXT NOT NULL DEFAULT 'open',
  "updated_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE INDEX IF NOT EXISTS "support_threads_status_updated_idx" ON "support_threads" ("status", "updated_at" DESC);
CREATE INDEX IF NOT EXISTS "support_threads_updated_idx" ON "support_threads" ("updated_at" DESC);

CREATE TABLE IF NOT EXISTS "support_messages" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "sender_role" TEXT NOT NULL DEFAULT 'student',
  "sender_id" TEXT NOT NULL,
  "sender_name" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "read_by_admin" INTEGER NOT NULL DEFAULT 0,
  "read_by_student" INTEGER NOT NULL DEFAULT 0,
  "created_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE INDEX IF NOT EXISTS "support_messages_user_created_idx" ON "support_messages" ("user_id", "created_at");
CREATE INDEX IF NOT EXISTS "support_messages_unread_admin_idx" ON "support_messages" ("sender_role", "read_by_admin", "created_at" DESC);

CREATE TABLE IF NOT EXISTS "catalog_documents" (
  "key" TEXT PRIMARY KEY NOT NULL,
  "data" TEXT NOT NULL,
  "updated_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE INDEX IF NOT EXISTS "catalog_documents_updated_idx" ON "catalog_documents" ("updated_at" DESC);

CREATE TABLE IF NOT EXISTS "app_stats" (
  "id" INTEGER PRIMARY KEY NOT NULL CHECK ("id" = 1),
  "total_questions" INTEGER NOT NULL DEFAULT 0,
  "total_users" INTEGER NOT NULL DEFAULT 0,
  "updated_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

INSERT OR REPLACE INTO "app_stats" ("id", "total_questions", "total_users", "updated_at")
VALUES (
  1,
  (SELECT COUNT(*) FROM "questions" WHERE "deleted" = 0),
  (SELECT COUNT(*) FROM "users"),
  (unixepoch() * 1000)
);

CREATE TRIGGER IF NOT EXISTS "trg_questions_after_insert"
AFTER INSERT ON "questions"
WHEN NEW."deleted" = 0
BEGIN
  UPDATE "app_stats"
  SET "total_questions" = "total_questions" + 1,
      "updated_at" = (unixepoch() * 1000)
  WHERE "id" = 1;
END;

CREATE TRIGGER IF NOT EXISTS "trg_questions_after_delete"
AFTER DELETE ON "questions"
WHEN OLD."deleted" = 0
BEGIN
  UPDATE "app_stats"
  SET "total_questions" = MAX(0, "total_questions" - 1),
      "updated_at" = (unixepoch() * 1000)
  WHERE "id" = 1;
END;

CREATE TRIGGER IF NOT EXISTS "trg_questions_after_soft_delete"
AFTER UPDATE OF "deleted" ON "questions"
WHEN OLD."deleted" = 0 AND NEW."deleted" = 1
BEGIN
  UPDATE "app_stats"
  SET "total_questions" = MAX(0, "total_questions" - 1),
      "updated_at" = (unixepoch() * 1000)
  WHERE "id" = 1;
END;

CREATE TRIGGER IF NOT EXISTS "trg_questions_after_restore"
AFTER UPDATE OF "deleted" ON "questions"
WHEN OLD."deleted" = 1 AND NEW."deleted" = 0
BEGIN
  UPDATE "app_stats"
  SET "total_questions" = "total_questions" + 1,
      "updated_at" = (unixepoch() * 1000)
  WHERE "id" = 1;
END;

CREATE TRIGGER IF NOT EXISTS "trg_users_after_insert"
AFTER INSERT ON "users"
BEGIN
  UPDATE "app_stats"
  SET "total_users" = "total_users" + 1,
      "updated_at" = (unixepoch() * 1000)
  WHERE "id" = 1;
END;

CREATE TRIGGER IF NOT EXISTS "trg_users_after_delete"
AFTER DELETE ON "users"
BEGIN
  UPDATE "app_stats"
  SET "total_users" = MAX(0, "total_users" - 1),
      "updated_at" = (unixepoch() * 1000)
  WHERE "id" = 1;
END;

CREATE TABLE IF NOT EXISTS "leaderboard_fake_users" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "name" TEXT NOT NULL,
  "correct_answers" INTEGER NOT NULL DEFAULT 0,
  "avatar" TEXT,
  "created_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE INDEX IF NOT EXISTS "leaderboard_fake_users_correct_idx" ON "leaderboard_fake_users" ("correct_answers");

