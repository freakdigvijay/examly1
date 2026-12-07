CREATE TABLE `ai_usage_logs` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`usage_date` text NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_ai_usage_logs_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `catalog_documents` (
	`key` text PRIMARY KEY,
	`data` text NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `exam_questions` (
	`id` text PRIMARY KEY,
	`exam_id` text NOT NULL,
	`question_id` text NOT NULL,
	`question_order` integer DEFAULT 1 NOT NULL,
	`marks_override` integer,
	`negative_marks_override` integer,
	`deleted` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `mock_tests` (
	`id` text PRIMARY KEY,
	`title` text NOT NULL,
	`description` text,
	`exam_id` text,
	`subject_ids` text NOT NULL,
	`topic_ids` text NOT NULL,
	`default_duration` integer DEFAULT 30 NOT NULL,
	`question_count` integer DEFAULT 25 NOT NULL,
	`easy_count` integer DEFAULT 8 NOT NULL,
	`medium_count` integer DEFAULT 12 NOT NULL,
	`hard_count` integer DEFAULT 5 NOT NULL,
	`negative_marking` integer DEFAULT true NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `newsletter_subscribers` (
	`id` text PRIMARY KEY,
	`email` text NOT NULL UNIQUE,
	`language` text DEFAULT 'both' NOT NULL,
	`categories` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `password_resets` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`token_hash` text NOT NULL UNIQUE,
	`expires_at` integer NOT NULL,
	`used_at` integer,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_password_resets_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `payment_orders` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`order_code` text NOT NULL UNIQUE,
	`plan_id` text NOT NULL,
	`amount_inr` integer NOT NULL,
	`currency` text DEFAULT 'INR' NOT NULL,
	`provider` text DEFAULT 'youpi_pg' NOT NULL,
	`gateway_session_id` text,
	`checkout_url` text,
	`upi_intent_url` text NOT NULL,
	`utr_number` text,
	`settlement_state` text DEFAULT 'PENDING' NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` integer NOT NULL,
	`paid_at` integer,
	CONSTRAINT `fk_payment_orders_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `payment_settings` (
	`id` text PRIMARY KEY,
	`key` text DEFAULT 'default' NOT NULL UNIQUE,
	`upi_vpa` text NOT NULL,
	`payee_name` text NOT NULL,
	`custom_qr_data_url` text,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `questions` (
	`id` text PRIMARY KEY,
	`numeric_id` integer,
	`topic_seq` integer DEFAULT 0 NOT NULL,
	`exam_id` text,
	`question_code` text,
	`subject_id` text NOT NULL,
	`topic_id` text,
	`subtopic` text,
	`content` text NOT NULL,
	`image` text,
	`type` text DEFAULT 'single' NOT NULL,
	`correct_answers` text NOT NULL,
	`explanation` text NOT NULL,
	`solution_image` text,
	`difficulty` text DEFAULT 'Medium' NOT NULL,
	`marks` integer DEFAULT 1 NOT NULL,
	`negative_marks` integer DEFAULT 0 NOT NULL,
	`language` text DEFAULT 'English' NOT NULL,
	`source` text,
	`import_sheet` text,
	`year` integer,
	`tags` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`deleted` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`token_hash` text NOT NULL UNIQUE,
	`expires_at` integer NOT NULL,
	CONSTRAINT `fk_sessions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `support_messages` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`sender_role` text DEFAULT 'student' NOT NULL,
	`sender_id` text NOT NULL,
	`sender_name` text NOT NULL,
	`message` text NOT NULL,
	`read_by_admin` integer DEFAULT false NOT NULL,
	`read_by_student` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_support_messages_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `support_threads` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL UNIQUE,
	`status` text DEFAULT 'open' NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_support_threads_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `system_settings` (
	`id` text PRIMARY KEY,
	`key` text DEFAULT 'default' NOT NULL UNIQUE,
	`default_test_duration` integer DEFAULT 30 NOT NULL,
	`default_question_count` integer DEFAULT 25 NOT NULL,
	`default_negative_marking` integer DEFAULT true NOT NULL,
	`default_difficulty` text DEFAULT 'Medium' NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `test_attempts` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`exam_id` text,
	`title` text NOT NULL,
	`mode` text DEFAULT 'practice' NOT NULL,
	`status` text DEFAULT 'completed' NOT NULL,
	`question_ids` text NOT NULL,
	`responses` text NOT NULL,
	`duration` integer DEFAULT 30 NOT NULL,
	`negative_marking` integer DEFAULT true NOT NULL,
	`score` integer DEFAULT 0 NOT NULL,
	`max_score` integer DEFAULT 0 NOT NULL,
	`correct` integer DEFAULT 0 NOT NULL,
	`incorrect` integer DEFAULT 0 NOT NULL,
	`time_spent` integer DEFAULT 0 NOT NULL,
	`started_at` integer NOT NULL,
	`completed_at` integer NOT NULL,
	CONSTRAINT `fk_test_attempts_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`email` text NOT NULL UNIQUE,
	`mobile` text UNIQUE,
	`password_hash` text NOT NULL,
	`role` text DEFAULT 'student' NOT NULL,
	`theme` text DEFAULT 'light' NOT NULL,
	`membership_tier` text DEFAULT 'free' NOT NULL,
	`membership_expires_at` integer,
	`google_id` text UNIQUE,
	`avatar` text,
	`stats` text NOT NULL,
	`bookmark_ids` text NOT NULL,
	`mistake_ids` text NOT NULL,
	`bookmark_notes` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ai_usage_user_date_idx` ON `ai_usage_logs` (`user_id`,`usage_date`);--> statement-breakpoint
CREATE INDEX `catalog_documents_updated_idx` ON `catalog_documents` (`updated_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `exam_question_unique_idx` ON `exam_questions` (`exam_id`,`question_id`);--> statement-breakpoint
CREATE INDEX `exam_questions_question_idx` ON `exam_questions` (`question_id`);--> statement-breakpoint
CREATE INDEX `exam_questions_exam_deleted_order_idx` ON `exam_questions` (`exam_id`,`deleted`,`question_order`);--> statement-breakpoint
CREATE INDEX `mock_tests_active_created_idx` ON `mock_tests` (`active`,`created_at`);--> statement-breakpoint
CREATE INDEX `mock_tests_created_at_idx` ON `mock_tests` (`created_at`);--> statement-breakpoint
CREATE INDEX `password_resets_user_idx` ON `password_resets` (`user_id`);--> statement-breakpoint
CREATE INDEX `payment_orders_user_created_idx` ON `payment_orders` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `payment_orders_utr_idx` ON `payment_orders` (`utr_number`);--> statement-breakpoint
CREATE INDEX `payment_orders_status_created_idx` ON `payment_orders` (`status`,`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `questions_numeric_id_idx` ON `questions` (`numeric_id`);--> statement-breakpoint
CREATE INDEX `questions_topic_seq_idx` ON `questions` (`topic_id`,`deleted`,`active`,`topic_seq`);--> statement-breakpoint
CREATE INDEX `questions_subject_seq_idx` ON `questions` (`subject_id`,`deleted`,`active`,`topic_seq`);--> statement-breakpoint
CREATE INDEX `questions_seq_idx` ON `questions` (`topic_seq`);--> statement-breakpoint
CREATE INDEX `questions_exam_idx` ON `questions` (`exam_id`,`deleted`,`active`);--> statement-breakpoint
CREATE INDEX `questions_subject_idx` ON `questions` (`subject_id`);--> statement-breakpoint
CREATE INDEX `questions_topic_idx` ON `questions` (`topic_id`);--> statement-breakpoint
CREATE INDEX `questions_active_deleted_idx` ON `questions` (`active`,`deleted`);--> statement-breakpoint
CREATE INDEX `questions_active_deleted_seq_idx` ON `questions` (`deleted`,`active`,`topic_seq`);--> statement-breakpoint
CREATE INDEX `questions_updated_at_idx` ON `questions` (`updated_at`);--> statement-breakpoint
CREATE INDEX `questions_deleted_active_updated_idx` ON `questions` (`deleted`,`active`,`updated_at`);--> statement-breakpoint
CREATE INDEX `questions_import_sheet_idx` ON `questions` (`import_sheet`);--> statement-breakpoint
CREATE INDEX `questions_source_idx` ON `questions` (`source`);--> statement-breakpoint
CREATE INDEX `sessions_user_idx` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `sessions_expires_idx` ON `sessions` (`expires_at`);--> statement-breakpoint
CREATE INDEX `support_messages_user_created_idx` ON `support_messages` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `support_messages_unread_admin_idx` ON `support_messages` (`sender_role`,`read_by_admin`,`created_at`);--> statement-breakpoint
CREATE INDEX `support_threads_status_updated_idx` ON `support_threads` (`status`,`updated_at`);--> statement-breakpoint
CREATE INDEX `support_threads_updated_idx` ON `support_threads` (`updated_at`);--> statement-breakpoint
CREATE INDEX `test_attempts_user_completed_idx` ON `test_attempts` (`user_id`,`completed_at`);--> statement-breakpoint
CREATE INDEX `users_role_idx` ON `users` (`role`);--> statement-breakpoint
CREATE INDEX `users_created_at_idx` ON `users` (`created_at`);