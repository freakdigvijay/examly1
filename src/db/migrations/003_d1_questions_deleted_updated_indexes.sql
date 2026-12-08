-- Cloudflare D1 Incremental Index Migration for questions(deleted, updated_at) & GROUP BY aggregate stats
-- Apply to remote D1 via:
--   npx wrangler d1 execute allindiamocktest-db --remote --file=./src/db/migrations/003_d1_questions_deleted_updated_indexes.sql

CREATE INDEX IF NOT EXISTS "questions_deleted_idx" ON "questions" ("deleted");
CREATE INDEX IF NOT EXISTS "questions_updated_at_idx" ON "questions" ("updated_at" DESC);
CREATE INDEX IF NOT EXISTS "questions_deleted_updated_idx" ON "questions" ("deleted", "updated_at" DESC);
CREATE INDEX IF NOT EXISTS "questions_deleted_exam_subject_active_idx" ON "questions" ("deleted", "exam_id", "subject_id", "active");
