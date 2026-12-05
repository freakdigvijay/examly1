import { pgTable, uuid, text, integer, boolean, timestamp, jsonb, uniqueIndex } from "drizzle-orm/pg-core";
import { randomUUID } from "crypto";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(), email: text("email").notNull().unique(), mobile: text("mobile").unique(),
  passwordHash: text("password_hash").notNull(), role: text("role").notNull().default("student"),
  theme: text("theme").notNull().default("light"),
  membershipTier: text("membership_tier").notNull().default("free"),
  membershipExpiresAt: timestamp("membership_expires_at"),
  googleId: text("google_id").unique(), avatar: text("avatar"), createdAt: timestamp("created_at").notNull().defaultNow(),
});
export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey().defaultRandom(), userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(), expiresAt: timestamp("expires_at").notNull(),
});
export const passwordResets = pgTable("password_resets", {
  id: uuid("id").primaryKey().defaultRandom(), userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(), expiresAt: timestamp("expires_at").notNull(), usedAt: timestamp("used_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
export const examCategories = pgTable("exam_categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  slug: text("slug"),
  description: text("description"),
  active: boolean("active").notNull().default(true),
  deleted: boolean("deleted").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
export const exams = pgTable("exams", {
  id: uuid("id").primaryKey().defaultRandom(), name: text("name").notNull().unique(), slug: text("slug"), category: text("category").notNull(),
  description: text("description"), icon: text("icon").notNull().default("book"), color: text("color").notNull().default("blue"),
  active: boolean("active").notNull().default(true), deleted: boolean("deleted").notNull().default(false), createdAt: timestamp("created_at").notNull().defaultNow(),
});
export const subjects = pgTable("subjects", {
  id: text("id").primaryKey().$defaultFn(() => randomUUID()), examId: text("exam_id"),
  name: text("name").notNull(), deleted: boolean("deleted").notNull().default(false),
});
export const topics = pgTable("topics", {
  id: text("id").primaryKey().$defaultFn(() => randomUUID()), subjectId: text("subject_id").notNull(),
  name: text("name").notNull(),
  subtopics: jsonb("subtopics").$type<string[]>().notNull().default([]),
  deleted: boolean("deleted").notNull().default(false),
});
export const questions = pgTable("questions", {
  id: uuid("id").primaryKey().defaultRandom(), examId: text("exam_id"),
  questionCode: text("question_code"),
  subjectId: text("subject_id").notNull(),
  topicId: text("topic_id"),
  subtopic: text("subtopic"),
  text: text("text").notNull(), textHi: text("text_hi"), image: text("image"), type: text("type").notNull().default("single"),
  options: jsonb("options").$type<string[]>().notNull(), optionsHi: jsonb("options_hi").$type<string[]>(),
  correctAnswers: jsonb("correct_answers").$type<number[]>().notNull(),
  explanation: text("explanation").notNull(), explanationHi: text("explanation_hi"), solutionImage: text("solution_image"), difficulty: text("difficulty").notNull().default("Medium"),
  marks: integer("marks").notNull().default(1), negativeMarks: integer("negative_marks").notNull().default(0),
  language: text("language").notNull().default("English"), source: text("source"), importSheet: text("import_sheet"), year: integer("year"),
  tags: jsonb("tags").$type<string[]>().notNull().default([]), active: boolean("active").notNull().default(true), deleted: boolean("deleted").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(), updatedAt: timestamp("updated_at").notNull().defaultNow(),
});
export const examQuestions = pgTable("exam_questions", {
  id: uuid("id").primaryKey().defaultRandom(),
  examId: uuid("exam_id").notNull(),
  questionId: uuid("question_id").notNull(),
  questionOrder: integer("question_order").notNull().default(1),
  marksOverride: integer("marks_override"),
  negativeMarksOverride: integer("negative_marks_override"),
  deleted: boolean("deleted").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [uniqueIndex("exam_question_unique_idx").on(table.examId, table.questionId)]);
export const attempts = pgTable("attempts", {
  id: uuid("id").primaryKey().defaultRandom(), userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  examId: uuid("exam_id"), title: text("title").notNull(),
  mode: text("mode").notNull().default("practice"), status: text("status").notNull().default("in_progress"),
  questionIds: jsonb("question_ids").$type<string[]>().notNull(),
  responses: jsonb("responses").$type<Record<string, { selected: number[]; review: boolean; time: number }>>().notNull().default({}),
  duration: integer("duration").notNull().default(30), negativeMarking: boolean("negative_marking").notNull().default(true),
  score: integer("score"), maxScore: integer("max_score"),
  correct: integer("correct"), incorrect: integer("incorrect"), timeSpent: integer("time_spent").notNull().default(0),
  startedAt: timestamp("started_at").notNull().defaultNow(), completedAt: timestamp("completed_at"),
});
export const bookmarks = pgTable("bookmarks", {
  id: uuid("id").primaryKey().defaultRandom(), userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  questionId: uuid("question_id").notNull(),
  note: text("note"), collection: text("collection").notNull().default("Saved questions"), createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [uniqueIndex("bookmark_user_question_idx").on(table.userId, table.questionId)]);

export type ExamDateItem = { labelEn: string; labelHi: string; dateEn: string; dateHi: string };
export type VacancyRow = { postEn: string; postHi: string; count: string; eligibilityEn: string; eligibilityHi: string };
export type SyllabusSection = { stageEn: string; stageHi: string; subjects: Array<{ nameEn: string; nameHi: string; marks: string; topicsEn: string[]; topicsHi: string[] }> };

export const examPosts = pgTable("exam_posts", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug"),
  examId: uuid("exam_id"),
  category: text("category").notNull().default("latest_jobs"), // latest_jobs | admit_card | result | answer_key | syllabus
  organizationEn: text("organization_en").notNull(),
  organizationHi: text("organization_hi").notNull(),
  titleEn: text("title_en").notNull(),
  titleHi: text("title_hi").notNull(),
  summaryEn: text("summary_en").notNull(),
  summaryHi: text("summary_hi").notNull(),
  bodyEn: text("body_en").notNull(),
  bodyHi: text("body_hi").notNull(),
  vacancies: text("vacancies").notNull(),
  eligibilityEn: text("eligibility_en").notNull(),
  eligibilityHi: text("eligibility_hi").notNull(),
  applicationFeeEn: text("application_fee_en"),
  applicationFeeHi: text("application_fee_hi"),
  ageLimitEn: text("age_limit_en"),
  ageLimitHi: text("age_limit_hi"),
  selectionProcessEn: text("selection_process_en"),
  selectionProcessHi: text("selection_process_hi"),
  officialUrl: text("official_url"),
  statusBadgeEn: text("status_badge_en"),
  statusBadgeHi: text("status_badge_hi"),
  applyDeadline: text("apply_deadline").notNull(),
  examDateLabel: text("exam_date_label").notNull(),
  importantDates: jsonb("important_dates").$type<ExamDateItem[]>().notNull().default([]),
  vacancyBreakdown: jsonb("vacancy_breakdown").$type<VacancyRow[]>().notNull().default([]),
  syllabus: jsonb("syllabus").$type<SyllabusSection[]>().notNull().default([]),
  featured: boolean("featured").notNull().default(false),
  publishedAt: timestamp("published_at").notNull().defaultNow(),
});

export const newsletterSubscribers = pgTable("newsletter_subscribers", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  language: text("language").notNull().default("both"), // en | hi | both
  categories: jsonb("categories").$type<string[]>().notNull().default([]),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const paymentOrders = pgTable("payment_orders", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  orderCode: text("order_code").notNull().unique(),
  planId: text("plan_id").notNull(),
  amountInr: integer("amount_inr").notNull(),
  currency: text("currency").notNull().default("INR"),
  provider: text("provider").notNull().default("youpi_pg"),
  gatewaySessionId: text("gateway_session_id"),
  checkoutUrl: text("checkout_url"),
  upiIntentUrl: text("upi_intent_url").notNull(),
  utrNumber: text("utr_number"),
  settlementState: text("settlement_state").notNull().default("PENDING"),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  paidAt: timestamp("paid_at"),
});

export const paymentSettings = pgTable("payment_settings", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: text("key").notNull().unique().default("default"),
  upiVpa: text("upi_vpa").notNull(),
  payeeName: text("payee_name").notNull(),
  customQrDataUrl: text("custom_qr_data_url"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const systemSettings = pgTable("system_settings", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: text("key").notNull().unique().default("default"),
  defaultTestDuration: integer("default_test_duration").notNull().default(30),
  defaultQuestionCount: integer("default_question_count").notNull().default(25),
  defaultNegativeMarking: boolean("default_negative_marking").notNull().default(true),
  defaultDifficulty: text("default_difficulty").notNull().default("Medium"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const mockTests = pgTable("mock_tests", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  description: text("description"),
  examId: text("exam_id"),
  subjectIds: jsonb("subject_ids").$type<string[]>().notNull().default([]),
  topicIds: jsonb("topic_ids").$type<string[]>().notNull().default([]),
  defaultDuration: integer("default_duration").notNull().default(30),
  questionCount: integer("question_count").notNull().default(25),
  easyCount: integer("easy_count").notNull().default(8),
  mediumCount: integer("medium_count").notNull().default(12),
  hardCount: integer("hard_count").notNull().default(5),
  negativeMarking: boolean("negative_marking").notNull().default(true),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const aiUsageLogs = pgTable("ai_usage_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  usageDate: text("usage_date").notNull(),
  count: integer("count").notNull().default(0),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => [uniqueIndex("ai_usage_user_date_idx").on(table.userId, table.usageDate)]);

export const supportThreads = pgTable("support_threads", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("open"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const supportMessages = pgTable("support_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  senderRole: text("sender_role").notNull().default("student"),
  senderId: uuid("sender_id").notNull(),
  senderName: text("sender_name").notNull(),
  message: text("message").notNull(),
  readByAdmin: boolean("read_by_admin").notNull().default(false),
  readByStudent: boolean("read_by_student").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
