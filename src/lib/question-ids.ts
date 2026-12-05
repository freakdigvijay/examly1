const PRACTICE_STATIC_RE = /^44444444-4444-4444-8444-(\d{12})$/i;
const DAILY_CA_STATIC_RE = /^55555555-5555-4555-8555-(\d{12})$/i;

export function extractStaticIntId(questionId: string): number | null {
  const clean = questionId.trim();
  const practiceMatch = PRACTICE_STATIC_RE.exec(clean);
  if (practiceMatch) {
    const n = Number(practiceMatch[1]);
    return Number.isInteger(n) && n > 0 && n <= 9999 ? n : null;
  }
  const caMatch = DAILY_CA_STATIC_RE.exec(clean);
  if (caMatch) {
    const n = Number(caMatch[1]);
    return Number.isInteger(n) && n > 0 && n <= 9999 ? 10000 + n : null;
  }
  return null;
}

export function intIdToStaticQuestionId(intId: number): string | null {
  if (!Number.isInteger(intId) || intId <= 0) return null;
  if (intId <= 9999) {
    return `44444444-4444-4444-8444-${String(intId).padStart(12, "0")}`;
  }
  if (intId >= 10001 && intId <= 19999) {
    return `55555555-5555-4555-8555-${String(intId - 10000).padStart(12, "0")}`;
  }
  return null;
}

export function fallbackHashIntId(questionId: string): number {
  let hash = 2166136261;
  for (let i = 0; i < questionId.length; i++) {
    hash ^= questionId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  // Keep strictly within positive signed 32-bit INT range (>= 100000)
  return 100000 + ((hash >>> 0) % 2000000000);
}

export function questionIdToIntId(questionId: string, numericId?: number | null): number {
  if (typeof numericId === "number" && Number.isInteger(numericId) && numericId > 0) {
    return numericId;
  }
  const staticId = extractStaticIntId(questionId);
  if (staticId !== null) return staticId;
  return fallbackHashIntId(questionId);
}

export function buildQuestionIntMaps(questions: Array<{ id: string; numericId?: number | null }>) {
  const idToInt = new Map<string, number>();
  const intToId = new Map<number, string>();
  for (const q of questions) {
    const num = questionIdToIntId(q.id, q.numericId);
    idToInt.set(q.id, num);
    if (!intToId.has(num)) {
      intToId.set(num, q.id);
    }
  }
  return { idToInt, intToId };
}
