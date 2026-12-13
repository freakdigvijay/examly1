export const PROGRESSIVE_BATCH_SIZE = 10;
export const PREFETCH_REMAINING_THRESHOLD = 2;
export const SEEN_QUESTIONS_STORAGE_KEY = "aimt_seen_questions_v1";
const MAX_SEEN_SCOPES = 32;
const MAX_SEEN_IDS_PER_SCOPE = 240;
const MAX_CLIENT_EXCLUDE_IDS = 120;

export interface ProgressiveFetchFilters {
  examId?: string;
  subjectIds?: string[];
  topicIds?: string[];
  mode: string;
  source?: string;
  difficulty?: string;
  language?: string;
  order?: string;
  includeBookmarked?: boolean;
  mockTestId?: string;
  useQuestionMix?: boolean;
  mixEasy?: number;
  mixMedium?: number;
  mixHard?: number;
}

export interface ProgressiveBatchMeta {
  enabled: boolean;
  targetCount: number;
  batchSize: number;
  poolExhausted: boolean;
  scopeKey: string;
  filters: ProgressiveFetchFilters;
}

export function buildSeenScopeKey(
  filters: Pick<ProgressiveFetchFilters, "examId" | "subjectIds" | "topicIds" | "mode">
): string {
  const subs = Array.isArray(filters.subjectIds)
    ? [...filters.subjectIds].map((x) => x.trim()).filter(Boolean).sort()
    : [];
  const tops = Array.isArray(filters.topicIds)
    ? [...filters.topicIds].map((x) => x.trim()).filter(Boolean).sort()
    : [];
  const examId = filters.examId ? String(filters.examId).trim() : "";

  if (subs.length > 0) {
    return examId ? `ex:${examId}:sub:${subs.join(",")}` : `sub:${subs.join(",")}`;
  }
  if (examId) {
    return `exam:${examId}`;
  }
  if (tops.length > 0) {
    return `topic:${tops.join(",")}`;
  }
  return `mode:${filters.mode || "practice"}`;
}

function readSeenStore(): Record<string, string[]> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(SEEN_QUESTIONS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, string[]> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (Array.isArray(val)) {
        out[key] = val.filter((id): id is string => typeof id === "string" && id.trim().length > 0);
      }
    }
    return out;
  } catch {
    return {};
  }
}

function writeSeenStore(store: Record<string, string[]>): void {
  if (typeof window === "undefined") return;
  try {
    const entries = Object.entries(store);
    const trimmed = entries.length > MAX_SEEN_SCOPES ? entries.slice(-MAX_SEEN_SCOPES) : entries;
    window.localStorage.setItem(SEEN_QUESTIONS_STORAGE_KEY, JSON.stringify(Object.fromEntries(trimmed)));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function readSeenQuestionIds(scopeKey: string): string[] {
  if (!scopeKey) return [];
  const store = readSeenStore();
  return store[scopeKey] ?? [];
}

export function recordSeenQuestionIds(scopeKey: string, questionIds: string[]): void {
  if (!scopeKey || !Array.isArray(questionIds) || questionIds.length === 0) return;
  const cleaned = questionIds.map((id) => String(id ?? "").trim()).filter(Boolean);
  if (cleaned.length === 0) return;

  const store = readSeenStore();
  const prev = store[scopeKey] ?? [];
  const incomingSet = new Set(cleaned);
  // Keep previous IDs that weren't just seen, then append newest IDs at the end
  const merged = [...prev.filter((id) => !incomingSet.has(id)), ...Array.from(incomingSet)];
  // Re-insert scope at end so LRU eviction keeps recently used scopes
  delete store[scopeKey];
  store[scopeKey] = merged.slice(-MAX_SEEN_IDS_PER_SCOPE);
  writeSeenStore(store);
}

export function clearSeenScope(scopeKey: string): void {
  if (!scopeKey) return;
  const store = readSeenStore();
  if (!(scopeKey in store)) return;
  delete store[scopeKey];
  writeSeenStore(store);
}

export function getExcludeIdsForFetch(scopeKey: string, sessionIds: string[] = []): string[] {
  const seenInScope = readSeenQuestionIds(scopeKey);
  const ordered: string[] = [];
  const added = new Set<string>();

  // Always exclude active session IDs first to guarantee zero duplicates in the active test
  for (const id of sessionIds) {
    const clean = String(id ?? "").trim();
    if (clean && !added.has(clean)) {
      added.add(clean);
      ordered.push(clean);
    }
  }

  // Fill remaining slots with most recently seen IDs from this subject/exam scope
  for (let i = seenInScope.length - 1; i >= 0 && ordered.length < MAX_CLIENT_EXCLUDE_IDS; i--) {
    const clean = seenInScope[i];
    if (clean && !added.has(clean)) {
      added.add(clean);
      ordered.push(clean);
    }
  }

  return ordered.slice(0, MAX_CLIENT_EXCLUDE_IDS);
}
