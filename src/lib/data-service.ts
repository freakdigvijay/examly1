import { randomUUID } from "crypto";
import { db } from "@/db";
import {
  DEFAULT_USER_STATS,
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
import { questionIdToIntId } from "@/lib/question-ids";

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
export async function fetchUserDashboard(userId: string): Promise<{
  stats: UserStats;
  summary: DashboardSummary;
  bookmarkIds: number[];
  mistakeIds: number[];
  bookmarkNotes: Record<string, BookmarkNoteEntry>;
  recentAttempts: DashboardAttemptRow[];
}> {
  const [userRows, recentRows] = await db.batch([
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

  const u = userRows[0];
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

export type SubmitTestInput = {
  userId: string;
  attemptId?: string | null;
  examId: string | null;
  title: string;
  mode: string;
  duration: number;
  negativeMarking: boolean;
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
  const responses: Record<string, AttemptResponseItem> = {};
  const questionIds = input.selectedQuestions.map((q) => q.id);
  let score = 0;
  let maxScore = 0;
  let correct = 0;
  let incorrect = 0;
  let solvedCount = 0;
  let accumulatedQSeconds = 0;

  const wrongIntIds: number[] = [];
  const correctedIntIds: number[] = [];

  for (const q of input.selectedQuestions) {
    maxScore += Math.max(1, Number(q.marks) || 1);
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
        marksAwarded = Math.max(1, Number(q.marks) || 1);
        score += marksAwarded;
        correctedIntIds.push(intId);
      } else {
        incorrect++;
        const penalty = input.negativeMarking ? Math.max(0, Number(q.negativeMarks) || 0) : 0;
        marksAwarded = -penalty;
        score -= penalty;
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

  const attemptId =
    input.attemptId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.attemptId)
      ? input.attemptId
      : randomUUID();

  const todayIso = now.toISOString().slice(0, 10);
  const yesterdayIso = new Date(now.getTime() - 86400000).toISOString().slice(0, 10);
  const negativePenalty = input.negativeMarking ? Number((incorrect * 0.25).toFixed(2)) : 0;

  const uniqueWrong = Array.from(new Set(wrongIntIds));
  const uniqueCorrected = Array.from(new Set(correctedIntIds.filter((id) => !uniqueWrong.includes(id))));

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
    questions_solved: prevStats.questions_solved + solvedCount,
    correct_answers: prevStats.correct_answers + correct,
    time_invested_sec: prevStats.time_invested_sec + timeSpent,
    streak_days: nextStreak,
    last_active_date: todayIso,
    score_sum: prevStats.score_sum + Math.round(score),
    max_score_sum: prevStats.max_score_sum + Math.round(maxScore),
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
        questionIds,
        responses,
        duration: Math.max(0, Math.round(input.duration)),
        negativeMarking: input.negativeMarking,
        score: Math.round(score),
        maxScore: Math.round(maxScore),
        correct,
        incorrect,
        timeSpent,
        startedAt,
        completedAt: now,
      })
      .onConflictDoUpdate({
        target: testAttempts.id,
        set: {
          responses,
          score: Math.round(score),
          maxScore: Math.round(maxScore),
          correct,
          incorrect,
          timeSpent,
          negativeMarking: input.negativeMarking,
          status: "completed",
          completedAt: now,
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
        questionIds,
        responses,
        duration: Math.max(0, Math.round(input.duration)),
        negativeMarking: input.negativeMarking,
        score: Math.round(score),
        maxScore: Math.round(maxScore),
        correct,
        incorrect,
        timeSpent,
      }),
      startedAt: startedAt.toISOString(),
      completedAt: now.toISOString(),
    },
    stats: nextStats,
    summary: userStatsToSummary(nextStats),
    mistakeIds: nextMistakeIds,
    negativePenalty,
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
