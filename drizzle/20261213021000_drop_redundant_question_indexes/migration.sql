DROP INDEX IF EXISTS `idx_questions_numeric_lookup`;--> statement-breakpoint
DROP INDEX IF EXISTS `idx_questions_id_lookup`;--> statement-breakpoint
DROP INDEX IF EXISTS `questions_subject_seq_idx`;--> statement-breakpoint
DROP INDEX IF EXISTS `idx_questions_subject_seq_v2`;--> statement-breakpoint
DROP INDEX IF EXISTS `idx_questions_topic_seq_v2`;--> statement-breakpoint
DROP INDEX IF EXISTS `idx_questions_global_seq`;--> statement-breakpoint
DROP INDEX IF EXISTS `questions_active_deleted_seq_idx`;--> statement-breakpoint
DROP INDEX IF EXISTS `questions_updated_at_idx`;--> statement-breakpoint
DROP INDEX IF EXISTS `questions_seq_idx`;--> statement-breakpoint
DROP INDEX IF EXISTS `questions_subject_idx`;--> statement-breakpoint
DROP INDEX IF EXISTS `questions_topic_idx`;--> statement-breakpoint
DROP INDEX IF EXISTS `questions_active_deleted_idx`;--> statement-breakpoint
DROP INDEX IF EXISTS `questions_deleted_idx`;--> statement-breakpoint
DROP INDEX IF EXISTS `questions_deleted_updated_idx`;--> statement-breakpoint
DROP INDEX IF EXISTS `questions_subject_seq_v3_idx`;--> statement-breakpoint
DROP INDEX IF EXISTS `questions_global_seq_v2_idx`;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_questions_subject_seq_all` ON `questions` (`subject_id`,`deleted`,`active`,`subject_seq`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_questions_global_seq_all` ON `questions` (`deleted`,`active`,`global_seq`);
