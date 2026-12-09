export const NEGATIVE_MARK_OPTIONS = [
  { value: 0, label: "None (0)", labelEn: "None (0)", labelHi: "बंद (0)", shortLabel: "No Neg", shortEn: "Off", shortHi: "बंद" },
  { value: 0.25, label: "0.25 (1/4th · 25%)", labelEn: "0.25 (1/4th · 25%)", labelHi: "0.25 (1/4 · 25%)", shortLabel: "-0.25", shortEn: "-0.25", shortHi: "-0.25" },
  { value: 0.33, label: "0.33 (1/3rd · 33%)", labelEn: "0.33 (1/3rd · 33%)", labelHi: "0.33 (1/3 · 33%)", shortLabel: "-0.33", shortEn: "-0.33", shortHi: "-0.33" },
  { value: 0.5, label: "0.50 (1/2 · 50%)", labelEn: "0.50 (1/2 · 50%)", labelHi: "0.50 (1/2 · 50%)", shortLabel: "-0.50", shortEn: "-0.50", shortHi: "-0.50" },
  { value: 1, label: "1.00 (Full · 100%)", labelEn: "1.00 (Full · 100%)", labelHi: "1.00 (पूर्ण · 100%)", shortLabel: "-1.00", shortEn: "-1.00", shortHi: "-1.00" },
] as const;

export const GUEST_MAX_QUESTIONS = 15;

export function normalizeNegativeMarkRatio(raw: unknown, fallback = 0.25): number {
  const safeFallback =
    typeof fallback === "number" && Number.isFinite(fallback)
      ? Math.min(2, Math.max(0, Math.round(fallback * 100) / 100))
      : 0.25;

  if (raw === false) return 0;
  if (raw === true) return safeFallback > 0 ? safeFallback : 0.25;
  if (raw === null || raw === undefined || raw === "") return safeFallback;

  const num = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(num)) return safeFallback;
  return Math.min(2, Math.max(0, Math.round(num * 100) / 100));
}

export function resolveExamDefaultNegativeMark(
  exam?: { defaultNegativeMark?: number } | null,
  fallback = 0.25
): number {
  if (exam && exam.defaultNegativeMark !== undefined && exam.defaultNegativeMark !== null) {
    return normalizeNegativeMarkRatio(exam.defaultNegativeMark, fallback);
  }
  return normalizeNegativeMarkRatio(fallback, 0.25);
}

export function computeQuestionPenalty(marks: number, ratio: number): number {
  if (!(ratio > 0)) return 0;
  const baseMarks = Math.max(1, Number(marks) || 1);
  return Number((baseMarks * ratio).toFixed(2));
}

export function formatNegativeMarkTag(ratio: number, lang: "en" | "hi" = "en"): string {
  const clean = normalizeNegativeMarkRatio(ratio, 0);
  if (clean <= 0) {
    return lang === "hi" ? "निगेटिव: बंद" : "No Neg";
  }
  const formatted = Number.isInteger(clean) ? clean.toFixed(0) : clean.toFixed(2).replace(/0$/, "");
  return `-${formatted}`;
}
