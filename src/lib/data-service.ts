import { randomUUID } from "crypto";
import { db, getNeonSql } from "@/db";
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
import { desc, eq } from "drizzle-orm";
import { questionIdToIntId } from "@/lib/question-ids";

export type QuestionLike = {
  id: string;
  numericId?: number | null;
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
 * Fetches the authenticated user's pre-aggregated dashboard record (stats JSONB + bookmark_ids/mistake_ids INT[])
 * and recent test_attempts in a single Neon HTTP roundtrip (`sql.transaction`), allowing Neon to scale to zero immediately.
 */
export async function fetchUserDashboard(userId: string): Promise<{
  stats: UserStats;
  summary: DashboardSummary;
  bookmarkIds: number[];
  mistakeIds: number[];
  bookmarkNotes: Record<string, BookmarkNoteEntry>;
  recentAttempts: DashboardAttemptRow[];
}> {
  const sql = getNeonSql();
  if (sql) {
    const [userRows, attemptRows] = await sql.transaction([
      sql`
        SELECT
          "stats",
          "bookmark_ids",
          "mistake_ids",
          "bookmark_notes"
        FROM "users"
        WHERE "id" = ${userId}::uuid
        LIMIT 1
      `,
      sql`
        SELECT
          "id",
          "user_id",
          "exam_id",
          "title",
          "mode",
          "status",
          "question_ids",
          "responses",
          "duration",
          "negative_marking",
          "score",
          "max_score",
          "correct",
          "incorrect",
          "time_spent",
          "started_at",
          "completed_at"
        FROM "test_attempts"
        WHERE "user_id" = ${userId}::uuid
        ORDER BY "completed_at" DESC
        LIMIT 20
      `,
    ]);

    const uRow = userRows[0] as Record<string, unknown> | undefined;
    const stats = normalizeUserStats(uRow?.stats);
    const bookmarkIds = Array.isArray(uRow?.bookmark_ids)
      ? uRow.bookmark_ids.map(Number).filter((n) => Number.isInteger(n) && n > 0)
      : [];
    const mistakeIds = Array.isArray(uRow?.mistake_ids)
      ? uRow.mistake_ids.map(Number).filter((n) => Number.isInteger(n) && n > 0)
      : [];
    const bookmarkNotes =
      uRow?.bookmark_notes && typeof uRow.bookmark_notes === "object"
        ? (uRow.bookmark_notes as Record<string, BookmarkNoteEntry>)
        : {};

    const recentAttempts: DashboardAttemptRow[] = (attemptRows as Array<Record<string, unknown>>).map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      examId: r.exam_id ? String(r.exam_id) : null,
      title: String(r.title ?? "Practice Test"),
      mode: String(r.mode ?? "practice"),
      status: String(r.status ?? "completed"),
      questionIds: Array.isArray(r.question_ids) ? r.question_ids.map(String) : [],
      responses: (r.responses && typeof r.responses === "object" ? r.responses : {}) as Record<string, AttemptResponseItem>,
      duration: Number(r.duration ?? 30),
      negativeMarking: Boolean(r.negative_marking),
      score: Number(r.score ?? 0),
      maxScore: Number(r.max_score ?? 0),
      correct: Number(r.correct ?? 0),
      incorrect: Number(r.incorrect ?? 0),
      timeSpent: Number(r.time_spent ?? 0),
      startedAt: (r.started_at as Date | string) ?? new Date().toISOString(),
      completedAt: (r.completed_at as Date | string) ?? new Date().toISOString(),
    }));

    return {
      stats,
      summary: userStatsToSummary(stats),
      bookmarkIds,
      mistakeIds,
      bookmarkNotes,
      recentAttempts,
    };
  }

  // Local in-memory Drizzle fallback when DATABASE_URL is absent
  const [userRows, recentRows] = await Promise.all([
    db.select().from(users).where(eq(users.id, userId)).limit(1),
    db.select().from(testAttempts).where(eq(testAttempts.userId, userId)).orderBy(desc(testAttempts.completedAt)).limit(20),
  ]);
  const u = userRows[0];
  const stats = normalizeUserStats(u?.stats);
  return {
    stats,
    summary: userStatsToSummary(stats),
    bookmarkIds: Array.isArray(u?.bookmarkIds) ? u.bookmarkIds : [],
    mistakeIds: Array.isArray(u?.mistakeIds) ? u.mistakeIds : [],
    bookmarkNotes: (u?.bookmarkNotes as Record<string, BookmarkNoteEntry>) ?? {},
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
 * Single-write atomic test submission via Neon HTTP `sql.transaction`:
 *   1. Recomputes authoritative score & per-question `responses` JSONB on the server.
 *   2. Executes ONE single `INSERT INTO test_attempts` on submission (no in-progress writes).
 *   3. Atomically updates pre-aggregated `users.stats` JSONB & `users.mistake_ids` INT[] in the same transaction.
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

  const sql = getNeonSql();
  if (sql) {
    const cleanExamId =
      input.examId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.examId)
        ? input.examId
        : null;

    const [insertedRows, updatedUserRows] = await sql.transaction([
      sql`
        INSERT INTO "test_attempts" (
          "id", "user_id", "exam_id", "title", "mode", "status",
          "question_ids", "responses", "duration", "negative_marking",
          "score", "max_score", "correct", "incorrect", "time_spent",
          "started_at", "completed_at"
        )
        VALUES (
          ${attemptId}::uuid,
          ${input.userId}::uuid,
          ${cleanExamId}::uuid,
          ${input.title.slice(0, 140)},
          ${input.mode.slice(0, 40)},
          'completed',
          ${JSON.stringify(questionIds)}::jsonb,
          ${JSON.stringify(responses)}::jsonb,
          ${Math.max(0, Math.round(input.duration))},
          ${input.negativeMarking},
          ${Math.round(score)},
          ${Math.round(maxScore)},
          ${correct},
          ${incorrect},
          ${timeSpent},
          ${startedAt.toISOString()}::timestamp,
          ${now.toISOString()}::timestamp
        )
        ON CONFLICT ("id") DO UPDATE SET
          "responses" = EXCLUDED."responses",
          "score" = EXCLUDED."score",
          "max_score" = EXCLUDED."max_score",
          "correct" = EXCLUDED."correct",
          "incorrect" = EXCLUDED."incorrect",
          "time_spent" = EXCLUDED."time_spent",
          "negative_marking" = EXCLUDED."negative_marking",
          "status" = 'completed',
          "completed_at" = EXCLUDED."completed_at"
        RETURNING *
      `,
      sql`
        UPDATE "users"
        SET
          "stats" = jsonb_build_object(
            'tests_attempted', COALESCE(("stats"->>'tests_attempted')::int, 0) + 1,
            'questions_solved', COALESCE(("stats"->>'questions_solved')::int, 0) + ${solvedCount},
            'correct_answers', COALESCE(("stats"->>'correct_answers')::int, 0) + ${correct},
            'time_invested_sec', COALESCE(("stats"->>'time_invested_sec')::int, 0) + ${timeSpent},
            'streak_days', CASE
              WHEN "stats"->>'last_active_date' = ${todayIso} THEN GREATEST(1, COALESCE(("stats"->>'streak_days')::int, 1))
              WHEN "stats"->>'last_active_date' = ${yesterdayIso} THEN COALESCE(("stats"->>'streak_days')::int, 0) + 1
              ELSE 1
            END,
            'last_active_date', ${todayIso},
            'score_sum', COALESCE(("stats"->>'score_sum')::int, 0) + ${Math.round(score)},
            'max_score_sum', COALESCE(("stats"->>'max_score_sum')::int, 0) + ${Math.round(maxScore)}
          ),
          "mistake_ids" = COALESCE(
            ARRAY(
              SELECT DISTINCT m
              FROM unnest(COALESCE("mistake_ids", '{}'::integer[]) || ${uniqueWrong}::integer[]) AS m
              WHERE NOT (m = ANY(${uniqueCorrected}::integer[]))
              ORDER BY m
            ),
            '{}'::integer[]
          )
        WHERE "id" = ${input.userId}::uuid
        RETURNING "stats", "mistake_ids"
      `,
    ]);

    const attRow = (insertedRows[0] ?? {}) as Record<string, unknown>;
    const uRow = (updatedUserRows[0] ?? {}) as Record<string, unknown>;
    const nextStats = normalizeUserStats(uRow.stats);
    const nextMistakes = Array.isArray(uRow.mistake_ids) ? uRow.mistake_ids.map(Number) : [];

    return {
      attempt: {
        id: String(attRow.id ?? attemptId),
        userId: input.userId,
        examId: cleanExamId,
        title: String(attRow.title ?? input.title),
        mode: String(attRow.mode ?? input.mode),
        status: "completed",
        questionIds,
        responses,
        duration: Number(attRow.duration ?? input.duration),
        negativeMarking: input.negativeMarking,
        score: Math.round(score),
        maxScore: Math.round(maxScore),
        correct,
        incorrect,
        timeSpent,
        startedAt: startedAt.toISOString(),
        completedAt: now.toISOString(),
      },
      stats: nextStats,
      summary: userStatsToSummary(nextStats),
      mistakeIds: nextMistakes,
      negativePenalty,
    };
  }

  // Local in-memory Drizzle fallback when DATABASE_URL is unset
  const [inserted] = await db
    .insert(testAttempts)
    .values({
      id: attemptId,
      userId: input.userId,
      examId: input.examId,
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
    .returning();

  const [existingUser] = await db.select().from(users).where(eq(users.id, input.userId)).limit(1);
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

  await db
    .update(users)
    .set({
      stats: nextStats,
      mistakeIds: nextMistakeIds,
    })
    .where(eq(users.id, input.userId));

  return {
    attempt: {
      ...inserted,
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
  const sql = getNeonSql();

  if (sql) {
    const [existing] = (await sql`
      SELECT "bookmark_ids", "bookmark_notes"
      FROM "users"
      WHERE "id" = ${userId}::uuid
      LIMIT 1
    `) as Array<{ bookmark_ids?: number[]; bookmark_notes?: Record<string, BookmarkNoteEntry> }>;

    const currentIds = Array.isArray(existing?.bookmark_ids) ? existing.bookmark_ids.map(Number) : [];
    const currentNotes = existing?.bookmark_notes && typeof existing.bookmark_notes === "object"
      ? { ...existing.bookmark_notes }
      : {};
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

    await sql`
      UPDATE "users"
      SET
        "bookmark_ids" = ${nextIds}::integer[],
        "bookmark_notes" = ${JSON.stringify(currentNotes)}::jsonb
      WHERE "id" = ${userId}::uuid
    `;
    return { saved: !alreadySaved, bookmarkIds: nextIds };
  }

  const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  const currentIds = Array.isArray(u?.bookmarkIds) ? u.bookmarkIds : [];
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
  await db.update(users).set({ bookmarkIds: nextIds, bookmarkNotes: currentNotes }).where(eq(users.id, userId));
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

  const sql = getNeonSql();
  if (sql) {
    await sql`
      UPDATE "users"
      SET
        "bookmark_ids" = CASE
          WHEN ${questionIntId} = ANY(COALESCE("bookmark_ids", '{}'::integer[])) THEN "bookmark_ids"
          ELSE array_prepend(${questionIntId}, COALESCE("bookmark_ids", '{}'::integer[]))
        END,
        "bookmark_notes" = jsonb_set(
          COALESCE("bookmark_notes", '{}'::jsonb),
          ARRAY[${key}],
          ${JSON.stringify(entry)}::jsonb,
          true
        )
      WHERE "id" = ${userId}::uuid
    `;
    return;
  }

  const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  const currentIds = Array.isArray(u?.bookmarkIds) ? u.bookmarkIds : [];
  const nextIds = currentIds.includes(questionIntId) ? currentIds : [questionIntId, ...currentIds];
  const nextNotes = { ...((u?.bookmarkNotes as Record<string, BookmarkNoteEntry>) ?? {}), [key]: entry };
  await db.update(users).set({ bookmarkIds: nextIds, bookmarkNotes: nextNotes }).where(eq(users.id, userId));
}
