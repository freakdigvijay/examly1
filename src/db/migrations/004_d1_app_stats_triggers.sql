-- Cloudflare D1 Migration: Single-row app_stats table, initial seed, and automatic triggers
-- Eliminates full-table COUNT(*) scans on questions and users.
-- Apply to remote D1 via:
--   npx wrangler d1 execute allindiamocktest-db --remote --file=./src/db/migrations/004_d1_app_stats_triggers.sql

CREATE TABLE IF NOT EXISTS "app_stats" (
  "id" INTEGER PRIMARY KEY NOT NULL CHECK ("id" = 1),
  "total_questions" INTEGER NOT NULL DEFAULT 0,
  "total_users" INTEGER NOT NULL DEFAULT 0,
  "updated_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

-- Seed immediately with current live counts
INSERT OR REPLACE INTO "app_stats" ("id", "total_questions", "total_users", "updated_at")
VALUES (
  1,
  (SELECT COUNT(*) FROM "questions" WHERE "deleted" = 0),
  (SELECT COUNT(*) FROM "users"),
  (unixepoch() * 1000)
);

-- Automatic triggers on questions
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

-- Automatic triggers on users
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
