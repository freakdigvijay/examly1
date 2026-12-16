import { randomUUID } from "crypto";
import { revalidateTag, unstable_cache } from "next/cache";
import { db, getD1Binding, getD1BindingAsync, isD1Configured, unwrapD1RowLimitError } from "@/db";
import {
  DEFAULT_USER_STATS,
  appStats,
  catalogDocuments,
  examQuestions,
  leaderboardFakeUsers,
  questions,
  testAttempts,
  users,
  type AttemptResponseItem,
  type BilingualExplanation,
  type BilingualQuestionContent,
  type BookmarkNoteEntry,
  type UserStats,
} from "@/db/schema";
import { and, asc, desc, eq, inArray, isNull, ne, or, sql, type SQL } from "drizzle-orm";
import { intIdToStaticQuestionId, questionIdToIntId } from "@/lib/question-ids";
import { getStaticAllQuestions } from "@/lib/static-data";
import { ensureSeed } from "@/lib/seed";

async function runD1WithSeedRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    const guardErr = unwrapD1RowLimitError(err);
    if (guardErr) throw guardErr;
    if (isD1Configured()) {
      await ensureSeed();
      return await fn();
    }
    throw err;
  }
}

export type QuestionLike = {
  id: string;
  numericId?: number | null;
  topicSeq?: number;
  examId: string | null;
  questionCode?: string | null;
  subjectId: string;
  topicId: string | null;
  subtopic?: string | null;
  text: string;
  textHi: string | null;
  image: string | null;
  solutionImage?: string | null;
  type: string;
  options: string[];
  optionsHi: string[] | null;
  correctAnswers: number[];
  explanation: string;
  explanationHi: string | null;
  difficulty: string;
  marks: number;
  negativeMarks: number;
  language: string;
  source?: string | null;
  importSheet?: string | null;
  tags?: string[];
  year: number | null;
  active?: boolean;
  deleted?: boolean;
  createdAt?: Date | string | null;
  updatedAt?: Date | string | null;
};

export type DashboardSummary = {
  totalTests: number;
  totalQuestions: number;
  accuracy: number;
  averageScore: number;
  studyMinutes: number;
  streak: number;
};

export type DashboardAttemptRow = {
  id: string;
  userId: string;
  examId: string | null;
  title: string;
  mode: string;
  status: string;
  questionIds: string[];
  responses: Record<string, AttemptResponseItem>;
  duration: number;
  negativeMarking: boolean;
  negativeMarkRatio?: number;
  score: number;
  maxScore: number;
  correct: number;
  incorrect: number;
  timeSpent: number;
  startedAt: Date | string;
  completedAt: Date | string;
};

export function defaultUserStats(): UserStats {
  return { ...DEFAULT_USER_STATS };
}

export function normalizeUserStats(raw: unknown): UserStats {
  if (!raw || typeof raw !== "object") return defaultUserStats();
  const obj = raw as Record<string, unknown>;
  return {
    tests_attempted: Math.max(0, Number(obj.tests_attempted) || 0),
    questions_solved: Math.max(0, Number(obj.questions_solved) || 0),
    correct_answers: Math.max(0, Number(obj.correct_answers) || 0),
    time_invested_sec: Math.max(0, Number(obj.time_invested_sec) || 0),
    streak_days: Math.max(0, Number(obj.streak_days) || 0),
    last_active_date: typeof obj.last_active_date === "string" ? obj.last_active_date : null,
    score_sum: Number(obj.score_sum) || 0,
    max_score_sum: Math.max(0, Number(obj.max_score_sum) || 0),
  };
}

export function userStatsToSummary(stats: UserStats): DashboardSummary {
  const accuracy =
    stats.questions_solved > 0
      ? Math.round((stats.correct_answers / stats.questions_solved) * 100)
      : 0;
  const averageScore =
    stats.max_score_sum > 0
      ? Math.max(0, Math.round((stats.score_sum / stats.max_score_sum) * 100))
      : 0;
  return {
    totalTests: stats.tests_attempted,
    totalQuestions: stats.questions_solved,
    accuracy,
    averageScore,
    studyMinutes: Math.round(stats.time_invested_sec / 60),
    streak: stats.streak_days,
  };
}

export function rowToQuestionLike(row: typeof questions.$inferSelect): QuestionLike {
  const content = (row.content ?? { en: { text: "", options: [] }, hi: null }) as BilingualQuestionContent;
  const expl = (row.explanation ?? { en: "See solution key.", hi: null }) as BilingualExplanation;
  return {
    id: row.id,
    numericId: row.numericId,
    topicSeq: row.topicSeq ?? 0,
    examId: row.examId ?? null,
    questionCode: row.questionCode || `QB-${row.id.slice(0, 6).toUpperCase()}`,
    subjectId: row.subjectId,
    topicId: row.topicId ?? null,
    subtopic: row.subtopic ?? null,
    text: content.en?.text ?? "",
    textHi: content.hi?.text ? content.hi.text : null,
    image: row.image ?? null,
    solutionImage: row.solutionImage ?? null,
    type: row.type,
    options: Array.isArray(content.en?.options) ? content.en.options : [],
    optionsHi: Array.isArray(content.hi?.options) && content.hi.options.length ? content.hi.options : null,
    correctAnswers: Array.isArray(row.correctAnswers) ? row.correctAnswers : [0],
    explanation: expl.en || "See solution key.",
    explanationHi: expl.hi ?? null,
    difficulty: row.difficulty,
    marks: row.marks,
    negativeMarks: row.negativeMarks,
    language: row.language,
    source: row.source ?? null,
    importSheet: row.importSheet ?? null,
    tags: Array.isArray(row.tags) ? row.tags : [],
    year: row.year ?? null,
    active: row.active,
    deleted: row.deleted,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function questionInputToJsonbColumns(input: {
  text: string;
  textHi?: string | null;
  options: string[];
  optionsHi?: string[] | null;
  explanation: string;
  explanationHi?: string | null;
}): {
  content: BilingualQuestionContent;
  explanation: BilingualExplanation;
} {
  const cleanTextHi = input.textHi ? String(input.textHi).trim() : "";
  const cleanOptsHi =
    Array.isArray(input.optionsHi) && input.optionsHi.length === input.options.length
      ? input.optionsHi.map((o) => String(o ?? "").trim())
      : null;

  return {
    content: {
      en: {
        text: input.text,
        options: input.options,
      },
      hi: cleanTextHi || cleanOptsHi
        ? {
            text: cleanTextHi || input.text,
            options: cleanOptsHi ?? [...input.options],
          }
        : null,
    },
    explanation: {
      en: input.explanation || "See solution key.",
      hi: input.explanationHi ? String(input.explanationHi).trim() || null : null,
    },
  };
}

/**
 * Fetches the authenticated user's pre-aggregated dashboard record (stats JSON + bookmark_ids/mistake_ids)
 * and recent test_attempts in a single Cloudflare D1 `db.batch` roundtrip.
 */
export async function fetchUserDashboard(
  userId: string,
  preloadedUser?: Pick<typeof users.$inferSelect, "stats" | "bookmarkIds" | "mistakeIds" | "bookmarkNotes"> | null
): Promise<{
  stats: UserStats;
  summary: DashboardSummary;
  bookmarkIds: number[];
  mistakeIds: number[];
  bookmarkNotes: Record<string, BookmarkNoteEntry>;
  recentAttempts: DashboardAttemptRow[];
}> {
  let u:
    | {
        stats: UserStats;
        bookmarkIds: number[];
        mistakeIds: number[];
        bookmarkNotes: Record<string, BookmarkNoteEntry>;
      }
    | undefined;
  let recentRows: DashboardAttemptRow[];

  if (preloadedUser) {
    u = preloadedUser;
    recentRows = await db
      .select()
      .from(testAttempts)
      .where(eq(testAttempts.userId, userId))
      .orderBy(desc(testAttempts.completedAt))
      .limit(20);
  } else {
    const [userRows, attemptRows] = await db.batch([
      db
        .select({
          stats: users.stats,
          bookmarkIds: users.bookmarkIds,
          mistakeIds: users.mistakeIds,
          bookmarkNotes: users.bookmarkNotes,
        })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1),
      db
        .select()
        .from(testAttempts)
        .where(eq(testAttempts.userId, userId))
        .orderBy(desc(testAttempts.completedAt))
        .limit(20),
    ]);
    u = userRows[0];
    recentRows = attemptRows;
  }

  const stats = normalizeUserStats(u?.stats);
  const bookmarkIds = Array.isArray(u?.bookmarkIds)
    ? u.bookmarkIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)
    : [];
  const mistakeIds = Array.isArray(u?.mistakeIds)
    ? u.mistakeIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)
    : [];
  const bookmarkNotes =
    u?.bookmarkNotes && typeof u.bookmarkNotes === "object"
      ? (u.bookmarkNotes as Record<string, BookmarkNoteEntry>)
      : {};

  return {
    stats,
    summary: userStatsToSummary(stats),
    bookmarkIds,
    mistakeIds,
    bookmarkNotes,
    recentAttempts: recentRows,
  };
}

export type GradingQuestionInput = {
  id: string;
  numericId?: number | null;
  options?: string[];
  correctAnswers: number[];
  marks: number;
  negativeMarks: number;
  active?: boolean;
  deleted?: boolean;
};

export type GradeQuestionsInput = {
  attemptId?: string | null;
  userId?: string;
  examId: string | null;
  title: string;
  mode: string;
  duration: number;
  negativeMarking?: boolean;
  negativeMarkRatio?: number;
  startedAtIso?: string | null;
  timeSpentSeconds?: number | null;
  selectedQuestions: GradingQuestionInput[];
  incomingResponses: Record<string, { selected?: unknown; review?: unknown; time?: unknown }>;
};

export type GradedTestSummary = {
  questionIds: string[];
  responses: Record<string, AttemptResponseItem>;
  score: number;
  maxScore: number;
  correct: number;
  incorrect: number;
  solvedCount: number;
  timeSpent: number;
  startedAt: Date;
  completedAt: Date;
  negativeMarking: boolean;
  negativeMarkRatio: number;
  negativePenalty: number;
  wrongIntIds: number[];
  correctedIntIds: number[];
};

export function gradeQuestionsInMemory(input: GradeQuestionsInput): GradedTestSummary {
  const ratio =
    input.negativeMarkRatio !== undefined
      ? Math.min(2, Math.max(0, Math.round(Number(input.negativeMarkRatio) * 100) / 100))
      : input.negativeMarking === false
        ? 0
        : 0.25;
  const negativeMarking = ratio > 0;

  const responses: Record<string, AttemptResponseItem> = {};
  const questionIds = input.selectedQuestions.map((q) => q.id);
  let score = 0;
  let maxScore = 0;
  let correct = 0;
  let incorrect = 0;
  let solvedCount = 0;
  let accumulatedQSeconds = 0;
  let totalPenalty = 0;

  const wrongIntIds: number[] = [];
  const correctedIntIds: number[] = [];

  for (const q of input.selectedQuestions) {
    const baseMarks = Math.max(1, Number(q.marks) || 1);
    maxScore += baseMarks;
    const r = input.incomingResponses[q.id];
    const maxOptionIndex = Array.isArray(q.options) && q.options.length > 0 ? q.options.length : 10;
    const selected = Array.isArray(r?.selected)
      ? r.selected
          .map(Number)
          .filter((n) => Number.isInteger(n) && n >= 0 && n < maxOptionIndex)
      : [];
    const qTime = Math.max(0, Math.min(100000, Math.round(Number(r?.time) || 0)));
    accumulatedQSeconds += qTime;

    let isCorrect: boolean | undefined;
    let marksAwarded = 0;

    if (selected.length > 0) {
      solvedCount++;
      isCorrect =
        JSON.stringify([...selected].sort((a, b) => a - b)) ===
        JSON.stringify([...q.correctAnswers].sort((a, b) => a - b));
      const intId = questionIdToIntId(q.id, q.numericId);
      if (isCorrect) {
        correct++;
        marksAwarded = baseMarks;
        score += marksAwarded;
        correctedIntIds.push(intId);
      } else {
        incorrect++;
        const penalty = negativeMarking ? Number((baseMarks * ratio).toFixed(2)) : 0;
        marksAwarded = penalty > 0 ? -penalty : 0;
        score -= penalty;
        totalPenalty += penalty;
        wrongIntIds.push(intId);
      }
    }

    responses[q.id] = {
      selected,
      review: Boolean(r?.review),
      time: qTime,
      ...(isCorrect !== undefined ? { is_correct: isCorrect, marks_awarded: marksAwarded } : {}),
    };
  }

  const now = new Date();
  const parsedStart = input.startedAtIso ? new Date(input.startedAtIso) : now;
  const startedAt = Number.isNaN(parsedStart.getTime()) ? now : parsedStart;
  const elapsedFromClock = Math.max(1, Math.round((now.getTime() - startedAt.getTime()) / 1000));
  const explicitSpent = Number(input.timeSpentSeconds);
  const timeSpent =
    Number.isFinite(explicitSpent) && explicitSpent > 0
      ? Math.min(21600, Math.round(explicitSpent))
      : Math.max(1, accumulatedQSeconds || elapsedFromClock);

  return {
    questionIds,
    responses,
    score: Number(score.toFixed(2)),
    maxScore: Number(maxScore.toFixed(2)),
    correct,
    incorrect,
    solvedCount,
    timeSpent,
    startedAt,
    completedAt: now,
    negativeMarking,
    negativeMarkRatio: ratio,
    negativePenalty: Number(totalPenalty.toFixed(2)),
    wrongIntIds,
    correctedIntIds,
  };
}

export type SubmitTestInput = {
  userId: string;
  attemptId?: string | null;
  examId: string | null;
  title: string;
  mode: string;
  duration: number;
  negativeMarking: boolean;
  negativeMarkRatio?: number;
  startedAtIso?: string | null;
  timeSpentSeconds?: number | null;
  selectedQuestions: GradingQuestionInput[];
  incomingResponses: Record<string, { selected?: unknown; review?: unknown; time?: unknown }>;
  existingUser?: {
    stats?: unknown;
    mistakeIds?: number[] | null;
  };
};

export type SubmitTestResult = {
  attempt: DashboardAttemptRow;
  stats: UserStats;
  summary: DashboardSummary;
  mistakeIds: number[];
  negativePenalty: number;
};

/**
 * Single-write atomic test submission via Cloudflare D1 `db.batch`:
 *   1. Recomputes authoritative score & per-question `responses` JSON on the server.
 *   2. Executes ONE single `INSERT INTO test_attempts` on submission (no in-progress writes).
 *   3. Atomically updates pre-aggregated `users.stats` & `users.mistake_ids` in the same D1 batch.
 */
export async function submitTestAtomically(input: SubmitTestInput): Promise<SubmitTestResult> {
  const graded = gradeQuestionsInMemory(input);

  const attemptId =
    input.attemptId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.attemptId)
      ? input.attemptId
      : randomUUID();

  const todayIso = graded.completedAt.toISOString().slice(0, 10);
  const yesterdayIso = new Date(graded.completedAt.getTime() - 86400000).toISOString().slice(0, 10);

  const uniqueWrong = Array.from(new Set(graded.wrongIntIds));
  const uniqueCorrected = Array.from(new Set(graded.correctedIntIds.filter((id) => !uniqueWrong.includes(id))));

  const cleanExamId =
    input.examId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.examId)
      ? input.examId
      : null;

  const existingUser = input.existingUser
    ? input.existingUser
    : (
        await db
          .select({ stats: users.stats, mistakeIds: users.mistakeIds })
          .from(users)
          .where(eq(users.id, input.userId))
          .limit(1)
      )[0];

  const prevStats = normalizeUserStats(existingUser?.stats);
  const nextStreak =
    prevStats.last_active_date === todayIso
      ? Math.max(1, prevStats.streak_days)
      : prevStats.last_active_date === yesterdayIso
        ? prevStats.streak_days + 1
        : 1;

  const nextStats: UserStats = {
    tests_attempted: prevStats.tests_attempted + 1,
    questions_solved: prevStats.questions_solved + graded.solvedCount,
    correct_answers: prevStats.correct_answers + graded.correct,
    time_invested_sec: prevStats.time_invested_sec + graded.timeSpent,
    streak_days: nextStreak,
    last_active_date: todayIso,
    score_sum: Number((prevStats.score_sum + graded.score).toFixed(2)),
    max_score_sum: Number((prevStats.max_score_sum + graded.maxScore).toFixed(2)),
  };

  const mistakeSet = new Set<number>(Array.isArray(existingUser?.mistakeIds) ? existingUser.mistakeIds : []);
  for (const id of uniqueWrong) mistakeSet.add(id);
  for (const id of uniqueCorrected) mistakeSet.delete(id);
  const nextMistakeIds = Array.from(mistakeSet).sort((a, b) => a - b);

  const [insertedRows] = await db.batch([
    db
      .insert(testAttempts)
      .values({
        id: attemptId,
        userId: input.userId,
        examId: cleanExamId,
        title: input.title.slice(0, 140),
        mode: input.mode.slice(0, 40),
        status: "completed",
        questionIds: graded.questionIds,
        responses: graded.responses,
        duration: Math.max(0, Math.round(input.duration)),
        negativeMarking: graded.negativeMarking,
        negativeMarkRatio: graded.negativeMarkRatio,
        score: graded.score,
        maxScore: graded.maxScore,
        correct: graded.correct,
        incorrect: graded.incorrect,
        timeSpent: graded.timeSpent,
        startedAt: graded.startedAt,
        completedAt: graded.completedAt,
      })
      .onConflictDoUpdate({
        target: testAttempts.id,
        set: {
          responses: graded.responses,
          score: graded.score,
          maxScore: graded.maxScore,
          correct: graded.correct,
          incorrect: graded.incorrect,
          timeSpent: graded.timeSpent,
          negativeMarking: graded.negativeMarking,
          negativeMarkRatio: graded.negativeMarkRatio,
          status: "completed",
          completedAt: graded.completedAt,
        },
      })
      .returning(),
    db
      .update(users)
      .set({
        stats: nextStats,
        mistakeIds: nextMistakeIds,
      })
      .where(eq(users.id, input.userId)),
  ]);

  const inserted = insertedRows[0];
  return {
    attempt: {
      ...(inserted ?? {
        id: attemptId,
        userId: input.userId,
        examId: cleanExamId,
        title: input.title.slice(0, 140),
        mode: input.mode.slice(0, 40),
        status: "completed",
        questionIds: graded.questionIds,
        responses: graded.responses,
        duration: Math.max(0, Math.round(input.duration)),
        negativeMarking: graded.negativeMarking,
        negativeMarkRatio: graded.negativeMarkRatio,
        score: graded.score,
        maxScore: graded.maxScore,
        correct: graded.correct,
        incorrect: graded.incorrect,
        timeSpent: graded.timeSpent,
      }),
      startedAt: graded.startedAt.toISOString(),
      completedAt: graded.completedAt.toISOString(),
    },
    stats: nextStats,
    summary: userStatsToSummary(nextStats),
    mistakeIds: nextMistakeIds,
    negativePenalty: graded.negativePenalty,
  };
}

export async function toggleUserBookmark(params: {
  userId: string;
  questionIntId: number;
  note?: string | null;
  collection?: string;
}): Promise<{ saved: boolean; bookmarkIds: number[] }> {
  const { userId, questionIntId, note, collection = "Saved questions" } = params;
  const key = String(questionIntId);

  const [u] = await db
    .select({ bookmarkIds: users.bookmarkIds, bookmarkNotes: users.bookmarkNotes })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  const currentIds = Array.isArray(u?.bookmarkIds) ? u.bookmarkIds.map(Number) : [];
  const currentNotes = { ...((u?.bookmarkNotes as Record<string, BookmarkNoteEntry>) ?? {}) };
  const alreadySaved = currentIds.includes(questionIntId);
  const nextIds = alreadySaved
    ? currentIds.filter((id) => id !== questionIntId)
    : Array.from(new Set([questionIntId, ...currentIds]));

  if (alreadySaved) {
    delete currentNotes[key];
  } else if (note) {
    currentNotes[key] = {
      note: String(note).slice(0, 2000),
      collection: String(collection).slice(0, 100),
      updatedAt: new Date().toISOString(),
    };
  }

  await db
    .update(users)
    .set({ bookmarkIds: nextIds, bookmarkNotes: currentNotes })
    .where(eq(users.id, userId));

  return { saved: !alreadySaved, bookmarkIds: nextIds };
}

export async function updateUserBookmarkNote(params: {
  userId: string;
  questionIntId: number;
  note: string;
  collection?: string;
}): Promise<void> {
  const { userId, questionIntId, note, collection = "Saved questions" } = params;
  const key = String(questionIntId);
  const entry: BookmarkNoteEntry = {
    note: note.slice(0, 2000),
    collection: collection.slice(0, 100),
    updatedAt: new Date().toISOString(),
  };

  const [u] = await db
    .select({ bookmarkIds: users.bookmarkIds, bookmarkNotes: users.bookmarkNotes })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  const currentIds = Array.isArray(u?.bookmarkIds) ? u.bookmarkIds.map(Number) : [];
  const nextIds = currentIds.includes(questionIntId) ? currentIds : [questionIntId, ...currentIds];
  const nextNotes = { ...((u?.bookmarkNotes as Record<string, BookmarkNoteEntry>) ?? {}), [key]: entry };

  await db
    .update(users)
    .set({ bookmarkIds: nextIds, bookmarkNotes: nextNotes })
    .where(eq(users.id, userId));
}

const QUESTION_SEQ_COUNTERS_KEY = "question-seq-counters";

interface QuestionSeqCountersDoc {
  globalSeq: number;
  subjectSeqs: Record<string, number>;
  topicSeqs: Record<string, number>;
  indexesCompactedV3?: boolean;
  indexesCompactedV4?: boolean;
  indexesCompactedV5?: boolean;
  updatedAt: string;
}

const COMPACT_QUESTION_INDEX_DDL: string[] = [
  `DROP INDEX IF EXISTS "idx_questions_numeric_lookup"`,
  `DROP INDEX IF EXISTS "idx_questions_id_lookup"`,
  `DROP INDEX IF EXISTS "questions_subject_seq_idx"`,
  `DROP INDEX IF EXISTS "idx_questions_subject_seq_v2"`,
  `DROP INDEX IF EXISTS "questions_subject_seq_v3_idx"`,
  `DROP INDEX IF EXISTS "idx_questions_topic_seq_v2"`,
  `DROP INDEX IF EXISTS "idx_questions_global_seq"`,
  `DROP INDEX IF EXISTS "questions_global_seq_v2_idx"`,
  `DROP INDEX IF EXISTS "questions_active_deleted_seq_idx"`,
  `DROP INDEX IF EXISTS "questions_updated_at_idx"`,
  `DROP INDEX IF EXISTS "questions_seq_idx"`,
  `DROP INDEX IF EXISTS "questions_subject_idx"`,
  `DROP INDEX IF EXISTS "questions_topic_idx"`,
  `DROP INDEX IF EXISTS "questions_active_deleted_idx"`,
  `DROP INDEX IF EXISTS "questions_deleted_idx"`,
  `DROP INDEX IF EXISTS "questions_import_sheet_idx"`,
  `DROP INDEX IF EXISTS "questions_source_idx"`,
  `CREATE INDEX IF NOT EXISTS "idx_questions_subject_seq_all" ON "questions" ("subject_id", "deleted", "active", "subject_seq")`,
  `CREATE INDEX IF NOT EXISTS "idx_questions_global_seq_all" ON "questions" ("deleted", "active", "global_seq")`,
  `CREATE INDEX IF NOT EXISTS "questions_deleted_updated_idx" ON "questions" ("deleted", "updated_at")`,
  `CREATE INDEX IF NOT EXISTS "idx_questions_deleted_subject_updated" ON "questions" ("deleted", "subject_id", "updated_at")`,
  `CREATE INDEX IF NOT EXISTS "questions_import_sheet_idx" ON "questions" ("deleted", "import_sheet", "updated_at")`,
  `CREATE INDEX IF NOT EXISTS "questions_source_idx" ON "questions" ("deleted", "source", "updated_at")`,
];

let compactIndexesDoneInIsolate = false;

/**
 * Idempotently removes legacy/redundant indexes on `questions` in live D1 databases
 * and ensures aligned sequence + admin filter/sort indexes exist once per DB version.
 */
export async function ensureCompactQuestionIndexes(skipDocRead = false): Promise<boolean> {
  if (compactIndexesDoneInIsolate) return true;
  const binding = getD1Binding();
  if (!binding) {
    compactIndexesDoneInIsolate = true;
    return true;
  }

  let existingDoc: Partial<QuestionSeqCountersDoc> | null = null;
  if (!skipDocRead) {
    try {
      const existing = await db
        .select({ data: catalogDocuments.data })
        .from(catalogDocuments)
        .where(eq(catalogDocuments.key, QUESTION_SEQ_COUNTERS_KEY))
        .limit(1);
      const raw = existing[0]?.data;
      if (raw) {
        const parsed = typeof raw === "string" ? (JSON.parse(raw) as Partial<QuestionSeqCountersDoc>) : (raw as Partial<QuestionSeqCountersDoc>);
        if (parsed && typeof parsed === "object") {
          existingDoc = parsed;
          if (parsed.indexesCompactedV5) {
            compactIndexesDoneInIsolate = true;
            return true;
          }
        }
      }
    } catch {
      // Fall through to DDL attempt
    }
  }

  try {
    const stmts = COMPACT_QUESTION_INDEX_DDL.map((ddl) => binding.prepare(ddl));
    await binding.batch(stmts);
    compactIndexesDoneInIsolate = true;
    if (!skipDocRead) {
      const nextDoc: QuestionSeqCountersDoc = {
        globalSeq: Math.max(0, Number(existingDoc?.globalSeq) || 0),
        subjectSeqs: { ...(existingDoc?.subjectSeqs ?? {}) },
        topicSeqs: { ...(existingDoc?.topicSeqs ?? {}) },
        indexesCompactedV3: true,
        indexesCompactedV4: true,
        indexesCompactedV5: true,
        updatedAt: new Date().toISOString(),
      };
      try {
        await db
          .insert(catalogDocuments)
          .values({ key: QUESTION_SEQ_COUNTERS_KEY, data: nextDoc, updatedAt: new Date() })
          .onConflictDoUpdate({
            target: catalogDocuments.key,
            set: { data: nextDoc, updatedAt: new Date() },
          });
      } catch {
        // Non-fatal
      }
    }
    return true;
  } catch (err) {
    console.warn("[data-service] Index compaction skipped:", err instanceof Error ? err.message : err);
    return false;
  }
}

/**
 * Computes the next sequential `topic_seq` value within a topic (or global un-topicked pool)
 * using the `(topic_id, deleted, active, topic_seq)` index.
 */
export async function getNextTopicSeq(topicId: string | null): Promise<number> {
  const rows = await db
    .select({
      topicSeq: questions.topicSeq,
    })
    .from(questions)
    .where(
      and(
        topicId ? eq(questions.topicId, topicId) : isNull(questions.topicId),
        eq(questions.deleted, false),
        eq(questions.active, true)
      )
    )
    .orderBy(desc(questions.topicSeq))
    .limit(1);

  return (Number(rows[0]?.topicSeq) || 0) + 1;
}

/**
 * Batches `topic_seq` max lookups across multiple topicIds using the
 * `(topic_id, deleted, active, topic_seq)` index (1 row read per missing topic).
 */
export async function getNextTopicSeqBatch(
  topicIds: Array<string | null>
): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  const uniqueNonNull = Array.from(
    new Set(topicIds.filter((t): t is string => Boolean(t && t !== "__null__")))
  );
  const needsNull = topicIds.some((t) => !t || t === "__null__");

  await Promise.all([
    ...uniqueNonNull.map(async (tid) => {
      const rows = await db
        .select({ topicSeq: questions.topicSeq })
        .from(questions)
        .where(and(eq(questions.topicId, tid), eq(questions.deleted, false), eq(questions.active, true)))
        .orderBy(desc(questions.topicSeq))
        .limit(1);
      result.set(tid, (Number(rows[0]?.topicSeq) || 0) + 1);
    }),
    ...(needsNull
      ? [
          db
            .select({ topicSeq: questions.topicSeq })
            .from(questions)
            .where(and(isNull(questions.topicId), eq(questions.deleted, false), eq(questions.active, true)))
            .orderBy(desc(questions.topicSeq))
            .limit(1)
            .then((rows) => {
              result.set("__null__", (Number(rows[0]?.topicSeq) || 0) + 1);
            }),
        ]
      : []),
  ]);

  return result;
}

/**
 * Reserves sequential `(topicSeq, subjectSeq, globalSeq)` tuples for a batch of new questions
 * using 1 cached row (`catalog_documents["question-seq-counters"]`) instead of scanning `questions`.
 * Uncached subjects/topics use 1-row indexed `ORDER BY ... DESC LIMIT 1` lookups, while
 * newly created subjects/topics start directly at 0 with 0 DB reads.
 */
export async function reserveQuestionSequences(
  items: Array<{ subjectId: string; topicId: string | null }>,
  options?: {
    knownEmptySubjectIds?: ReadonlySet<string>;
    knownEmptyTopicIds?: ReadonlySet<string>;
  }
): Promise<Array<{ topicSeq: number; subjectSeq: number; globalSeq: number }>> {
  if (!items.length) return [];

  let doc: QuestionSeqCountersDoc = {
    globalSeq: 0,
    subjectSeqs: {},
    topicSeqs: {},
    indexesCompactedV3: false,
    indexesCompactedV4: false,
    indexesCompactedV5: false,
    updatedAt: new Date().toISOString(),
  };
  let hasPersistedDoc = false;

  try {
    const existing = await db
      .select({ data: catalogDocuments.data })
      .from(catalogDocuments)
      .where(eq(catalogDocuments.key, QUESTION_SEQ_COUNTERS_KEY))
      .limit(1);
    const raw = existing[0]?.data;
    if (raw) {
      const parsed = typeof raw === "string" ? (JSON.parse(raw) as Partial<QuestionSeqCountersDoc>) : (raw as Partial<QuestionSeqCountersDoc>);
      if (parsed && typeof parsed.globalSeq === "number") {
        doc = {
          globalSeq: Math.max(0, parsed.globalSeq),
          subjectSeqs: { ...(parsed.subjectSeqs ?? {}) },
          topicSeqs: { ...(parsed.topicSeqs ?? {}) },
          indexesCompactedV3: Boolean(parsed.indexesCompactedV3),
          indexesCompactedV4: Boolean(parsed.indexesCompactedV4),
          indexesCompactedV5: Boolean(parsed.indexesCompactedV5),
          updatedAt: parsed.updatedAt ?? new Date().toISOString(),
        };
        hasPersistedDoc = true;
      }
    }
  } catch {
    // Missing table or cold store; initialize below
  }

  if (!doc.indexesCompactedV5) {
    const ok = await ensureCompactQuestionIndexes(true);
    if (ok) {
      doc.indexesCompactedV3 = true;
      doc.indexesCompactedV4 = true;
      doc.indexesCompactedV5 = true;
    }
  } else {
    compactIndexesDoneInIsolate = true;
  }

  const uniqueSubjects = Array.from(new Set(items.map((it) => it.subjectId).filter(Boolean)));
  const uniqueTopics = Array.from(new Set(items.map((it) => it.topicId ?? "__null__")));

  const missingSubjects = uniqueSubjects.filter((sid) => {
    if (options?.knownEmptySubjectIds?.has(sid)) {
      doc.subjectSeqs[sid] = doc.subjectSeqs[sid] ?? 0;
      return false;
    }
    return doc.subjectSeqs[sid] === undefined;
  });

  const missingTopics = uniqueTopics.filter((tidKey) => {
    if (tidKey !== "__null__" && options?.knownEmptyTopicIds?.has(tidKey)) {
      doc.topicSeqs[tidKey] = doc.topicSeqs[tidKey] ?? 0;
      return false;
    }
    return doc.topicSeqs[tidKey] === undefined;
  });

  const needGlobalLookup = !hasPersistedDoc;
  if (needGlobalLookup || missingSubjects.length > 0 || missingTopics.length > 0) {
    await Promise.all([
      ...(needGlobalLookup
        ? [
            db
              .select({ globalSeq: questions.globalSeq })
              .from(questions)
              .where(and(eq(questions.deleted, false), eq(questions.active, true)))
              .orderBy(desc(questions.globalSeq))
              .limit(1)
              .then((rows) => {
                doc.globalSeq = Math.max(doc.globalSeq, Number(rows[0]?.globalSeq) || 0);
              }),
          ]
        : []),
      ...missingSubjects.map(async (sid) => {
        const rows = await db
          .select({ subjectSeq: questions.subjectSeq })
          .from(questions)
          .where(and(eq(questions.subjectId, sid), eq(questions.deleted, false), eq(questions.active, true)))
          .orderBy(desc(questions.subjectSeq))
          .limit(1);
        doc.subjectSeqs[sid] = Number(rows[0]?.subjectSeq) || 0;
      }),
      ...missingTopics.map(async (tidKey) => {
        const rows = await db
          .select({ topicSeq: questions.topicSeq })
          .from(questions)
          .where(
            and(
              tidKey === "__null__" ? isNull(questions.topicId) : eq(questions.topicId, tidKey),
              eq(questions.deleted, false),
              eq(questions.active, true)
            )
          )
          .orderBy(desc(questions.topicSeq))
          .limit(1);
        doc.topicSeqs[tidKey] = Number(rows[0]?.topicSeq) || 0;
      }),
    ]);
  }

  const assigned = items.map((it) => {
    const tKey = it.topicId ?? "__null__";
    const topicSeq = (doc.topicSeqs[tKey] ?? 0) + 1;
    doc.topicSeqs[tKey] = topicSeq;

    const subjectSeq = (doc.subjectSeqs[it.subjectId] ?? 0) + 1;
    doc.subjectSeqs[it.subjectId] = subjectSeq;

    doc.globalSeq += 1;
    const globalSeq = doc.globalSeq;

    return { topicSeq, subjectSeq, globalSeq };
  });

  doc.updatedAt = new Date().toISOString();
  try {
    await db
      .insert(catalogDocuments)
      .values({ key: QUESTION_SEQ_COUNTERS_KEY, data: doc, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: catalogDocuments.key,
        set: { data: doc, updatedAt: new Date() },
      });
  } catch (err) {
    console.warn("[data-service] Unable to persist question sequence counters:", err instanceof Error ? err.message : err);
  }

  return assigned;
}

export type RandomQuestionPoolFilter = {
  examId?: string | null;
  subjectId?: string;
  subjectIds?: string[];
  topicId?: string;
  topicIds?: string[];
  difficulty?: string;
  tags?: string[];
  language?: string;
  /**
   * When true (default whenever `subjectIds` or `topicIds` are supplied),
   * reusable Question Bank items (`questions.exam_id IS NULL`) matching the
   * requested filters are included alongside `exam_id` and `exam_questions` links.
   */
  includeReusableSubjects?: boolean;
};

const QUESTION_ID_POOL_VERSION_KEY = "question-id-pool-version";
const QUESTION_ID_POOL_TTL_SECONDS = 600; // 10 minutes
const QUESTION_ID_POOL_TTL_MS = QUESTION_ID_POOL_TTL_SECONDS * 1000;
const LOCAL_ID_POOL_MAX_ENTRIES = 250;

let localPoolVersion = "v1";
let localPoolVersionUpdatedAt = 0;
const localIdPoolFallback = new Map<string, { data: unknown; expiresAt: number }>();

function makeNextPoolVersion(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function getCloudflareDefaultCache(): Cache | null {
  try {
    const cacheStorage = (globalThis as unknown as { caches?: { default?: Cache } }).caches;
    return cacheStorage?.default ?? null;
  } catch {
    return null;
  }
}

function setLocalFallbackCache(key: string, data: unknown): void {
  if (localIdPoolFallback.size >= LOCAL_ID_POOL_MAX_ENTRIES) {
    const oldestKey = localIdPoolFallback.keys().next().value;
    if (oldestKey) localIdPoolFallback.delete(oldestKey);
  }
  localIdPoolFallback.set(key, { data, expiresAt: Date.now() + QUESTION_ID_POOL_TTL_MS });
}

const getQuestionIdPoolVersionCached = unstable_cache(
  async (): Promise<string> => {
    try {
      const rows = await db
        .select({ data: catalogDocuments.data })
        .from(catalogDocuments)
        .where(eq(catalogDocuments.key, QUESTION_ID_POOL_VERSION_KEY))
        .limit(1);
      const raw = rows[0]?.data;
      if (raw) {
        const parsed = typeof raw === "string" ? (JSON.parse(raw) as { version?: unknown }) : (raw as { version?: unknown });
        if (parsed && typeof parsed.version === "string" && parsed.version.trim()) {
          return parsed.version.trim();
        }
      }
    } catch {
      // Ignore if catalog_documents is not initialized yet
    }
    return "v1";
  },
  ["question-id-pool-version-v1"],
  { revalidate: QUESTION_ID_POOL_TTL_SECONDS, tags: ["questions", "question-counts", "workspace-public"] }
);

async function getActiveQuestionPoolVersion(): Promise<string> {
  if (localPoolVersionUpdatedAt > 0 && Date.now() - localPoolVersionUpdatedAt < 15_000) {
    return localPoolVersion;
  }
  try {
    return await getQuestionIdPoolVersionCached();
  } catch {
    return localPoolVersion;
  }
}

/**
 * Pure non-mutating Fisher-Yates shuffle for in-memory random selection.
 */
export function fisherYatesShuffle<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

type NormalizedPoolFilter = {
  examId: string;
  subjectIds: string[];
  topicIds: string[];
  difficulty: string;
  tags: string[];
  language: string;
  allowReusableNullExam: boolean;
};

function normalizeRandomPoolFilter(filter: RandomQuestionPoolFilter): NormalizedPoolFilter {
  const examId = filter.examId ? String(filter.examId).trim() : "";
  const subjectIds = Array.from(
    new Set(
      [
        ...(Array.isArray(filter.subjectIds) ? filter.subjectIds : []),
        ...(filter.subjectId ? [filter.subjectId] : []),
      ]
        .map((x) => String(x || "").trim())
        .filter(Boolean)
    )
  )
    .sort()
    .slice(0, 30);

  const topicIds = Array.from(
    new Set(
      [
        ...(Array.isArray(filter.topicIds) ? filter.topicIds : []),
        ...(filter.topicId ? [filter.topicId] : []),
      ]
        .map((x) => String(x || "").trim())
        .filter(Boolean)
    )
  )
    .sort()
    .slice(0, 30);

  const rawDiff = filter.difficulty ? String(filter.difficulty).trim() : "";
  const difficulty = ["Easy", "Medium", "Hard"].includes(rawDiff) ? rawDiff : "";

  const tags = Array.from(
    new Set(
      (Array.isArray(filter.tags) ? filter.tags : [])
        .map((tg) => String(tg || "").trim().toLowerCase())
        .filter(Boolean)
    )
  )
    .sort()
    .slice(0, 15);

  const rawLang = filter.language ? String(filter.language).trim() : "";
  const language = rawLang && rawLang !== "All" && rawLang !== "Bilingual" ? rawLang : "";

  const allowReusableNullExam =
    filter.includeReusableSubjects !== undefined
      ? Boolean(filter.includeReusableSubjects)
      : subjectIds.length > 0 || topicIds.length > 0;

  return {
    examId,
    subjectIds,
    topicIds,
    difficulty,
    tags,
    language,
    allowReusableNullExam,
  };
}

function buildQuestionIdPoolWhere(norm: NormalizedPoolFilter): SQL[] {
  const conditions: SQL[] = [eq(questions.deleted, false), eq(questions.active, true)];

  if (norm.examId) {
    const activeExamMappingExpr = sql`EXISTS (SELECT 1 FROM exam_questions eq WHERE eq.exam_id = ${norm.examId} AND eq.question_id = ${questions.id} AND eq.deleted = 0)`;
    const examMatchCond = norm.allowReusableNullExam
      ? or(eq(questions.examId, norm.examId), isNull(questions.examId), activeExamMappingExpr)
      : or(eq(questions.examId, norm.examId), activeExamMappingExpr);
    if (examMatchCond) conditions.push(examMatchCond);

    conditions.push(
      sql`NOT EXISTS (SELECT 1 FROM exam_questions eqd WHERE eqd.exam_id = ${norm.examId} AND eqd.question_id = ${questions.id} AND eqd.deleted = 1)`
    );
  }

  if (norm.subjectIds.length === 1) {
    conditions.push(eq(questions.subjectId, norm.subjectIds[0]));
  } else if (norm.subjectIds.length > 1) {
    conditions.push(inArray(questions.subjectId, norm.subjectIds));
  }

  if (norm.topicIds.length === 1) {
    conditions.push(eq(questions.topicId, norm.topicIds[0]));
  } else if (norm.topicIds.length > 1) {
    conditions.push(inArray(questions.topicId, norm.topicIds));
  }

  if (norm.difficulty) {
    conditions.push(eq(questions.difficulty, norm.difficulty));
  }

  if (norm.language) {
    const langCond = or(eq(questions.language, norm.language), eq(questions.language, "Bilingual"));
    if (langCond) conditions.push(langCond);
  }

  if (norm.tags.length > 0) {
    const tagParams = sql.join(
      norm.tags.map((tg) => sql`${tg}`),
      sql`, `
    );
    conditions.push(
      sql`EXISTS (SELECT 1 FROM json_each(${questions.tags}) WHERE lower(value) IN (${tagParams}))`
    );
  }

  return conditions;
}

function sampleUniqueRandomInts(maxSeq: number, count: number): number[] {
  if (maxSeq <= 0 || count <= 0) return [];
  const sampleSize = Math.min(maxSeq, count);
  if (maxSeq <= sampleSize * 4 && maxSeq <= 2000) {
    const available = Array.from({ length: maxSeq }, (_, i) => i + 1);
    for (let i = available.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const temp = available[i];
      available[i] = available[j];
      available[j] = temp;
    }
    return available.slice(0, sampleSize);
  }
  const picked = new Set<number>();
  let guard = 0;
  while (picked.size < sampleSize && guard < sampleSize * 8) {
    picked.add(1 + Math.floor(Math.random() * maxSeq));
    guard++;
  }
  return Array.from(picked);
}

/**
 * Lightweight ID-only D1 query (`SELECT id FROM questions WHERE ...`) bounded by `limitCount + 2`
 * using `topic_seq`, `subject_seq`, or `global_seq` index lookups.
 */
export async function getCachedMatchingQuestionIds(
  filter: RandomQuestionPoolFilter,
  limitCount = 10
): Promise<string[]> {
  const norm = normalizeRandomPoolFilter(filter);
  const targetCount = Math.min(100, Math.max(1, Math.round(Number(limitCount) || 10)));
  const topicId = norm.topicIds[0] || "";
  const subjectIds = norm.subjectIds;
  const difficulty = norm.difficulty || "";
  const language = norm.language || "";

  const pickedIds = new Set<string>();

  const hasSelectiveFilter = Boolean(difficulty || language);

  if (topicId) {
    const maxSeqRows = await runD1WithSeedRetry(() =>
      db
        .select({ maxSeq: sql<number>`COALESCE(MAX(${questions.topicSeq}), 0)` })
        .from(questions)
        .where(and(eq(questions.topicId, topicId), eq(questions.deleted, false), eq(questions.active, true)))
    );
    const maxSeq = Number(maxSeqRows[0]?.maxSeq) || 0;
    const sampleCount = hasSelectiveFilter ? Math.min(40, Math.max((targetCount + 2) * 3, 24)) : targetCount + 2;
    const randSeqs = sampleUniqueRandomInts(maxSeq, sampleCount);
    if (randSeqs.length > 0) {
      const conditions: SQL[] = [
        eq(questions.topicId, topicId),
        eq(questions.deleted, false),
        eq(questions.active, true),
        inArray(questions.topicSeq, randSeqs.slice(0, 80)),
      ];
      if (difficulty) conditions.push(eq(questions.difficulty, difficulty));
      if (language) conditions.push(or(eq(questions.language, language), eq(questions.language, "Bilingual"))!);

      const rows = await runD1WithSeedRetry(() =>
        db.select({ id: questions.id }).from(questions).where(and(...conditions)).limit(targetCount + 2)
      );
      for (const r of rows) {
        if (r.id) pickedIds.add(r.id);
      }
    }
  } else if (subjectIds.length > 0) {
    const selectedSubjects = subjectIds.slice(0, 4);
    const perSubCount = Math.ceil(targetCount / selectedSubjects.length) + 2;
    const sampleCount = hasSelectiveFilter ? Math.min(40, Math.max(perSubCount * 3, 18)) : perSubCount;
    const subjectResults = await Promise.all(
      selectedSubjects.map(async (subId) => {
        const maxSeqRows = await runD1WithSeedRetry(() =>
          db
            .select({ maxSeq: sql<number>`COALESCE(MAX(${questions.subjectSeq}), 0)` })
            .from(questions)
            .where(and(eq(questions.subjectId, subId), eq(questions.deleted, false), eq(questions.active, true)))
        );
        const maxSeq = Number(maxSeqRows[0]?.maxSeq) || 0;
        const randSeqs = sampleUniqueRandomInts(maxSeq, sampleCount);
        if (!randSeqs.length) return [] as string[];

        const conditions: SQL[] = [
          eq(questions.subjectId, subId),
          eq(questions.deleted, false),
          eq(questions.active, true),
          inArray(questions.subjectSeq, randSeqs.slice(0, 80)),
        ];
        if (difficulty) conditions.push(eq(questions.difficulty, difficulty));
        if (language) conditions.push(or(eq(questions.language, language), eq(questions.language, "Bilingual"))!);

        const rows = await runD1WithSeedRetry(() =>
          db.select({ id: questions.id }).from(questions).where(and(...conditions)).limit(perSubCount)
        );
        return rows.map((r) => r.id).filter(Boolean);
      })
    );
    for (const ids of subjectResults) {
      for (const id of ids) pickedIds.add(id);
    }
  } else {
    const maxSeqRows = await runD1WithSeedRetry(() =>
      db
        .select({ maxSeq: sql<number>`COALESCE(MAX(${questions.globalSeq}), 0)` })
        .from(questions)
        .where(and(eq(questions.deleted, false), eq(questions.active, true)))
    );
    const maxSeq = Number(maxSeqRows[0]?.maxSeq) || 0;
    const sampleCount = hasSelectiveFilter ? Math.min(40, Math.max((targetCount + 2) * 3, 24)) : targetCount + 2;
    const randSeqs = sampleUniqueRandomInts(maxSeq, sampleCount);
    if (randSeqs.length > 0) {
      const conditions: SQL[] = [
        eq(questions.deleted, false),
        eq(questions.active, true),
        inArray(questions.globalSeq, randSeqs.slice(0, 80)),
      ];
      if (difficulty) conditions.push(eq(questions.difficulty, difficulty));
      if (language) conditions.push(or(eq(questions.language, language), eq(questions.language, "Bilingual"))!);

      const rows = await runD1WithSeedRetry(() =>
        db.select({ id: questions.id }).from(questions).where(and(...conditions)).limit(targetCount + 2)
      );
      for (const r of rows) {
        if (r.id) pickedIds.add(r.id);
      }
    }
  }

  // Safe fallback with limit(deficit + 2) excluding already picked IDs
  if (pickedIds.size < targetCount) {
    const deficit = targetCount - pickedIds.size;
    const excludedIds = Array.from(pickedIds).slice(0, 40);
    const conditions: SQL[] = [
      eq(questions.deleted, false),
      eq(questions.active, true),
      ...(topicId ? [eq(questions.topicId, topicId)] : subjectIds.length === 1 ? [eq(questions.subjectId, subjectIds[0])] : subjectIds.length > 1 ? [inArray(questions.subjectId, subjectIds)] : []),
      ...(excludedIds.length ? [sql`${questions.id} NOT IN (${sql.join(excludedIds.map((id) => sql`${id}`), sql`, `)})`] : []),
      ...(difficulty ? [eq(questions.difficulty, difficulty)] : []),
      ...(language ? [or(eq(questions.language, language), eq(questions.language, "Bilingual"))!] : []),
    ];

    const fallbackRows = await runD1WithSeedRetry(() =>
      db.select({ id: questions.id }).from(questions).where(and(...conditions)).limit(deficit + 2)
    );
    for (const r of fallbackRows) {
      if (r.id) pickedIds.add(r.id);
    }
  }

  return Array.from(pickedIds);
}

/**
 * Caches active & tombstoned `exam_questions` IDs for an exam in `caches.default` (10-min TTL)
 * so static bundle exam filtering does not repeat `exam_questions` scans.
 */
export async function getCachedExamLinkMeta(examId: string): Promise<{
  activeLinkedIds: string[];
  tombstonedIds: string[];
}> {
  const cleanExamId = String(examId || "").trim();
  if (!cleanExamId) return { activeLinkedIds: [], tombstonedIds: [] };

  const version = await getActiveQuestionPoolVersion();
  const cacheUrl = `https://cache.internal/d1-exam-link-meta?v=${encodeURIComponent(version)}&exam=${encodeURIComponent(cleanExamId)}`;

  const cfCache = getCloudflareDefaultCache();
  if (cfCache) {
    try {
      const hit = await cfCache.match(new Request(cacheUrl));
      if (hit) {
        const parsed = (await hit.json()) as { activeLinkedIds?: unknown; tombstonedIds?: unknown };
        if (Array.isArray(parsed?.activeLinkedIds) && Array.isArray(parsed?.tombstonedIds)) {
          return {
            activeLinkedIds: parsed.activeLinkedIds.map(String),
            tombstonedIds: parsed.tombstonedIds.map(String),
          };
        }
      }
    } catch {
      // Fall through to query D1
    }
  } else {
    const localHit = localIdPoolFallback.get(cacheUrl);
    if (localHit && localHit.expiresAt > Date.now() && localHit.data && typeof localHit.data === "object") {
      const d = localHit.data as { activeLinkedIds: string[]; tombstonedIds: string[] };
      return { activeLinkedIds: [...d.activeLinkedIds], tombstonedIds: [...d.tombstonedIds] };
    }
  }

  const rows = await runD1WithSeedRetry(() =>
    db
      .select({
        questionId: examQuestions.questionId,
        deleted: examQuestions.deleted,
      })
      .from(examQuestions)
      .where(eq(examQuestions.examId, cleanExamId))
      .limit(2000)
  );

  const activeLinkedIds: string[] = [];
  const tombstonedIds: string[] = [];
  for (const r of rows) {
    if (r.deleted) tombstonedIds.push(r.questionId);
    else activeLinkedIds.push(r.questionId);
  }
  const payload = { activeLinkedIds, tombstonedIds };

  if (cfCache) {
    try {
      await cfCache.put(
        new Request(cacheUrl),
        new Response(JSON.stringify(payload), {
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": `public, max-age=${QUESTION_ID_POOL_TTL_SECONDS}`,
          },
        })
      );
    } catch {
      // Cache write failure is non-fatal
    }
  } else {
    setLocalFallbackCache(cacheUrl, payload);
  }

  return payload;
}

/**
 * Fetches full question rows ONLY for the exact selected primary-key IDs (`WHERE id IN (...)`),
 * chunked safely below D1's 100 bound-parameter limit and preserving input order.
 * Applies `exam_questions` marks overrides when `examId` is supplied.
 */
export async function fetchQuestionsByIdsExact(
  ids: string[],
  examId?: string | null
): Promise<QuestionLike[]> {
  const uniqueIds = Array.from(new Set(ids.map((id) => String(id || "").trim()).filter(Boolean)));
  if (!uniqueIds.length) return [];

  const rowMap = new Map<string, QuestionLike>();
  for (let i = 0; i < uniqueIds.length; i += 40) {
    const chunk = uniqueIds.slice(i, i + 40);
    const rows = await runD1WithSeedRetry(() =>
      db
        .select()
        .from(questions)
        .where(and(inArray(questions.id, chunk), eq(questions.deleted, false), eq(questions.active, true)))
    );
    for (const row of rows) {
      rowMap.set(row.id, rowToQuestionLike(row));
    }
  }

  const cleanExamId = examId ? String(examId).trim() : "";
  if (cleanExamId && rowMap.size > 0) {
    const fetchedIds = Array.from(rowMap.keys());
    for (let i = 0; i < fetchedIds.length; i += 35) {
      const chunk = fetchedIds.slice(i, i + 35);
      const overrideRows = await db
        .select({
          questionId: examQuestions.questionId,
          marksOverride: examQuestions.marksOverride,
          negativeMarksOverride: examQuestions.negativeMarksOverride,
        })
        .from(examQuestions)
        .where(
          and(
            eq(examQuestions.examId, cleanExamId),
            inArray(examQuestions.questionId, chunk),
            eq(examQuestions.deleted, false)
          )
        );
      for (const ov of overrideRows) {
        const base = rowMap.get(ov.questionId);
        if (!base) continue;
        rowMap.set(ov.questionId, {
          ...base,
          marks: ov.marksOverride !== null && ov.marksOverride !== undefined ? ov.marksOverride : base.marks,
          negativeMarks:
            ov.negativeMarksOverride !== null && ov.negativeMarksOverride !== undefined
              ? ov.negativeMarksOverride
              : base.negativeMarks,
        });
      }
    }
  }

  const ordered: QuestionLike[] = [];
  for (const id of uniqueIds) {
    const item = rowMap.get(id);
    if (item) ordered.push(item);
  }
  return ordered;
}

/**
 * Implements the "Cached ID Pool + JS Shuffle + Exact PK Fetch" pattern:
 * 1. Fetches matching IDs bounded by `count + 2`.
 * 2. Shuffles IDs in memory with Fisher-Yates and slices `N`.
 * 3. Fetches ONLY those `N` full rows via `WHERE id IN (...)`.
 */
export async function pickRandomDbQuestionsCachedPool(
  filter: RandomQuestionPoolFilter,
  count = 10
): Promise<QuestionLike[]> {
  const safeCount = Math.min(100, Math.max(1, Math.round(Number(count) || 10)));
  const matchingIds = await getCachedMatchingQuestionIds(filter, safeCount);
  if (!matchingIds.length) return [];
  const selectedIds = fisherYatesShuffle(matchingIds).slice(0, safeCount);
  return fetchQuestionsByIdsExact(selectedIds, filter.examId);
}

/**
 * Single-pass full-row random question selection using `topic_seq`, `subject_seq`, or `global_seq`
 * with `IN (...)` lookups bounded by `limit + 2` (or `Math.ceil(limit / subjects.length) + 2` per subject).
 * Avoids `SELECT id` + `WHERE id IN (...)` double-reads and eliminates `limit(100)` / `limit(N * 2)` scans.
 */
export async function pickRandomDbQuestionsByTopicSeq(options: {
  examId?: string | null;
  subjectIds?: string[];
  subjectId?: string;
  fallbackSubjectIds?: string[];
  topicIds?: string[];
  topicId?: string;
  difficulty?: string;
  tags?: string[];
  excludeSubtopics?: string[];
  language?: string;
  excludeIds?: Set<string>;
  includeReusableSubjects?: boolean;
  limit?: number;
}): Promise<QuestionLike[]> {
  const targetCount = Math.min(100, Math.max(1, Math.round(Number(options.limit) || 10)));
  const topicIds = Array.from(
    new Set(
      [
        ...(Array.isArray(options.topicIds) ? options.topicIds : []),
        ...(options.topicId ? [options.topicId] : []),
      ]
        .map((x) => String(x || "").trim())
        .filter(Boolean)
    )
  );
  const subjectIds = Array.from(
    new Set(
      [
        ...(Array.isArray(options.subjectIds) ? options.subjectIds : []),
        ...(options.subjectId ? [options.subjectId] : []),
      ]
        .map((x) => String(x || "").trim())
        .filter(Boolean)
    )
  );
  const fallbackSubjectIds = Array.from(
    new Set(
      (Array.isArray(options.fallbackSubjectIds) && options.fallbackSubjectIds.length
        ? options.fallbackSubjectIds
        : subjectIds
      )
        .map((x) => String(x || "").trim())
        .filter(Boolean)
    )
  );
  const fallbackTopicIds = topicIds;
  const cleanExamId = options.examId ? String(options.examId).trim() : "";
  const difficulty =
    options.difficulty && ["Easy", "Medium", "Hard"].includes(options.difficulty)
      ? options.difficulty
      : "";
  const rawLang = options.language ? String(options.language).trim() : "";
  const language = rawLang && rawLang !== "All" && rawLang !== "Bilingual" ? rawLang : "";
  const tags = Array.from(
    new Set(
      (Array.isArray(options.tags) ? options.tags : [])
        .map((tg) => String(tg || "").trim().toLowerCase())
        .filter(Boolean)
    )
  ).slice(0, 15);
  const excludeSubtopics = Array.from(
    new Set(
      (Array.isArray(options.excludeSubtopics) ? options.excludeSubtopics : [])
        .map((st) => String(st || "").trim().toLowerCase())
        .filter(Boolean)
    )
  ).slice(0, 80);
  const excludeSubtopicSet = new Set(excludeSubtopics);
  const sqlExcludeSubtopics = excludeSubtopics.slice(0, 35);
  const excludeIds = options.excludeIds ?? new Set<string>();

  const buildSharedConditions = (): SQL[] => {
    const conds: SQL[] = [];
    if (difficulty) conds.push(eq(questions.difficulty, difficulty));
    if (language) conds.push(or(eq(questions.language, language), eq(questions.language, "Bilingual"))!);
    if (tags.length > 0) {
      const tagParams = sql.join(
        tags.map((tg) => sql`${tg}`),
        sql`, `
      );
      conds.push(sql`EXISTS (SELECT 1 FROM json_each(${questions.tags}) WHERE lower(value) IN (${tagParams}))`);
    }
    if (sqlExcludeSubtopics.length > 0) {
      const subParams = sql.join(
        sqlExcludeSubtopics.map((st) => sql`${st}`),
        sql`, `
      );
      conds.push(
        sql`(${questions.subtopic} IS NULL OR TRIM(${questions.subtopic}) = '' OR LOWER(TRIM(${questions.subtopic})) NOT IN (${subParams}))`
      );
    }
    return conds;
  };
  const sharedConds = buildSharedConditions();
  const pickedMap = new Map<string, QuestionLike>();

  const addRows = (rows: Array<typeof questions.$inferSelect>) => {
    for (const r of rows) {
      if (!r?.id || excludeIds.has(r.id)) continue;
      if (excludeSubtopicSet.size > 0) {
        const st = r.subtopic ? r.subtopic.trim().toLowerCase() : "";
        if (st && excludeSubtopicSet.has(st)) continue;
      }
      pickedMap.set(r.id, rowToQuestionLike(r));
    }
  };

  const hasSelectiveFilter = sharedConds.length > 0 || excludeSubtopicSet.size > 0;
  const maxSeqInClause = Math.max(12, 78 - sqlExcludeSubtopics.length - tags.length);

  if (topicIds.length > 0) {
    const selectedTopics = topicIds.slice(0, 4);
    const perTopicCount = Math.ceil(targetCount / selectedTopics.length) + 2;
    const sampleCount = hasSelectiveFilter ? Math.min(maxSeqInClause, Math.max(perTopicCount * 3, 18)) : Math.min(maxSeqInClause, perTopicCount);
    const topicBatches = await Promise.all(
      selectedTopics.map(async (tid) => {
        const maxSeqRows = await runD1WithSeedRetry(() =>
          db
            .select({ maxSeq: sql<number>`COALESCE(MAX(${questions.topicSeq}), 0)` })
            .from(questions)
            .where(and(eq(questions.topicId, tid), eq(questions.deleted, false), eq(questions.active, true)))
        );
        const maxSeq = Number(maxSeqRows[0]?.maxSeq) || 0;
        const randSeqs = sampleUniqueRandomInts(maxSeq, sampleCount);
        if (!randSeqs.length) return [] as Array<typeof questions.$inferSelect>;

        return runD1WithSeedRetry(() =>
          db
            .select()
            .from(questions)
            .where(
              and(
                eq(questions.topicId, tid),
                eq(questions.deleted, false),
                eq(questions.active, true),
                inArray(questions.topicSeq, randSeqs.slice(0, maxSeqInClause)),
                ...sharedConds
              )
            )
            .limit(perTopicCount)
        );
      })
    );
    for (const batch of topicBatches) addRows(batch);
  } else if (subjectIds.length > 0) {
    const selectedSubjects = subjectIds.slice(0, 4);
    const perSubCount = Math.ceil(targetCount / selectedSubjects.length) + 2;
    const sampleCount = hasSelectiveFilter ? Math.min(maxSeqInClause, Math.max(perSubCount * 3, 18)) : Math.min(maxSeqInClause, perSubCount);
    const subjectBatches = await Promise.all(
      selectedSubjects.map(async (subId) => {
        const maxSeqRows = await runD1WithSeedRetry(() =>
          db
            .select({ maxSeq: sql<number>`COALESCE(MAX(${questions.subjectSeq}), 0)` })
            .from(questions)
            .where(and(eq(questions.subjectId, subId), eq(questions.deleted, false), eq(questions.active, true)))
        );
        const maxSeq = Number(maxSeqRows[0]?.maxSeq) || 0;
        const randSeqs = sampleUniqueRandomInts(maxSeq, sampleCount);
        if (!randSeqs.length) return [] as Array<typeof questions.$inferSelect>;

        return runD1WithSeedRetry(() =>
          db
            .select()
            .from(questions)
            .where(
              and(
                eq(questions.subjectId, subId),
                eq(questions.deleted, false),
                eq(questions.active, true),
                inArray(questions.subjectSeq, randSeqs.slice(0, maxSeqInClause)),
                ...sharedConds
              )
            )
            .limit(perSubCount)
        );
      })
    );
    for (const batch of subjectBatches) addRows(batch);
  } else {
    const examGlobalConds: SQL[] = cleanExamId
      ? [or(eq(questions.examId, cleanExamId), sql`EXISTS (SELECT 1 FROM exam_questions eq WHERE eq.exam_id = ${cleanExamId} AND eq.question_id = ${questions.id} AND eq.deleted = 0)`)!]
      : [];
    const maxSeqRows = await runD1WithSeedRetry(() =>
      db
        .select({ maxSeq: sql<number>`COALESCE(MAX(${questions.globalSeq}), 0)` })
        .from(questions)
        .where(and(eq(questions.deleted, false), eq(questions.active, true)))
    );
    const maxSeq = Number(maxSeqRows[0]?.maxSeq) || 0;
    const sampleCount =
      hasSelectiveFilter || cleanExamId
        ? Math.min(maxSeqInClause, Math.max((targetCount + 2) * 3, 24))
        : Math.min(maxSeqInClause, targetCount + 2);
    const randSeqs = sampleUniqueRandomInts(maxSeq, sampleCount);
    if (randSeqs.length > 0) {
      const rows = await runD1WithSeedRetry(() =>
        db
          .select()
          .from(questions)
          .where(
            and(
              eq(questions.deleted, false),
              eq(questions.active, true),
              inArray(questions.globalSeq, randSeqs.slice(0, maxSeqInClause)),
              ...examGlobalConds,
              ...sharedConds
            )
          )
          .limit(targetCount + 2)
      );
      addRows(rows);
    }
  }

  // Safe fallback: if fewer than targetCount questions were returned, run ONE bounded query with limit(deficit + 2)
  if (pickedMap.size < targetCount) {
    const deficit = targetCount - pickedMap.size;
    const maxExcludedIds = Math.max(
      8,
      72 - sqlExcludeSubtopics.length - tags.length - fallbackTopicIds.length - fallbackSubjectIds.length
    );
    const excludedIds = Array.from(new Set([...excludeIds, ...pickedMap.keys()])).slice(0, maxExcludedIds);
    const conditions: SQL[] = [
      eq(questions.deleted, false),
      eq(questions.active, true),
      ...(fallbackTopicIds.length === 1
        ? [eq(questions.topicId, fallbackTopicIds[0])]
        : fallbackTopicIds.length > 1
          ? [inArray(questions.topicId, fallbackTopicIds)]
          : fallbackSubjectIds.length === 1
            ? [eq(questions.subjectId, fallbackSubjectIds[0])]
            : fallbackSubjectIds.length > 1
              ? [inArray(questions.subjectId, fallbackSubjectIds)]
              : cleanExamId
                ? [eq(questions.examId, cleanExamId)]
                : []),
      ...(excludedIds.length
        ? [sql`${questions.id} NOT IN (${sql.join(excludedIds.map((id) => sql`${id}`), sql`, `)})`]
        : []),
      ...sharedConds,
    ];

    const fallbackRows = await runD1WithSeedRetry(() =>
      db.select().from(questions).where(and(...conditions)).limit(deficit + 2)
    );
    addRows(fallbackRows);
  }

  return fisherYatesShuffle(Array.from(pickedMap.values())).slice(0, targetCount);
}

/**
 * Returns the subset of given static question IDs that have been soft-deleted or overridden in D1,
 * chunked to stay well under Cloudflare D1's 100 bound-parameter limit.
 */
export async function getDbQuestionOverridesByIds(ids: string[]): Promise<Map<string, QuestionLike>> {
  const map = new Map<string, QuestionLike>();
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  for (let i = 0; i < uniqueIds.length; i += 40) {
    const chunk = uniqueIds.slice(i, i + 40);
    const rows = await db.select().from(questions).where(inArray(questions.id, chunk));
    for (const row of rows) {
      map.set(row.id, rowToQuestionLike(row));
    }
  }
  return map;
}

/**
 * Ultra-lightweight ID-only existence check (`SELECT id FROM questions WHERE id IN (...)`)
 * used to exclude overridden/deleted static JSON items without fetching heavy JSON blobs.
 */
export async function getExistingDbQuestionIds(ids: string[]): Promise<Set<string>> {
  const set = new Set<string>();
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  for (let i = 0; i < uniqueIds.length; i += 80) {
    const chunk = uniqueIds.slice(i, i + 80);
    const rows = await db
      .select({ id: questions.id })
      .from(questions)
      .where(inArray(questions.id, chunk));
    for (const r of rows) {
      set.add(r.id);
    }
  }
  return set;
}

/**
 * Lightweight grading-only D1 lookup: selects ONLY `id, numeric_id, correct_answers, marks, negative_marks, active, deleted`
 * without fetching heavy `content`, `options`, or `explanation` JSONB blobs.
 */
export async function getDbGradingOverridesByIds(ids: string[]): Promise<Map<string, GradingQuestionInput>> {
  const map = new Map<string, GradingQuestionInput>();
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  for (let i = 0; i < uniqueIds.length; i += 40) {
    const chunk = uniqueIds.slice(i, i + 40);
    const rows = await db
      .select({
        id: questions.id,
        numericId: questions.numericId,
        correctAnswers: questions.correctAnswers,
        marks: questions.marks,
        negativeMarks: questions.negativeMarks,
        active: questions.active,
        deleted: questions.deleted,
      })
      .from(questions)
      .where(inArray(questions.id, chunk));
    for (const row of rows) {
      map.set(row.id, {
        id: row.id,
        numericId: row.numericId,
        correctAnswers: Array.isArray(row.correctAnswers) ? row.correctAnswers : [0],
        marks: row.marks ?? 1,
        negativeMarks: row.negativeMarks ?? 0.25,
        active: row.active,
        deleted: row.deleted,
      });
    }
  }
  return map;
}

/**
 * Resolves a specific list of question UUIDs from static bundles + targeted D1 PK lookups,
 * without scanning the `questions` table.
 */
export async function resolveQuestionsByIds(
  ids: string[],
  staticAllInput?: QuestionLike[]
): Promise<Map<string, QuestionLike>> {
  const uniqueIds = Array.from(new Set(ids.map((x) => String(x || "").trim()).filter(Boolean)));
  const result = new Map<string, QuestionLike>();
  if (!uniqueIds.length) return result;

  const staticAll = staticAllInput ?? (await getStaticAllQuestions());
  const staticById = new Map(staticAll.map((q) => [q.id, q]));
  const dbOverrides = await getDbQuestionOverridesByIds(uniqueIds);

  for (const id of uniqueIds) {
    const ov = dbOverrides.get(id);
    if (ov) {
      if (ov.active !== false && !ov.deleted) {
        result.set(id, ov);
      }
      continue;
    }
    const sq = staticById.get(id);
    if (sq && sq.active !== false && !sq.deleted) {
      result.set(id, { ...sq, numericId: questionIdToIntId(sq.id) });
    }
  }
  return result;
}

const resolvedQuestionCache = new Map<number, { question: QuestionLike; cachedAt: number }>();
const QUESTION_INT_CACHE_MAX_SIZE = 1000;
const QUESTION_INT_CACHE_TTL_MS = 10 * 60_000; // 10 minutes

export function invalidateQuestionIntCache(intId?: number) {
  if (intId) {
    resolvedQuestionCache.delete(intId);
  } else {
    resolvedQuestionCache.clear();
  }
}

/**
 * Resolves integer bookmark/mistake IDs using deterministic static IDs + indexed `numeric_id` lookups.
 * Falls back to `WHERE numeric_id IS NULL` only if legacy un-numbered DB rows remain unresolved.
 * Caches resolved question objects in-memory with TTL to eliminate redundant D1 reads across requests.
 */
export async function resolveQuestionsByIntIds(
  intIds: number[],
  staticAllInput?: QuestionLike[]
): Promise<Map<number, QuestionLike>> {
  const cleanInts = Array.from(new Set(intIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)));
  const resolved = new Map<number, QuestionLike>();
  if (!cleanInts.length) return resolved;

  const now = Date.now();
  const unCachedInts: number[] = [];

  for (const intId of cleanInts) {
    const cached = resolvedQuestionCache.get(intId);
    if (cached && now - cached.cachedAt < QUESTION_INT_CACHE_TTL_MS) {
      resolved.set(intId, cached.question);
    } else {
      unCachedInts.push(intId);
    }
  }

  if (!unCachedInts.length) {
    return resolved;
  }

  const staticAll = staticAllInput ?? (await getStaticAllQuestions());
  const staticById = new Map(staticAll.map((q) => [q.id, q]));

  const staticCandidateIds: string[] = [];
  const staticIntPairs: Array<{ intId: number; qId: string }> = [];
  const nonStaticInts: number[] = [];

  for (const intId of unCachedInts) {
    const staticId = intIdToStaticQuestionId(intId);
    if (staticId && staticById.has(staticId)) {
      staticCandidateIds.push(staticId);
      staticIntPairs.push({ intId, qId: staticId });
    } else {
      nonStaticInts.push(intId);
    }
  }

  const [staticOverrides, numericDbRows] = await Promise.all([
    staticCandidateIds.length ? getDbQuestionOverridesByIds(staticCandidateIds) : Promise.resolve(new Map<string, QuestionLike>()),
    (async () => {
      const found: Array<typeof questions.$inferSelect> = [];
      for (let i = 0; i < nonStaticInts.length; i += 40) {
        const chunk = nonStaticInts.slice(i, i + 40);
        const rows = await db
          .select()
          .from(questions)
          .where(inArray(questions.numericId, chunk));
        found.push(...rows);
      }
      return found;
    })(),
  ]);

  for (const { intId, qId } of staticIntPairs) {
    const ov = staticOverrides.get(qId);
    if (ov) {
      if (ov.active !== false && !ov.deleted) resolved.set(intId, ov);
    } else {
      const sq = staticById.get(qId);
      if (sq && sq.active !== false && !sq.deleted) {
        resolved.set(intId, { ...sq, numericId: intId });
      }
    }
  }

  const seenDbNumericIds = new Set<number>();
  for (const row of numericDbRows) {
    if (typeof row.numericId === "number") {
      seenDbNumericIds.add(row.numericId);
    }
    if (row.deleted || row.active === false) continue;
    const qLike = rowToQuestionLike(row);
    const num = questionIdToIntId(qLike.id, qLike.numericId);
    if (!resolved.has(num)) resolved.set(num, qLike);
  }

  const stillMissing = unCachedInts.filter((n) => !resolved.has(n) && !seenDbNumericIds.has(n));
  if (stillMissing.length > 0) {
    const legacyNullRows = await db
      .select({ id: questions.id, active: questions.active, deleted: questions.deleted })
      .from(questions)
      .where(isNull(questions.numericId))
      .limit(200);
    const missingSet = new Set(stillMissing);
    const matchedIds: string[] = [];
    for (const row of legacyNullRows) {
      if (row.deleted || row.active === false) continue;
      const hashed = questionIdToIntId(row.id, null);
      if (missingSet.has(hashed)) {
        matchedIds.push(row.id);
      }
    }
    if (matchedIds.length > 0) {
      const fetched = await getDbQuestionOverridesByIds(matchedIds);
      for (const qLike of fetched.values()) {
        if (qLike.deleted || qLike.active === false) continue;
        const hashed = questionIdToIntId(qLike.id, null);
        if (!resolved.has(hashed)) resolved.set(hashed, qLike);
      }
    }
  }

  for (const [intId, q] of resolved.entries()) {
    if (resolvedQuestionCache.size > QUESTION_INT_CACHE_MAX_SIZE) {
      const oldestKey = resolvedQuestionCache.keys().next().value;
      if (oldestKey !== undefined) resolvedQuestionCache.delete(oldestKey);
    }
    resolvedQuestionCache.set(intId, { question: q, cachedAt: now });
  }

  return resolved;
}

/**
 * Filtered bounded query on `questions` using indexed predicates (`exam_id`, `subject_id`, `topic_id`, `deleted`, `active`).
 * Never executes an unfiltered full table scan.
 */
export async function queryFilteredDbQuestions(options: {
  examId?: string | null;
  subjectIds?: string[];
  topicIds?: string[];
  difficulty?: string;
  language?: string;
  limit?: number;
}): Promise<QuestionLike[]> {
  const limit = Math.min(250, Math.max(1, options.limit ?? 120));
  const conditions: SQL[] = [eq(questions.deleted, false), eq(questions.active, true)];

  const cleanTopicIds = (options.topicIds ?? []).filter(Boolean).slice(0, 40);
  if (cleanTopicIds.length === 1) {
    conditions.push(eq(questions.topicId, cleanTopicIds[0]));
  } else if (cleanTopicIds.length > 1) {
    conditions.push(inArray(questions.topicId, cleanTopicIds));
  }

  const cleanSubjectIds = (options.subjectIds ?? []).filter(Boolean).slice(0, 40);
  if (cleanSubjectIds.length === 1) {
    conditions.push(eq(questions.subjectId, cleanSubjectIds[0]));
  } else if (cleanSubjectIds.length > 1) {
    conditions.push(inArray(questions.subjectId, cleanSubjectIds));
  }

  if (options.examId) {
    conditions.push(eq(questions.examId, options.examId));
  }
  if (options.difficulty && options.difficulty !== "Mixed") {
    conditions.push(eq(questions.difficulty, options.difficulty));
  }
  if (options.language && options.language !== "All" && options.language !== "Bilingual") {
    const langCond = or(eq(questions.language, options.language), eq(questions.language, "Bilingual"));
    if (langCond) conditions.push(langCond);
  }

  const rows = await db
    .select()
    .from(questions)
    .where(and(...conditions))
    .orderBy(asc(questions.topicSeq))
    .limit(limit);

  return rows.map(rowToQuestionLike);
}

export type QuestionBankStatsDoc = {
  totalActive: number;
  examQuestionCounts: Record<string, number>;
  subjectQuestionCounts: Record<string, number>;
  examSubjectCounts?: Record<string, Record<string, number>>;
  updatedAt: string;
};

const QUESTION_STATS_DOC_KEY = "question-bank-stats";
export const QUESTION_CACHE_TAGS = ["questions", "question-counts", "workspace-public"] as const;

export function invalidateQuestionStatsCache(): void {
  localPoolVersion = makeNextPoolVersion();
  localPoolVersionUpdatedAt = Date.now();
  localIdPoolFallback.clear();
  for (const tag of QUESTION_CACHE_TAGS) {
    try {
      revalidateTag(tag, { expire: 0 });
    } catch {
      // Ignore outside Next.js request lifecycle (e.g. CLI seed scripts)
    }
  }
}

/**
 * Invalidates all cached question ID pools across Cloudflare `caches.default` and Next.js
 * cache tags by rotating the persisted pool version token.
 */
export async function invalidateQuestionIdPoolCache(): Promise<void> {
  const nextVersion = makeNextPoolVersion();
  localPoolVersion = nextVersion;
  localPoolVersionUpdatedAt = Date.now();
  localIdPoolFallback.clear();

  try {
    await db
      .insert(catalogDocuments)
      .values({ key: QUESTION_ID_POOL_VERSION_KEY, data: { version: nextVersion }, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: catalogDocuments.key,
        set: { data: { version: nextVersion }, updatedAt: new Date() },
      });
  } catch (err) {
    console.warn("[data-service] Unable to rotate question ID pool version:", err instanceof Error ? err.message : err);
  }

  for (const tag of QUESTION_CACHE_TAGS) {
    try {
      revalidateTag(tag, { expire: 0 });
    } catch {
      // Ignore outside Next.js request lifecycle (e.g. CLI seed scripts)
    }
  }
}

async function computeAndStoreQuestionBankStats(
  staticAllInput?: QuestionLike[]
): Promise<QuestionBankStatsDoc> {
  const staticAll = staticAllInput ? staticAllInput : await getStaticAllQuestions();

  let dbAggRows: Array<{ examId: string | null; subjectId: string; active: boolean; count: number }> = [];
  let dbExtraLinks: Array<{ examId: string; subjectId: string; count: number }> = [];
  let dbTombstones: Array<{ examId: string; subjectId: string; count: number }> = [];
  let dbAvailable = true;

  const queryDbAggregates = () =>
    Promise.all([
      db
        .select({
          examId: questions.examId,
          subjectId: questions.subjectId,
          active: questions.active,
          count: sql<number>`COUNT(*)`,
        })
        .from(questions)
        .where(eq(questions.deleted, false))
        .groupBy(questions.examId, questions.subjectId, questions.active),
      db
        .select({
          examId: examQuestions.examId,
          subjectId: questions.subjectId,
          count: sql<number>`COUNT(*)`,
        })
        .from(examQuestions)
        .innerJoin(questions, eq(examQuestions.questionId, questions.id))
        .where(
          and(
            eq(examQuestions.deleted, false),
            eq(questions.deleted, false),
            or(isNull(questions.examId), ne(questions.examId, examQuestions.examId))
          )
        )
        .groupBy(examQuestions.examId, questions.subjectId),
      db
        .select({
          examId: examQuestions.examId,
          subjectId: questions.subjectId,
          count: sql<number>`COUNT(*)`,
        })
        .from(examQuestions)
        .innerJoin(questions, eq(examQuestions.questionId, questions.id))
        .where(
          and(
            eq(examQuestions.deleted, true),
            eq(questions.deleted, false),
            eq(questions.examId, examQuestions.examId)
          )
        )
        .groupBy(examQuestions.examId, questions.subjectId),
    ]);

  try {
    [dbAggRows, dbExtraLinks, dbTombstones] = await runD1WithSeedRetry(queryDbAggregates);
  } catch (err) {
    const guardErr = unwrapD1RowLimitError(err);
    if (guardErr) throw guardErr;
    dbAvailable = false;
    console.warn("[data-service] Falling back to static question bank stats:", err instanceof Error ? err.message : err);
  }

  let totalActive = 0;
  const examQuestionCounts: Record<string, number> = {};
  const subjectQuestionCounts: Record<string, number> = {};
  const examSubjectCounts: Record<string, Record<string, number>> = {};

  for (const row of dbAggRows) {
    const cnt = Number(row.count) || 0;
    if (!cnt) continue;
    if (row.active) totalActive += cnt;
    if (row.subjectId) {
      subjectQuestionCounts[row.subjectId] = (subjectQuestionCounts[row.subjectId] ?? 0) + cnt;
    }
    if (row.examId) {
      examQuestionCounts[row.examId] = (examQuestionCounts[row.examId] ?? 0) + cnt;
      if (row.subjectId) {
        const subMap = (examSubjectCounts[row.examId] ??= {});
        subMap[row.subjectId] = (subMap[row.subjectId] ?? 0) + cnt;
      }
    }
  }

  for (const row of dbExtraLinks) {
    const cnt = Number(row.count) || 0;
    if (cnt > 0 && row.examId) {
      examQuestionCounts[row.examId] = (examQuestionCounts[row.examId] ?? 0) + cnt;
      if (row.subjectId) {
        const subMap = (examSubjectCounts[row.examId] ??= {});
        subMap[row.subjectId] = (subMap[row.subjectId] ?? 0) + cnt;
      }
    }
  }
  for (const row of dbTombstones) {
    const cnt = Number(row.count) || 0;
    if (cnt > 0 && row.examId) {
      examQuestionCounts[row.examId] = Math.max(0, (examQuestionCounts[row.examId] ?? 0) - cnt);
      if (row.subjectId && examSubjectCounts[row.examId]) {
        const nextVal = Math.max(0, (examSubjectCounts[row.examId][row.subjectId] ?? 0) - cnt);
        if (nextVal > 0) examSubjectCounts[row.examId][row.subjectId] = nextVal;
        else delete examSubjectCounts[row.examId][row.subjectId];
      }
    }
  }

  // Only inspect static JSON question IDs (filtered via inArray) for static overrides / mappings
  const staticById = new Map(staticAll.map((q) => [q.id, q]));
  const staticIds = Array.from(new Set(staticAll.map((q) => q.id).filter(Boolean)));

  const dbMetaById = new Map<string, { id: string; examId: string | null; deleted: boolean }>();
  const staticExamMappings: Array<{ examId: string; questionId: string; deleted: boolean }> = [];
  if (dbAvailable && staticIds.length > 0) {
    try {
      for (let i = 0; i < staticIds.length; i += 80) {
        const chunk = staticIds.slice(i, i + 80);
        const [qRows, mRows] = await Promise.all([
          db
            .select({
              id: questions.id,
              examId: questions.examId,
              deleted: questions.deleted,
            })
            .from(questions)
            .where(inArray(questions.id, chunk)),
          db
            .select({
              examId: examQuestions.examId,
              questionId: examQuestions.questionId,
              deleted: examQuestions.deleted,
            })
            .from(examQuestions)
            .where(inArray(examQuestions.questionId, chunk)),
        ]);
        for (const r of qRows) {
          dbMetaById.set(r.id, {
            id: r.id,
            examId: r.examId ?? null,
            deleted: Boolean(r.deleted),
          });
        }
        staticExamMappings.push(...mRows);
      }
    } catch (err) {
      const guardErr = unwrapD1RowLimitError(err);
      if (guardErr) throw guardErr;
      console.warn("[data-service] Unable to inspect static question overrides in D1:", err instanceof Error ? err.message : err);
    }
  }

  for (const sq of staticAll) {
    if (sq.deleted || dbMetaById.has(sq.id)) continue;
    if (sq.active !== false) totalActive += 1;
    if (sq.subjectId) {
      subjectQuestionCounts[sq.subjectId] = (subjectQuestionCounts[sq.subjectId] ?? 0) + 1;
    }
    if (sq.examId) {
      examQuestionCounts[sq.examId] = (examQuestionCounts[sq.examId] ?? 0) + 1;
      if (sq.subjectId) {
        const subMap = (examSubjectCounts[sq.examId] ??= {});
        subMap[sq.subjectId] = (subMap[sq.subjectId] ?? 0) + 1;
      }
    }
  }

  const seenMappingKeys = new Set<string>();
  for (const m of staticExamMappings) {
    // Rows with a D1 `questions` record were already aggregated via SQL JOIN above
    if (dbMetaById.has(m.questionId)) continue;
    const key = `${m.examId}:${m.questionId}`;
    if (seenMappingKeys.has(key)) continue;
    seenMappingKeys.add(key);

    const staticQ = staticById.get(m.questionId);
    if (!staticQ || Boolean(staticQ.deleted)) continue;

    const baseExamId = staticQ.examId ?? null;
    if (m.deleted) {
      if (baseExamId === m.examId && (examQuestionCounts[m.examId] ?? 0) > 0) {
        examQuestionCounts[m.examId] = examQuestionCounts[m.examId] - 1;
        if (staticQ.subjectId && examSubjectCounts[m.examId]) {
          const nextVal = Math.max(0, (examSubjectCounts[m.examId][staticQ.subjectId] ?? 0) - 1);
          if (nextVal > 0) examSubjectCounts[m.examId][staticQ.subjectId] = nextVal;
          else delete examSubjectCounts[m.examId][staticQ.subjectId];
        }
      }
    } else if (baseExamId !== m.examId) {
      examQuestionCounts[m.examId] = (examQuestionCounts[m.examId] ?? 0) + 1;
      if (staticQ.subjectId) {
        const subMap = (examSubjectCounts[m.examId] ??= {});
        subMap[staticQ.subjectId] = (subMap[staticQ.subjectId] ?? 0) + 1;
      }
    }
  }

  const doc: QuestionBankStatsDoc = {
    totalActive,
    examQuestionCounts,
    subjectQuestionCounts,
    examSubjectCounts,
    updatedAt: new Date().toISOString(),
  };

  if (dbAvailable) {
    try {
      await db
        .insert(catalogDocuments)
        .values({ key: QUESTION_STATS_DOC_KEY, data: doc, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: catalogDocuments.key,
          set: { data: doc, updatedAt: new Date() },
        });
    } catch (err) {
      console.warn("[data-service] Unable to cache question bank stats:", err instanceof Error ? err.message : err);
    }
  }

  return doc;
}

/**
 * Recomputes per-exam & per-subject active question counts using SQL GROUP BY aggregation
 * in D1, stores the summary in `catalog_documents`, and invalidates Next.js cache tags.
 */
export async function rebuildQuestionBankStats(
  staticAllInput?: QuestionLike[]
): Promise<QuestionBankStatsDoc> {
  const doc = await computeAndStoreQuestionBankStats(staticAllInput);
  await invalidateQuestionIdPoolCache();
  return doc;
}

/**
 * Fast 1-row incremental update to `catalog_documents["question-bank-stats"]` for bulk CSV imports,
 * avoiding full stats recomputation when the cached summary row already exists.
 */
export async function applyQuestionBankStatsDelta(delta: {
  totalActiveDelta?: number;
  examDeltas?: Record<string, number>;
  subjectDeltas?: Record<string, number>;
  examSubjectDeltas?: Record<string, Record<string, number>>;
}): Promise<QuestionBankStatsDoc> {
  try {
    const rows = await db
      .select({ data: catalogDocuments.data })
      .from(catalogDocuments)
      .where(eq(catalogDocuments.key, QUESTION_STATS_DOC_KEY))
      .limit(1);
    const raw = rows[0]?.data;
    if (raw) {
      const parsed = typeof raw === "string" ? (JSON.parse(raw) as QuestionBankStatsDoc) : (raw as QuestionBankStatsDoc);
      if (
        parsed &&
        typeof parsed.totalActive === "number" &&
        parsed.examQuestionCounts &&
        parsed.subjectQuestionCounts &&
        parsed.examSubjectCounts
      ) {
        const nextExamCounts = { ...parsed.examQuestionCounts };
        const nextSubjectCounts = { ...parsed.subjectQuestionCounts };
        const nextExamSubjectCounts: Record<string, Record<string, number>> = {};
        for (const [exId, subMap] of Object.entries(parsed.examSubjectCounts)) {
          nextExamSubjectCounts[exId] = { ...subMap };
        }
        for (const [examId, d] of Object.entries(delta.examDeltas ?? {})) {
          if (!examId || !d) continue;
          nextExamCounts[examId] = Math.max(0, (nextExamCounts[examId] ?? 0) + d);
        }
        for (const [subjectId, d] of Object.entries(delta.subjectDeltas ?? {})) {
          if (!subjectId || !d) continue;
          nextSubjectCounts[subjectId] = Math.max(0, (nextSubjectCounts[subjectId] ?? 0) + d);
        }
        for (const [exId, subDeltas] of Object.entries(delta.examSubjectDeltas ?? {})) {
          if (!exId || !subDeltas) continue;
          const curMap = (nextExamSubjectCounts[exId] ??= {});
          for (const [subId, d] of Object.entries(subDeltas)) {
            if (!subId || !d) continue;
            const nextVal = Math.max(0, (curMap[subId] ?? 0) + d);
            if (nextVal > 0) curMap[subId] = nextVal;
            else delete curMap[subId];
          }
        }
        const nextDoc: QuestionBankStatsDoc = {
          totalActive: Math.max(0, parsed.totalActive + (delta.totalActiveDelta ?? 0)),
          examQuestionCounts: nextExamCounts,
          subjectQuestionCounts: nextSubjectCounts,
          examSubjectCounts: nextExamSubjectCounts,
          updatedAt: new Date().toISOString(),
        };
        await db
          .insert(catalogDocuments)
          .values({ key: QUESTION_STATS_DOC_KEY, data: nextDoc, updatedAt: new Date() })
          .onConflictDoUpdate({
            target: catalogDocuments.key,
            set: { data: nextDoc, updatedAt: new Date() },
          });
        await invalidateQuestionIdPoolCache();
        return nextDoc;
      }
    }
  } catch (err) {
    console.warn("[data-service] Incremental stats delta failed, rebuilding stats:", err instanceof Error ? err.message : err);
  }
  return rebuildQuestionBankStats();
}

const getQuestionBankStatsCached = unstable_cache(
  async (): Promise<QuestionBankStatsDoc> => {
    try {
      const rows = await db
        .select({ data: catalogDocuments.data })
        .from(catalogDocuments)
        .where(eq(catalogDocuments.key, QUESTION_STATS_DOC_KEY))
        .limit(1);
      const raw = rows[0]?.data;
      if (raw) {
        const parsed = typeof raw === "string" ? (JSON.parse(raw) as QuestionBankStatsDoc) : (raw as QuestionBankStatsDoc);
        if (
          parsed &&
          typeof parsed.totalActive === "number" &&
          parsed.examQuestionCounts &&
          parsed.subjectQuestionCounts &&
          parsed.examSubjectCounts
        ) {
          return parsed;
        }
      }
    } catch {
      // Cache miss or table not created yet; compute once below
    }
    return computeAndStoreQuestionBankStats();
  },
  ["question-bank-stats-v1"],
  { revalidate: 3600, tags: ["question-counts", "questions", "workspace-public"] }
);

export async function getQuestionBankStats(
  _staticAllInput?: QuestionLike[]
): Promise<QuestionBankStatsDoc> {
  void _staticAllInput;
  return getQuestionBankStatsCached();
}

export type AdminQuestionSummaryRow = {
  id: string;
  numericId: number | null;
  examId: string | null;
  questionCode: string | null;
  subjectId: string;
  topicId: string | null;
  subtopic: string | null;
  text: string;
  textHi: string | null;
  image: string | null;
  solutionImage: string | null;
  hasImage: boolean;
  hasTextHi: boolean;
  isSummary: boolean;
  type: string;
  options: string[];
  optionsHi: string[] | null;
  correctAnswers: number[];
  explanation: string;
  explanationHi: string | null;
  difficulty: string;
  marks: number;
  negativeMarks: number;
  language: string;
  source: string | null;
  importSheet: string | null;
  year: number | null;
  tags: string[];
  active: boolean;
  deleted: boolean;
  createdAt: string;
  updatedAt: string;
};

export function toQuestionSummaryDto(q: QuestionLike): AdminQuestionSummaryRow {
  return {
    id: q.id,
    numericId: q.numericId ?? questionIdToIntId(q.id),
    examId: q.examId ?? null,
    questionCode: q.questionCode || `QB-${q.id.slice(0, 6).toUpperCase()}`,
    subjectId: q.subjectId,
    topicId: q.topicId ?? null,
    subtopic: q.subtopic ?? null,
    text: String(q.text ?? "").slice(0, 180),
    textHi: null,
    image: null,
    solutionImage: null,
    hasImage: Boolean(q.image),
    hasTextHi: Boolean(q.textHi),
    isSummary: true,
    type: q.type || "single",
    options: [],
    optionsHi: null,
    correctAnswers: [],
    explanation: "",
    explanationHi: null,
    difficulty: q.difficulty || "Medium",
    marks: q.marks ?? 1,
    negativeMarks: q.negativeMarks ?? 0,
    language: q.language || "English",
    source: q.source ?? null,
    importSheet: q.importSheet ?? null,
    year: q.year ?? null,
    tags: Array.isArray(q.tags) ? q.tags : [],
    active: q.active !== false,
    deleted: Boolean(q.deleted),
    createdAt: q.createdAt ? new Date(q.createdAt).toISOString() : "2026-10-01T00:00:00.000Z",
    updatedAt: q.updatedAt ? new Date(q.updatedAt).toISOString() : "2026-10-01T00:00:00.000Z",
  };
}

/**
 * Single-row lookup on `app_stats WHERE id = 1` (costs 1 D1 row read).
 * Falls back to in-memory counting only when D1 binding is absent (local dev memory fallback).
 */
export async function getAppStats(): Promise<{ totalQuestions: number; totalUsers: number }> {
  if (!isD1Configured()) {
    const [qRows, uRows] = await Promise.all([
      db.select({ id: questions.id }).from(questions).where(eq(questions.deleted, false)),
      db.select({ id: users.id }).from(users),
    ]);
    return {
      totalQuestions: qRows.length,
      totalUsers: uRows.length,
    };
  }

  try {
    const rows = await db
      .select({
        totalQuestions: appStats.totalQuestions,
        totalUsers: appStats.totalUsers,
      })
      .from(appStats)
      .where(eq(appStats.id, 1))
      .limit(1);

    if (rows[0]) {
      return {
        totalQuestions: Number(rows[0].totalQuestions ?? 0),
        totalUsers: Number(rows[0].totalUsers ?? 0),
      };
    }
  } catch (err) {
    console.warn("[data-service] Failed to read app_stats:", err instanceof Error ? err.message : err);
  }

  return { totalQuestions: 0, totalUsers: 0 };
}

function buildAdminQuestionConditions(options: {
  subjectId?: string;
  topicId?: string;
  topicIds?: string[];
  difficulty?: string;
  importSheet?: string;
  source?: string;
  tags?: string[];
  search?: string;
}): SQL | undefined {
  const conditions: SQL[] = [eq(questions.deleted, false)];

  if (options.subjectId) conditions.push(eq(questions.subjectId, options.subjectId));

  const cleanTopicIds = Array.from(
    new Set(
      [
        ...(Array.isArray(options.topicIds) ? options.topicIds : []),
        ...(options.topicId ? [options.topicId] : []),
      ]
        .map((x) => String(x || "").trim())
        .filter(Boolean)
    )
  ).slice(0, 60);

  if (cleanTopicIds.length === 1) {
    conditions.push(eq(questions.topicId, cleanTopicIds[0]));
  } else if (cleanTopicIds.length > 1) {
    conditions.push(inArray(questions.topicId, cleanTopicIds));
  }

  if (options.difficulty) conditions.push(eq(questions.difficulty, options.difficulty));
  if (options.importSheet) conditions.push(eq(questions.importSheet, options.importSheet));
  if (options.source) conditions.push(eq(questions.source, options.source));

  const cleanTags = Array.from(
    new Set(
      (Array.isArray(options.tags) ? options.tags : [])
        .map((tg) => String(tg || "").trim().toLowerCase())
        .filter(Boolean)
    )
  ).slice(0, 15);
  if (cleanTags.length > 0) {
    const tagParams = sql.join(
      cleanTags.map((tg) => sql`${tg}`),
      sql`, `
    );
    conditions.push(
      sql`EXISTS (SELECT 1 FROM json_each(${questions.tags}) WHERE lower(value) IN (${tagParams}))`
    );
  }

  if (options.search) {
    const clean = `%${options.search.trim().slice(0, 80)}%`;
    const searchCond = or(
      sql`${questions.questionCode} LIKE ${clean}`,
      sql`${questions.subtopic} LIKE ${clean}`,
      sql`${questions.source} LIKE ${clean}`,
      sql`${questions.importSheet} LIKE ${clean}`,
      sql`${questions.tags} LIKE ${clean}`,
      sql`json_extract(${questions.content}, '$.en.text') LIKE ${clean}`,
      sql`json_extract(${questions.content}, '$.hi.text') LIKE ${clean}`
    );
    if (searchCond) conditions.push(searchCond);
  }

  return and(...conditions);
}

/**
 * Lightweight indexed query for admin Question Bank list/pagination using `limit + 1`
 * next-page detection (never executes `COUNT(*)` and never selects heavy base64/text blobs).
 */
export async function queryAdminDbQuestionSummaries(options: {
  subjectId?: string;
  topicId?: string;
  topicIds?: string[];
  difficulty?: string;
  importSheet?: string;
  source?: string;
  tags?: string[];
  search?: string;
  limit?: number;
  offset?: number;
  skipOrderBy?: boolean;
}): Promise<{ rows: AdminQuestionSummaryRow[]; hasMore: boolean }> {
  await ensureCompactQuestionIndexes();
  const limit = Math.min(500, Math.max(1, options.limit ?? 50));
  const offset = Math.max(0, options.offset ?? 0);
  const whereClause = buildAdminQuestionConditions(options);

  const baseQuery = db
    .select({
      id: questions.id,
      numericId: questions.numericId,
      examId: questions.examId,
      questionCode: questions.questionCode,
      subjectId: questions.subjectId,
      topicId: questions.topicId,
      subtopic: questions.subtopic,
      type: questions.type,
      difficulty: questions.difficulty,
      marks: questions.marks,
      negativeMarks: questions.negativeMarks,
      language: questions.language,
      source: questions.source,
      importSheet: questions.importSheet,
      year: questions.year,
      tags: questions.tags,
      active: questions.active,
      deleted: questions.deleted,
      createdAt: questions.createdAt,
      updatedAt: questions.updatedAt,
      previewText: sql<string>`substr(coalesce(json_extract(${questions.content}, '$.en.text'), ''), 1, 180)`,
      hasHi: sql<number>`CASE WHEN json_extract(${questions.content}, '$.hi.text') IS NOT NULL AND json_extract(${questions.content}, '$.hi.text') != '' THEN 1 ELSE 0 END`,
      hasImage: sql<number>`CASE WHEN ${questions.image} IS NOT NULL AND ${questions.image} != '' THEN 1 ELSE 0 END`,
    })
    .from(questions)
    .where(whereClause);

  const fetchedRows = options.skipOrderBy
    ? await baseQuery.limit(limit + 1).offset(offset)
    : await baseQuery.orderBy(desc(questions.updatedAt)).limit(limit + 1).offset(offset);

  const hasMore = fetchedRows.length > limit;
  const summaryRows = hasMore ? fetchedRows.slice(0, limit) : fetchedRows;

  const rows: AdminQuestionSummaryRow[] = summaryRows.map((r) => ({
    id: r.id,
    numericId: r.numericId ?? questionIdToIntId(r.id),
    examId: r.examId ?? null,
    questionCode: r.questionCode || `QB-${r.id.slice(0, 6).toUpperCase()}`,
    subjectId: r.subjectId,
    topicId: r.topicId ?? null,
    subtopic: r.subtopic ?? null,
    text: String(r.previewText ?? ""),
    textHi: null,
    image: null,
    solutionImage: null,
    hasImage: Number(r.hasImage) > 0,
    hasTextHi: Number(r.hasHi) > 0,
    isSummary: true,
    type: r.type || "single",
    options: [],
    optionsHi: null,
    correctAnswers: [],
    explanation: "",
    explanationHi: null,
    difficulty: r.difficulty || "Medium",
    marks: r.marks ?? 1,
    negativeMarks: r.negativeMarks ?? 0,
    language: r.language || "English",
    source: r.source ?? null,
    importSheet: r.importSheet ?? null,
    year: r.year ?? null,
    tags: Array.isArray(r.tags) ? r.tags : [],
    active: r.active !== false,
    deleted: Boolean(r.deleted),
    createdAt: r.createdAt ? new Date(r.createdAt).toISOString() : "2026-10-01T00:00:00.000Z",
    updatedAt: r.updatedAt ? new Date(r.updatedAt).toISOString() : "2026-10-01T00:00:00.000Z",
  }));

  return {
    rows,
    hasMore,
  };
}

/**
 * Resolves all active mappings & lightweight summary rows assigned to a single exam
 * (explicit `exam_questions` rows + legacy `questions.exam_id` rows) so Exam Builder
 * never misses assigned questions beyond the initial 100-row admin workspace window.
 */
export async function getAdminExamAssignedDetail(
  examId: string,
  staticAllInput?: QuestionLike[],
  idsOnly = false
): Promise<{
  mappings: Array<{
    id: string;
    examId: string;
    questionId: string;
    questionOrder: number;
    marksOverride: number | null;
    negativeMarksOverride: number | null;
  }>;
  questions: AdminQuestionSummaryRow[];
}> {
  const staticAll = staticAllInput ?? (await getStaticAllQuestions());
  const [dbMappings, dbLegacyRows] = await Promise.all([
    db
      .select({
        id: examQuestions.id,
        examId: examQuestions.examId,
        questionId: examQuestions.questionId,
        questionOrder: examQuestions.questionOrder,
        marksOverride: examQuestions.marksOverride,
        negativeMarksOverride: examQuestions.negativeMarksOverride,
        deleted: examQuestions.deleted,
      })
      .from(examQuestions)
      .where(eq(examQuestions.examId, examId))
      .limit(2000),
    db
      .select({ id: questions.id })
      .from(questions)
      .where(and(eq(questions.examId, examId), eq(questions.deleted, false)))
      .limit(2000),
  ]);

  const seenQuestionKeys = new Set<string>();
  const mappings: Array<{
    id: string;
    examId: string;
    questionId: string;
    questionOrder: number;
    marksOverride: number | null;
    negativeMarksOverride: number | null;
  }> = [];
  let maxOrder = 0;

  for (const row of dbMappings) {
    seenQuestionKeys.add(row.questionId);
    if (row.deleted) continue;
    mappings.push({
      id: row.id,
      examId: row.examId,
      questionId: row.questionId,
      questionOrder: row.questionOrder,
      marksOverride: row.marksOverride,
      negativeMarksOverride: row.negativeMarksOverride,
    });
    maxOrder = Math.max(maxOrder, row.questionOrder);
  }
  mappings.sort((a, b) => a.questionOrder - b.questionOrder);

  for (const row of dbLegacyRows) {
    if (seenQuestionKeys.has(row.id)) continue;
    seenQuestionKeys.add(row.id);
    maxOrder += 1;
    mappings.push({
      id: `virtual:${examId}:${row.id}`,
      examId,
      questionId: row.id,
      questionOrder: maxOrder,
      marksOverride: null,
      negativeMarksOverride: null,
    });
  }

  for (const sq of staticAll) {
    if (sq.deleted || sq.examId !== examId || seenQuestionKeys.has(sq.id)) continue;
    seenQuestionKeys.add(sq.id);
    maxOrder += 1;
    mappings.push({
      id: `virtual:${examId}:${sq.id}`,
      examId,
      questionId: sq.id,
      questionOrder: maxOrder,
      marksOverride: null,
      negativeMarksOverride: null,
    });
  }

  if (idsOnly) {
    return {
      mappings,
      questions: [],
    };
  }

  const targetIds = Array.from(new Set(mappings.map((m) => m.questionId)));
  const staticById = new Map(staticAll.map((q) => [q.id, q]));
  const summaryById = new Map<string, AdminQuestionSummaryRow>();

  for (let i = 0; i < targetIds.length; i += 40) {
    const chunk = targetIds.slice(i, i + 40);
    const dbRows = await db
      .select({
        id: questions.id,
        numericId: questions.numericId,
        examId: questions.examId,
        questionCode: questions.questionCode,
        subjectId: questions.subjectId,
        topicId: questions.topicId,
        subtopic: questions.subtopic,
        type: questions.type,
        difficulty: questions.difficulty,
        marks: questions.marks,
        negativeMarks: questions.negativeMarks,
        language: questions.language,
        source: questions.source,
        importSheet: questions.importSheet,
        year: questions.year,
        tags: questions.tags,
        active: questions.active,
        deleted: questions.deleted,
        createdAt: questions.createdAt,
        updatedAt: questions.updatedAt,
        previewText: sql<string>`substr(coalesce(json_extract(${questions.content}, '$.en.text'), ''), 1, 180)`,
        hasHi: sql<number>`CASE WHEN json_extract(${questions.content}, '$.hi.text') IS NOT NULL AND json_extract(${questions.content}, '$.hi.text') != '' THEN 1 ELSE 0 END`,
        hasImage: sql<number>`CASE WHEN ${questions.image} IS NOT NULL AND ${questions.image} != '' THEN 1 ELSE 0 END`,
      })
      .from(questions)
      .where(inArray(questions.id, chunk));

    for (const r of dbRows) {
      if (r.deleted) continue;
      summaryById.set(r.id, {
        id: r.id,
        numericId: r.numericId ?? questionIdToIntId(r.id),
        examId: r.examId ?? null,
        questionCode: r.questionCode || `QB-${r.id.slice(0, 6).toUpperCase()}`,
        subjectId: r.subjectId,
        topicId: r.topicId ?? null,
        subtopic: r.subtopic ?? null,
        text: String(r.previewText ?? ""),
        textHi: null,
        image: null,
        solutionImage: null,
        hasImage: Number(r.hasImage) > 0,
        hasTextHi: Number(r.hasHi) > 0,
        isSummary: true,
        type: r.type || "single",
        options: [],
        optionsHi: null,
        correctAnswers: [],
        explanation: "",
        explanationHi: null,
        difficulty: r.difficulty || "Medium",
        marks: r.marks ?? 1,
        negativeMarks: r.negativeMarks ?? 0,
        language: r.language || "English",
        source: r.source ?? null,
        importSheet: r.importSheet ?? null,
        year: r.year ?? null,
        tags: Array.isArray(r.tags) ? r.tags : [],
        active: r.active !== false,
        deleted: Boolean(r.deleted),
        createdAt: r.createdAt ? new Date(r.createdAt).toISOString() : "2026-10-01T00:00:00.000Z",
        updatedAt: r.updatedAt ? new Date(r.updatedAt).toISOString() : "2026-10-01T00:00:00.000Z",
      });
    }
  }

  for (const id of targetIds) {
    if (summaryById.has(id)) continue;
    const sq = staticById.get(id);
    if (sq && !sq.deleted) {
      summaryById.set(id, toQuestionSummaryDto({ ...sq, numericId: questionIdToIntId(sq.id) }));
    }
  }

  const validMappings = mappings.filter((m) => summaryById.has(m.questionId));
  return {
    mappings: validMappings,
    questions: Array.from(summaryById.values()),
  };
}

export type LeaderboardEntry = {
  id: string;
  name: string;
  correctAnswers: number;
  avatar: string | null;
  isFake: boolean;
};

let leaderboardTableEnsured = false;

export async function ensureLeaderboardFakeUsersTable(): Promise<void> {
  if (leaderboardTableEnsured) return;
  const binding = await getD1BindingAsync();
  if (!binding) {
    leaderboardTableEnsured = true;
    return;
  }
  await binding.batch([
    binding.prepare(
      `CREATE TABLE IF NOT EXISTS "leaderboard_fake_users" ("id" TEXT PRIMARY KEY NOT NULL, "name" TEXT NOT NULL, "correct_answers" INTEGER NOT NULL DEFAULT 0, "avatar" TEXT, "created_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000))`
    ),
    binding.prepare(
      `CREATE INDEX IF NOT EXISTS "leaderboard_fake_users_correct_idx" ON "leaderboard_fake_users" ("correct_answers")`
    ),
  ]);
  leaderboardTableEnsured = true;
}

export async function getLeaderboardEntries(): Promise<LeaderboardEntry[]> {
  try {
    await ensureLeaderboardFakeUsersTable();
    const [allUsers, fakeUsers] = await Promise.all([
      db.select({ id: users.id, name: users.name, avatar: users.avatar, stats: users.stats }).from(users).limit(500),
      db
        .select({
          id: leaderboardFakeUsers.id,
          name: leaderboardFakeUsers.name,
          correctAnswers: leaderboardFakeUsers.correctAnswers,
          avatar: leaderboardFakeUsers.avatar,
        })
        .from(leaderboardFakeUsers)
        .limit(500),
    ]);

    const realEntries: LeaderboardEntry[] = allUsers.map((u) => {
      const stats = normalizeUserStats(u.stats);
      return {
        id: u.id,
        name: u.name,
        correctAnswers: stats.correct_answers,
        avatar: u.avatar || null,
        isFake: false,
      };
    });

    const fakeEntries: LeaderboardEntry[] = fakeUsers.map((f) => ({
      id: f.id,
      name: f.name,
      correctAnswers: f.correctAnswers,
      avatar: f.avatar || null,
      isFake: true,
    }));

    const combined = [...realEntries, ...fakeEntries];
    combined.sort((a, b) => b.correctAnswers - a.correctAnswers);
    return combined;
  } catch (err) {
    console.warn("[data-service] Failed to load leaderboard entries:", err instanceof Error ? err.message : err);
    return [];
  }
}

