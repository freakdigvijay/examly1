import type { SyllabusSection } from "@/db/schema";

export type PatternSubject = SyllabusSection["subjects"][number];

export function parsePositiveNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100) / 100;
}

export function extractCountsFromMarksLabel(marks?: string | null): {
  questionCount: number | null;
  totalMarks: number | null;
} {
  const raw = String(marks ?? "").trim();
  if (!raw) return { questionCount: null, totalMarks: null };

  let questionCount: number | null = null;
  let totalMarks: number | null = null;

  const qMatch = raw.match(/(\d+(?:\.\d+)?)\s*(?:q|qs|ques|questions|प्रश्न)\b/i);
  if (qMatch) {
    questionCount = parsePositiveNumber(qMatch[1]);
  }

  const mMatch = raw.match(/(\d+(?:\.\d+)?)\s*(?:marks?|mark|अंक)\b/i);
  if (mMatch) {
    totalMarks = parsePositiveNumber(mMatch[1]);
  }

  if (questionCount === null && totalMarks === null) {
    const plainNum = raw.match(/^(\d+(?:\.\d+)?)$/);
    if (plainNum) {
      totalMarks = parsePositiveNumber(plainNum[1]);
    }
  }

  return { questionCount, totalMarks };
}

export function formatSubjectMarksLabel(
  questionCount?: number | null,
  totalMarks?: number | null,
  fallback?: string | null
): string {
  const q = parsePositiveNumber(questionCount);
  const m = parsePositiveNumber(totalMarks);
  if (m !== null && q !== null) {
    return `${m} Marks (${q} Qs)`;
  }
  if (m !== null) {
    return `${m} Marks`;
  }
  if (q !== null) {
    return `${q} Qs`;
  }
  return String(fallback ?? "").trim();
}

export function getSubjectCounts(sub: PatternSubject): {
  questionCount: number | null;
  totalMarks: number | null;
} {
  const parsed = extractCountsFromMarksLabel(sub.marks);
  const questionCount =
    sub.questionCount !== undefined && sub.questionCount !== null
      ? parsePositiveNumber(sub.questionCount)
      : parsed.questionCount;
  const totalMarks =
    sub.totalMarks !== undefined && sub.totalMarks !== null
      ? parsePositiveNumber(sub.totalMarks)
      : parsed.totalMarks;
  return { questionCount, totalMarks };
}

export function computeStageTotals(stage: SyllabusSection): {
  totalQuestions: number | null;
  totalMarks: number | null;
} {
  let qSum = 0;
  let mSum = 0;
  let hasQ = false;
  let hasM = false;

  for (const sub of stage.subjects ?? []) {
    const { questionCount, totalMarks } = getSubjectCounts(sub);
    if (questionCount !== null) {
      qSum += questionCount;
      hasQ = true;
    }
    if (totalMarks !== null) {
      mSum += totalMarks;
      hasM = true;
    }
  }

  const explicitQ = parsePositiveNumber(stage.totalQuestions);
  const explicitM = parsePositiveNumber(stage.totalMarks);

  return {
    totalQuestions: explicitQ !== null ? explicitQ : hasQ ? Math.round(qSum * 100) / 100 : null,
    totalMarks: explicitM !== null ? explicitM : hasM ? Math.round(mSum * 100) / 100 : null,
  };
}

export function computeExamOverallTotals(sections?: SyllabusSection[] | null): {
  stagesCount: number;
  totalQuestions: number;
  totalMarks: number;
} {
  const list = Array.isArray(sections) ? sections : [];
  let totalQuestions = 0;
  let totalMarks = 0;
  for (const st of list) {
    const { totalQuestions: q, totalMarks: m } = computeStageTotals(st);
    if (q !== null) totalQuestions += q;
    if (m !== null) totalMarks += m;
  }
  return {
    stagesCount: list.length,
    totalQuestions: Math.round(totalQuestions * 100) / 100,
    totalMarks: Math.round(totalMarks * 100) / 100,
  };
}

export function sanitizeSyllabusSections(raw: unknown): SyllabusSection[] {
  if (!Array.isArray(raw)) return [];
  const out: SyllabusSection[] = [];

  for (const item of raw.slice(0, 8)) {
    if (!item || typeof item !== "object") continue;
    const st = item as Record<string, unknown>;
    const stageEn = String(st.stageEn ?? "").trim().slice(0, 180);
    const stageHi = String(st.stageHi ?? stageEn).trim().slice(0, 180);
    const durationEn = st.durationEn ? String(st.durationEn).trim().slice(0, 80) : undefined;
    const durationHi = st.durationHi ? String(st.durationHi).trim().slice(0, 80) : durationEn;
    const negativeMarkingEn = st.negativeMarkingEn ? String(st.negativeMarkingEn).trim().slice(0, 120) : undefined;
    const negativeMarkingHi = st.negativeMarkingHi ? String(st.negativeMarkingHi).trim().slice(0, 120) : negativeMarkingEn;
    const modeEn = st.modeEn ? String(st.modeEn).trim().slice(0, 80) : undefined;
    const modeHi = st.modeHi ? String(st.modeHi).trim().slice(0, 80) : modeEn;

    const rawSubjects = Array.isArray(st.subjects) ? st.subjects : [];
    const subjects: PatternSubject[] = [];

    for (const rawSub of rawSubjects.slice(0, 16)) {
      if (!rawSub || typeof rawSub !== "object") continue;
      const sub = rawSub as Record<string, unknown>;
      const nameEn = String(sub.nameEn ?? "").trim().slice(0, 160);
      const nameHi = String(sub.nameHi ?? nameEn).trim().slice(0, 160);
      const parsed = extractCountsFromMarksLabel(typeof sub.marks === "string" ? sub.marks : "");
      const questionCount =
        sub.questionCount !== undefined && sub.questionCount !== null && sub.questionCount !== ""
          ? parsePositiveNumber(sub.questionCount)
          : parsed.questionCount;
      const totalMarks =
        sub.totalMarks !== undefined && sub.totalMarks !== null && sub.totalMarks !== ""
          ? parsePositiveNumber(sub.totalMarks)
          : parsed.totalMarks;
      const marks = formatSubjectMarksLabel(
        questionCount,
        totalMarks,
        typeof sub.marks === "string" ? sub.marks : ""
      );
      const subDurationEn = sub.durationEn ? String(sub.durationEn).trim().slice(0, 60) : undefined;
      const topicsEn = Array.isArray(sub.topicsEn)
        ? sub.topicsEn.map((t) => String(t ?? "").trim()).filter(Boolean).slice(0, 40)
        : [];
      const rawTopicsHi = Array.isArray(sub.topicsHi)
        ? sub.topicsHi.map((t) => String(t ?? "").trim()).filter(Boolean).slice(0, 40)
        : [];
      const topicsHi = rawTopicsHi.length ? rawTopicsHi : topicsEn;

      if (!nameEn && topicsEn.length === 0 && questionCount === null && totalMarks === null) continue;
      subjects.push({
        nameEn: nameEn || "Section",
        nameHi: nameHi || nameEn || "खंड",
        ...(questionCount !== null ? { questionCount } : {}),
        ...(totalMarks !== null ? { totalMarks } : {}),
        ...(subDurationEn ? { durationEn: subDurationEn } : {}),
        marks: marks || "As per exam pattern",
        topicsEn,
        topicsHi,
      });
    }

    if (!stageEn && subjects.length === 0) continue;

    const explicitTotalQ = parsePositiveNumber(st.totalQuestions);
    const explicitTotalM = parsePositiveNumber(st.totalMarks);
    const sumQ = subjects.reduce((acc, s) => acc + (parsePositiveNumber(s.questionCount) ?? 0), 0);
    const sumM = subjects.reduce((acc, s) => acc + (parsePositiveNumber(s.totalMarks) ?? 0), 0);
    const totalQuestions =
      explicitTotalQ !== null ? explicitTotalQ : sumQ > 0 ? Math.round(sumQ * 100) / 100 : null;
    const totalMarks =
      explicitTotalM !== null ? explicitTotalM : sumM > 0 ? Math.round(sumM * 100) / 100 : null;

    out.push({
      stageEn: stageEn || `Stage ${out.length + 1}`,
      stageHi: stageHi || stageEn || `चरण ${out.length + 1}`,
      ...(durationEn ? { durationEn } : {}),
      ...(durationHi ? { durationHi } : {}),
      ...(negativeMarkingEn ? { negativeMarkingEn } : {}),
      ...(negativeMarkingHi ? { negativeMarkingHi } : {}),
      ...(modeEn ? { modeEn } : {}),
      ...(modeHi ? { modeHi } : {}),
      ...(totalQuestions !== null ? { totalQuestions } : {}),
      ...(totalMarks !== null ? { totalMarks } : {}),
      subjects,
    });
  }

  return out;
}
