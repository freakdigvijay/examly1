CREATE TABLE `app_stats` (
	`id` integer PRIMARY KEY,
	`total_questions` integer DEFAULT 0 NOT NULL,
	`total_users` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "app_stats_single_row_check" CHECK("id" = 1)
);
