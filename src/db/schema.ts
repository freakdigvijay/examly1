import { sql } from "drizzle-orm";
import { sqliteTable, text, integer, real, index, uniqueIndex, check } from "drizzle-orm/sqlite-core";

export type UserStats = {
  tests_attempted: number;
  questions_solved: number;
  correct_answers: number;
  time_invested_sec: number;
  streak_days: number;
  last_active_date: string | null;
  score_sum: number;
  max_score_sum: number;
};

export type BookmarkNoteEntry = {
  note: string;
  collection: string;
  updatedAt: string;
};

export type BilingualQuestionContent = {
  en: {
    text: string;
    options: string[];
  };
  hi: {
    text: string;
    options: string[];
  } | null;
};

export type BilingualExplanation = {
  en: string;
  hi: string | null;
};

export type AttemptResponseItem = {
  selected: number[];
  review: boolean;
  time: number;
  is_correct?: boolean;
  marks_awarded?: number;
};

export const DEFAULT_USER_STATS: UserStats = {
  tests_attempted: 0,
  questions_solved: 0,
  correct_answers: 0,
  time_invested_sec: 0,
  streak_days: 0,
  last_active_date: null,
  score_sum: 0,
  max_score_sum: 0,
};

export type ExamDateItem = { labelEn: string; labelHi: string; dateEn: string; dateHi: string };
export type VacancyRow = { postEn: string; postHi: string; count: string; eligibilityEn: string; eligibilityHi: string };
export type SyllabusSection = {
  stageEn: string;
  stageHi: string;
  durationEn?: string;
  durationHi?: string;
  negativeMarkingEn?: string;
  negativeMarkingHi?: string;
  modeEn?: string;
  modeHi?: string;
  totalQuestions?: number | null;
  totalMarks?: number | null;
  subjects: Array<{
    nameEn: string;
    nameHi: string;
    questionCount?: number | null;
    totalMarks?: number | null;
    durationEn?: string;
    marks: string;
    topicsEn: string[];
    topicsHi: string[];
  }>;
};

export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    mobile: text("mobile").unique(),
    passwordHash: text("password_hash").notNull(),
    role: text("role").notNull().default("student"),
    theme: text("theme").notNull().default("light"),
    membershipTier: text("membership_tier").notNull().default("free"),
    membershipExpiresAt: integer("membership_expires_at", { mode: "timestamp_ms" }),
    googleId: text("google_id").unique(),
    avatar: text("avatar"),
    stats: text("stats", { mode: "json" }).$type<UserStats>().notNull().$defaultFn(() => ({ ...DEFAULT_USER_STATS })),
    bookmarkIds: text("bookmark_ids", { mode: "json" }).$type<number[]>().notNull().$defaultFn(() => []),
    mistakeIds: text("mistake_ids", { mode: "json" }).$type<number[]>().notNull().$defaultFn(() => []),
    bookmarkNotes: text("bookmark_notes", { mode: "json" }).$type<Record<string, BookmarkNoteEntry>>().notNull().$defaultFn(() => ({})),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [
    index("users_role_idx").on(table.role),
    index("users_created_at_idx").on(table.createdAt),
  ]
);

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    index("sessions_user_idx").on(table.userId),
    index("sessions_expires_idx").on(table.expiresAt),
  ]
);

export const passwordResets = sqliteTable(
  "password_resets",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    usedAt: integer("used_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [index("password_resets_user_idx").on(table.userId)]
);

export const questions = sqliteTable(
  "questions",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    numericId: integer("numeric_id"),
    topicSeq: integer("topic_seq").notNull().default(0),
    subjectSeq: integer("subject_seq").notNull().default(0),
    globalSeq: integer("global_seq").notNull().default(0),
    examId: text("exam_id"),
    questionCode: text("question_code"),
    subjectId: text("subject_id").notNull(),
    topicId: text("topic_id"),
    subtopic: text("subtopic"),
    content: text("content", { mode: "json" }).$type<BilingualQuestionContent>().notNull(),
    image: text("image"),
    type: text("type").notNull().default("single"),
    correctAnswers: text("correct_answers", { mode: "json" }).$type<number[]>().notNull(),
    explanation: text("explanation", { mode: "json" }).$type<BilingualExplanation>().notNull(),
    solutionImage: text("solution_image"),
    difficulty: text("difficulty").notNull().default("Medium"),
    marks: integer("marks").notNull().default(1),
    negativeMarks: integer("negative_marks").notNull().default(0),
    language: text("language").notNull().default("English"),
    source: text("source"),
    importSheet: text("import_sheet"),
    year: integer("year"),
    tags: text("tags", { mode: "json" }).$type<string[]>().notNull().$defaultFn(() => []),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    deleted: integer("deleted", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [
    uniqueIndex("questions_numeric_id_idx").on(table.numericId),
    index("questions_deleted_updated_idx").on(table.deleted, table.updatedAt),
    index("idx_questions_deleted_subject_updated").on(table.deleted, table.subjectId, table.updatedAt),
    index("questions_topic_seq_idx").on(table.topicId, table.deleted, table.active, table.topicSeq),
    index("idx_questions_subject_seq_all").on(table.subjectId, table.deleted, table.active, table.subjectSeq),
    index("idx_questions_global_seq_all").on(table.deleted, table.active, table.globalSeq),
    index("questions_exam_idx").on(table.examId, table.deleted, table.active),
    index("questions_deleted_active_updated_idx").on(table.deleted, table.active, table.updatedAt),
    index("questions_deleted_exam_subject_active_idx").on(table.deleted, table.examId, table.subjectId, table.active),
    index("questions_import_sheet_idx").on(table.deleted, table.importSheet, table.updatedAt),
    index("questions_source_idx").on(table.deleted, table.source, table.updatedAt),
  ]
);


export const examQuestions = sqliteTable(
  "exam_questions",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    examId: text("exam_id").notNull(),
    questionId: text("question_id").notNull(),
    questionOrder: integer("question_order").notNull().default(1),
    marksOverride: integer("marks_override"),
    negativeMarksOverride: integer("negative_marks_override"),
    deleted: integer("deleted", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [
    uniqueIndex("exam_question_unique_idx").on(table.examId, table.questionId),
    index("exam_questions_question_idx").on(table.questionId),
    index("exam_questions_exam_deleted_order_idx").on(table.examId, table.deleted, table.questionOrder),
  ]
);

export const testAttempts = sqliteTable(
  "test_attempts",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    examId: text("exam_id"),
    title: text("title").notNull(),
    mode: text("mode").notNull().default("practice"),
    status: text("status").notNull().default("completed"),
    questionIds: text("question_ids", { mode: "json" }).$type<string[]>().notNull(),
    responses: text("responses", { mode: "json" }).$type<Record<string, AttemptResponseItem>>().notNull().$defaultFn(() => ({})),
    duration: integer("duration").notNull().default(30),
    negativeMarking: integer("negative_marking", { mode: "boolean" }).notNull().default(true),
    negativeMarkRatio: real("negative_mark_ratio").notNull().default(0.25),
    score: real("score").notNull().default(0),
    maxScore: real("max_score").notNull().default(0),
    correct: integer("correct").notNull().default(0),
    incorrect: integer("incorrect").notNull().default(0),
    timeSpent: integer("time_spent").notNull().default(0),
    startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
    completedAt: integer("completed_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [index("test_attempts_user_completed_idx").on(table.userId, table.completedAt)
]
);

export const newsletterSubscribers = sqliteTable("newsletter_subscribers", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  email: text("email").notNull().unique(),
  language: text("language").notNull().default("both"),
  categories: text("categories", { mode: "json" }).$type<string[]>().notNull().$defaultFn(() => []),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const paymentOrders = sqliteTable(
  "payment_orders",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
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
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
    paidAt: integer("paid_at", { mode: "timestamp_ms" }),
  },
  (table) => [
    index("payment_orders_user_created_idx").on(table.userId, table.createdAt),
    index("payment_orders_utr_idx").on(table.utrNumber),
    index("payment_orders_status_created_idx").on(table.status, table.createdAt),
  ]
);

export const paymentSettings = sqliteTable("payment_settings", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  key: text("key").notNull().unique().default("default"),
  upiVpa: text("upi_vpa").notNull(),
  payeeName: text("payee_name").notNull(),
  customQrDataUrl: text("custom_qr_data_url"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const systemSettings = sqliteTable("system_settings", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  key: text("key").notNull().unique().default("default"),
  defaultTestDuration: integer("default_test_duration").notNull().default(30),
  defaultQuestionCount: integer("default_question_count").notNull().default(25),
  defaultNegativeMarking: integer("default_negative_marking", { mode: "boolean" }).notNull().default(true),
  defaultNegativeMarkRatio: real("default_negative_mark_ratio").notNull().default(0.25),
  defaultDifficulty: text("default_difficulty").notNull().default("Medium"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const mockTests = sqliteTable(
  "mock_tests",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    title: text("title").notNull(),
    description: text("description"),
    examId: text("exam_id"),
    subjectIds: text("subject_ids", { mode: "json" }).$type<string[]>().notNull().$defaultFn(() => []),
    topicIds: text("topic_ids", { mode: "json" }).$type<string[]>().notNull().$defaultFn(() => []),
    defaultDuration: integer("default_duration").notNull().default(30),
    questionCount: integer("question_count").notNull().default(25),
    easyCount: integer("easy_count").notNull().default(8),
    mediumCount: integer("medium_count").notNull().default(12),
    hardCount: integer("hard_count").notNull().default(5),
    negativeMarking: integer("negative_marking", { mode: "boolean" }).notNull().default(true),
    negativeMarkRatio: real("negative_mark_ratio").notNull().default(0.25),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [
    index("mock_tests_active_created_idx").on(table.active, table.createdAt),
    index("mock_tests_created_at_idx").on(table.createdAt),
  ]
);

export const aiUsageLogs = sqliteTable(
  "ai_usage_logs",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    usageDate: text("usage_date").notNull(),
    count: integer("count").notNull().default(0),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [uniqueIndex("ai_usage_user_date_idx").on(table.userId, table.usageDate)]
);

export const supportThreads = sqliteTable(
  "support_threads",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("open"),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [
    index("support_threads_status_updated_idx").on(table.status, table.updatedAt),
    index("support_threads_updated_idx").on(table.updatedAt),
  ]
);

export const supportMessages = sqliteTable(
  "support_messages",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    senderRole: text("sender_role").notNull().default("student"),
    senderId: text("sender_id").notNull(),
    senderName: text("sender_name").notNull(),
    message: text("message").notNull(),
    readByAdmin: integer("read_by_admin", { mode: "boolean" }).notNull().default(false),
    readByStudent: integer("read_by_student", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [
    index("support_messages_user_created_idx").on(table.userId, table.createdAt),
    index("support_messages_unread_admin_idx").on(table.senderRole, table.readByAdmin, table.createdAt),
  ]
);

export const catalogDocuments = sqliteTable(
  "catalog_documents",
  {
    key: text("key").primaryKey(),
    data: text("data", { mode: "json" }).$type<unknown>().notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [index("catalog_documents_updated_idx").on(table.updatedAt)]
);

export const appStats = sqliteTable(
  "app_stats",
  {
    id: integer("id").primaryKey(),
    totalQuestions: integer("total_questions").notNull().default(0),
    totalUsers: integer("total_users").notNull().default(0),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [check("app_stats_single_row_check", sql`${table.id} = 1`)]
);

export const leaderboardFakeUsers = sqliteTable(
  "leaderboard_fake_users",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    name: text("name").notNull(),
    correctAnswers: integer("correct_answers").notNull().default(0),
    avatar: text("avatar"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [index("leaderboard_fake_users_correct_idx").on(table.correctAnswers)]
);



