-- Migration 005: Configurable negative marking ratios (0, 0.25, 0.33, 0.5, 1.0)
-- Apply on Cloudflare D1 via:
--   npx wrangler d1 execute allindiamocktest-db --remote --file=./src/db/migrations/005_d1_negative_marking_ratio.sql

ALTER TABLE "test_attempts" ADD COLUMN "negative_mark_ratio" REAL NOT NULL DEFAULT 0.25;
ALTER TABLE "system_settings" ADD COLUMN "default_negative_mark_ratio" REAL NOT NULL DEFAULT 0.25;
ALTER TABLE "mock_tests" ADD COLUMN "negative_mark_ratio" REAL NOT NULL DEFAULT 0.25;

UPDATE "test_attempts"
SET "negative_mark_ratio" = CASE WHEN "negative_marking" = 0 THEN 0 ELSE 0.25 END;

UPDATE "system_settings"
SET "default_negative_mark_ratio" = CASE WHEN "default_negative_marking" = 0 THEN 0 ELSE 0.25 END;

UPDATE "mock_tests"
SET "negative_mark_ratio" = CASE WHEN "negative_marking" = 0 THEN 0 ELSE 0.25 END;
