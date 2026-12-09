import { randomUUID } from "crypto";
import { revalidateTag, unstable_cache } from "next/cache";
import { db, isD1Configured } from "@/db";
import {
  DEFAULT_USER_STATS,
  appStats,
  catalogDocuments,
  examQuestions,
  questions,
  testAttempts,
  users,
  type AttemptResponseItem,
  type BilingualExplanation,
  type BilingualQuestionContent,
  type BookmarkNoteEntry,
  type UserStats,
} from "@/db/schema";
import { and, asc, desc, eq, gte, inArray, isNull, lt, or, sql, type SQL } from "drizzle-orm";
import { intIdToStaticQuestionId, questionIdToIntId } from "@/lib/question-ids";
import { ensureCatalogDocumentsTable, getStaticAllQuestions } from "@/lib/static-data";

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
  selectedQuestions: QuestionLike[];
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
    const selected = Array.isArray(r?.selected)
      ? r.selected
          .map(Number)
          .filter((n) => Number.isInteger(n) && n >= 0 && n < q.options.length)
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
  selectedQuestions: QuestionLike[];
  incomingResponses: Record<string, { selected?: unknown; review?: unknown; time?: unknown }>;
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

  const [existingUser] = await db
    .select({ stats: users.stats, mistakeIds: users.mistakeIds })
    .from(users)
    .where(eq(users.id, input.userId))
    .limit(1);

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

/**
 * Computes the next sequential `topic_seq` value within a topic (or global un-topicked pool)
 * using the `(topic_id, deleted, active, topic_seq)` index.
 */
export async function getNextTopicSeq(topicId: string | null): Promise<number> {
  const rows = await db
    .select({
      maxSeq: sql<number>`COALESCE(MAX(${questions.topicSeq}), 0)`,
    })
    .from(questions)
    .where(topicId ? eq(questions.topicId, topicId) : isNull(questions.topicId));

  return (Number(rows[0]?.maxSeq) || 0) + 1;
}

/**
 * Selects up to `limit` random active questions from D1 by indexing `topic_seq` directly
 * (O(log N) range scan from a random pivot + wrap-around) instead of scanning or sorting the whole table.
 */
export async function pickRandomDbQuestionsByTopicSeq(options: {
  examId?: string | null;
  subjectIds?: string[];
  topicIds?: string[];
  difficulty?: string;
  language?: string;
  limit?: number;
}): Promise<QuestionLike[]> {
  const limit = Math.min(100, Math.max(1, options.limit ?? 20));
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

  const [bounds] = await db
    .select({
      minSeq: sql<number | null>`MIN(${questions.topicSeq})`,
      maxSeq: sql<number | null>`MAX(${questions.topicSeq})`,
    })
    .from(questions)
    .where(and(...conditions));

  if (bounds?.minSeq === null || bounds?.minSeq === undefined || bounds?.maxSeq === null || bounds?.maxSeq === undefined) {
    return [];
  }

  const minSeq = Number(bounds.minSeq);
  const maxSeq = Number(bounds.maxSeq);
  const pivot = minSeq + Math.floor(Math.random() * Math.max(1, maxSeq - minSeq + 1));

  const firstHalf = await db
    .select()
    .from(questions)
    .where(and(...conditions, gte(questions.topicSeq, pivot)))
    .orderBy(asc(questions.topicSeq))
    .limit(limit);

  let combinedRows = firstHalf;
  if (firstHalf.length < limit && pivot > minSeq) {
    const secondHalf = await db
      .select()
      .from(questions)
      .where(and(...conditions, lt(questions.topicSeq, pivot)))
      .orderBy(asc(questions.topicSeq))
      .limit(limit - firstHalf.length);
    combinedRows = [...firstHalf, ...secondHalf];
  }

  const deduped = new Map<string, QuestionLike>();
  for (const row of combinedRows) {
    if (!deduped.has(row.id)) {
      deduped.set(row.id, rowToQuestionLike(row));
    }
  }

  return Array.from(deduped.values()).sort(() => Math.random() - 0.5);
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

/**
 * Resolves integer bookmark/mistake IDs using deterministic static IDs + indexed `numeric_id` lookups.
 * Falls back to `WHERE numeric_id IS NULL` only if legacy un-numbered DB rows remain unresolved.
 */
export async function resolveQuestionsByIntIds(
  intIds: number[],
  staticAllInput?: QuestionLike[]
): Promise<Map<number, QuestionLike>> {
  const cleanInts = Array.from(new Set(intIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)));
  const resolved = new Map<number, QuestionLike>();
  if (!cleanInts.length) return resolved;

  const staticAll = staticAllInput ?? (await getStaticAllQuestions());
  const staticById = new Map(staticAll.map((q) => [q.id, q]));

  const staticCandidateIds: string[] = [];
  const staticIntPairs: Array<{ intId: number; qId: string }> = [];
  const nonStaticInts: number[] = [];

  for (const intId of cleanInts) {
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
          .where(and(inArray(questions.numericId, chunk), eq(questions.deleted, false), eq(questions.active, true)));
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

  for (const row of numericDbRows) {
    const qLike = rowToQuestionLike(row);
    const num = questionIdToIntId(qLike.id, qLike.numericId);
    if (!resolved.has(num)) resolved.set(num, qLike);
  }

  const stillMissing = cleanInts.filter((n) => !resolved.has(n));
  if (stillMissing.length > 0) {
    const legacyNullIds = await db
      .select({ id: questions.id })
      .from(questions)
      .where(and(isNull(questions.numericId), eq(questions.deleted, false), eq(questions.active, true)))
      .limit(200);
    const missingSet = new Set(stillMissing);
    const matchedIds: string[] = [];
    for (const row of legacyNullIds) {
      const hashed = questionIdToIntId(row.id, null);
      if (missingSet.has(hashed)) {
        matchedIds.push(row.id);
      }
    }
    if (matchedIds.length > 0) {
      const fetched = await getDbQuestionOverridesByIds(matchedIds);
      for (const qLike of fetched.values()) {
        const hashed = questionIdToIntId(qLike.id, null);
        if (!resolved.has(hashed)) resolved.set(hashed, qLike);
      }
    }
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
  updatedAt: string;
};

const QUESTION_STATS_DOC_KEY = "question-bank-stats";
export const QUESTION_CACHE_TAGS = ["questions", "question-counts", "workspace-public"] as const;

export function invalidateQuestionStatsCache(): void {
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
  const [staticAll, dbAggRows, dbMappings] = await Promise.all([
    staticAllInput ? Promise.resolve(staticAllInput) : getStaticAllQuestions(),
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
        questionId: examQuestions.questionId,
        deleted: examQuestions.deleted,
      })
      .from(examQuestions),
  ]);

  let totalActive = 0;
  const examQuestionCounts: Record<string, number> = {};
  const subjectQuestionCounts: Record<string, number> = {};

  for (const row of dbAggRows) {
    const cnt = Number(row.count) || 0;
    if (!cnt) continue;
    if (row.active) totalActive += cnt;
    if (row.subjectId) {
      subjectQuestionCounts[row.subjectId] = (subjectQuestionCounts[row.subjectId] ?? 0) + cnt;
    }
    if (row.examId) {
      examQuestionCounts[row.examId] = (examQuestionCounts[row.examId] ?? 0) + cnt;
    }
  }

  // Only inspect static JSON question IDs + explicit exam_questions mappings via indexed PK lookup (zero full table scan)
  const staticById = new Map(staticAll.map((q) => [q.id, q]));
  const idsToCheck = Array.from(
    new Set([...staticAll.map((q) => q.id), ...dbMappings.map((m) => m.questionId)].filter(Boolean))
  );

  const dbMetaById = new Map<string, { id: string; examId: string | null; deleted: boolean }>();
  for (let i = 0; i < idsToCheck.length; i += 40) {
    const chunk = idsToCheck.slice(i, i + 40);
    const rows = await db
      .select({
        id: questions.id,
        examId: questions.examId,
        deleted: questions.deleted,
      })
      .from(questions)
      .where(inArray(questions.id, chunk));
    for (const r of rows) {
      dbMetaById.set(r.id, {
        id: r.id,
        examId: r.examId ?? null,
        deleted: Boolean(r.deleted),
      });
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
    }
  }

  const seenMappingKeys = new Set<string>();
  for (const m of dbMappings) {
    const key = `${m.examId}:${m.questionId}`;
    if (seenMappingKeys.has(key)) continue;
    seenMappingKeys.add(key);

    const dbMeta = dbMetaById.get(m.questionId);
    const staticQ = staticById.get(m.questionId);
    const isDeleted = dbMeta ? dbMeta.deleted : !staticQ || Boolean(staticQ.deleted);
    if (isDeleted) continue;

    const baseExamId = dbMeta ? dbMeta.examId : staticQ?.examId ?? null;
    if (m.deleted) {
      if (baseExamId === m.examId && (examQuestionCounts[m.examId] ?? 0) > 0) {
        examQuestionCounts[m.examId] = examQuestionCounts[m.examId] - 1;
      }
    } else if (baseExamId !== m.examId) {
      examQuestionCounts[m.examId] = (examQuestionCounts[m.examId] ?? 0) + 1;
    }
  }

  const doc: QuestionBankStatsDoc = {
    totalActive,
    examQuestionCounts,
    subjectQuestionCounts,
    updatedAt: new Date().toISOString(),
  };

  try {
    await ensureCatalogDocumentsTable();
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
  invalidateQuestionStatsCache();
  return doc;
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
        if (parsed && typeof parsed.totalActive === "number" && parsed.examQuestionCounts && parsed.subjectQuestionCounts) {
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

let appStatsReadyPromise: Promise<void> | null = null;

async function ensureAppStatsReady(): Promise<void> {
  if (!isD1Configured()) return;
  if (!appStatsReadyPromise) {
    appStatsReadyPromise = (async () => {
      await db.run(sql`
        CREATE TABLE IF NOT EXISTS "app_stats" (
          "id" INTEGER PRIMARY KEY NOT NULL CHECK ("id" = 1),
          "total_questions" INTEGER NOT NULL DEFAULT 0,
          "total_users" INTEGER NOT NULL DEFAULT 0,
          "updated_at" INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
        )
      `);
      await db.run(sql`
        INSERT OR IGNORE INTO "app_stats" ("id", "total_questions", "total_users", "updated_at")
        VALUES (
          1,
          (SELECT COUNT(*) FROM "questions" WHERE "deleted" = 0),
          (SELECT COUNT(*) FROM "users"),
          (unixepoch() * 1000)
        )
      `);
      await db.run(sql`
        CREATE TRIGGER IF NOT EXISTS "trg_questions_after_insert"
        AFTER INSERT ON "questions"
        WHEN NEW."deleted" = 0
        BEGIN
          UPDATE "app_stats"
          SET "total_questions" = "total_questions" + 1,
              "updated_at" = (unixepoch() * 1000)
          WHERE "id" = 1;
        END
      `);
      await db.run(sql`
        CREATE TRIGGER IF NOT EXISTS "trg_questions_after_delete"
        AFTER DELETE ON "questions"
        WHEN OLD."deleted" = 0
        BEGIN
          UPDATE "app_stats"
          SET "total_questions" = MAX(0, "total_questions" - 1),
              "updated_at" = (unixepoch() * 1000)
          WHERE "id" = 1;
        END
      `);
      await db.run(sql`
        CREATE TRIGGER IF NOT EXISTS "trg_questions_after_soft_delete"
        AFTER UPDATE OF "deleted" ON "questions"
        WHEN OLD."deleted" = 0 AND NEW."deleted" = 1
        BEGIN
          UPDATE "app_stats"
          SET "total_questions" = MAX(0, "total_questions" - 1),
              "updated_at" = (unixepoch() * 1000)
          WHERE "id" = 1;
        END
      `);
      await db.run(sql`
        CREATE TRIGGER IF NOT EXISTS "trg_questions_after_restore"
        AFTER UPDATE OF "deleted" ON "questions"
        WHEN OLD."deleted" = 1 AND NEW."deleted" = 0
        BEGIN
          UPDATE "app_stats"
          SET "total_questions" = "total_questions" + 1,
              "updated_at" = (unixepoch() * 1000)
          WHERE "id" = 1;
        END
      `);
      await db.run(sql`
        CREATE TRIGGER IF NOT EXISTS "trg_users_after_insert"
        AFTER INSERT ON "users"
        BEGIN
          UPDATE "app_stats"
          SET "total_users" = "total_users" + 1,
              "updated_at" = (unixepoch() * 1000)
          WHERE "id" = 1;
        END
      `);
      await db.run(sql`
        CREATE TRIGGER IF NOT EXISTS "trg_users_after_delete"
        AFTER DELETE ON "users"
        BEGIN
          UPDATE "app_stats"
          SET "total_users" = MAX(0, "total_users" - 1),
              "updated_at" = (unixepoch() * 1000)
          WHERE "id" = 1;
        END
      `);
    })().catch((err) => {
      appStatsReadyPromise = null;
      throw err;
    });
  }
  return appStatsReadyPromise;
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
  } catch {
    // Table may not exist yet on an unmigrated D1 database; bootstrap once below
  }

  try {
    await ensureAppStatsReady();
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
    console.warn("[data-service] Failed to read/initialize app_stats:", err instanceof Error ? err.message : err);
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
}): Promise<{ rows: AdminQuestionSummaryRow[]; hasMore: boolean }> {
  const limit = Math.min(500, Math.max(1, options.limit ?? 50));
  const offset = Math.max(0, options.offset ?? 0);
  const whereClause = buildAdminQuestionConditions(options);

  const fetchedRows = await db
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
    .where(whereClause)
    .orderBy(desc(questions.updatedAt))
    .limit(limit + 1)
    .offset(offset);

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
      .orderBy(asc(examQuestions.questionOrder))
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

