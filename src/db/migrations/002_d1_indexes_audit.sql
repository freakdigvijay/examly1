-- Cloudflare D1 Incremental Index Migration (Safe / Idempotent)
-- Paste into Cloudflare D1 Console or apply via:
--   npx wrangler d1 execute allindiamocktest-db --remote --file=./src/db/migrations/002_d1_indexes_audit.sql

CREATE INDEX IF NOT EXISTS "users_role_idx" ON "users" ("role");
CREATE INDEX IF NOT EXISTS "users_created_at_idx" ON "users" ("created_at" DESC);

CREATE INDEX IF NOT EXISTS "password_resets_user_idx" ON "password_resets" ("user_id");

CREATE UNIQUE INDEX IF NOT EXISTS "questions_numeric_id_idx" ON "questions" ("numeric_id");
CREATE INDEX IF NOT EXISTS "questions_topic_seq_idx" ON "questions" ("topic_id", "deleted", "active", "topic_seq");
CREATE INDEX IF NOT EXISTS "questions_subject_seq_idx" ON "questions" ("subject_id", "deleted", "active", "topic_seq");
CREATE INDEX IF NOT EXISTS "questions_seq_idx" ON "questions" ("topic_seq");
CREATE INDEX IF NOT EXISTS "questions_exam_idx" ON "questions" ("exam_id", "deleted", "active");
CREATE INDEX IF NOT EXISTS "questions_subject_idx" ON "questions" ("subject_id");
CREATE INDEX IF NOT EXISTS "questions_topic_idx" ON "questions" ("topic_id");
CREATE INDEX IF NOT EXISTS "questions_active_deleted_idx" ON "questions" ("active", "deleted");
CREATE INDEX IF NOT EXISTS "questions_active_deleted_seq_idx" ON "questions" ("deleted", "active", "topic_seq");
CREATE INDEX IF NOT EXISTS "questions_updated_at_idx" ON "questions" ("updated_at" DESC);
CREATE INDEX IF NOT EXISTS "questions_deleted_active_updated_idx" ON "questions" ("deleted", "active", "updated_at" DESC);
CREATE INDEX IF NOT EXISTS "questions_import_sheet_idx" ON "questions" ("import_sheet");
CREATE INDEX IF NOT EXISTS "questions_source_idx" ON "questions" ("source");

CREATE INDEX IF NOT EXISTS "exam_questions_question_idx" ON "exam_questions" ("question_id");
CREATE INDEX IF NOT EXISTS "exam_questions_exam_deleted_order_idx" ON "exam_questions" ("exam_id", "deleted", "question_order");

CREATE INDEX IF NOT EXISTS "payment_orders_status_created_idx" ON "payment_orders" ("status", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "mock_tests_active_created_idx" ON "mock_tests" ("active", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "mock_tests_created_at_idx" ON "mock_tests" ("created_at" DESC);

CREATE INDEX IF NOT EXISTS "support_threads_status_updated_idx" ON "support_threads" ("status", "updated_at" DESC);
CREATE INDEX IF NOT EXISTS "support_threads_updated_idx" ON "support_threads" ("updated_at" DESC);

CREATE INDEX IF NOT EXISTS "support_messages_unread_admin_idx" ON "support_messages" ("sender_role", "read_by_admin", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "catalog_documents_updated_idx" ON "catalog_documents" ("updated_at" DESC);
