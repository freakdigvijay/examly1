import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { db, runWithD1RowBudget, unwrapD1RowLimitError } from "@/db";
import { users, questions, examQuestions, testAttempts, newsletterSubscribers, mockTests, leaderboardFakeUsers } from "@/db/schema";
import { eq, and, inArray, desc, or, sql } from "drizzle-orm";
import { ensureSeed, slugify } from "@/lib/seed";
import { getUser, createSession, clearSession, hashPassword, verifyPassword, createPasswordReset, resetPassword } from "@/lib/auth";
import { getWorkspaceData, safeUser, fullTestQuestion, invalidateActiveMockTestsCache, type QuestionLike } from "@/lib/workspace";
import { revalidateTag } from "next/cache";
import { ensureLeaderboardFakeUsersTable, getLeaderboardEntries, normalizeUserStats } from "@/lib/data-service";
import { savePaymentSettings, validateCustomQrInput, validateUpiVpa, isUserAdFree, getSystemSettings, saveSystemSettings } from "@/lib/youpi";
import { sanitizeSyllabusSections } from "@/lib/exam-pattern";
import {
  getStaticAllQuestions,
  getStaticCatalog,
  getStaticCatalogHi,
  getStaticCategories,
  getStaticDailyCa,
  getStaticUpdatesRaw,
  saveStaticCatalog,
  saveStaticCategories,
  saveStaticUpdates,
  StaticCatalogReadOnlyError,
  type ExamSubjectWeightage,
  type RawPostEn,
  type RawPostHiMap,
} from "@/lib/static-data";
import {
  applyQuestionBankStatsDelta,
  fisherYatesShuffle,
  getAdminExamAssignedDetail,
  getAppStats,
  getCachedExamLinkMeta,
  getDbGradingOverridesByIds,
  getDbQuestionOverridesByIds,
  getExistingDbQuestionIds,
  getQuestionBankStats,
  gradeQuestionsInMemory,
  invalidateQuestionStatsCache,
  pickRandomDbQuestionsByTopicSeq,
  queryAdminDbQuestionSummaries,
  questionInputToJsonbColumns,
  rebuildQuestionBankStats,
  reserveQuestionSequences,
  resolveQuestionsByIds,
  resolveQuestionsByIntIds,
  rowToQuestionLike,
  submitTestAtomically,
  toQuestionSummaryDto,
  toggleUserBookmark,
  updateUserBookmarkNote,
  type AdminQuestionSummaryRow,
  type GradingQuestionInput,
} from "@/lib/data-service";
import { questionIdToIntId } from "@/lib/question-ids";
import {
  GUEST_MAX_QUESTIONS,
  normalizeNegativeMarkRatio,
  resolveExamDefaultNegativeMark,
} from "@/lib/negative-marking";

export const dynamic = "force-dynamic";
const error = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

function canUsePaidFeatures(
  user: typeof users.$inferSelect,
  previewPaid: unknown
): boolean {
  if (isUserAdFree(user) || user.role === "admin") return true;
  if (user.email === "demo@examly.com" && previewPaid === true) return true;
  return false;
}

const WEEKLY_FREE_MOCK_LIMIT = 1;
const WEEK_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

async function getWeeklyMockUsedCount(userId: string): Promise<number> {
  const cutoff = Date.now() - WEEK_WINDOW_MS;
  const recent = await db
    .select({ mode: testAttempts.mode, startedAt: testAttempts.startedAt })
    .from(testAttempts)
    .where(eq(testAttempts.userId, userId))
    .orderBy(desc(testAttempts.startedAt))
    .limit(30);
  return recent.filter(
    (a) => (a.mode === "mock" || a.mode === "weekly_mock") && new Date(a.startedAt).getTime() >= cutoff
  ).length;
}

const ALLOWED_POST_CATEGORIES = ["latest_jobs", "admit_card", "result", "answer_key", "syllabus"] as const;

function sanitizeHttpsUrl(raw: unknown): string | null {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  try {
    const u = new URL(value);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

function sanitizePathOrHttpsUrl(raw: unknown): string | null {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  if (value.startsWith("/") && !value.startsWith("//") && !/[\s"'<>\\]/.test(value)) {
    return value.slice(0, 220);
  }
  return sanitizeHttpsUrl(value);
}

function sanitizeImageInput(raw: unknown): string | null {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i.test(value) && value.length <= 450000) {
    return value;
  }
  return sanitizeHttpsUrl(value);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function makeQuestionCode(): string {
  return `QB-${Date.now().toString(36).toUpperCase().slice(-4)}${Math.random().toString(36).toUpperCase().slice(2, 4)}`;
}

function parseTagsInput(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return Array.from(new Set(raw.map((t: unknown) => String(t ?? "").trim().slice(0, 40)).filter(Boolean))).slice(0, 20);
  }
  if (typeof raw === "string") {
    return Array.from(new Set(raw.split(/[,;|]+/).map((t) => t.trim().slice(0, 40)).filter(Boolean))).slice(0, 20);
  }
  return [];
}

function sanitizeExamSubjectWeightages(
  raw: unknown,
  validSubjects: Array<{ id: string }>
): ExamSubjectWeightage[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const validIds = new Set(validSubjects.map((s) => s.id));
  const bySubId = new Map<string, ExamSubjectWeightage>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as { subjectId?: unknown; percentage?: unknown; excludedSubtopics?: unknown };
    const subjectId = String(rec.subjectId ?? "").trim();
    if (!subjectId || !validIds.has(subjectId)) continue;
    const rawPct = Number(rec.percentage);
    const percentage = Number.isFinite(rawPct)
      ? Math.min(100, Math.max(0, Math.round(rawPct * 100) / 100))
      : 0;
    const rawExcluded = Array.isArray(rec.excludedSubtopics) ? rec.excludedSubtopics : [];
    const seenSub = new Set<string>();
    const excludedSubtopics: string[] = [];
    for (const st of rawExcluded) {
      const trimmed = String(st ?? "").trim().slice(0, 120);
      if (!trimmed) continue;
      const lower = trimmed.toLowerCase();
      if (seenSub.has(lower)) continue;
      seenSub.add(lower);
      excludedSubtopics.push(trimmed);
      if (excludedSubtopics.length >= 100) break;
    }
    bySubId.set(subjectId, {
      subjectId,
      percentage,
      ...(excludedSubtopics.length ? { excludedSubtopics } : {}),
    });
    if (bySubId.size >= 50) break;
  }
  const list = Array.from(bySubId.values());
  return list.length > 0 ? list : undefined;
}

function allocateCountsByPercentage(
  weights: Array<{ subjectId: string; percentage: number }>,
  totalCount: number
): number[] {
  const totalPct = weights.reduce((sum, w) => sum + Math.max(0, w.percentage), 0);
  if (totalPct <= 0 || totalCount <= 0 || weights.length === 0) return weights.map(() => 0);
  const exacts = weights.map((w) => (Math.max(0, w.percentage) / totalPct) * totalCount);
  const floors = exacts.map((v) => Math.floor(v));
  let remainder = totalCount - floors.reduce((a, b) => a + b, 0);
  const order = exacts
    .map((v, idx) => ({ idx, frac: v - floors[idx], pct: weights[idx].percentage }))
    .sort((a, b) => b.frac - a.frac || b.pct - a.pct);
  for (let i = 0; i < order.length && remainder > 0; i++) {
    floors[order[i].idx] += 1;
    remainder -= 1;
  }
  return floors;
}

async function resolveExamPoolByExamId(
  examId: string,
  staticAllInput?: QuestionLike[]
): Promise<QuestionLike[]> {
  const staticAll = staticAllInput ?? (await getStaticAllQuestions());
  const [rawMappings, dbDirectRows] = await Promise.all([
    db.select().from(examQuestions).where(eq(examQuestions.examId, examId)).limit(500),
    db
      .select()
      .from(questions)
      .where(and(eq(questions.examId, examId), eq(questions.deleted, false), eq(questions.active, true)))
      .limit(500),
  ]);

  const dbMappings = rawMappings.sort((a, b) => a.questionOrder - b.questionOrder);
  const tombstonedIds = new Set(dbMappings.filter((m) => m.deleted).map((m) => m.questionId));
  const dbDirectMap = new Map(dbDirectRows.map((row) => [row.id, rowToQuestionLike(row)]));

  const idsToResolve = new Set<string>();
  for (const m of dbMappings) {
    if (!m.deleted && !dbDirectMap.has(m.questionId)) {
      idsToResolve.add(m.questionId);
    }
  }
  for (const q of staticAll) {
    if (q.examId === examId && !tombstonedIds.has(q.id) && !dbDirectMap.has(q.id)) {
      idsToResolve.add(q.id);
    }
  }

  const resolvedMap = idsToResolve.size
    ? await resolveQuestionsByIds(Array.from(idsToResolve), staticAll)
    : new Map<string, QuestionLike>();

  const qById = new Map<string, QuestionLike>(resolvedMap);
  for (const [id, q] of dbDirectMap.entries()) {
    if (q.active !== false && !q.deleted) qById.set(id, q);
  }

  const seenOrTombstoned = new Set<string>();
  const ordered: QuestionLike[] = [];

  for (const m of dbMappings) {
    seenOrTombstoned.add(m.questionId);
    if (m.deleted) continue;
    const base = qById.get(m.questionId);
    if (!base) continue;
    ordered.push({
      ...base,
      marks: m.marksOverride !== null && m.marksOverride !== undefined ? m.marksOverride : base.marks,
      negativeMarks: m.negativeMarksOverride !== null && m.negativeMarksOverride !== undefined ? m.negativeMarksOverride : base.negativeMarks,
    });
  }

  for (const q of qById.values()) {
    if (q.examId === examId && !seenOrTombstoned.has(q.id)) {
      seenOrTombstoned.add(q.id);
      ordered.push(q);
    }
  }

  return ordered;
}

async function getJsonCatalog() {
  const [categories, catalog, hiCatalog] = await Promise.all([
    getStaticCategories(),
    getStaticCatalog(),
    getStaticCatalogHi(),
  ]);
  return {
    categories,
    catalog,
    hiCatalog,
    mergedExams: catalog.exams,
    mergedSubjects: catalog.subjects,
    mergedTopics: catalog.topics,
  };
}

async function getExamMappingsByQuestionIds(
  questionIds: string[]
): Promise<Array<typeof examQuestions.$inferSelect>> {
  const uniqueIds = Array.from(new Set(questionIds.filter(Boolean)));
  const rows: Array<typeof examQuestions.$inferSelect> = [];
  for (let i = 0; i < uniqueIds.length; i += 40) {
    const chunk = uniqueIds.slice(i, i + 40);
    const part = await db.select().from(examQuestions).where(inArray(examQuestions.questionId, chunk)).limit(500);
    rows.push(...part);
  }
  return rows;
}

function findExamsUsingQuestionFromMappings(
  questionId: string,
  questionObj: QuestionLike | undefined,
  mappingsForQuestion: Array<typeof examQuestions.$inferSelect>,
  mergedExams: Array<{ id: string; name: string }>
): Array<{ id: string; name: string }> {
  const examNameById = new Map(mergedExams.map((e) => [e.id, e.name]));
  const activeExamIds = new Set<string>();
  const tombstonedExamIds = new Set<string>();

  for (const m of mappingsForQuestion) {
    if (m.questionId !== questionId) continue;
    if (m.deleted) tombstonedExamIds.add(m.examId);
    else if (examNameById.has(m.examId)) activeExamIds.add(m.examId);
  }

  if (questionObj?.examId && examNameById.has(questionObj.examId) && !tombstonedExamIds.has(questionObj.examId)) {
    activeExamIds.add(questionObj.examId);
  }

  return Array.from(activeExamIds).map((id) => ({ id, name: examNameById.get(id) ?? id }));
}

async function resolveQuestionsForGrading(
  questionIds: string[],
  cleanExamId: string | null
): Promise<GradingQuestionInput[]> {
  const uniqueIds = Array.from(new Set(questionIds.map((id) => String(id || "").trim()).filter(Boolean))).slice(0, 100);
  if (!uniqueIds.length) return [];
  const idSet = new Set(uniqueIds);

  const staticAll = await getStaticAllQuestions();
  const qMap = new Map<string, GradingQuestionInput>();
  for (const q of staticAll) {
    if (q.active !== false && idSet.has(q.id)) {
      qMap.set(q.id, {
        id: q.id,
        numericId: questionIdToIntId(q.id),
        options: q.options,
        correctAnswers: q.correctAnswers,
        marks: q.marks,
        negativeMarks: q.negativeMarks,
        active: q.active,
        deleted: q.deleted,
      });
    }
  }

  const dbOverrides = await getDbGradingOverridesByIds(uniqueIds);
  for (const [id, q] of dbOverrides.entries()) {
    if (q.active !== false && !q.deleted) qMap.set(id, q);
    else qMap.delete(id);
  }

  const mappingByQ = new Map<string, { marksOverride: number | null; negativeMarksOverride: number | null }>();
  if (cleanExamId && qMap.size > 0) {
    const activeIds = Array.from(qMap.keys());
    for (let i = 0; i < activeIds.length; i += 40) {
      const chunk = activeIds.slice(i, i + 40);
      const examMappings = await db
        .select({
          questionId: examQuestions.questionId,
          marksOverride: examQuestions.marksOverride,
          negativeMarksOverride: examQuestions.negativeMarksOverride,
          deleted: examQuestions.deleted,
        })
        .from(examQuestions)
        .where(and(eq(examQuestions.examId, cleanExamId), inArray(examQuestions.questionId, chunk)));
      for (const m of examMappings) {
        if (!m.deleted) {
          mappingByQ.set(m.questionId, {
            marksOverride: m.marksOverride,
            negativeMarksOverride: m.negativeMarksOverride,
          });
        }
      }
    }
  }

  return questionIds
    .map((id) => {
      const base = qMap.get(id);
      if (!base) return null;
      const m = mappingByQ.get(id);
      return {
        ...base,
        marks: m?.marksOverride !== null && m?.marksOverride !== undefined ? m.marksOverride : base.marks,
        negativeMarks:
          m?.negativeMarksOverride !== null && m?.negativeMarksOverride !== undefined
            ? m.negativeMarksOverride
            : base.negativeMarks,
      };
    })
    .filter((q): q is GradingQuestionInput => Boolean(q));
}

function scaleDifficultyMix(
  easy: number,
  medium: number,
  hard: number,
  target: number
): { easy: number; medium: number; hard: number } {
  const total = easy + medium + hard;
  if (total <= 0 || target <= 0) return { easy: 0, medium: 0, hard: 0 };
  if (target >= total) return { easy, medium, hard };
  const exact = [
    { key: "easy" as const, raw: (easy * target) / total },
    { key: "medium" as const, raw: (medium * target) / total },
    { key: "hard" as const, raw: (hard * target) / total },
  ];
  const counts = {
    easy: Math.floor(exact[0].raw),
    medium: Math.floor(exact[1].raw),
    hard: Math.floor(exact[2].raw),
  };
  let rem = target - (counts.easy + counts.medium + counts.hard);
  const byRemainder = [...exact].sort((a, b) => (b.raw - Math.floor(b.raw)) - (a.raw - Math.floor(a.raw)));
  for (const item of byRemainder) {
    if (rem <= 0) break;
    counts[item.key] += 1;
    rem -= 1;
  }
  return counts;
}

async function selectSessionQuestions({
  body,
  user,
  isGuest,
  sysSettings,
  requestedCountOverride,
  batchSizeOverride,
  isBatchAppend = false,
}: {
  body: Record<string, unknown>;
  user: typeof users.$inferSelect | null;
  isGuest: boolean;
  sysSettings: Awaited<ReturnType<typeof getSystemSettings>>;
  requestedCountOverride?: number;
  batchSizeOverride?: number | null;
  isBatchAppend?: boolean;
}): Promise<{
  picked: QuestionLike[];
  requestedCount: number;
  effectiveFetchCount: number;
  hasMorePool: boolean;
  resetSeenScope: boolean;
  isWeeklyMock: boolean;
  isSubjectMode: boolean;
  staticCatalog: Awaited<ReturnType<typeof getStaticCatalog>>;
  allSubjects: Array<{ id: string; examId: string | null; name: string; deleted?: boolean }>;
  subjectOverlay: Map<string, { id: string; examId: string | null; name: string; deleted?: boolean }>;
  subjectIds: string[];
}> {
  const requestedSource = isGuest ? "all" : String(body.source ?? "all");
  const isWeeklyMock = body.mode === "weekly_mock";
  const isSubjectMode = body.mode === "subject";
  const staticCatalog = await getStaticCatalog();
  const subjectOverlay = new Map<string, { id: string; examId: string | null; name: string; deleted?: boolean }>(
    staticCatalog.subjects.map((s) => [s.id, { ...s, deleted: false }])
  );
  const allSubjects = Array.from(subjectOverlay.values()).filter((s) => !s.deleted);

  const topicOverlay = new Map<string, { id: string; subjectId: string; name: string; deleted?: boolean }>(
    staticCatalog.topics.map((tp) => [tp.id, { ...tp, deleted: false }])
  );
  const allTopics = Array.from(topicOverlay.values()).filter((tp) => !tp.deleted);

  const rawSubjectIds: unknown[] = Array.isArray(body.subjectIds) ? body.subjectIds : body.subjectId ? [body.subjectId] : [];
  const subjectIds: string[] = rawSubjectIds.map((x) => String(x ?? "").trim()).filter(Boolean);
  const selectedSubjectNames = new Set(
    subjectIds
      .map((id: string) => subjectOverlay.get(id)?.name.trim().toLowerCase())
      .filter((name: string | undefined): name is string => Boolean(name))
  );
  const expandedSubjectIds = selectedSubjectNames.size
    ? Array.from(
        new Set([
          ...subjectIds,
          ...allSubjects
            .filter((s) => selectedSubjectNames.has(s.name.trim().toLowerCase()))
            .map((s) => s.id),
        ])
      )
    : subjectIds;

  const rawTopicIds: unknown[] = Array.isArray(body.topicIds) ? body.topicIds : body.topicId ? [body.topicId] : [];
  const topicIds: string[] = rawTopicIds.map((x) => String(x ?? "").trim()).filter(Boolean);
  const selectedTopicNames = new Set(
    topicIds
      .map((id: string) => topicOverlay.get(id)?.name.trim().toLowerCase())
      .filter((name: string | undefined): name is string => Boolean(name))
  );
  const expandedTopicIds = selectedTopicNames.size
    ? Array.from(
        new Set([
          ...topicIds,
          ...allTopics
            .filter((tp) => selectedTopicNames.has(tp.name.trim().toLowerCase()))
            .map((tp) => tp.id),
        ])
      )
    : topicIds;

  const rawMix = body.questionMix && typeof body.questionMix === "object"
    ? (body.questionMix as { easy?: unknown; medium?: unknown; hard?: unknown })
    : null;
  let fullMixEasy = rawMix ? Math.min(100, Math.max(0, Math.round(Number(rawMix.easy) || 0))) : 0;
  let fullMixMedium = rawMix ? Math.min(100, Math.max(0, Math.round(Number(rawMix.medium) || 0))) : 0;
  let fullMixHard = rawMix ? Math.min(100, Math.max(0, Math.round(Number(rawMix.hard) || 0))) : 0;
  let fullMixTotal = fullMixEasy + fullMixMedium + fullMixHard;

  const maxAllowedCount = isGuest ? GUEST_MAX_QUESTIONS : 100;
  if (isGuest && fullMixTotal > GUEST_MAX_QUESTIONS) {
    const scaled = scaleDifficultyMix(fullMixEasy, fullMixMedium, fullMixHard, GUEST_MAX_QUESTIONS);
    fullMixEasy = scaled.easy;
    fullMixMedium = scaled.medium;
    fullMixHard = scaled.hard;
    fullMixTotal = fullMixEasy + fullMixMedium + fullMixHard;
  }
  const hasQuestionMix = fullMixTotal > 0;

  const requestedCount = requestedCountOverride !== undefined
    ? Math.min(maxAllowedCount, Math.max(1, requestedCountOverride))
    : hasQuestionMix
      ? Math.min(maxAllowedCount, Math.max(1, fullMixTotal))
      : Math.min(
          maxAllowedCount,
          Math.max(1, Number(body.count) || (isWeeklyMock ? 25 : sysSettings.defaultQuestionCount || (isSubjectMode ? 25 : 10)))
        );

  const rawBatchSize = batchSizeOverride !== undefined
    ? batchSizeOverride
    : body.batchSize !== undefined && body.batchSize !== null && body.batchSize !== ""
      ? Math.min(25, Math.max(1, Math.round(Number(body.batchSize) || 0)))
      : null;

  const effectiveFetchCount = rawBatchSize
    ? Math.min(requestedCount, Math.max(1, rawBatchSize))
    : requestedCount;

  const scaledMix = hasQuestionMix
    ? scaleDifficultyMix(fullMixEasy, fullMixMedium, fullMixHard, effectiveFetchCount)
    : { easy: 0, medium: 0, hard: 0 };
  const mixEasy = scaledMix.easy;
  const mixMedium = scaledMix.medium;
  const mixHard = scaledMix.hard;

  const rawClientExcludeIds = Array.isArray(body.excludeIds)
    ? body.excludeIds.map((x: unknown) => String(x ?? "").trim()).filter(Boolean).slice(0, 140)
    : [];
  const clientExcludeSet = new Set<string>(rawClientExcludeIds);

  const filterTags = parseTagsInput(body.tags).map((tg) => tg.toLowerCase());
  const examIdStr = body.examId ? String(body.examId).trim() : "";

  const subjectIdsByLowerName = new Map<string, string[]>();
  for (const s of allSubjects) {
    const key = s.name.trim().toLowerCase();
    const list = subjectIdsByLowerName.get(key) ?? [];
    list.push(s.id);
    subjectIdsByLowerName.set(key, list);
  }
  const getSubjectAliasIds = (subId: string): string[] => {
    const sub = subjectOverlay.get(subId);
    if (!sub) return [subId];
    const aliases = subjectIdsByLowerName.get(sub.name.trim().toLowerCase()) ?? [subId];
    return aliases.includes(subId) ? aliases : [subId, ...aliases];
  };

  const selectedExam = examIdStr
    ? staticCatalog.exams.find((e) => e.id === examIdStr && !e.deleted)
    : undefined;
  const examWeightages = (selectedExam?.subjectWeightages ?? []).filter(
    (w) => subjectOverlay.has(w.subjectId) && !subjectOverlay.get(w.subjectId)?.deleted
  );
  const excludedSubtopicsBySubId = new Map<string, Set<string>>();
  for (const w of examWeightages) {
    const list = (w.excludedSubtopics ?? []).map((st) => st.trim().toLowerCase()).filter(Boolean);
    if (!list.length) continue;
    for (const aliasId of getSubjectAliasIds(w.subjectId)) {
      const existingSet = excludedSubtopicsBySubId.get(aliasId) ?? new Set<string>();
      for (const st of list) existingSet.add(st);
      excludedSubtopicsBySubId.set(aliasId, existingSet);
    }
  }
  const isSubtopicExcludedForExam = (q: Pick<QuestionLike, "subjectId" | "subtopic">): boolean => {
    if (!examIdStr || excludedSubtopicsBySubId.size === 0) return false;
    const st = q.subtopic ? q.subtopic.trim().toLowerCase() : "";
    if (!st) return false;
    return excludedSubtopicsBySubId.get(q.subjectId)?.has(st) ?? false;
  };
  const activeExamWeights = examWeightages.filter((w) => w.percentage > 0);
  const useExamSubjectWeightage =
    Boolean(selectedExam) &&
    activeExamWeights.length > 0 &&
    subjectIds.length === 0 &&
    topicIds.length === 0;

  const matchesBaseFilters = (q: QuestionLike, ignoreDifficulty = false) =>
    !isSubtopicExcludedForExam(q) &&
    (!topicIds.length || (q.topicId !== null && (topicIds.includes(q.topicId) || expandedTopicIds.includes(q.topicId)))) &&
    (ignoreDifficulty || !body.difficulty || body.difficulty === "Mixed" || q.difficulty === body.difficulty) &&
    (!body.language || body.language === "All" || body.language === "Bilingual" || q.language === "Bilingual" || q.language === body.language) &&
    (!filterTags.length || (q.tags ?? []).some((tg) => filterTags.includes(tg.trim().toLowerCase())));

  const canUseCachedPoolRandomPath =
    (requestedSource === "all" || requestedSource === "unattempted") &&
    (!body.includeBookmarked || isGuest) &&
    body.order !== "sequential";

  let picked: QuestionLike[] = [];
  let resetSeenScope = false;

  const runSelectionPass = async (applyClientExcludes: boolean): Promise<QuestionLike[]> => {
    const activeClientExcludes = applyClientExcludes ? clientExcludeSet : new Set<string>();
    let passPicked: QuestionLike[] = [];

    if (canUseCachedPoolRandomPath) {
      const diffFilter = body.difficulty ? String(body.difficulty) : undefined;
      const langFilter = body.language ? String(body.language) : undefined;

      let attemptedIds = new Set<string>();
      if (!isGuest && user && requestedSource === "unattempted") {
        const previous = await db
          .select({ questionIds: testAttempts.questionIds })
          .from(testAttempts)
          .where(eq(testAttempts.userId, user.id))
          .orderBy(desc(testAttempts.completedAt))
          .limit(30);
        attemptedIds = new Set(previous.flatMap((a) => a.questionIds || []));
      }
      const combinedExcludeIds = new Set<string>([...attemptedIds, ...activeClientExcludes]);

      const pickFromCachedPool = async (opts: {
        examId: string;
        primarySubIds?: string[];
        subIds: string[];
        primaryTopIds?: string[];
        topIds: string[];
        difficulty?: string;
        language?: string;
        tags?: string[];
        excludeSubtopics?: string[];
        includeReusable?: boolean;
        count: number;
        excludeIds?: Set<string>;
      }): Promise<QuestionLike[]> => {
        if (opts.count <= 0) return [];
        const effectiveSubIds = opts.primarySubIds?.length ? opts.primarySubIds : opts.subIds;
        const effectiveTopIds = opts.primaryTopIds?.length ? opts.primaryTopIds : opts.topIds;

        const dbRows = await pickRandomDbQuestionsByTopicSeq({
          examId: opts.examId || null,
          subjectIds: effectiveSubIds.length ? effectiveSubIds : undefined,
          fallbackSubjectIds: opts.subIds.length ? opts.subIds : undefined,
          topicIds: effectiveTopIds.length ? effectiveTopIds : undefined,
          difficulty: opts.difficulty,
          tags: opts.tags,
          excludeSubtopics: opts.excludeSubtopics,
          language: opts.language,
          excludeIds: opts.excludeIds,
          includeReusableSubjects: opts.includeReusable,
          limit: opts.count,
        });

      const filteredDbRows = dbRows.filter((dq) => !isSubtopicExcludedForExam(dq));
      const poolMap = new Map<string, QuestionLike>();
      if (filteredDbRows.length > 0) {
        if (opts.examId) {
          const pickedIds = filteredDbRows.map((q) => q.id);
          const examOverrides: Array<{
            questionId: string;
            marksOverride: number | null;
            negativeMarksOverride: number | null;
            deleted: boolean;
          }> = [];
          for (let i = 0; i < pickedIds.length; i += 40) {
            const chunk = pickedIds.slice(i, i + 40);
            const part = await db
              .select({
                questionId: examQuestions.questionId,
                marksOverride: examQuestions.marksOverride,
                negativeMarksOverride: examQuestions.negativeMarksOverride,
                deleted: examQuestions.deleted,
              })
              .from(examQuestions)
              .where(and(eq(examQuestions.examId, opts.examId), inArray(examQuestions.questionId, chunk)));
            examOverrides.push(...part);
          }
          const ovMap = new Map(examOverrides.map((m) => [m.questionId, m]));
          for (const dq of filteredDbRows) {
            const ov = ovMap.get(dq.id);
            if (ov?.deleted) continue;
            poolMap.set(dq.id, {
              ...dq,
              marks: ov?.marksOverride !== null && ov?.marksOverride !== undefined ? ov.marksOverride : dq.marks,
              negativeMarks:
                ov?.negativeMarksOverride !== null && ov?.negativeMarksOverride !== undefined
                  ? ov.negativeMarksOverride
                  : dq.negativeMarks,
            });
          }
        } else {
          for (const dq of filteredDbRows) {
            poolMap.set(dq.id, dq);
          }
        }
      }

      if (poolMap.size < opts.count) {
        const deficit = opts.count - poolMap.size;
        const excluded = new Set([...(opts.excludeIds ?? []), ...poolMap.keys()]);
        const [staticAll, linkMeta] = await Promise.all([
          getStaticAllQuestions(),
          opts.examId
            ? getCachedExamLinkMeta(opts.examId)
            : Promise.resolve({ activeLinkedIds: [] as string[], tombstonedIds: [] as string[] }),
        ]);

        const activeLinkSet = new Set(linkMeta.activeLinkedIds);
        const tombstonedSet = new Set(linkMeta.tombstonedIds);
        const allowReusableStatic = opts.includeReusable ?? (opts.subIds.length > 0 || opts.topIds.length > 0);
        const explicitExcludeSet = new Set(
          (opts.excludeSubtopics ?? []).map((st) => st.trim().toLowerCase()).filter(Boolean)
        );

        const staticMatching = staticAll.filter((q) => {
          if (q.deleted || q.active === false || excluded.has(q.id) || tombstonedSet.has(q.id)) return false;
          if (isSubtopicExcludedForExam(q)) return false;
          if (explicitExcludeSet.size > 0 && q.subtopic && explicitExcludeSet.has(q.subtopic.trim().toLowerCase())) {
            return false;
          }
          if (opts.examId) {
            const examMatches =
              q.examId === opts.examId ||
              activeLinkSet.has(q.id) ||
              (allowReusableStatic && !q.examId);
            if (!examMatches) return false;
          }
          if (opts.subIds.length && !opts.subIds.includes(q.subjectId)) return false;
          if (opts.topIds.length && (!q.topicId || !opts.topIds.includes(q.topicId))) return false;
          if (opts.difficulty && opts.difficulty !== "Mixed" && q.difficulty !== opts.difficulty) return false;
          if (
            opts.language &&
            opts.language !== "All" &&
            opts.language !== "Bilingual" &&
            q.language !== "Bilingual" &&
            q.language !== opts.language
          ) {
            return false;
          }
          if (opts.tags?.length) {
            const qTags = (q.tags ?? []).map((t) => t.trim().toLowerCase());
            if (!opts.tags.some((t) => qTags.includes(t))) return false;
          }
          return true;
        });

        const sampledStatic = fisherYatesShuffle(staticMatching).slice(0, deficit);
        if (sampledStatic.length > 0) {
          const staticOverrides = await getDbQuestionOverridesByIds(sampledStatic.map((q) => q.id));
          for (const sq of sampledStatic) {
            const ov = staticOverrides.get(sq.id);
            if (ov) {
              if (ov.active !== false && !ov.deleted && !excluded.has(ov.id) && !isSubtopicExcludedForExam(ov)) {
                poolMap.set(ov.id, ov);
              }
            } else {
              poolMap.set(sq.id, { ...sq, numericId: questionIdToIntId(sq.id) });
            }
          }
        }
      }

      return fisherYatesShuffle(Array.from(poolMap.values())).slice(0, opts.count);
    };

    const includeReusable =
      expandedSubjectIds.length > 0 || expandedTopicIds.length > 0 ? true : undefined;

    const scopedExcludeSubtopics = (() => {
      if (!examIdStr || excludedSubtopicsBySubId.size === 0) return undefined;
      if (subjectIds.length === 1) {
        const set = excludedSubtopicsBySubId.get(subjectIds[0]);
        return set && set.size > 0 ? Array.from(set) : undefined;
      }
      if (expandedTopicIds.length > 0 && subjectIds.length === 0) {
        const topicSubs = new Set(
          expandedTopicIds
            .map((tid) => topicOverlay.get(tid)?.subjectId)
            .filter((sid): sid is string => Boolean(sid))
        );
        if (topicSubs.size === 1) {
          const onlySubId = Array.from(topicSubs)[0];
          const set = excludedSubtopicsBySubId.get(onlySubId);
          return set && set.size > 0 ? Array.from(set) : undefined;
        }
      }
      return undefined;
    })();

    if (useExamSubjectWeightage) {
      const pickedMap = new Map<string, QuestionLike>();
      if (hasQuestionMix) {
        const easyCounts = allocateCountsByPercentage(activeExamWeights, mixEasy);
        const mediumCounts = allocateCountsByPercentage(activeExamWeights, mixMedium);
        const hardCounts = allocateCountsByPercentage(activeExamWeights, mixHard);
        const tasks: Array<Promise<QuestionLike[]>> = [];
        for (let i = 0; i < activeExamWeights.length; i++) {
          const w = activeExamWeights[i];
          const subAliases = getSubjectAliasIds(w.subjectId);
          const tiers: Array<[string, number]> = [
            ["Easy", easyCounts[i] ?? 0],
            ["Medium", mediumCounts[i] ?? 0],
            ["Hard", hardCounts[i] ?? 0],
          ];
          for (const [tierDiff, tierCount] of tiers) {
            if (tierCount <= 0) continue;
            tasks.push(
              pickFromCachedPool({
                examId: examIdStr,
                primarySubIds: [w.subjectId],
                subIds: subAliases,
                topIds: [],
                difficulty: tierDiff,
                language: langFilter,
                tags: filterTags,
                excludeSubtopics: w.excludedSubtopics,
                includeReusable: true,
                count: tierCount,
                excludeIds: combinedExcludeIds,
              })
            );
          }
        }
        const batches = await Promise.all(tasks);
        for (const batch of batches) {
          for (const q of batch) {
            if (!pickedMap.has(q.id) && pickedMap.size < effectiveFetchCount) pickedMap.set(q.id, q);
          }
        }
      } else {
        const counts = allocateCountsByPercentage(activeExamWeights, effectiveFetchCount);
        const batches = await Promise.all(
          activeExamWeights.map((w, idx) => {
            const alloc = counts[idx] ?? 0;
            if (alloc <= 0) return Promise.resolve([] as QuestionLike[]);
            return pickFromCachedPool({
              examId: examIdStr,
              primarySubIds: [w.subjectId],
              subIds: getSubjectAliasIds(w.subjectId),
              topIds: [],
              difficulty: diffFilter,
              language: langFilter,
              tags: filterTags,
              excludeSubtopics: w.excludedSubtopics,
              includeReusable: true,
              count: alloc,
              excludeIds: combinedExcludeIds,
            });
          })
        );
        for (const batch of batches) {
          for (const q of batch) {
            if (!pickedMap.has(q.id) && pickedMap.size < effectiveFetchCount) pickedMap.set(q.id, q);
          }
        }
      }

      // If any weighted subject had fewer questions than its target, top up cleanly across the weighted subjects
      if (pickedMap.size < effectiveFetchCount) {
        const deficit = effectiveFetchCount - pickedMap.size;
        const excludeSet = new Set([...combinedExcludeIds, ...pickedMap.keys()]);
        const topUpCounts = allocateCountsByPercentage(activeExamWeights, deficit);
        const topUpBatches = await Promise.all(
          activeExamWeights.map((w, idx) => {
            const need = topUpCounts[idx] ?? 0;
            if (need <= 0) return Promise.resolve([] as QuestionLike[]);
            return pickFromCachedPool({
              examId: examIdStr,
              primarySubIds: [w.subjectId],
              subIds: getSubjectAliasIds(w.subjectId),
              topIds: [],
              difficulty: hasQuestionMix ? "Mixed" : diffFilter,
              language: langFilter,
              tags: filterTags,
              excludeSubtopics: w.excludedSubtopics,
              includeReusable: true,
              count: need,
              excludeIds: excludeSet,
            });
          })
        );
        for (const batch of topUpBatches) {
          for (const q of batch) {
            if (!pickedMap.has(q.id) && pickedMap.size < effectiveFetchCount) pickedMap.set(q.id, q);
          }
        }
      }

      passPicked = fisherYatesShuffle(Array.from(pickedMap.values())).slice(0, effectiveFetchCount);
    } else if (hasQuestionMix) {
      const [easyList, mediumList, hardList] = await Promise.all([
        pickFromCachedPool({
          examId: examIdStr,
          primarySubIds: subjectIds,
          subIds: expandedSubjectIds,
          primaryTopIds: topicIds,
          topIds: expandedTopicIds,
          difficulty: "Easy",
          language: langFilter,
          tags: filterTags,
          excludeSubtopics: scopedExcludeSubtopics,
          includeReusable,
          count: mixEasy,
          excludeIds: combinedExcludeIds,
        }),
        pickFromCachedPool({
          examId: examIdStr,
          primarySubIds: subjectIds,
          subIds: expandedSubjectIds,
          primaryTopIds: topicIds,
          topIds: expandedTopicIds,
          difficulty: "Medium",
          language: langFilter,
          tags: filterTags,
          excludeSubtopics: scopedExcludeSubtopics,
          includeReusable,
          count: mixMedium,
          excludeIds: combinedExcludeIds,
        }),
        pickFromCachedPool({
          examId: examIdStr,
          primarySubIds: subjectIds,
          subIds: expandedSubjectIds,
          primaryTopIds: topicIds,
          topIds: expandedTopicIds,
          difficulty: "Hard",
          language: langFilter,
          tags: filterTags,
          excludeSubtopics: scopedExcludeSubtopics,
          includeReusable,
          count: mixHard,
          excludeIds: combinedExcludeIds,
        }),
      ]);

      const pickedMap = new Map<string, QuestionLike>();
      for (const q of [...easyList, ...mediumList, ...hardList]) {
        if (!pickedMap.has(q.id) && pickedMap.size < effectiveFetchCount) {
          pickedMap.set(q.id, q);
        }
      }

      if (pickedMap.size < effectiveFetchCount) {
        const excludeSet = new Set([...combinedExcludeIds, ...pickedMap.keys()]);
        const topUp = await pickFromCachedPool({
          examId: examIdStr,
          primarySubIds: subjectIds,
          subIds: expandedSubjectIds,
          primaryTopIds: topicIds,
          topIds: expandedTopicIds,
          difficulty: "Mixed",
          language: langFilter,
          tags: filterTags,
          excludeSubtopics: scopedExcludeSubtopics,
          includeReusable: true,
          count: effectiveFetchCount - pickedMap.size,
          excludeIds: excludeSet,
        });
        for (const q of topUp) {
          if (!pickedMap.has(q.id) && pickedMap.size < effectiveFetchCount) pickedMap.set(q.id, q);
        }
      }

      passPicked = fisherYatesShuffle(Array.from(pickedMap.values())).slice(0, effectiveFetchCount);
    } else {
      const pickedMap = new Map<string, QuestionLike>();
      const primary = await pickFromCachedPool({
        examId: examIdStr,
        primarySubIds: subjectIds,
        subIds: expandedSubjectIds,
        primaryTopIds: topicIds,
        topIds: expandedTopicIds,
        difficulty: diffFilter,
        language: langFilter,
        tags: filterTags,
        excludeSubtopics: scopedExcludeSubtopics,
        includeReusable,
        count: effectiveFetchCount,
        excludeIds: combinedExcludeIds,
      });
      for (const q of primary) pickedMap.set(q.id, q);

      if (pickedMap.size === 0 && examIdStr && !subjectIds.length && !topicIds.length) {
        const examDirectSubIds = allSubjects.filter((s) => s.examId === examIdStr).map((s) => s.id);
        if (examDirectSubIds.length > 0) {
          const fallbackPool = await pickFromCachedPool({
            examId: examIdStr,
            primarySubIds: examDirectSubIds,
            subIds: examDirectSubIds,
            topIds: [],
            difficulty: diffFilter,
            language: langFilter,
            tags: filterTags,
            includeReusable: true,
            count: effectiveFetchCount,
            excludeIds: combinedExcludeIds,
          });
          for (const q of fallbackPool) pickedMap.set(q.id, q);
        }
      }

      if (isSubjectMode && pickedMap.size < effectiveFetchCount && expandedSubjectIds.length > 0) {
        const excludeSet = new Set([...combinedExcludeIds, ...pickedMap.keys()]);
        const extra = await pickFromCachedPool({
          examId: examIdStr,
          primarySubIds: subjectIds,
          subIds: expandedSubjectIds,
          topIds: [],
          excludeSubtopics: scopedExcludeSubtopics,
          includeReusable: true,
          count: effectiveFetchCount - pickedMap.size,
          excludeIds: excludeSet,
        });
        for (const q of extra) {
          if (!pickedMap.has(q.id) && pickedMap.size < effectiveFetchCount) pickedMap.set(q.id, q);
        }
      }

      if (
        (body.mode === "mock" || isWeeklyMock) &&
        pickedMap.size < effectiveFetchCount &&
        pickedMap.size > 0 &&
        !subjectIds.length &&
        !topicIds.length
      ) {
        const excludeSet = new Set([...combinedExcludeIds, ...pickedMap.keys()]);
        const extraGlobal = await pickFromCachedPool({
          examId: "",
          subIds: [],
          topIds: [],
          count: effectiveFetchCount - pickedMap.size,
          excludeIds: excludeSet,
        });
        for (const q of extraGlobal) {
          if (!pickedMap.has(q.id) && pickedMap.size < effectiveFetchCount) pickedMap.set(q.id, q);
        }
      }

      passPicked = fisherYatesShuffle(Array.from(pickedMap.values())).slice(0, effectiveFetchCount);
    }
  } else {
    const needsAttemptHistory =
      !isGuest &&
      Boolean(user) &&
      (requestedSource === "attempted" ||
        (requestedSource === "incorrect" && (!user?.mistakeIds || !user.mistakeIds.length)));

    const needBookmarkMap =
      !isGuest &&
      Boolean(user) &&
      (requestedSource === "bookmarked" || Boolean(body.includeBookmarked)) &&
      Array.isArray(user?.bookmarkIds) &&
      user.bookmarkIds.length > 0;

    const [staticAll, previous, bookmarkResolvedMap] = await Promise.all([
      getStaticAllQuestions(),
      needsAttemptHistory && user
        ? db
            .select({ questionIds: testAttempts.questionIds, responses: testAttempts.responses })
            .from(testAttempts)
            .where(eq(testAttempts.userId, user.id))
            .orderBy(desc(testAttempts.completedAt))
            .limit(30)
        : Promise.resolve([]),
      needBookmarkMap && user ? resolveQuestionsByIntIds(user.bookmarkIds) : Promise.resolve(new Map<number, QuestionLike>()),
    ]);

    const bookmarkedQuestions = Array.from(bookmarkResolvedMap.values());
    const bookmarkedIdSet = new Set(bookmarkedQuestions.map((q) => q.id));
    const attemptedIds = new Set(previous.flatMap((a) => a.questionIds || []));

    let wrongQuestionsList: QuestionLike[] = [];
    const wrongIds = new Set<string>();
    if (!isGuest && user && requestedSource === "incorrect") {
      if (Array.isArray(user.mistakeIds) && user.mistakeIds.length > 0) {
        const mistakeMap = await resolveQuestionsByIntIds(user.mistakeIds, staticAll);
        wrongQuestionsList = Array.from(mistakeMap.values());
        for (const q of wrongQuestionsList) wrongIds.add(q.id);
      } else if (previous.length > 0) {
        const candidateWrongMap = new Map<string, number[]>();
        for (const a of previous) {
          for (const [id, r] of Object.entries(a.responses || {})) {
            if (r.selected?.length && !candidateWrongMap.has(id)) {
              candidateWrongMap.set(id, r.selected);
            }
          }
        }
        const resolvedWrong = await resolveQuestionsByIds(Array.from(candidateWrongMap.keys()).slice(0, 100), staticAll);
        for (const [id, selected] of candidateWrongMap.entries()) {
          const q = resolvedWrong.get(id);
          if (q && JSON.stringify([...selected].sort()) !== JSON.stringify([...q.correctAnswers].sort())) {
            wrongIds.add(id);
            wrongQuestionsList.push(q);
          }
        }
      }
    }

    let basePool: QuestionLike[] = [];

    if (requestedSource === "bookmarked") {
      if (examIdStr) {
        const examPool = await resolveExamPoolByExamId(examIdStr, staticAll);
        const examSet = new Set(examPool.map((q) => q.id));
        basePool = bookmarkedQuestions.filter((q) => examSet.has(q.id) || q.examId === examIdStr);
      } else {
        basePool = bookmarkedQuestions;
      }
    } else if (requestedSource === "incorrect") {
      if (examIdStr) {
        const examPool = await resolveExamPoolByExamId(examIdStr, staticAll);
        const examSet = new Set(examPool.map((q) => q.id));
        basePool = wrongQuestionsList.filter((q) => examSet.has(q.id) || q.examId === examIdStr);
      } else {
        basePool = wrongQuestionsList;
      }
    } else if (requestedSource === "attempted") {
      const attemptedMap = await resolveQuestionsByIds(Array.from(attemptedIds).slice(0, 200), staticAll);
      basePool = Array.from(attemptedMap.values());
    } else if (examIdStr) {
      basePool = await resolveExamPoolByExamId(examIdStr, staticAll);
    } else {
      const seqDbRows = await pickRandomDbQuestionsByTopicSeq({
        subjectIds: subjectIds.length ? subjectIds : expandedSubjectIds.length ? expandedSubjectIds : undefined,
        fallbackSubjectIds: expandedSubjectIds.length ? expandedSubjectIds : undefined,
        topicIds: topicIds.length ? topicIds : expandedTopicIds.length ? expandedTopicIds : undefined,
        difficulty: hasQuestionMix ? undefined : body.difficulty ? String(body.difficulty) : undefined,
        tags: filterTags,
        language: body.language ? String(body.language) : undefined,
        excludeIds: activeClientExcludes,
        includeReusableSubjects: true,
        limit: effectiveFetchCount,
      });
      const poolMap = new Map<string, QuestionLike>();
      for (const q of seqDbRows) poolMap.set(q.id, q);
      if (poolMap.size < effectiveFetchCount) {
        const deficit = effectiveFetchCount - poolMap.size;
        const staticCandidates = staticAll
          .filter(
            (q) =>
              !activeClientExcludes.has(q.id) &&
              (!expandedSubjectIds.length || expandedSubjectIds.includes(q.subjectId)) &&
              matchesBaseFilters(q, hasQuestionMix) &&
              !poolMap.has(q.id)
          )
          .slice(0, deficit);
        const staticOverrides = staticCandidates.length
          ? await getDbQuestionOverridesByIds(staticCandidates.map((q) => q.id))
          : new Map<string, QuestionLike>();
        for (const sq of staticCandidates) {
          const ov = staticOverrides.get(sq.id);
          if (ov) {
            if (ov.active !== false && !ov.deleted && !activeClientExcludes.has(ov.id)) poolMap.set(ov.id, ov);
          } else if (sq.active !== false) {
            poolMap.set(sq.id, { ...sq, numericId: questionIdToIntId(sq.id) });
          }
        }
      }
      if (body.includeBookmarked && !isGuest) {
        for (const q of bookmarkedQuestions) {
          if (!poolMap.has(q.id) && !activeClientExcludes.has(q.id)) poolMap.set(q.id, q);
        }
      }
      basePool = Array.from(poolMap.values());
    }

    const matchesPoolFilter = (q: QuestionLike) => {
      if (activeClientExcludes.has(q.id)) return false;
      if (requestedSource === "bookmarked") return bookmarkedIdSet.has(q.id);
      if (requestedSource === "incorrect") return wrongIds.has(q.id);
      if (requestedSource === "attempted") return attemptedIds.has(q.id);
      return true;
    };

    let available = basePool.filter(
      (q) =>
        (!subjectIds.length || subjectIds.includes(q.subjectId)) &&
        matchesBaseFilters(q, hasQuestionMix) &&
        matchesPoolFilter(q)
    );
    if (available.length === 0 && expandedSubjectIds.length > subjectIds.length) {
      available = basePool.filter(
        (q) =>
          expandedSubjectIds.includes(q.subjectId) &&
          matchesBaseFilters(q, hasQuestionMix) &&
          matchesPoolFilter(q)
      );
    }

    if (body.includeBookmarked && !isGuest) {
      available = [
        ...available.filter((q) => bookmarkedIdSet.has(q.id)),
        ...available.filter((q) => !bookmarkedIdSet.has(q.id)),
      ];
    } else if (body.order !== "sequential") {
      available = fisherYatesShuffle(available);
    }

    if (hasQuestionMix) {
      const pickedIds = new Set<string>();
      const pickTier = (diff: string, want: number) => {
        let taken = 0;
        for (const q of available) {
          if (taken >= want) break;
          if (q.difficulty === diff && !pickedIds.has(q.id)) {
            passPicked.push(q);
            pickedIds.add(q.id);
            taken++;
          }
        }
      };
      pickTier("Easy", mixEasy);
      pickTier("Medium", mixMedium);
      pickTier("Hard", mixHard);
      if (passPicked.length < effectiveFetchCount) {
        for (const q of available) {
          if (passPicked.length >= effectiveFetchCount) break;
          if (!pickedIds.has(q.id)) {
            passPicked.push(q);
            pickedIds.add(q.id);
          }
        }
      }
    } else if (useExamSubjectWeightage && available.length > 0) {
      const counts = allocateCountsByPercentage(activeExamWeights, Math.min(effectiveFetchCount, available.length));
      const pickedIds = new Set<string>();
      for (let i = 0; i < activeExamWeights.length; i++) {
        const want = counts[i] ?? 0;
        if (want <= 0) continue;
        const subSet = new Set(getSubjectAliasIds(activeExamWeights[i].subjectId));
        let taken = 0;
        for (const q of available) {
          if (taken >= want) break;
          if (subSet.has(q.subjectId) && !pickedIds.has(q.id)) {
            passPicked.push(q);
            pickedIds.add(q.id);
            taken++;
          }
        }
      }
      if (passPicked.length < effectiveFetchCount) {
        for (const q of available) {
          if (passPicked.length >= effectiveFetchCount) break;
          if (!pickedIds.has(q.id)) {
            passPicked.push(q);
            pickedIds.add(q.id);
          }
        }
      }
    } else {
      passPicked = available.slice(0, effectiveFetchCount);
    }
  }
    return passPicked;
  };

  picked = await runSelectionPass(true);
  if (!isBatchAppend && picked.length === 0 && clientExcludeSet.size > 0) {
    picked = await runSelectionPass(false);
    resetSeenScope = picked.length > 0;
  }

  const hasMorePool = rawBatchSize !== null
    ? picked.length >= effectiveFetchCount && (isBatchAppend || effectiveFetchCount < requestedCount)
    : false;

  return {
    picked,
    requestedCount,
    effectiveFetchCount,
    hasMorePool,
    resetSeenScope,
    isWeeklyMock,
    isSubjectMode,
    staticCatalog,
    allSubjects,
    subjectOverlay,
    subjectIds,
  };
}

async function buildStartedTestSession({
  body,
  user,
  isGuest,
  sysSettings,
}: {
  body: Record<string, unknown>;
  user: typeof users.$inferSelect | null;
  isGuest: boolean;
  sysSettings: Awaited<ReturnType<typeof getSystemSettings>>;
}): Promise<
  | { errorMessage: string; status?: number }
  | { attempt: Record<string, unknown>; picked: QuestionLike[]; hasMorePool: boolean; resetSeenScope: boolean }
> {
  const selection = await selectSessionQuestions({
    body,
    user,
    isGuest,
    sysSettings,
    isBatchAppend: false,
  });
  const {
    picked,
    hasMorePool,
    resetSeenScope,
    isWeeklyMock,
    isSubjectMode,
    staticCatalog,
    allSubjects,
    subjectOverlay,
    subjectIds,
  } = selection;

  if (!picked.length) {
    return { errorMessage: "No questions match these filters. Try broadening your selection.", status: 400 };
  }

  const allExams = staticCatalog.exams.filter((e) => !e.deleted);
  const exam = body.examId
    ? allExams.find((e) => e.id === String(body.examId))
    : isSubjectMode
    ? undefined
    : allExams.find((e) => e.id === String(picked[0].examId));
  const primarySubject = subjectIds.length ? (allSubjects.find((s) => subjectIds.includes(s.id)) ?? subjectOverlay.get(subjectIds[0])) : null;
  const subjectName = primarySubject?.name || "Subject";
  const hasExplicitDuration = body.duration !== undefined && body.duration !== null && body.duration !== "" && Number.isFinite(Number(body.duration));
  const duration = hasExplicitDuration
    ? Math.min(180, Math.max(0, Math.round(Number(body.duration))))
    : (sysSettings.defaultTestDuration || (isSubjectMode ? 20 : 0));

  let presetTitle = "";
  let presetRatio: number | undefined;
  if (body.mockTestId && UUID_RE.test(String(body.mockTestId))) {
    const [preset] = await db
      .select({ title: mockTests.title, negativeMarking: mockTests.negativeMarking, negativeMarkRatio: mockTests.negativeMarkRatio })
      .from(mockTests)
      .where(eq(mockTests.id, String(body.mockTestId)))
      .limit(1);
    if (preset?.title) presetTitle = preset.title;
    if (preset) {
      presetRatio = preset.negativeMarkRatio ?? (preset.negativeMarking ? 0.25 : 0);
    }
  }

  const fallbackRatio = presetRatio ?? resolveExamDefaultNegativeMark(exam, sysSettings.defaultNegativeMarkRatio ?? (sysSettings.defaultNegativeMarking ? 0.25 : 0));
  const rawNeg = body.negativeMarkRatio !== undefined ? body.negativeMarkRatio : body.negativeMarking;
  const negativeMarkRatio = normalizeNegativeMarkRatio(rawNeg, fallbackRatio);
  const negativeMarking = negativeMarkRatio > 0;

  const testMode = isWeeklyMock
    ? "weekly_mock"
    : isSubjectMode
      ? "subject"
      : body.mode === "mock"
        ? "mock"
        : body.mode === "speed"
          ? "speed"
          : "practice";
  const defaultTitle = isWeeklyMock
    ? "All-India Live Weekly Mock"
    : presetTitle ||
      (isSubjectMode
        ? `${exam ? exam.name + " — " : ""}${subjectName} Sectional Test`
        : `${exam?.name ?? "Custom"} ${testMode === "mock" ? "Full Mock Test" : testMode === "speed" ? "Speed Drill" : "Practice"}`);
  const title = String(body.customTitle || "").trim().slice(0, 140) || defaultTitle;

  const attempt = {
    id: randomUUID(),
    userId: user?.id ?? "guest",
    examId: exam?.id ?? null,
    title,
    mode: testMode,
    status: "in_progress",
    questionIds: picked.map((q) => q.id),
    responses: {},
    duration,
    negativeMarking,
    negativeMarkRatio,
    score: 0,
    maxScore: picked.reduce((n, q) => n + q.marks, 0),
    correct: 0,
    incorrect: 0,
    timeSpent: 0,
    startedAt: new Date().toISOString(),
    completedAt: null,
    ...(isGuest ? { isLocalOnly: true } : {}),
  };

  cacheAttemptForGrading(attempt.id, picked);

  return { attempt, picked, hasMorePool, resetSeenScope };
}

const attemptGradingCache = new Map<string, { questions: GradingQuestionInput[]; expiresAt: number }>();
const ATTEMPT_GRADING_CACHE_MAX_SIZE = 500;
const ATTEMPT_GRADING_CACHE_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

function toGradingInputList(picked: QuestionLike[]): GradingQuestionInput[] {
  return picked.map((q) => ({
    id: q.id,
    numericId: q.numericId,
    options: q.options,
    correctAnswers: q.correctAnswers,
    marks: q.marks,
    negativeMarks: q.negativeMarks,
    active: q.active,
    deleted: q.deleted,
  }));
}

function cacheAttemptForGrading(attemptId: string, picked: QuestionLike[]) {
  if (!attemptId || !picked.length) return;
  if (attemptGradingCache.size > ATTEMPT_GRADING_CACHE_MAX_SIZE) {
    const oldestKey = attemptGradingCache.keys().next().value;
    if (oldestKey !== undefined) attemptGradingCache.delete(oldestKey);
  }
  attemptGradingCache.set(attemptId, {
    questions: toGradingInputList(picked),
    expiresAt: Date.now() + ATTEMPT_GRADING_CACHE_TTL_MS,
  });
}

function appendAttemptGradingCache(attemptId: string, picked: QuestionLike[]) {
  if (!attemptId || !picked.length) return;
  const existing = getCachedAttemptForGrading(attemptId);
  if (!existing) {
    cacheAttemptForGrading(attemptId, picked);
    return;
  }
  const seenIds = new Set(existing.map((q) => q.id));
  const additions = toGradingInputList(picked).filter((q) => !seenIds.has(q.id));
  if (!additions.length) return;
  attemptGradingCache.set(attemptId, {
    questions: [...existing, ...additions],
    expiresAt: Date.now() + ATTEMPT_GRADING_CACHE_TTL_MS,
  });
}

function getCachedAttemptForGrading(attemptId: string): GradingQuestionInput[] | null {
  if (!attemptId) return null;
  const entry = attemptGradingCache.get(attemptId);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    attemptGradingCache.delete(attemptId);
    return null;
  }
  return entry.questions;
}

export async function GET() {
  return runWithD1RowBudget(async () => {
    try {
      const data = await getWorkspaceData();
      const res = NextResponse.json(data);
      res.headers.set(
        "Cache-Control",
        data.user
          ? "private, no-store"
          : "public, s-maxage=300, stale-while-revalidate=3600"
      );
      return res;
    } catch (e) {
      const guardErr = unwrapD1RowLimitError(e);
      if (guardErr) {
        return NextResponse.json(
          {
            error: guardErr.userWarning,
            d1SafetyGuard: {
              stopped: true,
              reason: guardErr.reason,
              culprit: guardErr.culprit,
              rowsRead: guardErr.rowsRead,
              rowsWritten: guardErr.rowsWritten,
              limit: guardErr.limit,
              sqlPreview: guardErr.sqlPreview,
            },
          },
          { status: 429 }
        );
      }
      console.error("GET /api/app error:", e);
      return error("Unable to load workspace.", 500);
    }
  });
}

export async function POST(request: NextRequest) {
  return runWithD1RowBudget(async () => {
    try {
      const body = await request.json();
      const action = String(body.action ?? "");
    if (action === "logout") {
      await clearSession();
      return NextResponse.json({ ok: true });
    }
    await ensureSeed();

    if (action === "subscribeNewsletter") {
      const email = String(body.email ?? "").trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(email)) return error("Please enter a valid email address.");
      const language = ["en", "hi", "both"].includes(String(body.language)) ? String(body.language) : "both";
      const categories = Array.isArray(body.categories) ? body.categories.map(String).slice(0, 10) : ["SSC Exams", "Banking Exams", "Civil Services", "Railway Exams"];
      const existing = (await db.select().from(newsletterSubscribers).where(eq(newsletterSubscribers.email, email)).limit(1))[0];
      if (existing) {
        await db.update(newsletterSubscribers).set({ language, categories }).where(eq(newsletterSubscribers.id, existing.id));
      } else {
        await db.insert(newsletterSubscribers).values({ email, language, categories });
      }
      const totalRows = await db.select({ count: sql<number>`COUNT(*)` }).from(newsletterSubscribers);
      return NextResponse.json({ ok: true, subscribers: Number(totalRows[0]?.count ?? 0) });
    }

    if (action === "register") {
      const name = String(body.name ?? "").trim(), email = String(body.email ?? "").trim().toLowerCase(), password = String(body.password ?? "");
      const cleanMobile = String(body.mobile ?? "").trim() || null;
      if (name.length < 2 || !/^\S+@\S+\.\S+$/.test(email) || password.length < 8) return error("Enter a name, valid email, and password of at least 8 characters.");
      if (await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1).then(r => r.length)) return error("An account with this email already exists.");
      const u = (await db.insert(users).values({ name, email, mobile: cleanMobile, passwordHash: hashPassword(password) }).returning())[0];
      await createSession(u.id);
      return NextResponse.json({ user: safeUser(u) });
    }

    if (action === "login") {
      const identifier = String(body.email ?? "").toLowerCase().trim();
      const password = String(body.password ?? "");
      const found = (await db.select().from(users).where(identifier.includes("@") ? eq(users.email, identifier) : eq(users.mobile, identifier)).limit(1))[0];
      if (!found) return error("No account found for that email or mobile. Create an account to get started.", 401);
      if (!verifyPassword(password, found.passwordHash)) return error("Incorrect password. Use 'Forgot password?' to reset it.", 401);
      await createSession(found.id);
      return NextResponse.json({ user: safeUser(found) });
    }

    if (action === "forgot") {
      const result = await createPasswordReset(String(body.email ?? ""));
      if (!result) return error("No account matches that email or mobile number.");
      return NextResponse.json({ ...result, message: "Reset link created. It expires in 30 minutes and can be used once." });
    }

    if (action === "reset") {
      const ok = await resetPassword(String(body.token ?? ""), String(body.newPassword ?? ""));
      if (!ok) return error("This reset link is invalid, expired, or already used. New passwords need at least 8 characters.");
      return NextResponse.json({ ok: true });
    }

    if (action === "startGuest") {
      const requestedSource = String(body.source ?? "all");
      if (requestedSource === "bookmarked" || requestedSource === "incorrect" || Boolean(body.includeBookmarked)) {
        return error("Bookmarked and Incorrect question pools are reserved for signed-in Pro Members.", 403);
      }
      const sysSettings = await getSystemSettings({ allowCache: true });
      const started = await buildStartedTestSession({
        body,
        user: null,
        isGuest: true,
        sysSettings,
      });
      if ("errorMessage" in started) {
        return error(started.errorMessage, started.status ?? 400);
      }
      return NextResponse.json({
        attempt: started.attempt,
        questions: started.picked.map(fullTestQuestion),
        hasMorePool: started.hasMorePool,
        resetSeenScope: started.resetSeenScope,
      });
    }

    if (action === "fetchGuestBatch") {
      const requestedSource = String(body.source ?? "all");
      if (requestedSource === "bookmarked" || requestedSource === "incorrect" || Boolean(body.includeBookmarked)) {
        return error("Bookmarked and Incorrect question pools are reserved for signed-in Pro Members.", 403);
      }
      const alreadyFetched = Math.max(0, Math.round(Number(body.alreadyFetchedCount) || 0));
      const remainingGuestBudget = Math.max(0, GUEST_MAX_QUESTIONS - alreadyFetched);
      if (remainingGuestBudget <= 0) {
        return NextResponse.json({ questions: [], hasMore: false });
      }
      const batchSize = Math.min(remainingGuestBudget, 25, Math.max(1, Math.round(Number(body.batchSize) || 10)));
      const sysSettings = await getSystemSettings({ allowCache: true });
      const selection = await selectSessionQuestions({
        body,
        user: null,
        isGuest: true,
        sysSettings,
        requestedCountOverride: GUEST_MAX_QUESTIONS,
        batchSizeOverride: batchSize,
        isBatchAppend: true,
      });
      const attemptId = body.attemptId ? String(body.attemptId).trim() : "";
      if (attemptId && selection.picked.length > 0) {
        appendAttemptGradingCache(attemptId, selection.picked);
      }
      const totalAfter = alreadyFetched + selection.picked.length;
      return NextResponse.json({
        questions: selection.picked.map(fullTestQuestion),
        hasMore: selection.picked.length >= batchSize && totalAfter < GUEST_MAX_QUESTIONS,
      });
    }

    if (action === "gradeGuest") {
      // Strictly read-only grading for guest trial: NO DB writes & NO analytics saved
      const meta = (body.attemptMeta && typeof body.attemptMeta === "object" ? body.attemptMeta : {}) as {
        examId?: unknown;
        title?: unknown;
        mode?: unknown;
        questionIds?: unknown;
        duration?: unknown;
        startedAt?: unknown;
      };
      const rawQuestionIds = Array.isArray(meta.questionIds)
        ? meta.questionIds
        : Array.isArray(body.questionIds)
          ? body.questionIds
          : [];
      const questionIds: string[] = Array.from(
        new Set<string>(rawQuestionIds.map((x: unknown) => String(x ?? "").trim()).filter(Boolean))
      ).slice(0, GUEST_MAX_QUESTIONS);
      if (!questionIds.length) {
        return error("Test question list is required to grade this guest attempt.", 400);
      }

      const rawExamId = meta.examId ? String(meta.examId).trim() : body.examId ? String(body.examId).trim() : null;
      const cleanExamId = rawExamId && UUID_RE.test(rawExamId) ? rawExamId : null;
      const cleanAttemptId = body.attemptId ? String(body.attemptId).trim() : "";
      const cachedGrading = cleanAttemptId ? getCachedAttemptForGrading(cleanAttemptId) : null;
      const cachedMap = cachedGrading ? new Map(cachedGrading.map((q) => [q.id, q])) : null;
      const hasAllCached = cachedMap !== null && questionIds.every((qid) => cachedMap.has(qid));
      const selectedQuestions = hasAllCached && cachedMap
        ? questionIds.map((qid) => cachedMap.get(qid)!)
        : await resolveQuestionsForGrading(questionIds, cleanExamId);
      if (cleanAttemptId) attemptGradingCache.delete(cleanAttemptId);
      if (!selectedQuestions.length) {
        return error("No valid questions found for this guest submission.", 400);
      }

      const incoming = typeof body.responses === "object" && body.responses !== null
        ? (body.responses as Record<string, { selected?: unknown; review?: unknown; time?: unknown }>)
        : {};
      const negativeMarkRatio = normalizeNegativeMarkRatio(
        body.negativeMarkRatio !== undefined ? body.negativeMarkRatio : body.negativeMarking,
        0
      );
      const rawMode = String(meta.mode ?? body.mode ?? "practice").trim();
      const allowedModes = ["practice", "mock", "subject", "speed", "daily_ca", "weekly_mock"];
      const mode = allowedModes.includes(rawMode) ? rawMode : "practice";
      const title = String(meta.title ?? body.title ?? "Guest Practice Test").trim().slice(0, 140) || "Guest Practice Test";
      const duration = Math.min(180, Math.max(0, Math.round(Number(meta.duration ?? body.duration) || 20)));
      const startedAtIso = typeof meta.startedAt === "string" ? meta.startedAt : typeof body.startedAt === "string" ? body.startedAt : null;
      const timeSpentSeconds = Number(body.timeSpent) || null;

      const graded = gradeQuestionsInMemory({
        examId: cleanExamId,
        title,
        mode,
        duration,
        negativeMarking: negativeMarkRatio > 0,
        negativeMarkRatio,
        startedAtIso,
        timeSpentSeconds,
        selectedQuestions,
        incomingResponses: incoming,
      });

      const attemptId =
        body.attemptId && typeof body.attemptId === "string" && body.attemptId.trim()
          ? body.attemptId.trim().slice(0, 64)
          : `guest-${randomUUID()}`;

      return NextResponse.json({
        attempt: {
          id: attemptId,
          examId: cleanExamId,
          title,
          mode,
          status: "completed",
          questionIds: graded.questionIds,
          responses: graded.responses,
          duration,
          negativeMarking: graded.negativeMarking,
          negativeMarkRatio: graded.negativeMarkRatio,
          score: graded.score,
          maxScore: graded.maxScore,
          correct: graded.correct,
          incorrect: graded.incorrect,
          timeSpent: graded.timeSpent,
          startedAt: graded.startedAt.toISOString(),
          completedAt: graded.completedAt.toISOString(),
          isLocalOnly: true,
        },
        negativePenalty: graded.negativePenalty,
      });
    }

    const user = await getUser();
    if (!user) return error("Please sign in to continue.", 401);
    const isPaid = canUsePaidFeatures(user, body.previewPaid);

    if (action === "profile") {
      const name = String(body.name ?? "").trim();
      if (name.length < 2) return error("Name must be at least 2 characters.");
      const [updated] = await db.update(users).set({
        name,
        mobile: body.mobile ? String(body.mobile) : null,
        avatar: typeof body.avatar === "string" && body.avatar.startsWith("data:image/") && body.avatar.length < 350000 ? body.avatar : user.avatar,
      }).where(eq(users.id, user.id)).returning();
      return NextResponse.json({ user: safeUser(updated) });
    }

    if (action === "theme") {
      const theme = body.theme === "dark" ? "dark" : body.theme === "light" ? "light" : null;
      if (!theme) return error("Invalid theme preference.");
      const [updated] = await db.update(users).set({ theme }).where(eq(users.id, user.id)).returning();
      return NextResponse.json({ ok: true, user: safeUser(updated) });
    }

    if (action === "password") {
      if (!verifyPassword(String(body.currentPassword ?? ""), user.passwordHash)) return error("Current password is incorrect.");
      if (String(body.newPassword ?? "").length < 8) return error("New password must be at least 8 characters.");
      await db.update(users).set({ passwordHash: hashPassword(String(body.newPassword)) }).where(eq(users.id, user.id));
      return NextResponse.json({ ok: true });
    }

    if (action === "bookmark") {
      if (!isPaid) return error("Saving bookmarks and revision notes is reserved for Pro Members.", 403);
      const questionId = String(body.questionId ?? "").trim();
      if (!questionId) return error("Question ID is required.");
      let numericIdHint: number | null | undefined;
      if (UUID_RE.test(questionId)) {
        const [dbQ] = await db.select({ numericId: questions.numericId }).from(questions).where(eq(questions.id, questionId)).limit(1);
        numericIdHint = dbQ?.numericId;
      }
      const intId = questionIdToIntId(questionId, numericIdHint);
      const res = await toggleUserBookmark({
        userId: user.id,
        questionIntId: intId,
        note: body.note ? String(body.note) : null,
        collection: body.collection ? String(body.collection) : "Saved questions",
      });
      return NextResponse.json({ saved: res.saved, bookmarkIds: res.bookmarkIds });
    }

    if (action === "bookmarkNote") {
      if (!isPaid) return error("Saving revision notes is reserved for Pro Members.", 403);
      const questionId = String(body.questionId ?? "").trim();
      if (!questionId) return error("Question ID is required.");
      let numericIdHint: number | null | undefined;
      if (UUID_RE.test(questionId)) {
        const [dbQ] = await db.select({ numericId: questions.numericId }).from(questions).where(eq(questions.id, questionId)).limit(1);
        numericIdHint = dbQ?.numericId;
      }
      const intId = questionIdToIntId(questionId, numericIdHint);
      await updateUserBookmarkNote({
        userId: user.id,
        questionIntId: intId,
        note: String(body.note ?? ""),
        collection: String(body.collection ?? "Saved questions"),
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "startDailyCA") {
      const picked = (await getStaticDailyCa()).slice(0, 20);
      if (!picked.length) return error("Daily Current Affairs quiz is currently unavailable.");
      const attempt = {
        id: randomUUID(),
        userId: user.id,
        examId: picked[0].examId,
        title: "Daily Current Affairs Quiz (20 MCQs)",
        mode: "daily_ca",
        status: "in_progress",
        questionIds: picked.map((q) => q.id),
        responses: {},
        duration: 15,
        negativeMarking: false,
        score: 0,
        maxScore: picked.reduce((n, q) => n + q.marks, 0),
        correct: 0,
        incorrect: 0,
        timeSpent: 0,
        startedAt: new Date().toISOString(),
        completedAt: null,
      };
      return NextResponse.json({ attempt, questions: picked.map(fullTestQuestion) });
    }

    if (action === "startWeeklyMock") {
      if (!isPaid && (await getWeeklyMockUsedCount(user.id)) >= WEEKLY_FREE_MOCK_LIMIT) {
        return error("Free accounts include 1 full mock test per week. Upgrade to Pro for unlimited mock tests and an ad-free experience.", 403);
      }
      const sysSettings = await getSystemSettings({ allowCache: true });
      const rawNeg = body.negativeMarkRatio !== undefined ? body.negativeMarkRatio : body.negativeMarking;
      const negativeMarkRatio = normalizeNegativeMarkRatio(
        rawNeg,
        sysSettings.defaultNegativeMarkRatio ?? (sysSettings.defaultNegativeMarking ? 0.25 : 0)
      );
      const reqCount = Math.min(100, Math.max(1, Number(body.count) || sysSettings.defaultQuestionCount || 25));
      const dbPicked = await pickRandomDbQuestionsByTopicSeq({ limit: reqCount });
      const pool = new Map<string, QuestionLike>();
      for (const q of dbPicked) {
        pool.set(q.id, q);
      }
      if (pool.size < reqCount) {
        const deficit = reqCount - pool.size;
        const staticAll = await getStaticAllQuestions();
        const staticSample = fisherYatesShuffle(staticAll.filter((q) => !pool.has(q.id))).slice(0, deficit);
        const staticOverrides = staticSample.length
          ? await getDbQuestionOverridesByIds(staticSample.map((q) => q.id))
          : new Map<string, QuestionLike>();
        for (const q of staticSample) {
          const ov = staticOverrides.get(q.id);
          if (ov) {
            if (ov.active !== false && !ov.deleted) pool.set(ov.id, ov);
          } else if (q.active !== false) {
            pool.set(q.id, { ...q, numericId: questionIdToIntId(q.id) });
          }
        }
      }
      const picked = fisherYatesShuffle(Array.from(pool.values())).slice(0, reqCount);
      if (!picked.length) return error("Weekly mock questions are unavailable.");
      const attempt = {
        id: randomUUID(),
        userId: user.id,
        examId: picked[0].examId,
        title: "All-India Live Weekly Mock",
        mode: "weekly_mock",
        status: "in_progress",
        questionIds: picked.map((q) => q.id),
        responses: {},
        duration: Number(body.duration) || sysSettings.defaultTestDuration || 30,
        negativeMarking: negativeMarkRatio > 0,
        negativeMarkRatio,
        score: 0,
        maxScore: picked.reduce((n, q) => n + q.marks, 0),
        correct: 0,
        incorrect: 0,
        timeSpent: 0,
        startedAt: new Date().toISOString(),
        completedAt: null,
      };
      return NextResponse.json({ attempt, questions: picked.map(fullTestQuestion) });
    }

    if (action === "startWrongQuestions") {
      if (!isPaid) return error("Mistake Notebook and wrong-question re-attempt drills are reserved for Pro Members.", 403);
      const requestedIds = Array.isArray(body.questionIds)
        ? Array.from(new Set<string>(body.questionIds.map((x: unknown) => String(x ?? "").trim()).filter(Boolean))).slice(0, 50)
        : [];
      let picked: QuestionLike[] = [];
      if (requestedIds.length) {
        const resolvedMap = await resolveQuestionsByIds(requestedIds);
        picked = requestedIds.map((id) => resolvedMap.get(id)).filter((q): q is QuestionLike => Boolean(q));
      }
      if (!picked.length) {
        const mistakeInts = Array.isArray(user.mistakeIds) ? user.mistakeIds : [];
        if (mistakeInts.length > 0) {
          const mistakeMap = await resolveQuestionsByIntIds(mistakeInts);
          picked = Array.from(mistakeMap.values());
        } else {
          const previous = await db
            .select()
            .from(testAttempts)
            .where(eq(testAttempts.userId, user.id))
            .orderBy(desc(testAttempts.completedAt))
            .limit(20);
          const candidateMap = new Map<string, number[]>();
          for (const a of previous) {
            for (const [id, r] of Object.entries(a.responses || {})) {
              if (r.selected?.length && !candidateMap.has(id)) {
                candidateMap.set(id, r.selected);
              }
            }
          }
          const resolvedCandidates = await resolveQuestionsByIds(Array.from(candidateMap.keys()).slice(0, 100));
          for (const [id, selected] of candidateMap.entries()) {
            const q = resolvedCandidates.get(id);
            if (q && JSON.stringify([...selected].sort()) !== JSON.stringify([...q.correctAnswers].sort())) {
              picked.push(q);
            }
          }
        }
      }
      if (!picked.length) return error("No wrong questions found yet. Complete a test first!");
      const sliced = picked.slice(0, 25);
      const negativeMarkRatio = normalizeNegativeMarkRatio(
        body.negativeMarkRatio !== undefined ? body.negativeMarkRatio : body.negativeMarking,
        0
      );
      const attempt = {
        id: randomUUID(),
        userId: user.id,
        examId: sliced[0].examId,
        title: `Mistake Re-attempt (${sliced.length} Qs)`,
        mode: "practice",
        status: "in_progress",
        questionIds: sliced.map((q) => q.id),
        responses: {},
        duration: Math.max(10, sliced.length),
        negativeMarking: negativeMarkRatio > 0,
        negativeMarkRatio,
        score: 0,
        maxScore: sliced.reduce((n, q) => n + q.marks, 0),
        correct: 0,
        incorrect: 0,
        timeSpent: 0,
        startedAt: new Date().toISOString(),
        completedAt: null,
      };
      return NextResponse.json({ attempt, questions: sliced.map(fullTestQuestion) });
    }

    if (action === "start") {
      const sysSettings = await getSystemSettings({ allowCache: true });
      const requestedSource = String(body.source ?? "all");
      if (!isPaid && (requestedSource === "bookmarked" || requestedSource === "incorrect" || Boolean(body.includeBookmarked))) {
        return error("Bookmarked and Incorrect question pools are reserved for Pro Members.", 403);
      }
      if (body.mode === "mock" && !isPaid && (await getWeeklyMockUsedCount(user.id)) >= WEEKLY_FREE_MOCK_LIMIT) {
        return error("Free accounts include 1 full mock test per week. Upgrade to Pro for unlimited mock tests and an ad-free experience.", 403);
      }
      const started = await buildStartedTestSession({
        body,
        user,
        isGuest: false,
        sysSettings,
      });
      if ("errorMessage" in started) {
        return error(started.errorMessage, started.status ?? 400);
      }
      return NextResponse.json({
        attempt: started.attempt,
        questions: started.picked.map(fullTestQuestion),
        hasMorePool: started.hasMorePool,
        resetSeenScope: started.resetSeenScope,
      });
    }

    if (action === "fetchTestBatch") {
      const sysSettings = await getSystemSettings({ allowCache: true });
      const requestedSource = String(body.source ?? "all");
      if (!isPaid && (requestedSource === "bookmarked" || requestedSource === "incorrect" || Boolean(body.includeBookmarked))) {
        return error("Bookmarked and Incorrect question pools are reserved for Pro Members.", 403);
      }
      const batchSize = Math.min(25, Math.max(1, Math.round(Number(body.batchSize) || 10)));
      const selection = await selectSessionQuestions({
        body,
        user,
        isGuest: false,
        sysSettings,
        requestedCountOverride: batchSize,
        batchSizeOverride: batchSize,
        isBatchAppend: true,
      });
      const attemptId = body.attemptId ? String(body.attemptId).trim() : "";
      if (attemptId && selection.picked.length > 0) {
        appendAttemptGradingCache(attemptId, selection.picked);
      }
      return NextResponse.json({
        questions: selection.picked.map(fullTestQuestion),
        hasMore: selection.picked.length >= batchSize,
      });
    }

    if (action === "submit") {
      const meta = (body.attemptMeta && typeof body.attemptMeta === "object" ? body.attemptMeta : {}) as {
        examId?: unknown;
        title?: unknown;
        mode?: unknown;
        questionIds?: unknown;
        duration?: unknown;
        startedAt?: unknown;
      };
      const rawQuestionIds = Array.isArray(meta.questionIds)
        ? meta.questionIds
        : Array.isArray(body.questionIds)
          ? body.questionIds
          : [];
      const questionIds: string[] = Array.from(
        new Set<string>(rawQuestionIds.map((x: unknown) => String(x ?? "").trim()).filter(Boolean))
      ).slice(0, 100);
      if (!questionIds.length) {
        return error("Test question list is required to grade and save this attempt.", 400);
      }

      const rawExamId = meta.examId ? String(meta.examId).trim() : body.examId ? String(body.examId).trim() : null;
      const cleanExamId = rawExamId && UUID_RE.test(rawExamId) ? rawExamId : null;
      const cleanAttemptId = body.attemptId ? String(body.attemptId).trim() : "";
      const cachedGrading = cleanAttemptId ? getCachedAttemptForGrading(cleanAttemptId) : null;
      const cachedMap = cachedGrading ? new Map(cachedGrading.map((q) => [q.id, q])) : null;
      const hasAllCached = cachedMap !== null && questionIds.every((qid) => cachedMap.has(qid));
      const selectedQuestions = hasAllCached && cachedMap
        ? questionIds.map((qid) => cachedMap.get(qid)!)
        : await resolveQuestionsForGrading(questionIds, cleanExamId);
      if (cleanAttemptId) attemptGradingCache.delete(cleanAttemptId);

      if (!selectedQuestions.length) {
        return error("No valid questions found for this submission.", 400);
      }

      const incoming = typeof body.responses === "object" && body.responses !== null
        ? (body.responses as Record<string, { selected?: unknown; review?: unknown; time?: unknown }>)
        : {};
      const negativeMarkRatio = normalizeNegativeMarkRatio(
        body.negativeMarkRatio !== undefined ? body.negativeMarkRatio : body.negativeMarking,
        0
      );
      const useNegativeMarking = negativeMarkRatio > 0;
      const rawMode = String(meta.mode ?? body.mode ?? "practice").trim();
      const allowedModes = ["practice", "mock", "subject", "speed", "daily_ca", "weekly_mock", "ai_quiz"];
      const mode = allowedModes.includes(rawMode) ? rawMode : "practice";
      const title = String(meta.title ?? body.title ?? "Practice Test").trim().slice(0, 140) || "Practice Test";
      const duration = Math.min(180, Math.max(0, Math.round(Number(meta.duration ?? body.duration) || 30)));
      const startedAtIso = typeof meta.startedAt === "string" ? meta.startedAt : typeof body.startedAt === "string" ? body.startedAt : null;
      const timeSpentSeconds = Number(body.timeSpent) || null;

      const result = await submitTestAtomically({
        userId: user.id,
        attemptId: body.attemptId ? String(body.attemptId) : null,
        examId: cleanExamId,
        title,
        mode,
        duration,
        negativeMarking: useNegativeMarking,
        negativeMarkRatio,
        startedAtIso,
        timeSpentSeconds,
        selectedQuestions,
        incomingResponses: incoming,
        existingUser: {
          stats: user.stats,
          mistakeIds: Array.isArray(user.mistakeIds) ? user.mistakeIds : [],
        },
      });

      return NextResponse.json({
        attempt: result.attempt,
        stats: result.stats,
        summary: result.summary,
        mistakeIds: result.mistakeIds,
        negativePenalty: result.negativePenalty,
      });
    }

    if (action.startsWith("admin")) {
      if (user.role !== "admin") return error("Administrator access required.", 403);

      if (action === "adminAddLeaderboardFakeUser") {
        await ensureLeaderboardFakeUsersTable();
        const name = String(body.name ?? "").trim();
        const correctAnswers = Math.max(0, Math.round(Number(body.correctAnswers) || 0));
        const avatar = String(body.avatar ?? "").trim() || null;
        if (!name) return error("Name is required for leaderboard user.");
        await db.insert(leaderboardFakeUsers).values({ name, correctAnswers, avatar });
        const leaderboard = await getLeaderboardEntries();
        try { revalidateTag("workspace-public", { expire: 0 }); } catch {}
        return NextResponse.json({ ok: true, leaderboard });
      }

      if (action === "adminUpdateLeaderboardUser") {
        await ensureLeaderboardFakeUsersTable();
        const id = String(body.id ?? "").trim();
        const isFake = Boolean(body.isFake);
        const name = String(body.name ?? "").trim();
        const correctAnswers = Math.max(0, Math.round(Number(body.correctAnswers) || 0));
        const avatar = String(body.avatar ?? "").trim() || null;
        if (!id || !name) return error("ID and Name are required.");

        if (isFake) {
          await db
            .update(leaderboardFakeUsers)
            .set({ name, correctAnswers, avatar })
            .where(eq(leaderboardFakeUsers.id, id));
        } else {
          const [targetUser] = await db.select().from(users).where(eq(users.id, id)).limit(1);
          if (targetUser) {
            const stats = normalizeUserStats(targetUser.stats);
            stats.correct_answers = correctAnswers;
            await db
              .update(users)
              .set({ name, stats, ...(body.avatar !== undefined ? { avatar } : {}) })
              .where(eq(users.id, id));
          }
        }
        const leaderboard = await getLeaderboardEntries();
        try { revalidateTag("workspace-public", { expire: 0 }); } catch {}
        return NextResponse.json({ ok: true, leaderboard });
      }

      if (action === "adminDeleteLeaderboardFakeUser") {
        await ensureLeaderboardFakeUsersTable();
        const id = String(body.id ?? "").trim();
        if (!id) return error("ID is required.");
        await db.delete(leaderboardFakeUsers).where(eq(leaderboardFakeUsers.id, id));
        const leaderboard = await getLeaderboardEntries();
        try { revalidateTag("workspace-public", { expire: 0 }); } catch {}
        return NextResponse.json({ ok: true, leaderboard });
      }

      if (action === "adminCategory") {
        const name = String(body.name ?? "").trim();
        if (name.length < 2 || name.length > 80) return error("Category name must be between 2 and 80 characters.");
        const slug = slugify(name);
        const description = String(body.description ?? "").trim().slice(0, 240) || null;
        const active = body.active !== false;
        const rawId = String(body.id ?? "").trim();
        const previousNameHint = String(body.previousName ?? "").trim();
        const { categories, catalog } = await getJsonCatalog();

        const existing = rawId
          ? categories.find((c) => c.id === rawId)
          : categories.find((c) => c.slug === slug || c.name.toLowerCase() === name.toLowerCase());
        const previousName = existing?.name || previousNameHint || "";

        const collision = categories.find(
          (c) => c.id !== existing?.id && c.name.toLowerCase() === name.toLowerCase()
        );
        if (collision) return error(`A category named "${name}" already exists.`);

        const nextCategories = existing
          ? categories.map((c) => (c.id === existing.id ? { ...c, name, slug, description, active, deleted: false } : c))
          : [
              ...categories,
              { id: UUID_RE.test(rawId) ? rawId : randomUUID(), name, slug, description, active },
            ];
        await saveStaticCategories(nextCategories);

        let nextCatalogPatch: typeof catalog | undefined;
        if (previousName && previousName !== name && catalog.exams.some((e) => e.category === previousName)) {
          nextCatalogPatch = {
            ...catalog,
            exams: catalog.exams.map((e) => (e.category === previousName ? { ...e, category: name } : e)),
          };
          await saveStaticCatalog(nextCatalogPatch);
        }
        return NextResponse.json({
          ok: true,
          catalogPatch: {
            categories: nextCategories,
            ...(nextCatalogPatch ? { catalog: nextCatalogPatch } : {}),
          },
        });
      }

      if (action === "adminToggleCategory") {
        const rawId = String(body.id ?? "").trim();
        const fallbackName = String(body.name ?? "").trim();
        const active = !!body.active;
        const categories = await getStaticCategories();
        const target = categories.find(
          (c) => (rawId && c.id === rawId) || (fallbackName && c.name.toLowerCase() === fallbackName.toLowerCase())
        );
        if (!target) return error("Category not found.", 404);
        const nextCategories = categories.map((c) => (c.id === target.id ? { ...c, active } : c));
        await saveStaticCategories(nextCategories);
        return NextResponse.json({ ok: true, catalogPatch: { categories: nextCategories } });
      }

      if (action === "adminDeleteCategory") {
        const rawId = String(body.id ?? "").trim();
        const fallbackName = String(body.name ?? "").trim();
        const categories = await getStaticCategories();
        const nextCategories = categories.filter(
          (c) => !((rawId && c.id === rawId) || (fallbackName && c.name.toLowerCase() === fallbackName.toLowerCase()))
        );
        await saveStaticCategories(nextCategories);
        return NextResponse.json({ ok: true, catalogPatch: { categories: nextCategories } });
      }

      if (action === "adminExam") {
        const name = String(body.name ?? "").trim();
        if (name.length < 2 || name.length > 120) return error("Exam name must be between 2 and 120 characters.");
        const category = String(body.category || "Other Exams").trim().slice(0, 80) || "Other Exams";
        const description = String(body.description || "").trim().slice(0, 500);
        const defaultNegativeMark = normalizeNegativeMarkRatio(body.defaultNegativeMark, 0.25);
        const slug = slugify(name);
        const rawId = String(body.id ?? "").trim();
        const { catalog } = await getJsonCatalog();
        const hasWeightagesField = Object.prototype.hasOwnProperty.call(body, "subjectWeightages");
        const sanitizedWeightages = hasWeightagesField
          ? sanitizeExamSubjectWeightages(body.subjectWeightages, catalog.subjects)
          : undefined;
        const hasSyllabusField = Object.prototype.hasOwnProperty.call(body, "syllabus");
        const sanitizedSyllabus = hasSyllabusField ? sanitizeSyllabusSections(body.syllabus) : undefined;
        if (
          hasWeightagesField &&
          sanitizedWeightages &&
          sanitizedWeightages.length > 0 &&
          sanitizedWeightages.every((w) => w.percentage <= 0)
        ) {
          return error("Please assign a percentage greater than 0% to at least one selected subject.");
        }

        if (rawId) {
          const existing = catalog.exams.find((e) => e.id === rawId);
          const nextWeightages = hasWeightagesField ? sanitizedWeightages : existing?.subjectWeightages;
          const nextSyllabus = hasSyllabusField ? sanitizedSyllabus : existing?.syllabus;
          const nextExams = existing
            ? catalog.exams.map((e) =>
                e.id === rawId
                  ? {
                      ...e,
                      name,
                      slug,
                      category,
                      description,
                      defaultNegativeMark,
                      subjectWeightages: nextWeightages,
                      ...(nextSyllabus && nextSyllabus.length > 0 ? { syllabus: nextSyllabus } : { syllabus: undefined }),
                      active: body.active !== false,
                    }
                  : e
              )
            : [
                ...catalog.exams,
                {
                  id: UUID_RE.test(rawId) ? rawId : randomUUID(),
                  name,
                  slug,
                  category,
                  description,
                  icon: "book",
                  color: "blue",
                  defaultNegativeMark,
                  ...(nextWeightages ? { subjectWeightages: nextWeightages } : {}),
                  ...(nextSyllabus && nextSyllabus.length > 0 ? { syllabus: nextSyllabus } : {}),
                  active: body.active !== false,
                  createdAt: new Date().toISOString(),
                },
              ];
          const nextCatalog = { ...catalog, exams: nextExams };
          await saveStaticCatalog(nextCatalog);
          return NextResponse.json({ ok: true, catalogPatch: { catalog: nextCatalog } });
        } else {
          const duplicate = catalog.exams.find((e) => e.name.toLowerCase() === name.toLowerCase());
          if (duplicate) return error(`An examination named "${name}" already exists.`);
          const nextCatalog = {
            ...catalog,
            exams: [
              ...catalog.exams,
              {
                id: randomUUID(),
                name,
                slug,
                category,
                description,
                icon: "book",
                color: "blue",
                defaultNegativeMark,
                ...(sanitizedWeightages ? { subjectWeightages: sanitizedWeightages } : {}),
                ...(sanitizedSyllabus && sanitizedSyllabus.length > 0 ? { syllabus: sanitizedSyllabus } : {}),
                active: body.active !== false,
                createdAt: new Date().toISOString(),
              },
            ],
          };
          await saveStaticCatalog(nextCatalog);
          return NextResponse.json({ ok: true, catalogPatch: { catalog: nextCatalog } });
        }
      }

      if (action === "adminToggleExam") {
        const rawId = String(body.id ?? "").trim();
        const active = !!body.active;
        const { catalog } = await getJsonCatalog();
        const existing = catalog.exams.find((e) => e.id === rawId);
        if (!existing) return error("Examination not found.", 404);
        const nextCatalog = {
          ...catalog,
          exams: catalog.exams.map((e) => (e.id === rawId ? { ...e, active } : e)),
        };
        await saveStaticCatalog(nextCatalog);
        return NextResponse.json({ ok: true, catalogPatch: { catalog: nextCatalog } });
      }

      if (action === "adminDeleteExam") {
        const rawId = String(body.id ?? "").trim();
        if (!rawId) return error("Examination ID is required.");
        const { catalog, hiCatalog } = await getJsonCatalog();
        const nextHiExams = { ...hiCatalog.exams };
        delete nextHiExams[rawId];
        const nextCatalog = {
          ...catalog,
          exams: catalog.exams.filter((e) => e.id !== rawId),
          subjects: catalog.subjects.map((s) => (s.examId === rawId ? { ...s, examId: null } : s)),
        };
        await saveStaticCatalog(nextCatalog, { ...hiCatalog, exams: nextHiExams });
        await Promise.all([
          db.update(questions).set({ examId: null }).where(eq(questions.examId, rawId)),
          db.delete(examQuestions).where(eq(examQuestions.examId, rawId)),
        ]);
        await rebuildQuestionBankStats();
        return NextResponse.json({ ok: true, catalogPatch: { catalog: nextCatalog } });
      }

      if (action === "adminExamAddQuestions") {
        const examId = String(body.examId ?? "").trim();
        const rawIds: string[] = Array.isArray(body.questionIds)
          ? body.questionIds.map((x: unknown) => String(x ?? "").trim()).filter(Boolean)
          : [];
        if (!examId || !rawIds.length) return error("Select an exam and at least one question.");
        if (rawIds.length > 500) return error("You can add up to 500 questions at a time.");

        const { mergedExams } = await getJsonCatalog();
        if (!mergedExams.some((e) => e.id === examId)) return error("Examination not found.", 404);

        const uniqueQuestionIds: string[] = Array.from(new Set<string>(rawIds));
        const staticAll = await getStaticAllQuestions();
        const staticById = new Map(staticAll.map((q) => [q.id, q]));

        const dbQMeta = new Map<string, { id: string; examId: string | null; subjectId: string; active: boolean; deleted: boolean }>();
        const existingMappingByQ = new Map<string, { id: string; questionId: string; questionOrder: number; deleted: boolean }>();

        const chunkPromises: Array<Promise<void>> = [];
        for (let i = 0; i < uniqueQuestionIds.length; i += 80) {
          const chunk = uniqueQuestionIds.slice(i, i + 80);
          chunkPromises.push(
            Promise.all([
              db
                .select({
                  id: questions.id,
                  examId: questions.examId,
                  subjectId: questions.subjectId,
                  active: questions.active,
                  deleted: questions.deleted,
                })
                .from(questions)
                .where(inArray(questions.id, chunk)),
              db
                .select({
                  id: examQuestions.id,
                  questionId: examQuestions.questionId,
                  questionOrder: examQuestions.questionOrder,
                  deleted: examQuestions.deleted,
                })
                .from(examQuestions)
                .where(and(eq(examQuestions.examId, examId), inArray(examQuestions.questionId, chunk))),
            ]).then(([qRows, eqRows]) => {
              for (const r of qRows) {
                dbQMeta.set(r.id, {
                  id: r.id,
                  examId: r.examId ?? null,
                  subjectId: r.subjectId,
                  active: r.active !== false,
                  deleted: Boolean(r.deleted),
                });
              }
              for (const m of eqRows) {
                existingMappingByQ.set(m.questionId, {
                  id: m.id,
                  questionId: m.questionId,
                  questionOrder: m.questionOrder,
                  deleted: Boolean(m.deleted),
                });
              }
            })
          );
        }

        const [maxOrderRows] = await Promise.all([
          db
            .select({ questionOrder: examQuestions.questionOrder })
            .from(examQuestions)
            .where(and(eq(examQuestions.examId, examId), eq(examQuestions.deleted, false)))
            .orderBy(desc(examQuestions.questionOrder))
            .limit(1),
          ...chunkPromises,
        ]);

        let nextOrder = Number(maxOrderRows[0]?.questionOrder) || 0;

        const marksOverride = body.marksOverride !== undefined && body.marksOverride !== null && body.marksOverride !== ""
          ? Math.min(20, Math.max(1, Math.round(Number(body.marksOverride))))
          : null;
        const negativeMarksOverride = body.negativeMarksOverride !== undefined && body.negativeMarksOverride !== null && body.negativeMarksOverride !== ""
          ? Math.min(10, Math.max(0, Math.round(Number(body.negativeMarksOverride))))
          : null;

        let addedCount = 0;
        let skippedDuplicates = 0;
        const addedSubjectDeltas: Record<string, number> = {};

        const toRestore: Array<{ id: string; questionOrder: number; questionId: string }> = [];
        const toInsert: Array<{
          id: string;
          examId: string;
          questionId: string;
          questionOrder: number;
          marksOverride: number | null;
          negativeMarksOverride: number | null;
          deleted: boolean;
        }> = [];
        const addedMappings: Array<{
          id: string;
          examId: string;
          questionId: string;
          questionOrder: number;
          marksOverride: number | null;
          negativeMarksOverride: number | null;
        }> = [];

        for (const qId of uniqueQuestionIds) {
          const ov = dbQMeta.get(qId);
          const sq = staticById.get(qId);
          let isValidActive = false;
          let directExamId: string | null = null;
          let subjectId = "";
          if (ov) {
            isValidActive = ov.active && !ov.deleted;
            directExamId = ov.examId;
            subjectId = ov.subjectId;
          } else if (sq) {
            isValidActive = sq.active !== false && !sq.deleted;
            directExamId = sq.examId ?? null;
            subjectId = sq.subjectId ?? "";
          }
          if (!isValidActive) continue;

          const existing = existingMappingByQ.get(qId);
          const alreadyActiveViaDirect = !existing && directExamId === examId;
          if ((existing && !existing.deleted) || alreadyActiveViaDirect) {
            skippedDuplicates++;
            continue;
          }

          nextOrder++;
          if (existing && existing.deleted) {
            toRestore.push({ id: existing.id, questionOrder: nextOrder, questionId: qId });
            addedMappings.push({
              id: existing.id,
              examId,
              questionId: qId,
              questionOrder: nextOrder,
              marksOverride,
              negativeMarksOverride,
            });
          } else {
            const newId = randomUUID();
            toInsert.push({
              id: newId,
              examId,
              questionId: qId,
              questionOrder: nextOrder,
              marksOverride,
              negativeMarksOverride,
              deleted: false,
            });
            addedMappings.push({
              id: newId,
              examId,
              questionId: qId,
              questionOrder: nextOrder,
              marksOverride,
              negativeMarksOverride,
            });
          }
          addedCount++;
          if (subjectId) {
            addedSubjectDeltas[subjectId] = (addedSubjectDeltas[subjectId] ?? 0) + 1;
          }
        }

        if (toRestore.length > 0) {
          const updateStatements = toRestore.map((upd) =>
            db
              .update(examQuestions)
              .set({
                deleted: false,
                questionOrder: upd.questionOrder,
                marksOverride,
                negativeMarksOverride,
              })
              .where(eq(examQuestions.id, upd.id))
          );
          for (let i = 0; i < updateStatements.length; i += 25) {
            const batchSlice = updateStatements.slice(i, i + 25);
            if (batchSlice.length === 1) {
              await batchSlice[0];
            } else if (batchSlice.length > 1) {
              await db.batch(batchSlice as [typeof batchSlice[0], ...typeof batchSlice]);
            }
          }
        }

        if (toInsert.length > 0) {
          // Each row binds up to 8 columns -> 10 rows = 80 params (<= 100 D1 bound-parameter limit)
          const insertStatements = [];
          for (let i = 0; i < toInsert.length; i += 10) {
            insertStatements.push(db.insert(examQuestions).values(toInsert.slice(i, i + 10)));
          }
          for (let i = 0; i < insertStatements.length; i += 25) {
            const batchSlice = insertStatements.slice(i, i + 25);
            if (batchSlice.length === 1) {
              await batchSlice[0];
            } else if (batchSlice.length > 1) {
              await db.batch(batchSlice as [typeof batchSlice[0], ...typeof batchSlice]);
            }
          }
        }

        const statsDoc = addedCount > 0
          ? await applyQuestionBankStatsDelta({
              examDeltas: { [examId]: addedCount },
              examSubjectDeltas: Object.keys(addedSubjectDeltas).length > 0 ? { [examId]: addedSubjectDeltas } : undefined,
            })
          : await getQuestionBankStats(staticAll);

        return NextResponse.json({
          ok: true,
          addedCount,
          skippedDuplicates,
          addedMappings,
          questionBankStats: statsDoc,
        });
      }

      if (action === "adminExamUpdateQuestion") {
        const examId = String(body.examId ?? "").trim();
        const questionId = String(body.questionId ?? "").trim();
        if (!examId || !questionId) return error("Exam ID and Question ID are required.");

        const existing = (await db.select().from(examQuestions).where(and(eq(examQuestions.examId, examId), eq(examQuestions.questionId, questionId))).limit(1))[0];
        const questionOrder = body.questionOrder !== undefined ? Math.max(1, Math.round(Number(body.questionOrder) || 1)) : existing?.questionOrder ?? 1;
        const marksOverride = body.marksOverride === null || body.marksOverride === "" || body.marksOverride === undefined
          ? null
          : Math.min(20, Math.max(1, Math.round(Number(body.marksOverride))));
        const negativeMarksOverride = body.negativeMarksOverride === null || body.negativeMarksOverride === "" || body.negativeMarksOverride === undefined
          ? null
          : Math.min(10, Math.max(0, Math.round(Number(body.negativeMarksOverride))));

        if (existing) {
          await db
            .update(examQuestions)
            .set({ questionOrder, marksOverride, negativeMarksOverride, deleted: false })
            .where(eq(examQuestions.id, existing.id));
        } else {
          await db.insert(examQuestions).values({
            examId,
            questionId,
            questionOrder,
            marksOverride,
            negativeMarksOverride,
            deleted: false,
          });
        }
        return NextResponse.json({ ok: true });
      }

      if (action === "adminExamRemoveQuestion") {
        const examId = String(body.examId ?? "").trim();
        const questionId = String(body.questionId ?? "").trim();
        if (!examId || !questionId) return error("Exam ID and Question ID are required.");

        const [existingRow, resolvedMap] = await Promise.all([
          db.select().from(examQuestions).where(and(eq(examQuestions.examId, examId), eq(examQuestions.questionId, questionId))).limit(1),
          resolveQuestionsByIds([questionId]),
        ]);
        const existing = existingRow[0];
        const targetQ = resolvedMap.get(questionId);
        const wasActiveInExam = Boolean(
          (existing && !existing.deleted) || (!existing && targetQ && targetQ.examId === examId)
        );

        if (targetQ && targetQ.examId === examId) {
          if (existing) {
            await db.update(examQuestions).set({ deleted: true }).where(eq(examQuestions.id, existing.id));
          } else {
            await db.insert(examQuestions).values({
              examId,
              questionId,
              questionOrder: 1,
              deleted: true,
            });
          }
          // If it's a DB question, also clear legacy examId so it remains purely in the Question Bank
          if (UUID_RE.test(questionId)) {
            const dbQ = (await db.select({ id: questions.id }).from(questions).where(eq(questions.id, questionId)).limit(1))[0];
            if (dbQ) {
              await db.update(questions).set({ examId: null }).where(eq(questions.id, questionId));
            }
          }
        } else if (existing) {
          await db.delete(examQuestions).where(eq(examQuestions.id, existing.id));
        }
        const statsDoc = wasActiveInExam
          ? await applyQuestionBankStatsDelta({
              examDeltas: { [examId]: -1 },
              examSubjectDeltas: targetQ?.subjectId ? { [examId]: { [targetQ.subjectId]: -1 } } : undefined,
            })
          : await getQuestionBankStats();
        return NextResponse.json({ ok: true, questionBankStats: statsDoc });
      }

      if (action === "adminExamGetAssigned") {
        const examId = String(body.examId ?? "").trim();
        if (!examId) return error("Exam ID is required.");
        const idsOnly = Boolean(body.idsOnly);
        const detail = await getAdminExamAssignedDetail(examId, undefined, idsOnly);
        return NextResponse.json({
          ok: true,
          mappings: detail.mappings,
          questions: detail.questions,
        });
      }

      if (action === "adminExamMatchIds") {
        const examId = String(body.examId ?? "").trim();
        const subjectId = String(body.subjectId ?? "").trim() || undefined;
        const topicId = String(body.topicId ?? "").trim() || undefined;
        const topicIds: string[] = Array.isArray(body.topicIds)
          ? body.topicIds.map((x: unknown) => String(x ?? "").trim()).filter(Boolean)
          : [];
        const difficulty = String(body.difficulty ?? "").trim() || undefined;
        const importSheet = String(body.importSheet ?? "").trim() || undefined;
        const source = String(body.source ?? "").trim() || undefined;
        const tags: string[] = Array.isArray(body.tags)
          ? body.tags.map((x: unknown) => String(x ?? "").trim()).filter(Boolean)
          : [];
        const search = String(body.search ?? "").trim() || undefined;
        const mode = body.mode === "combo" ? "combo" : "all";
        const maxSelect = Math.min(500, Math.max(1, Math.round(Number(body.limit) || 500)));

        const [staticAll, dbRes] = await Promise.all([
          getStaticAllQuestions(),
          queryAdminDbQuestionSummaries({
            subjectId,
            topicId,
            topicIds,
            difficulty,
            importSheet,
            source,
            tags,
            search,
            limit: 500,
            offset: 0,
            skipOrderBy: true,
          }),
        ]);

        const term = search ? search.toLowerCase() : "";
        const cleanTagKeys = tags.map((tg) => tg.toLowerCase());

        const staticMatching = staticAll.filter((q) => {
          if (q.deleted) return false;
          if (subjectId && q.subjectId !== subjectId) return false;
          if (topicIds.length > 0) {
            if (!q.topicId || !topicIds.includes(q.topicId)) return false;
          } else if (topicId && q.topicId !== topicId) {
            return false;
          }
          if (difficulty && q.difficulty !== difficulty) return false;
          if (importSheet && (q.importSheet ?? "").trim() !== importSheet) return false;
          if (source && (q.source ?? "").trim() !== source) return false;
          if (cleanTagKeys.length > 0) {
            const qTagKeys = (q.tags ?? []).map((tg) => tg.trim().toLowerCase());
            if (!cleanTagKeys.some((pt) => qTagKeys.includes(pt))) return false;
          }
          if (!term) return true;
          return `${q.questionCode || ""} ${q.id} ${q.text} ${q.textHi || ""} ${q.subtopic || ""} ${(q.tags || []).join(" ")} ${q.source || ""} ${q.importSheet || ""}`
            .toLowerCase()
            .includes(term);
        });

        const existingStaticDbIds = staticMatching.length
          ? await getExistingDbQuestionIds(staticMatching.map((q) => q.id))
          : new Set<string>();

        const staticOnlySummaries = staticMatching
          .filter((q) => !existingStaticDbIds.has(q.id))
          .map((q) => toQuestionSummaryDto({ ...q, numericId: questionIdToIntId(q.id) }))
          .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

        const mergedPool: AdminQuestionSummaryRow[] = [...dbRes.rows, ...staticOnlySummaries];
        const assignedSet = new Set<string>();
        if (examId && mergedPool.length > 0) {
          for (const q of mergedPool) {
            if (q.examId === examId) assignedSet.add(q.id);
          }
          const candidateIds = Array.from(new Set(mergedPool.map((q) => q.id)));
          const eqPromises: Array<Promise<Array<{ questionId: string; deleted: boolean }>>> = [];
          for (let i = 0; i < candidateIds.length; i += 80) {
            const chunk = candidateIds.slice(i, i + 80);
            eqPromises.push(
              db
                .select({ questionId: examQuestions.questionId, deleted: examQuestions.deleted })
                .from(examQuestions)
                .where(and(eq(examQuestions.examId, examId), inArray(examQuestions.questionId, chunk)))
            );
          }
          const eqBatches = await Promise.all(eqPromises);
          for (const batch of eqBatches) {
            for (const r of batch) {
              if (r.deleted) assignedSet.delete(r.questionId);
              else assignedSet.add(r.questionId);
            }
          }
        }
        const availablePool = mergedPool.filter((q) => !assignedSet.has(q.id));

        let selectedRows: AdminQuestionSummaryRow[] = [];
        if (mode === "combo") {
          const wantEasy = Math.max(0, Math.round(Number(body.comboEasy) || 0));
          const wantMedium = Math.max(0, Math.round(Number(body.comboMedium) || 0));
          const wantHard = Math.max(0, Math.round(Number(body.comboHard) || 0));
          const pickedSet = new Set<string>();
          const take = (diff: string, count: number) => {
            let taken = 0;
            for (const q of availablePool) {
              if (taken >= count || selectedRows.length >= maxSelect) break;
              if (q.difficulty === diff && !pickedSet.has(q.id)) {
                pickedSet.add(q.id);
                selectedRows.push(q);
                taken++;
              }
            }
          };
          take("Easy", wantEasy);
          take("Medium", wantMedium);
          take("Hard", wantHard);
        } else {
          selectedRows = availablePool.slice(0, maxSelect);
        }

        return NextResponse.json({
          ok: true,
          questionIds: selectedRows.map((q) => q.id),
          questions: selectedRows,
          totalMatchingCount: availablePool.length,
          hasMoreMatching: dbRes.hasMore || availablePool.length > selectedRows.length,
        });
      }

      if (action === "adminSubject") {
        const examId = body.examId ? String(body.examId).trim() : null;
        const name = String(body.name ?? "").trim();
        if (name.length < 1 || name.length > 120) return error("Enter a valid subject name (1–120 characters).");
        const rawId = String(body.id ?? "").trim();
        const { catalog } = await getJsonCatalog();
        const existing = rawId ? catalog.subjects.find((s) => s.id === rawId) : undefined;
        const nextSubjects = existing
          ? catalog.subjects.map((s) => (s.id === rawId ? { ...s, examId, name } : s))
          : [...catalog.subjects, { id: UUID_RE.test(rawId) ? rawId : randomUUID(), examId, name }];
        const nextCatalog = { ...catalog, subjects: nextSubjects };
        await saveStaticCatalog(nextCatalog);
        return NextResponse.json({ ok: true, catalogPatch: { catalog: nextCatalog } });
      }

      if (action === "adminDeleteSubject") {
        const rawId = String(body.id ?? "").trim();
        if (!rawId) return error("Subject ID is required.");
        const [{ catalog, hiCatalog, mergedSubjects, mergedTopics }, staticAll, dbCountRow] = await Promise.all([
          getJsonCatalog(),
          getStaticAllQuestions(),
          db
            .select({ count: sql<number>`COUNT(*)` })
            .from(questions)
            .where(and(eq(questions.subjectId, rawId), eq(questions.deleted, false), eq(questions.active, true))),
        ]);

        const staticSubjectMatches = staticAll.filter((q) => q.subjectId === rawId && q.active !== false);
        const staticOverrides = staticSubjectMatches.length
          ? await getDbQuestionOverridesByIds(staticSubjectMatches.map((q) => q.id))
          : new Map<string, QuestionLike>();
        const activeStaticOnlyCount = staticSubjectMatches.filter((q) => !staticOverrides.has(q.id)).length;
        const dependentQuestionsCount = Number(dbCountRow[0]?.count ?? 0) + activeStaticOnlyCount;

        const targetSub = catalog.subjects.find((s) => s.id === rawId);
        const deletingName = (targetSub?.name ?? "").trim().toLowerCase();

        const siblingCandidates = deletingName
          ? mergedSubjects.filter((s) => s.id !== rawId && s.name.trim().toLowerCase() === deletingName)
          : [];
        const siblingTarget = siblingCandidates.find((s) => !s.examId) ?? siblingCandidates[0] ?? null;

        const dependentTopicsCount = mergedTopics.filter((tp) => tp.subjectId === rawId).length;

        if (siblingTarget) {
          await db.update(questions).set({ subjectId: siblingTarget.id, updatedAt: new Date() }).where(eq(questions.subjectId, rawId));
        }

        const nextSubjects = catalog.subjects.filter((s) => s.id !== rawId);
        const nextTopics = siblingTarget
          ? catalog.topics.map((tp) => (tp.subjectId === rawId ? { ...tp, subjectId: siblingTarget.id } : tp))
          : catalog.topics;
        const nextHiSubjects = { ...hiCatalog.subjects };
        delete nextHiSubjects[rawId];

        const nextCatalog = { ...catalog, subjects: nextSubjects, topics: nextTopics };
        await saveStaticCatalog(nextCatalog, { ...hiCatalog, subjects: nextHiSubjects });
        if (siblingTarget) {
          await rebuildQuestionBankStats(staticAll);
        }

        return NextResponse.json({
          ok: true,
          reassignedTo: siblingTarget ? { id: siblingTarget.id, name: siblingTarget.name } : null,
          keptTopicsCount: dependentTopicsCount,
          keptQuestionsCount: dependentQuestionsCount,
          catalogPatch: { catalog: nextCatalog },
        });
      }

      if (action === "adminTopic") {
        const subjectId = String(body.subjectId ?? "").trim();
        const name = String(body.name ?? "").trim();
        if (!subjectId || name.length < 1 || name.length > 120) return error("Select a subject and enter a valid topic name.");
        const subtopics = parseTagsInput(body.subtopics);
        const rawId = String(body.id ?? "").trim();
        const { catalog } = await getJsonCatalog();
        const existing = rawId ? catalog.topics.find((tp) => tp.id === rawId) : undefined;
        const nextTopics = existing
          ? catalog.topics.map((tp) => (tp.id === rawId ? { ...tp, subjectId, name, subtopics } : tp))
          : [...catalog.topics, { id: UUID_RE.test(rawId) ? rawId : randomUUID(), subjectId, name, subtopics }];
        const nextCatalog = { ...catalog, topics: nextTopics };
        await saveStaticCatalog(nextCatalog);
        return NextResponse.json({ ok: true, catalogPatch: { catalog: nextCatalog } });
      }

      if (action === "adminDeleteTopic") {
        const rawId = String(body.id ?? "").trim();
        if (!rawId) return error("Topic ID is required.");
        const [{ catalog, hiCatalog }, staticAll, dbCountRow] = await Promise.all([
          getJsonCatalog(),
          getStaticAllQuestions(),
          db
            .select({ count: sql<number>`COUNT(*)` })
            .from(questions)
            .where(and(eq(questions.topicId, rawId), eq(questions.deleted, false), eq(questions.active, true))),
        ]);
        const staticTopicMatches = staticAll.filter((q) => q.topicId === rawId && q.active !== false);
        const staticOverrides = staticTopicMatches.length
          ? await getDbQuestionOverridesByIds(staticTopicMatches.map((q) => q.id))
          : new Map<string, QuestionLike>();
        const activeStaticOnlyCount = staticTopicMatches.filter((q) => !staticOverrides.has(q.id)).length;
        const dependentCount = Number(dbCountRow[0]?.count ?? 0) + activeStaticOnlyCount;
        if (dependentCount > 0) {
          return error(
            `Cannot delete topic: ${dependentCount} question(s) in the Question Bank still use it. Reassign or delete those questions first.`
          );
        }

        const nextHiTopics = { ...hiCatalog.topics };
        delete nextHiTopics[rawId];
        const nextCatalog = { ...catalog, topics: catalog.topics.filter((tp) => tp.id !== rawId) };
        await saveStaticCatalog(nextCatalog, { ...hiCatalog, topics: nextHiTopics });
        return NextResponse.json({ ok: true, catalogPatch: { catalog: nextCatalog } });
      }

      if (action === "adminGetQuestion") {
        const rawId = String(body.id ?? "").trim();
        if (!rawId) return error("Question ID is required.");
        const [staticAll, dbMap] = await Promise.all([
          getStaticAllQuestions(),
          getDbQuestionOverridesByIds([rawId]),
        ]);
        const ov = dbMap.get(rawId);
        const sq = staticAll.find((item) => item.id === rawId);
        const q =
          ov && !ov.deleted
            ? ov
            : !ov && sq && !sq.deleted
              ? { ...sq, numericId: questionIdToIntId(sq.id) }
              : null;
        if (!q) return error("Question not found.", 404);
        return NextResponse.json({ ok: true, question: q });
      }

      if (action === "adminExportQuestions") {
        const rawIds: string[] = Array.from(
          new Set<string>(
            (Array.isArray(body.ids) ? (body.ids as unknown[]) : [])
              .map((x: unknown) => String(x ?? "").trim())
              .filter(Boolean)
          )
        ).slice(0, 200);
        if (!rawIds.length) return error("Select at least one question to export.");
        const [staticAll, dbMap] = await Promise.all([
          getStaticAllQuestions(),
          getDbQuestionOverridesByIds(rawIds),
        ]);
        const staticById = new Map(staticAll.map((item) => [item.id, item]));
        const exported: QuestionLike[] = [];
        for (const id of rawIds) {
          const ov = dbMap.get(id);
          if (ov) {
            if (!ov.deleted) exported.push(ov);
          } else {
            const sq = staticById.get(id);
            if (sq && !sq.deleted) exported.push({ ...sq, numericId: questionIdToIntId(sq.id) });
          }
        }
        return NextResponse.json({ ok: true, questions: exported });
      }

      if (action === "adminListQuestions") {
        const page = Math.max(1, Math.round(Number(body.page) || 1));
        const pageSize = Math.min(100, Math.max(1, Math.round(Number(body.pageSize) || 15)));
        const examId = String(body.examId ?? "").trim() || undefined;
        const subjectId = String(body.subjectId ?? "").trim() || undefined;
        const topicId = String(body.topicId ?? "").trim() || undefined;
        const topicIds: string[] = Array.isArray(body.topicIds)
          ? body.topicIds.map((x: unknown) => String(x ?? "").trim()).filter(Boolean)
          : [];
        const difficulty = String(body.difficulty ?? "").trim() || undefined;
        const importSheet = String(body.importSheet ?? "").trim() || undefined;
        const source = String(body.source ?? "").trim() || undefined;
        const tags: string[] = Array.isArray(body.tags)
          ? body.tags.map((x: unknown) => String(x ?? "").trim()).filter(Boolean)
          : [];
        const search = String(body.search ?? "").trim() || undefined;
        const startOffset = (page - 1) * pageSize;

        const dbRes = await queryAdminDbQuestionSummaries({
          subjectId,
          topicId,
          topicIds,
          difficulty,
          importSheet,
          source,
          tags,
          search,
          limit: pageSize,
          offset: startOffset,
        });

        let staticSlice: AdminQuestionSummaryRow[] = [];
        let hasMoreStatic = false;
        let nextStaticOffset = 0;

        if (!dbRes.hasMore) {
          const staticAll = await getStaticAllQuestions();
          const term = search ? search.toLowerCase() : "";
          const cleanTagKeys = tags.map((tg) => tg.toLowerCase());
          const staticMatching = staticAll.filter((q) => {
            if (q.deleted) return false;
            if (subjectId && q.subjectId !== subjectId) return false;
            if (topicIds.length > 0) {
              if (!q.topicId || !topicIds.includes(q.topicId)) return false;
            } else if (topicId && q.topicId !== topicId) {
              return false;
            }
            if (difficulty && q.difficulty !== difficulty) return false;
            if (importSheet && (q.importSheet ?? "").trim() !== importSheet) return false;
            if (source && (q.source ?? "").trim() !== source) return false;
            if (cleanTagKeys.length > 0) {
              const qTagKeys = (q.tags ?? []).map((tg) => tg.trim().toLowerCase());
              if (!cleanTagKeys.some((pt) => qTagKeys.includes(pt))) return false;
            }
            if (!term) return true;
            return `${q.questionCode || ""} ${q.id} ${q.text} ${q.textHi || ""} ${q.subtopic || ""} ${(q.tags || []).join(" ")} ${q.source || ""} ${q.importSheet || ""}`
              .toLowerCase()
              .includes(term);
          });

          const existingStaticDbIds = staticMatching.length
            ? await getExistingDbQuestionIds(staticMatching.map((q) => q.id))
            : new Set<string>();

          const staticOnlySummaries: AdminQuestionSummaryRow[] = staticMatching
            .filter((q) => !existingStaticDbIds.has(q.id))
            .map((q) => toQuestionSummaryDto({ ...q, numericId: questionIdToIntId(q.id) }))
            .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

          const remainingSlots = Math.max(0, pageSize - dbRes.rows.length);
          const hasFilters = Boolean(
            subjectId || topicId || topicIds.length || difficulty || importSheet || source || tags.length || search
          );
          let staticSliceOffset =
            typeof body.staticOffset === "number" && Number.isFinite(body.staticOffset)
              ? Math.max(0, Math.floor(body.staticOffset))
              : 0;

          if (!hasFilters && body.staticOffset === undefined) {
            const stats = await getAppStats();
            staticSliceOffset = Math.max(0, startOffset - stats.totalQuestions);
          } else if (dbRes.rows.length > 0) {
            staticSliceOffset = 0;
          }

          if (remainingSlots > 0) {
            const fetchedStatic = staticOnlySummaries.slice(staticSliceOffset, staticSliceOffset + remainingSlots + 1);
            hasMoreStatic = fetchedStatic.length > remainingSlots;
            staticSlice = hasMoreStatic ? fetchedStatic.slice(0, remainingSlots) : fetchedStatic;
            nextStaticOffset = staticSliceOffset + staticSlice.length;
          } else {
            hasMoreStatic = staticOnlySummaries.length > staticSliceOffset;
            nextStaticOffset = staticSliceOffset;
          }
        }

        const pageQuestions = [...dbRes.rows, ...staticSlice];
        let assignedQuestionIds: string[] | undefined;
        if (examId) {
          const assignedOnPage = new Set<string>(
            pageQuestions.filter((q) => q.examId === examId).map((q) => q.id)
          );
          if (pageQuestions.length > 0) {
            const pageIds = pageQuestions.map((q) => q.id);
            const eqRows = await db
              .select({ questionId: examQuestions.questionId, deleted: examQuestions.deleted })
              .from(examQuestions)
              .where(and(eq(examQuestions.examId, examId), inArray(examQuestions.questionId, pageIds)));
            for (const r of eqRows) {
              if (r.deleted) assignedOnPage.delete(r.questionId);
              else assignedOnPage.add(r.questionId);
            }
          }
          assignedQuestionIds = Array.from(assignedOnPage);
        }

        return NextResponse.json({
          ok: true,
          questions: pageQuestions,
          ...(assignedQuestionIds !== undefined ? { assignedQuestionIds } : {}),
          hasMore: dbRes.hasMore || hasMoreStatic,
          nextStaticOffset,
          page,
          pageSize,
        });
      }

      if (action === "adminQuestion") {
        const options = Array.isArray(body.options) ? body.options.map((s: unknown) => String(s ?? "").trim()).filter(Boolean).slice(0, 6) : [];
        const optionsHi = Array.isArray(body.optionsHi) ? body.optionsHi.map((s: unknown) => String(s ?? "").trim()).filter(Boolean).slice(0, 6) : [];
        const rawCorrect: number[] = Array.isArray(body.correctAnswers) ? body.correctAnswers.map(Number) : [Number(body.correctAnswer)];
        const correctAnswers: number[] = Array.from(new Set<number>(rawCorrect)).filter((n: number) => Number.isInteger(n) && n >= 0 && n < options.length);
        const text = String(body.text ?? "").trim();
        if (!body.subjectId || !text || options.length < 2 || !correctAnswers.length) {
          return error("Select a subject and provide question text, at least 2 options, and a valid correct answer.");
        }
        const rawId = String(body.id ?? "").trim();
        const existingDb = rawId && UUID_RE.test(rawId)
          ? (await db.select().from(questions).where(eq(questions.id, rawId)).limit(1))[0]
          : undefined;
        const staticAll = rawId && !existingDb ? await getStaticAllQuestions() : [];
        const existingStatic = staticAll.find((q) => q.id === rawId);

        const resolvedExamId =
          body.examId !== undefined
            ? (body.examId ? String(body.examId).trim() : null)
            : existingDb?.examId ?? existingStatic?.examId ?? null;

        const jsonbCols = questionInputToJsonbColumns({
          text: text.slice(0, 3000),
          textHi: body.textHi ? String(body.textHi).trim().slice(0, 3000) || null : null,
          options,
          optionsHi: optionsHi.length === options.length ? optionsHi : null,
          explanation: String(body.explanation ?? "").trim().slice(0, 4000) || "See solution key.",
          explanationHi: body.explanationHi ? String(body.explanationHi).trim().slice(0, 4000) || null : null,
        });

        const values = {
          examId: resolvedExamId,
          questionCode: String(body.questionCode ?? "").trim().slice(0, 32) || existingDb?.questionCode || existingStatic?.questionCode || makeQuestionCode(),
          subjectId: String(body.subjectId),
          topicId: body.topicId ? String(body.topicId) : null,
          subtopic: body.subtopic ? String(body.subtopic).trim().slice(0, 120) || null : null,
          image: sanitizeImageInput(body.image),
          solutionImage: sanitizeImageInput(body.solutionImage),
          ...jsonbCols,
          correctAnswers,
          difficulty: ["Easy", "Medium", "Hard"].includes(String(body.difficulty)) ? String(body.difficulty) : "Medium",
          language: String(body.language ?? (body.textHi ? "Bilingual" : "English")),
          type: body.type === "multiple" || correctAnswers.length > 1 ? "multiple" : "single",
          marks: Math.min(20, Math.max(1, Math.round(Number(body.marks) || 1))),
          negativeMarks: Math.min(10, Math.max(0, Math.round(Number(body.negativeMarks) || 0))),
          source: body.source ? String(body.source).trim().slice(0, 160) || null : null,
          tags: parseTagsInput(body.tags),
          active: body.active !== false,
          deleted: false,
          updatedAt: new Date(),
        };

        let savedId = rawId;
        if (rawId) {
          if (existingDb) {
            await db
              .update(questions)
              .set({
                ...values,
                numericId: existingDb.numericId ?? questionIdToIntId(rawId),
              })
              .where(eq(questions.id, rawId));
          } else {
            const targetId = UUID_RE.test(rawId) ? rawId : randomUUID();
            const [seq] = await reserveQuestionSequences([{ subjectId: values.subjectId, topicId: values.topicId }]);
            const [inserted] = await db
              .insert(questions)
              .values({
                id: targetId,
                numericId: questionIdToIntId(targetId),
                ...values,
                topicSeq: seq?.topicSeq ?? 1,
                subjectSeq: seq?.subjectSeq ?? 1,
                globalSeq: seq?.globalSeq ?? 1,
              })
              .returning();
            savedId = inserted.id;
          }
        } else {
          const targetId = randomUUID();
          const [seq] = await reserveQuestionSequences([{ subjectId: values.subjectId, topicId: values.topicId }]);
          const [inserted] = await db
            .insert(questions)
            .values({
              id: targetId,
              numericId: questionIdToIntId(targetId),
              ...values,
              topicSeq: seq?.topicSeq ?? 1,
              subjectSeq: seq?.subjectSeq ?? 1,
              globalSeq: seq?.globalSeq ?? 1,
            })
            .returning();
          savedId = inserted.id;
        }
        await rebuildQuestionBankStats();
        return NextResponse.json({ ok: true, id: savedId });
      }

      if (action === "adminDuplicateQuestion") {
        const rawId = String(body.id ?? "").trim();
        if (!rawId) return error("Question ID is required.");
        const resolvedMap = await resolveQuestionsByIds([rawId]);
        const src = resolvedMap.get(rawId);
        if (!src) return error("Question not found.", 404);

        const cloneJsonb = questionInputToJsonbColumns({
          text: `${src.text} (Copy)`.slice(0, 3000),
          textHi: src.textHi ? `${src.textHi} (प्रतिलिपि)`.slice(0, 3000) : null,
          options: src.options,
          optionsHi: src.optionsHi,
          explanation: src.explanation,
          explanationHi: src.explanationHi,
        });

        const clonedId = randomUUID();
        const [seq] = await reserveQuestionSequences([{ subjectId: src.subjectId, topicId: src.topicId }]);
        const [cloned] = await db
          .insert(questions)
          .values({
            id: clonedId,
            numericId: questionIdToIntId(clonedId),
            topicSeq: seq?.topicSeq ?? 1,
            subjectSeq: seq?.subjectSeq ?? 1,
            globalSeq: seq?.globalSeq ?? 1,
            examId: null,
            questionCode: makeQuestionCode(),
            subjectId: src.subjectId,
            topicId: src.topicId,
            subtopic: src.subtopic ?? null,
            image: src.image,
            solutionImage: src.solutionImage ?? null,
            type: src.type,
            ...cloneJsonb,
            correctAnswers: src.correctAnswers,
            difficulty: src.difficulty,
            marks: src.marks,
            negativeMarks: src.negativeMarks,
            language: src.language,
            source: src.source ?? null,
            tags: src.tags ?? [],
            active: true,
            deleted: false,
            updatedAt: new Date(),
          })
          .returning();

        await rebuildQuestionBankStats();
        return NextResponse.json({ ok: true, id: cloned.id });
      }

      if (action === "adminDeleteQuestion") {
        const rawId = String(body.id ?? "").trim();
        if (!rawId) return error("Question ID is required.");
        if (!UUID_RE.test(rawId)) return error("Invalid Question ID format.");
        const force = body.force === true;

        const [staticAll, resolvedMap, qMappings, { mergedExams }, existingDbRow] = await Promise.all([
          getStaticAllQuestions(),
          resolveQuestionsByIds([rawId]),
          db.select().from(examQuestions).where(eq(examQuestions.questionId, rawId)).limit(100),
          getJsonCatalog(),
          db.select({ id: questions.id }).from(questions).where(eq(questions.id, rawId)).limit(1),
        ]);

        const inUseExams = findExamsUsingQuestionFromMappings(rawId, resolvedMap.get(rawId), qMappings, mergedExams);
        if (inUseExams.length > 0 && !force) {
          return NextResponse.json(
            {
              error: `Question is currently used in ${inUseExams.length} exam(s): ${inUseExams.map((e) => e.name).slice(0, 3).join(", ")}${inUseExams.length > 3 ? "..." : ""}. Remove it from those exams first or choose Force Unlink & Delete.`,
              inUseExams,
              requiresForce: true,
            },
            { status: 409 }
          );
        }

        try {
          if (inUseExams.length > 0 && force) {
            await db.update(examQuestions).set({ deleted: true }).where(eq(examQuestions.questionId, rawId));
          }

          const staticQ = staticAll.find((q) => q.id === rawId);
          const existingDb = existingDbRow[0];
          if (staticQ) {
            if (existingDb) {
              await db.update(questions).set({ active: false, deleted: true, updatedAt: new Date() }).where(eq(questions.id, rawId));
            } else {
              await db.insert(questions).values({
                id: staticQ.id,
                numericId: questionIdToIntId(staticQ.id),
                examId: staticQ.examId,
                questionCode: staticQ.questionCode,
                subjectId: staticQ.subjectId,
                topicId: staticQ.topicId,
                subtopic: staticQ.subtopic ?? null,
                image: staticQ.image ?? null,
                solutionImage: staticQ.solutionImage ?? null,
                ...questionInputToJsonbColumns({
                  text: staticQ.text,
                  textHi: staticQ.textHi,
                  options: staticQ.options,
                  optionsHi: staticQ.optionsHi,
                  explanation: staticQ.explanation,
                  explanationHi: staticQ.explanationHi,
                }),
                correctAnswers: staticQ.correctAnswers,
                difficulty: staticQ.difficulty,
                marks: Math.round(Number(staticQ.marks) || 1),
                negativeMarks: Math.round(Number(staticQ.negativeMarks) || 0),
                language: staticQ.language,
                source: staticQ.source ?? null,
                year: staticQ.year ?? null,
                tags: staticQ.tags ?? [],
                active: false,
                deleted: true,
              });
            }
          } else {
            await db.delete(examQuestions).where(eq(examQuestions.questionId, rawId));
            if (existingDb) {
              await db.delete(questions).where(eq(questions.id, rawId));
            }
          }
          await rebuildQuestionBankStats(staticAll);
          return NextResponse.json({ ok: true });
        } catch (delErr) {
          console.error("adminDeleteQuestion DB error:", delErr);
          return error(delErr instanceof Error ? `Failed to delete question: ${delErr.message}` : "Failed to delete question.", 400);
        }
      }

      if (action === "adminBulkDeleteQuestions") {
        const ids: string[] = Array.isArray(body.ids)
          ? Array.from(
              new Set<string>(body.ids.map((x: unknown) => String(x ?? "").trim()).filter((id: string) => UUID_RE.test(id)))
            ).slice(0, 200)
          : [];
        if (!ids.length) return error("Select at least one valid question.");
        const force = body.force === true;

        const staticAll = await getStaticAllQuestions();
        const [resolvedMap, dbMappings, existingDbMap, { mergedExams }] = await Promise.all([
          resolveQuestionsByIds(ids, staticAll),
          getExamMappingsByQuestionIds(ids),
          getDbQuestionOverridesByIds(ids),
          getJsonCatalog(),
        ]);

        const mappingsByQ = new Map<string, Array<typeof examQuestions.$inferSelect>>();
        for (const m of dbMappings) {
          const arr = mappingsByQ.get(m.questionId) ?? [];
          arr.push(m);
          mappingsByQ.set(m.questionId, arr);
        }
        const staticById = new Map(staticAll.map((q) => [q.id, q]));

        let deletedCount = 0;
        const blocked: Array<{ id: string; exams: string[] }> = [];

        try {
          for (const qId of ids) {
            const inUse = findExamsUsingQuestionFromMappings(qId, resolvedMap.get(qId), mappingsByQ.get(qId) ?? [], mergedExams);
            if (inUse.length > 0 && !force) {
              blocked.push({ id: qId, exams: inUse.map((e) => e.name) });
              continue;
            }
            if (inUse.length > 0 && force) {
              await db.update(examQuestions).set({ deleted: true }).where(eq(examQuestions.questionId, qId));
            }
            const staticQ = staticById.get(qId);
            const hasDbRow = existingDbMap.has(qId);
            if (staticQ) {
              if (hasDbRow) {
                await db.update(questions).set({ active: false, deleted: true, updatedAt: new Date() }).where(eq(questions.id, qId));
              } else {
                await db.insert(questions).values({
                  id: staticQ.id,
                  numericId: questionIdToIntId(staticQ.id),
                  examId: staticQ.examId,
                  questionCode: staticQ.questionCode,
                  subjectId: staticQ.subjectId,
                  topicId: staticQ.topicId,
                  subtopic: staticQ.subtopic ?? null,
                  image: staticQ.image ?? null,
                  solutionImage: staticQ.solutionImage ?? null,
                  ...questionInputToJsonbColumns({
                    text: staticQ.text,
                    textHi: staticQ.textHi,
                    options: staticQ.options,
                    optionsHi: staticQ.optionsHi,
                    explanation: staticQ.explanation,
                    explanationHi: staticQ.explanationHi,
                  }),
                  correctAnswers: staticQ.correctAnswers,
                  difficulty: staticQ.difficulty,
                  marks: Math.round(Number(staticQ.marks) || 1),
                  negativeMarks: Math.round(Number(staticQ.negativeMarks) || 0),
                  language: staticQ.language,
                  source: staticQ.source ?? null,
                  year: staticQ.year ?? null,
                  tags: staticQ.tags ?? [],
                  active: false,
                  deleted: true,
                });
              }
            } else {
              await db.delete(examQuestions).where(eq(examQuestions.questionId, qId));
              if (hasDbRow) {
                await db.delete(questions).where(eq(questions.id, qId));
              }
            }
            deletedCount++;
          }

          if (deletedCount > 0) {
            await rebuildQuestionBankStats(staticAll);
          }

          return NextResponse.json({
            ok: true,
            deletedCount,
            blockedCount: blocked.length,
            blocked,
          });
        } catch (bulkDelErr) {
          console.error("adminBulkDeleteQuestions DB error:", bulkDelErr);
          return error(
            bulkDelErr instanceof Error ? `Failed to delete selected questions: ${bulkDelErr.message}` : "Failed to delete selected questions.",
            400
          );
        }
      }

      if (action === "adminBulkQuestions") {
        const rawRows = Array.isArray(body.rows) ? body.rows : [];
        if (!rawRows.length) return error("Provide at least 1 parsed row to import.");
        if (rawRows.length > 500) return error("Bulk upload supports up to 500 questions per batch. Split larger files into smaller batches.");

        const defaultExamId = String(body.defaultExamId ?? "").trim();
        const defaultSubjectId = String(body.defaultSubjectId ?? "").trim();
        const defaultTopicId = String(body.defaultTopicId ?? "").trim();
        const autoCreateHierarchy = body.autoCreateHierarchy !== false;
        const batchImportSheet = String(body.importSheet ?? body.fileName ?? "").trim().slice(0, 160) || null;

        const { catalog, mergedExams, mergedSubjects, mergedTopics } = await getJsonCatalog();
        const nextSubjects = [...catalog.subjects];
        const nextTopics = [...catalog.topics];
        const examById = new Map(mergedExams.map((e) => [e.id, e]));
        const examByName = new Map(mergedExams.map((e) => [e.name.trim().toLowerCase(), e]));
        const subjectById = new Map(mergedSubjects.map((s) => [s.id, s]));
        const subjectByExamKey = new Map(mergedSubjects.map((s) => [`${s.examId ?? "global"}:${s.name.trim().toLowerCase()}`, s]));
        const subjectByName = new Map<string, (typeof mergedSubjects)[number]>();
        for (const s of mergedSubjects) {
          const k = s.name.trim().toLowerCase();
          if (!subjectByName.has(k) || s.examId === null) subjectByName.set(k, s);
        }
        const topicById = new Map(mergedTopics.map((tp) => [tp.id, tp]));
        const topicByKey = new Map(mergedTopics.map((tp) => [`${tp.subjectId}:${tp.name.trim().toLowerCase()}`, tp]));

        let createdSubjectsCount = 0;
        let createdTopicsCount = 0;
        const createdSubjectIds = new Set<string>();
        const createdTopicIds = new Set<string>();
        const failedRows: Array<{ rowNumber: number; reason: string }> = [];

        // Collect any explicit UUIDs present in the uploaded rows for a single batched duplicate lookup before inserting
        const explicitIds: string[] = Array.from(
          new Set<string>(
            (rawRows as unknown[])
              .map((r) => String((r as Record<string, unknown>)?.id ?? "").trim())
              .filter((id: string) => UUID_RE.test(id))
          )
        );
        const existingById = new Map<string, { id: string; examId: string | null; deleted: boolean }>();
        if (explicitIds.length > 0) {
          for (let i = 0; i < explicitIds.length; i += 80) {
            const chunk = explicitIds.slice(i, i + 80);
            const existingRows = await db
              .select({
                id: questions.id,
                examId: questions.examId,
                deleted: questions.deleted,
              })
              .from(questions)
              .where(inArray(questions.id, chunk));
            for (const er of existingRows) {
              existingById.set(er.id, {
                id: er.id,
                examId: er.examId ?? null,
                deleted: Boolean(er.deleted),
              });
            }
          }
        }

        const prepared: Array<typeof questions.$inferInsert> = [];
        const seenBatchIds = new Set<string>();

        for (let idx = 0; idx < rawRows.length; idx++) {
          const row = (rawRows[idx] ?? {}) as Record<string, unknown>;
          const rowNumber = Number(row.rowNumber) || idx + 1;

          const explicitId = String(row.id ?? "").trim();
          if (explicitId && UUID_RE.test(explicitId)) {
            if (existingById.has(explicitId) || seenBatchIds.has(explicitId)) {
              failedRows.push({ rowNumber, reason: `Duplicate question ID "${explicitId}" already exists.` });
              continue;
            }
            seenBatchIds.add(explicitId);
          }

          const examNameRaw = String(row.exam ?? row.examName ?? "").trim();
          const resolvedExam =
            (examNameRaw ? examByName.get(examNameRaw.toLowerCase()) : undefined) ||
            (row.examId ? examById.get(String(row.examId).trim()) : undefined) ||
            (defaultExamId ? examById.get(defaultExamId) : undefined) ||
            null;

          if (examNameRaw && !resolvedExam) {
            failedRows.push({ rowNumber, reason: `Exam "${examNameRaw}" not found.` });
            continue;
          }

          const subjectNameRaw = String(row.subject ?? row.subjectName ?? "").trim();
          let resolvedSubject =
            (subjectNameRaw && resolvedExam ? subjectByExamKey.get(`${resolvedExam.id}:${subjectNameRaw.toLowerCase()}`) : undefined) ||
            (subjectNameRaw ? subjectByExamKey.get(`global:${subjectNameRaw.toLowerCase()}`) : undefined) ||
            (subjectNameRaw ? subjectByName.get(subjectNameRaw.toLowerCase()) : undefined) ||
            (row.subjectId ? subjectById.get(String(row.subjectId).trim()) : undefined) ||
            (!subjectNameRaw && defaultSubjectId ? subjectById.get(defaultSubjectId) : undefined);

          if (!resolvedSubject && subjectNameRaw && autoCreateHierarchy) {
            resolvedSubject = { id: randomUUID(), examId: null, name: subjectNameRaw.slice(0, 120) };
            nextSubjects.push(resolvedSubject);
            subjectById.set(resolvedSubject.id, resolvedSubject);
            subjectByExamKey.set(`global:${subjectNameRaw.toLowerCase()}`, resolvedSubject);
            subjectByName.set(subjectNameRaw.toLowerCase(), resolvedSubject);
            createdSubjectIds.add(resolvedSubject.id);
            createdSubjectsCount++;
          }

          if (!resolvedSubject) {
            failedRows.push({
              rowNumber,
              reason: subjectNameRaw
                ? `Subject "${subjectNameRaw}" not found.`
                : "Missing Subject (set subject column or default subject).",
            });
            continue;
          }

          const topicNameRaw = String(row.topic ?? row.topicName ?? "").trim();
          let resolvedTopic =
            (topicNameRaw ? topicByKey.get(`${resolvedSubject.id}:${topicNameRaw.toLowerCase()}`) : undefined) ||
            (row.topicId ? topicById.get(String(row.topicId).trim()) : undefined) ||
            (!topicNameRaw && defaultTopicId ? topicById.get(defaultTopicId) : undefined);

          if (!resolvedTopic && topicNameRaw && autoCreateHierarchy) {
            resolvedTopic = { id: randomUUID(), subjectId: resolvedSubject.id, name: topicNameRaw.slice(0, 120), subtopics: [] };
            nextTopics.push(resolvedTopic);
            topicById.set(resolvedTopic.id, resolvedTopic);
            topicByKey.set(`${resolvedSubject.id}:${topicNameRaw.toLowerCase()}`, resolvedTopic);
            createdTopicIds.add(resolvedTopic.id);
            createdTopicsCount++;
          }

          const text = String(row.text ?? row.question ?? "").trim().slice(0, 3000);
          const options = Array.isArray(row.options)
            ? row.options.map((s: unknown) => String(s ?? "").trim().slice(0, 500)).filter(Boolean).slice(0, 6)
            : [];
          const optionsHi = Array.isArray(row.optionsHi)
            ? row.optionsHi.map((s: unknown) => String(s ?? "").trim().slice(0, 500)).filter(Boolean).slice(0, 6)
            : [];
          const correctAnswers = Array.isArray(row.correctAnswers)
            ? Array.from(new Set(row.correctAnswers.map(Number).filter((n: number) => Number.isInteger(n) && n >= 0 && n < options.length)))
            : [];

          if (!text) {
            failedRows.push({ rowNumber, reason: "Question text is required." });
            continue;
          }
          if (options.length < 2) {
            failedRows.push({ rowNumber, reason: "At least 2 non-empty options are required." });
            continue;
          }
          if (!correctAnswers.length) {
            failedRows.push({ rowNumber, reason: "Valid correct answer (A/B/C/D or 1-6) is required." });
            continue;
          }

          const textHi = String(row.textHi ?? "").trim().slice(0, 3000) || null;
          const explanation = String(row.explanation ?? "").trim().slice(0, 4000) || "Check official solution key.";
          const explanationHi = String(row.explanationHi ?? "").trim().slice(0, 4000) || null;
          const rawDiff = String(row.difficulty ?? "Medium").trim();
          const difficulty = ["Easy", "Medium", "Hard"].includes(rawDiff) ? rawDiff : "Medium";
          const rawLang = String(row.language ?? "").trim();
          const language = ["English", "Hindi", "Bilingual"].includes(rawLang)
            ? rawLang
            : textHi
            ? "Bilingual"
            : "English";
          const marks = Math.min(20, Math.max(1, Math.round(Number(row.marks) || 1)));
          const negativeMarks = Math.min(10, Math.max(0, Math.round(Number(row.negativeMarks) || 0)));

          const newRowId = explicitId && UUID_RE.test(explicitId) ? explicitId : randomUUID();
          prepared.push({
            id: newRowId,
            numericId: questionIdToIntId(newRowId),
            examId: resolvedExam?.id || null,
            questionCode: String(row.questionCode ?? "").trim().slice(0, 32) || makeQuestionCode(),
            subjectId: resolvedSubject.id,
            topicId: resolvedTopic?.subjectId === resolvedSubject.id ? resolvedTopic.id : null,
            subtopic: row.subtopic ? String(row.subtopic).trim().slice(0, 120) || null : null,
            image: sanitizeImageInput(row.image),
            solutionImage: sanitizeImageInput(row.solutionImage),
            ...questionInputToJsonbColumns({
              text,
              textHi,
              options,
              optionsHi: optionsHi.length === options.length ? optionsHi : null,
              explanation,
              explanationHi,
            }),
            correctAnswers,
            difficulty,
            language,
            type: correctAnswers.length > 1 ? "multiple" : "single",
            marks,
            negativeMarks,
            source: row.source ? String(row.source).trim().slice(0, 160) || null : null,
            importSheet: (row.importSheet ? String(row.importSheet).trim().slice(0, 160) : null) || batchImportSheet,
            tags: parseTagsInput(row.tags),
            active: true,
            deleted: false,
            updatedAt: new Date(),
          });
        }

        if (!prepared.length) {
          return NextResponse.json(
            {
              error: failedRows[0]?.reason || "No valid question rows found to import.",
              failedRows,
              importedCount: 0,
            },
            { status: 400 }
          );
        }

        let updatedCatalogForPatch: typeof catalog | undefined;
        if (createdSubjectsCount > 0 || createdTopicsCount > 0) {
          updatedCatalogForPatch = { ...catalog, subjects: nextSubjects, topics: nextTopics };
          await saveStaticCatalog(updatedCatalogForPatch);
        }

        // Reserve sequential IDs using 1 cached counter row (and indexed 1-row lookups only for uncached subjects/topics)
        const reservedSeqs = await reserveQuestionSequences(
          prepared.map((p) => ({ subjectId: p.subjectId, topicId: p.topicId ?? null })),
          {
            knownEmptySubjectIds: createdSubjectIds,
            knownEmptyTopicIds: createdTopicIds,
          }
        );

        for (let i = 0; i < prepared.length; i++) {
          const seq = reservedSeqs[i];
          prepared[i].topicSeq = seq?.topicSeq ?? i + 1;
          prepared[i].subjectSeq = seq?.subjectSeq ?? i + 1;
          prepared[i].globalSeq = seq?.globalSeq ?? i + 1;
        }

        const examDeltas: Record<string, number> = {};
        const subjectDeltas: Record<string, number> = {};
        const examSubjectDeltas: Record<string, Record<string, number>> = {};
        let linkedCount = 0;
        try {
          // Chunk by 2 rows (2 * 27 = 54 bound params <= 100 D1 limit) and batch statements to minimize round-trips
          const insertStatements = [];
          for (let i = 0; i < prepared.length; i += 2) {
            insertStatements.push(db.insert(questions).values(prepared.slice(i, i + 2)));
          }
          for (let i = 0; i < insertStatements.length; i += 25) {
            const batchSlice = insertStatements.slice(i, i + 25);
            if (batchSlice.length === 1) {
              await batchSlice[0];
            } else if (batchSlice.length > 1) {
              await db.batch(batchSlice as [typeof batchSlice[0], ...typeof batchSlice]);
            }
          }

          for (const q of prepared) {
            if (q.subjectId) {
              subjectDeltas[q.subjectId] = (subjectDeltas[q.subjectId] ?? 0) + 1;
            }
            if (q.examId) {
              examDeltas[q.examId] = (examDeltas[q.examId] ?? 0) + 1;
              if (q.subjectId) {
                const subMap = (examSubjectDeltas[q.examId] ??= {});
                subMap[q.subjectId] = (subMap[q.subjectId] ?? 0) + 1;
              }
              linkedCount += 1;
            }
          }
          const statsDoc = await applyQuestionBankStatsDelta({
            totalActiveDelta: prepared.length,
            examDeltas,
            subjectDeltas,
            examSubjectDeltas,
          });

          return NextResponse.json({
            ok: true,
            importedCount: prepared.length,
            linkedCount,
            createdSubjectsCount,
            createdTopicsCount,
            importSheet: batchImportSheet,
            failedRows,
            questionBankStats: statsDoc,
            ...(updatedCatalogForPatch ? { catalogPatch: { catalog: updatedCatalogForPatch } } : {}),
          });
        } catch (dbErr) {
          console.error("adminBulkQuestions DB insert error:", dbErr);
          return error(dbErr instanceof Error ? `Database insert failed: ${dbErr.message}` : "Database insert failed.", 400);
        }
      }
      if (action === "adminPost") {
        const titleEn = String(body.titleEn ?? "").trim();
        const titleHi = String(body.titleHi ?? "").trim() || titleEn;
        if (!titleEn) return error("Article title is required.");
        const rawCategory = String(body.category ?? "latest_jobs");
        const category = (ALLOWED_POST_CATEGORIES as readonly string[]).includes(rawCategory) ? rawCategory : "latest_jobs";
        const { en: enList, hi: hiMap } = await getStaticUpdatesRaw();
        const editingId = String(body.id ?? "").trim();
        const existingIndex = editingId ? enList.findIndex((p) => p.id === editingId) : -1;
        const existingPost = existingIndex >= 0 ? enList[existingIndex] : null;

        const requestedSlug = String(body.slug ?? "").trim();
        const baseSlug = slugify(requestedSlug || titleEn);
        const slugTaken = enList.some((p) => p.slug === baseSlug && p.id !== (existingPost?.id ?? ""));
        const slug = slugTaken ? `${baseSlug}-${Date.now().toString(36).slice(-4)}` : baseSlug;
        const postId = existingPost ? existingPost.id : randomUUID();
        const nowIso = new Date().toISOString();

        const rawImportantDates = Array.isArray(body.importantDates)
          ? (body.importantDates as Array<{ labelEn?: unknown; labelHi?: unknown; dateEn?: unknown; dateHi?: unknown }>)
          : [];
        const rawVacancyBreakdown = Array.isArray(body.vacancyBreakdown)
          ? (body.vacancyBreakdown as Array<{ postEn?: unknown; postHi?: unknown; count?: unknown; eligibilityEn?: unknown; eligibilityHi?: unknown }>)
          : [];
        const cleanSyllabus = sanitizeSyllabusSections(body.syllabus);
        const rawFaqs = Array.isArray(body.faqs)
          ? (body.faqs as Array<{ questionEn?: unknown; questionHi?: unknown; answerEn?: unknown; answerHi?: unknown }>)
              .map((fq) => ({
                questionEn: String(fq.questionEn ?? "").trim(),
                questionHi: String(fq.questionHi ?? fq.questionEn ?? "").trim(),
                answerEn: String(fq.answerEn ?? "").trim(),
                answerHi: String(fq.answerHi ?? fq.answerEn ?? "").trim(),
              }))
              .filter((fq) => fq.questionEn && fq.answerEn)
              .slice(0, 12)
          : [];
        const rawKeywords = Array.isArray(body.seoKeywords)
          ? (body.seoKeywords as unknown[]).map((k) => String(k).trim()).filter(Boolean).slice(0, 20)
          : typeof body.seoKeywords === "string"
          ? String(body.seoKeywords).split(",").map((k: string) => k.trim()).filter(Boolean).slice(0, 20)
          : [];
        const seoTitle = body.seoTitle ? String(body.seoTitle).trim().slice(0, 80) : null;
        const seoDescription = body.seoDescription ? String(body.seoDescription).trim().slice(0, 200) : null;
        const focusKeyword = body.focusKeyword ? String(body.focusKeyword).trim().slice(0, 80) : null;
        const canonicalUrl = sanitizePathOrHttpsUrl(body.canonicalUrl);
        const ogImage = sanitizePathOrHttpsUrl(body.ogImage);
        const noIndex = Boolean(body.noIndex);

        const cleanDates = rawImportantDates
          .map((d) => ({
            labelEn: String(d.labelEn ?? "").trim(),
            dateEn: String(d.dateEn ?? "").trim(),
            labelHi: String(d.labelHi ?? d.labelEn ?? "").trim(),
            dateHi: String(d.dateHi ?? d.dateEn ?? "").trim(),
          }))
          .filter((d) => d.labelEn || d.dateEn);

        const cleanVacancies = rawVacancyBreakdown
          .map((v) => ({
            postEn: String(v.postEn ?? "").trim(),
            count: String(v.count ?? "").trim(),
            eligibilityEn: String(v.eligibilityEn ?? "").trim(),
            postHi: String(v.postHi ?? v.postEn ?? "").trim(),
            eligibilityHi: String(v.eligibilityHi ?? v.eligibilityEn ?? "").trim(),
          }))
          .filter((v) => v.postEn || v.count);

        const newPostEn: RawPostEn = {
          id: postId,
          slug,
          examId: body.examId ? String(body.examId) : null,
          category,
          organizationEn: String(body.organizationEn || "Government Exam Commission"),
          titleEn,
          summaryEn: String(body.summaryEn || titleEn),
          bodyEn: String(body.bodyEn || body.summaryEn || titleEn),
          vacancies: String(body.vacancies || "To be announced"),
          eligibilityEn: String(body.eligibilityEn || "Graduate / 12th Pass"),
          applicationFeeEn: body.applicationFeeEn ? String(body.applicationFeeEn) : "As per Official Notification",
          ageLimitEn: body.ageLimitEn ? String(body.ageLimitEn) : "18–32 Years (Govt Relaxation)",
          selectionProcessEn: body.selectionProcessEn ? String(body.selectionProcessEn) : "Written Exam → Skill / DV",
          officialUrl: sanitizeHttpsUrl(body.officialUrl),
          statusBadgeEn: body.statusBadgeEn ? String(body.statusBadgeEn) : "New Update",
          applyDeadline: String(body.applyDeadline || "Upcoming"),
          examDateLabel: String(body.examDateLabel || "Upcoming"),
          importantDates: cleanDates.map((d) => ({
            labelEn: d.labelEn,
            dateEn: d.dateEn,
          })),
          vacancyBreakdown: cleanVacancies.map((v) => ({
            postEn: v.postEn,
            count: v.count,
            eligibilityEn: v.eligibilityEn,
          })),
          syllabus: cleanSyllabus.map((st) => ({
            stageEn: st.stageEn,
            ...(st.durationEn ? { durationEn: st.durationEn } : {}),
            ...(st.negativeMarkingEn ? { negativeMarkingEn: st.negativeMarkingEn } : {}),
            ...(st.modeEn ? { modeEn: st.modeEn } : {}),
            ...(st.totalQuestions !== undefined && st.totalQuestions !== null ? { totalQuestions: st.totalQuestions } : {}),
            ...(st.totalMarks !== undefined && st.totalMarks !== null ? { totalMarks: st.totalMarks } : {}),
            subjects: st.subjects.map((sub) => ({
              nameEn: sub.nameEn,
              ...(sub.questionCount !== undefined && sub.questionCount !== null ? { questionCount: sub.questionCount } : {}),
              ...(sub.totalMarks !== undefined && sub.totalMarks !== null ? { totalMarks: sub.totalMarks } : {}),
              ...(sub.durationEn ? { durationEn: sub.durationEn } : {}),
              marks: sub.marks,
              topicsEn: sub.topicsEn,
            })),
          })),
          ...(rawFaqs.length ? { faqs: rawFaqs.map((fq) => ({ questionEn: fq.questionEn, answerEn: fq.answerEn })) } : {}),
          ...(seoTitle ? { seoTitle } : {}),
          ...(seoDescription ? { seoDescription } : {}),
          ...(rawKeywords.length ? { seoKeywords: rawKeywords } : {}),
          ...(focusKeyword ? { focusKeyword } : {}),
          ...(canonicalUrl ? { canonicalUrl } : {}),
          ...(ogImage ? { ogImage } : {}),
          ...(noIndex ? { noIndex: true } : {}),
          featured: Boolean(body.featured),
          publishedAt: existingPost?.publishedAt ?? nowIso,
          updatedAt: nowIso,
        };

        const newPostHi: RawPostHiMap[string] = {
          organizationHi: String(body.organizationHi || body.organizationEn || "सरकारी परीक्षा आयोग"),
          titleHi,
          summaryHi: String(body.summaryHi || body.summaryEn || titleHi),
          bodyHi: String(body.bodyHi || body.summaryHi || titleHi),
          eligibilityHi: String(body.eligibilityHi || "स्नातक / 12वीं पास"),
          applicationFeeHi: body.applicationFeeHi ? String(body.applicationFeeHi) : "आधिकारिक अधिसूचना के अनुसार",
          ageLimitHi: body.ageLimitHi ? String(body.ageLimitHi) : "18–32 वर्ष (सरकारी छूट)",
          selectionProcessHi: body.selectionProcessHi ? String(body.selectionProcessHi) : "लिखित परीक्षा → कौशल / दस्तावेज़ सत्यापन",
          statusBadgeHi: body.statusBadgeHi ? String(body.statusBadgeHi) : "नया अपडेट",
          importantDatesHi: cleanDates.map((d) => ({
            labelHi: d.labelHi,
            dateHi: d.dateHi,
          })),
          vacancyBreakdownHi: cleanVacancies.map((v) => ({
            postHi: v.postHi,
            eligibilityHi: v.eligibilityHi,
          })),
          syllabusHi: cleanSyllabus.map((st) => ({
            stageHi: st.stageHi || st.stageEn,
            ...(st.durationHi ? { durationHi: st.durationHi } : {}),
            ...(st.negativeMarkingHi ? { negativeMarkingHi: st.negativeMarkingHi } : {}),
            ...(st.modeHi ? { modeHi: st.modeHi } : {}),
            subjectsHi: st.subjects.map((sub) => ({
              nameHi: sub.nameHi || sub.nameEn,
              topicsHi: sub.topicsHi.length ? sub.topicsHi : sub.topicsEn,
            })),
          })),
          ...(rawFaqs.length ? { faqsHi: rawFaqs.map((fq) => ({ questionHi: fq.questionHi, answerHi: fq.answerHi })) } : {}),
        };

        const nextEnList =
          existingIndex >= 0
            ? enList.map((item, idx) => (idx === existingIndex ? newPostEn : item))
            : [newPostEn, ...enList];
        const nextHiMap = { ...hiMap, [postId]: newPostHi };
        await saveStaticUpdates(nextEnList, nextHiMap);
        return NextResponse.json({
          ok: true,
          updated: existingIndex >= 0,
          post: { ...newPostEn, ...newPostHi },
          catalogPatch: { updates: nextEnList, updatesHi: nextHiMap },
        });
      }
      if (action === "adminTogglePostFeatured") {
        const targetId = String(body.id ?? "").trim();
        if (!targetId) return error("Post ID is required.");
        const { en: enList, hi: hiMap } = await getStaticUpdatesRaw();
        const found = enList.find((p) => p.id === targetId);
        if (!found) return error("Post not found.", 404);
        const nextEnList = enList.map((p) =>
          p.id === targetId ? { ...p, featured: !p.featured, updatedAt: new Date().toISOString() } : p
        );
        await saveStaticUpdates(nextEnList, hiMap);
        return NextResponse.json({ ok: true, catalogPatch: { updates: nextEnList, updatesHi: hiMap } });
      }
      if (action === "adminDeletePost") {
        const targetId = String(body.id ?? "").trim();
        if (!targetId) return error("Post ID is required.");
        const { en: enList, hi: hiMap } = await getStaticUpdatesRaw();
        const nextHi = { ...hiMap };
        delete nextHi[targetId];
        const nextEnList = enList.filter((p) => p.id !== targetId);
        await saveStaticUpdates(nextEnList, nextHi);
        return NextResponse.json({ ok: true, catalogPatch: { updates: nextEnList, updatesHi: nextHi } });
      }
      if (action === "adminPaymentSettings") {
        const upiVpa = validateUpiVpa(body.upiVpa);
        if (!upiVpa) return error("Enter a valid UPI ID (e.g. yourname@okaxis or merchant@paytm).");
        const payeeName = String(body.payeeName ?? "").trim();
        if (payeeName.length < 2 || payeeName.length > 60) return error("Payee display name must be between 2 and 60 characters.");
        const qrValidation = validateCustomQrInput(body.customQrDataUrl);
        if (!qrValidation.ok) return error(qrValidation.error);
        const saved = await savePaymentSettings({
          upiVpa,
          payeeName,
          customQrDataUrl: qrValidation.value,
        });
        return NextResponse.json({
          ok: true,
          upiSettings: { ...saved, previewQrDataUrl: saved.customQrDataUrl || "" },
        });
      }

      if (action === "adminDeleteQuestionsBySource") {
        const target = String(body.importSheet ?? body.source ?? "").trim();
        const matchType = String(body.matchType ?? "auto");
        if (!target) return error("Select an import sheet or source name.");

        const dbWhere =
          matchType === "importSheet"
            ? and(eq(questions.importSheet, target), eq(questions.deleted, false))
            : matchType === "source"
              ? and(eq(questions.source, target), eq(questions.deleted, false))
              : and(or(eq(questions.importSheet, target), eq(questions.source, target)), eq(questions.deleted, false));

        const [staticAll, dbRows] = await Promise.all([
          getStaticAllQuestions(),
          db
            .select({
              id: questions.id,
              examId: questions.examId,
              subjectId: questions.subjectId,
              topicId: questions.topicId,
              source: questions.source,
              importSheet: questions.importSheet,
              active: questions.active,
              deleted: questions.deleted,
            })
            .from(questions)
            .where(dbWhere)
            .limit(500),
        ]);

        const staticMap = new Map(staticAll.map((sq) => [sq.id, sq]));
        const staticCandidates = staticAll.filter((q) => {
          const sheetVal = (q.importSheet ?? "").trim();
          const sourceVal = (q.source ?? "").trim();
          if (matchType === "importSheet") return sheetVal === target;
          if (matchType === "source") return sourceVal === target;
          return sheetVal === target || sourceVal === target;
        });

        const staticOverrides = staticCandidates.length
          ? await getDbQuestionOverridesByIds(staticCandidates.map((q) => q.id))
          : new Map<string, QuestionLike>();

        const matchedById = new Map<
          string,
          {
            id: string;
            examId: string | null;
            subjectId: string;
            topicId: string | null;
            source: string | null;
            importSheet: string | null;
            active: boolean;
            deleted: boolean;
          }
        >();
        for (const row of dbRows) {
          if (row.active !== false && !row.deleted) matchedById.set(row.id, row);
        }
        for (const sq of staticCandidates) {
          const ov = staticOverrides.get(sq.id);
          const eff = ov ?? sq;
          if (eff.active === false || eff.deleted) continue;
          const sheetVal = (eff.importSheet ?? "").trim();
          const sourceVal = (eff.source ?? "").trim();
          const isMatch =
            matchType === "importSheet"
              ? sheetVal === target
              : matchType === "source"
                ? sourceVal === target
                : sheetVal === target || sourceVal === target;
          if (isMatch) {
            matchedById.set(eff.id, {
              id: eff.id,
              examId: eff.examId,
              subjectId: eff.subjectId,
              topicId: eff.topicId,
              source: eff.source ?? null,
              importSheet: eff.importSheet ?? null,
              active: true,
              deleted: false,
            });
          }
        }

        const matching = Array.from(matchedById.values());
        if (!matching.length) return error(`No questions found for "${target}".`);

        const staticMatching = matching.filter((q) => staticMap.has(q.id));
        const dbOnlyIds = matching.filter((q) => !staticMap.has(q.id) && UUID_RE.test(q.id)).map((q) => q.id);

        if (dbOnlyIds.length > 0) {
          for (let i = 0; i < dbOnlyIds.length; i += 40) {
            const chunk = dbOnlyIds.slice(i, i + 40);
            await db.delete(examQuestions).where(inArray(examQuestions.questionId, chunk));
            await db.delete(questions).where(inArray(questions.id, chunk));
          }
        }

        if (staticMatching.length > 0) {
          const staticIds = staticMatching.map((q) => q.id);
          const toUpdateIds = staticIds.filter((id) => staticOverrides.has(id));
          const toInsertRows = staticMatching.filter((q) => !staticOverrides.has(q.id)).map((q) => {
            const staticQ = staticMap.get(q.id)!;
            return {
              id: staticQ.id,
              numericId: questionIdToIntId(staticQ.id),
              topicSeq: 0,
              examId: staticQ.examId,
              questionCode: staticQ.questionCode,
              subjectId: staticQ.subjectId,
              topicId: staticQ.topicId,
              subtopic: staticQ.subtopic ?? null,
              image: staticQ.image ?? null,
              solutionImage: staticQ.solutionImage ?? null,
              ...questionInputToJsonbColumns({
                text: staticQ.text,
                textHi: staticQ.textHi,
                options: staticQ.options,
                optionsHi: staticQ.optionsHi,
                explanation: staticQ.explanation,
                explanationHi: staticQ.explanationHi,
              }),
              correctAnswers: staticQ.correctAnswers,
              difficulty: staticQ.difficulty,
              marks: Math.round(Number(staticQ.marks) || 1),
              negativeMarks: Math.round(Number(staticQ.negativeMarks) || 0),
              language: staticQ.language,
              source: staticQ.source ?? null,
              importSheet: null,
              year: staticQ.year ?? null,
              tags: staticQ.tags ?? [],
              active: false,
              deleted: true,
            };
          });

          for (let i = 0; i < staticIds.length; i += 40) {
            await db.update(examQuestions).set({ deleted: true }).where(inArray(examQuestions.questionId, staticIds.slice(i, i + 40)));
          }
          for (let i = 0; i < toUpdateIds.length; i += 40) {
            await db.update(questions).set({ active: false, deleted: true, updatedAt: new Date() }).where(inArray(questions.id, toUpdateIds.slice(i, i + 40)));
          }
          for (let i = 0; i < toInsertRows.length; i += 4) {
            await db.insert(questions).values(toInsertRows.slice(i, i + 4));
          }
        }

        await rebuildQuestionBankStats(staticAll);
        return NextResponse.json({ ok: true, deletedCount: matching.length });
      }

      if (action === "adminSystemSettings") {
        const defaultTestDuration = Math.min(180, Math.max(5, Number(body.defaultTestDuration) || 30));
        const defaultQuestionCount = Math.min(100, Math.max(5, Number(body.defaultQuestionCount) || 25));
        const defaultNegativeMarkRatio = normalizeNegativeMarkRatio(
          body.defaultNegativeMarkRatio !== undefined ? body.defaultNegativeMarkRatio : body.defaultNegativeMarking,
          0.25
        );
        const defaultNegativeMarking = defaultNegativeMarkRatio > 0;
        const defaultDifficulty = ["Easy", "Medium", "Hard", "Mixed"].includes(String(body.defaultDifficulty)) ? String(body.defaultDifficulty) : "Medium";
        const saved = await saveSystemSettings({
          defaultTestDuration,
          defaultQuestionCount,
          defaultNegativeMarking,
          defaultNegativeMarkRatio,
          defaultDifficulty,
        });
        return NextResponse.json({ ok: true, systemSettings: saved });
      }

      if (action === "adminSaveMockTest") {
        const title = String(body.title ?? "").trim().slice(0, 140);
        if (title.length < 2) return error("Mock test title must be at least 2 characters.");
        const description = String(body.description ?? "").trim().slice(0, 400) || null;
        const examId = body.examId ? String(body.examId).trim() : null;
        const subjectIds: string[] = Array.isArray(body.subjectIds)
          ? Array.from(new Set<string>((body.subjectIds as unknown[]).map((x: unknown) => String(x ?? "").trim()).filter(Boolean))).slice(0, 100)
          : [];
        const topicIds: string[] = Array.isArray(body.topicIds)
          ? Array.from(new Set<string>((body.topicIds as unknown[]).map((x: unknown) => String(x ?? "").trim()).filter(Boolean))).slice(0, 200)
          : [];
        const parsedDuration = body.defaultDuration !== undefined && body.defaultDuration !== null && body.defaultDuration !== "" ? Number(body.defaultDuration) : 30;
        const defaultDuration = Number.isFinite(parsedDuration) ? Math.min(180, Math.max(0, Math.round(parsedDuration))) : 30;
        const parsedEasy = Number(body.easyCount ?? 0);
        const parsedMedium = Number(body.mediumCount ?? 0);
        const parsedHard = Number(body.hardCount ?? 0);
        const easyCount = Number.isFinite(parsedEasy) ? Math.min(100, Math.max(0, Math.round(parsedEasy))) : 0;
        const mediumCount = Number.isFinite(parsedMedium) ? Math.min(100, Math.max(0, Math.round(parsedMedium))) : 0;
        const hardCount = Number.isFinite(parsedHard) ? Math.min(100, Math.max(0, Math.round(parsedHard))) : 0;
        const mixSum = easyCount + mediumCount + hardCount;
        const questionCount = mixSum > 0
          ? Math.min(100, mixSum)
          : Math.min(100, Math.max(1, Math.round(Number(body.questionCount) || 25)));
        if (questionCount < 1) return error("Include at least 1 question in the mock test mix.");
        const negativeMarkRatio = normalizeNegativeMarkRatio(
          body.negativeMarkRatio !== undefined ? body.negativeMarkRatio : body.negativeMarking,
          0.25
        );
        const negativeMarking = negativeMarkRatio > 0;
        const active = body.active !== false;
        const rawId = String(body.id ?? "").trim();
        const now = new Date();

        if (rawId) {
          if (!UUID_RE.test(rawId)) return error("Invalid Mock Test ID.");
          const existing = (await db.select().from(mockTests).where(eq(mockTests.id, rawId)).limit(1))[0];
          if (!existing) return error("Mock test not found.", 404);
          const [updated] = await db
            .update(mockTests)
            .set({
              title,
              description,
              examId,
              subjectIds,
              topicIds,
              defaultDuration,
              questionCount,
              easyCount,
              mediumCount,
              hardCount,
              negativeMarking,
              negativeMarkRatio,
              active,
              updatedAt: now,
            })
            .where(eq(mockTests.id, rawId))
            .returning();
          invalidateQuestionStatsCache();
          invalidateActiveMockTestsCache();
          return NextResponse.json({ ok: true, mockTest: updated });
        }

        const [created] = await db
          .insert(mockTests)
          .values({
            title,
            description,
            examId,
            subjectIds,
            topicIds,
            defaultDuration,
            questionCount,
            easyCount,
            mediumCount,
            hardCount,
            negativeMarking,
            negativeMarkRatio,
            active,
            updatedAt: now,
          })
          .returning();
        invalidateQuestionStatsCache();
        invalidateActiveMockTestsCache();
        return NextResponse.json({ ok: true, mockTest: created });
      }

      if (action === "adminToggleMockTest") {
        const rawId = String(body.id ?? "").trim();
        if (!UUID_RE.test(rawId)) return error("Invalid Mock Test ID.");
        const active = Boolean(body.active);
        await db.update(mockTests).set({ active, updatedAt: new Date() }).where(eq(mockTests.id, rawId));
        invalidateQuestionStatsCache();
        invalidateActiveMockTestsCache();
        return NextResponse.json({ ok: true });
      }

      if (action === "adminDeleteMockTest") {
        const rawId = String(body.id ?? "").trim();
        if (!UUID_RE.test(rawId)) return error("Invalid Mock Test ID.");
        await db.delete(mockTests).where(eq(mockTests.id, rawId));
        invalidateQuestionStatsCache();
        invalidateActiveMockTestsCache();
        return NextResponse.json({ ok: true });
      }
    }

    return error("Unknown action.");
    } catch (e) {
      const guardErr = unwrapD1RowLimitError(e);
      if (guardErr) {
        return NextResponse.json(
          {
            error: guardErr.userWarning,
            d1SafetyGuard: {
              stopped: true,
              reason: guardErr.reason,
              culprit: guardErr.culprit,
              rowsRead: guardErr.rowsRead,
              rowsWritten: guardErr.rowsWritten,
              limit: guardErr.limit,
              sqlPreview: guardErr.sqlPreview,
            },
          },
          { status: 429 }
        );
      }
      if (e instanceof StaticCatalogReadOnlyError) {
        return NextResponse.json({ error: e.message, readOnlyCatalog: true }, { status: 409 });
      }
      console.error(e);
      return error("Something went wrong. Please check your input and try again.", 500);
    }
  });
}
