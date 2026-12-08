CREATE INDEX `questions_deleted_idx` ON `questions` (`deleted`);--> statement-breakpoint
CREATE INDEX `questions_deleted_updated_idx` ON `questions` (`deleted`,`updated_at`);--> statement-breakpoint
CREATE INDEX `questions_deleted_exam_subject_active_idx` ON `questions` (`deleted`,`exam_id`,`subject_id`,`active`);