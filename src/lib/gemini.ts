import { GoogleGenAI, Type } from "@google/genai";
import { db } from "@/db";
import { aiUsageLogs } from "@/db/schema";
import { and, eq } from "drizzle-orm";

export const AI_DAILY_LIMIT = 30;
const GEMINI_MODEL = "gemini-4-hydrogen";

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in Settings > Secrets.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function getAiQuotaStatus(userId: string): Promise<{ used: number; remaining: number; limit: number }> {
  const today = todayKey();
  try {
    const [row] = await db
      .select()
      .from(aiUsageLogs)
      .where(and(eq(aiUsageLogs.userId, userId), eq(aiUsageLogs.usageDate, today)))
      .limit(1);
    const used = row?.count ?? 0;
    return {
      used,
      remaining: Math.max(0, AI_DAILY_LIMIT - used),
      limit: AI_DAILY_LIMIT,
    };
  } catch (err) {
    console.warn("[gemini] getAiQuotaStatus fallback:", err instanceof Error ? err.message : err);
    return { used: 0, remaining: AI_DAILY_LIMIT, limit: AI_DAILY_LIMIT };
  }
}

export async function consumeAiQuota(userId: string): Promise<{ used: number; remaining: number; limit: number }> {
  const today = todayKey();
  try {
    const [row] = await db
      .select()
      .from(aiUsageLogs)
      .where(and(eq(aiUsageLogs.userId, userId), eq(aiUsageLogs.usageDate, today)))
      .limit(1);

    if (row && row.count >= AI_DAILY_LIMIT) {
      throw new Error(`Daily fair-usage limit reached (${AI_DAILY_LIMIT} AI generations per day). Quota resets tomorrow.`);
    }

    const nextCount = (row?.count ?? 0) + 1;
    if (row) {
      await db
        .update(aiUsageLogs)
        .set({ count: nextCount, updatedAt: new Date() })
        .where(eq(aiUsageLogs.id, row.id));
    } else {
      await db.insert(aiUsageLogs).values({
        userId,
        usageDate: today,
        count: 1,
        updatedAt: new Date(),
      });
    }

    return {
      used: nextCount,
      remaining: Math.max(0, AI_DAILY_LIMIT - nextCount),
      limit: AI_DAILY_LIMIT,
    };
  } catch (err) {
    if (err instanceof Error && err.message.includes("Daily fair-usage limit reached")) {
      throw err;
    }
    console.warn("[gemini] consumeAiQuota fallback:", err instanceof Error ? err.message : err);
    return { used: 1, remaining: AI_DAILY_LIMIT - 1, limit: AI_DAILY_LIMIT };
  }
}

export type AiQuestionExplanation = {
  stepByStep: string[];
  shortcutTrick: string;
  memoryMnemonic: string;
  commonMistake: string;
};

export async function generateQuestionAiExplanation({
  questionText,
  options,
  correctAnswerText,
  lang,
}: {
  questionText: string;
  options: string[];
  correctAnswerText: string;
  lang: "en" | "hi";
}): Promise<AiQuestionExplanation> {
  const ai = getGeminiClient();
  const targetLang = lang === "hi" ? "Hindi (with standard exam terminology)" : "English";

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: `Indian competitive exam question (SSC / Banking / Railway / UPSC / State PSC):
Question: ${questionText}
Options: ${options.map((o, i) => `${String.fromCharCode(65 + i)}) ${o}`).join(" | ")}
Correct Answer: ${correctAnswerText}

Respond in ${targetLang}. Provide a crisp step-by-step solution, a fast exam shortcut trick (under 30 seconds solving method), a memorable mnemonic, and one common trap students fall into.`,
    config: {
      systemInstruction:
        "You are an expert Indian competitive exam mentor for SSC CGL, IBPS PO, RRB NTPC, UPSC, and State PSC. Keep explanations crisp, exam-oriented, accurate, and high-yield.",
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          stepByStep: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "2 to 4 clear numbered solution steps.",
          },
          shortcutTrick: {
            type: Type.STRING,
            description: "Fast exam-hall shortcut trick or elimination strategy.",
          },
          memoryMnemonic: {
            type: Type.STRING,
            description: "Quick memory hook or mnemonic to recall the concept.",
          },
          commonMistake: {
            type: Type.STRING,
            description: "Common mistake or trap option to avoid.",
          },
        },
        required: ["stepByStep", "shortcutTrick", "memoryMnemonic", "commonMistake"],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? "{}").trim()) as Partial<AiQuestionExplanation>;
  return {
    stepByStep: Array.isArray(parsed.stepByStep) && parsed.stepByStep.length ? parsed.stepByStep.map(String) : ["Review the core formula and verify against the correct option."],
    shortcutTrick: String(parsed.shortcutTrick ?? "Use option elimination after checking units and magnitude."),
    memoryMnemonic: String(parsed.memoryMnemonic ?? "Link the key concept with an everyday benchmark example."),
    commonMistake: String(parsed.commonMistake ?? "Avoid rushing without checking negative signs or exceptions."),
  };
}

export type GeneratedMcq = {
  text: string;
  textHi: string;
  options: string[];
  optionsHi: string[];
  correctIndex: number;
  explanation: string;
  explanationHi: string;
};

export async function generateWeakTopicQuiz({
  examName,
  subjectName,
  topicName,
  difficulty,
  count,
}: {
  examName: string;
  subjectName: string;
  topicName: string;
  difficulty: string;
  count: number;
}): Promise<GeneratedMcq[]> {
  const ai = getGeminiClient();
  const safeCount = Math.min(25, Math.max(10, Math.round(count)));

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: `Generate exactly ${safeCount} authentic bilingual (English + Hindi) multiple-choice questions for Indian Government Exam preparation:
Target Exam: ${examName}
Subject: ${subjectName}
Focus Topic / Weak Area: ${topicName}
Difficulty: ${difficulty}

Requirements:
- Each question must have 4 options in English and 4 matching options in Hindi.
- Provide exact 0-based correctIndex (0, 1, 2, or 3).
- Provide a clear 1-to-2 sentence explanation in both English and Hindi.
- Questions must match real TCS iON / SSC / Banking / Railway / UPSC / State PSC standards.`,
    config: {
      systemInstruction:
        "You are a senior Indian competitive exam question-setter. Always generate accurate, unambiguous MCQs with exactly 4 options and strictly verified correct answers.",
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            text: { type: Type.STRING },
            textHi: { type: Type.STRING },
            options: { type: Type.ARRAY, items: { type: Type.STRING } },
            optionsHi: { type: Type.ARRAY, items: { type: Type.STRING } },
            correctIndex: { type: Type.INTEGER },
            explanation: { type: Type.STRING },
            explanationHi: { type: Type.STRING },
          },
          required: ["text", "textHi", "options", "optionsHi", "correctIndex", "explanation", "explanationHi"],
        },
      },
    },
  });

  const raw = JSON.parse((response.text ?? "[]").trim()) as Array<Partial<GeneratedMcq>>;
  return raw
    .filter((q) => q.text && Array.isArray(q.options) && q.options.length === 4)
    .slice(0, safeCount)
    .map((q) => {
      const idx = Number.isInteger(q.correctIndex) && (q.correctIndex as number) >= 0 && (q.correctIndex as number) < 4 ? (q.correctIndex as number) : 0;
      const opts = (q.options ?? []).slice(0, 4).map(String);
      const optsHi = Array.isArray(q.optionsHi) && q.optionsHi.length === 4 ? q.optionsHi.map(String) : [...opts];
      return {
        text: String(q.text),
        textHi: String(q.textHi || q.text),
        options: opts,
        optionsHi: optsHi,
        correctIndex: idx,
        explanation: String(q.explanation || "Verify using the standard exam rule."),
        explanationHi: String(q.explanationHi || q.explanation || "मानक नियम से सत्यापित करें।"),
      };
    });
}

export type AiStudyPlan = {
  summary: string;
  dailyTargetMinutes: number;
  focusAreas: Array<{ topic: string; priority: string; actionTip: string }>;
  sevenDayPlan: Array<{ day: string; task: string }>;
};

export async function generateAiStudyPlan({
  accuracy,
  averageScore,
  weakTopics,
  recentMistakes,
  lang,
}: {
  accuracy: number;
  averageScore: number;
  weakTopics: string[];
  recentMistakes: string[];
  lang: "en" | "hi";
}): Promise<AiStudyPlan> {
  const ai = getGeminiClient();
  const targetLang = lang === "hi" ? "Hindi" : "English";

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: `Create a personalized 7-day revision & practice study plan in ${targetLang} for an Indian government exam aspirant:
Overall Accuracy: ${accuracy}%
Average Score: ${averageScore}%
Weak Topics / Subjects: ${weakTopics.length ? weakTopics.join(", ") : "Quantitative Aptitude, General Awareness, English Grammar"}
Recent Wrong Question Topics / Stems: ${recentMistakes.slice(0, 6).join(" | ") || "Mixed Speed & Accuracy errors"}

Give practical daily tasks tailored to SSC / Banking / Railways / State PSC preparation.`,
    config: {
      systemInstruction:
        "You are an Indian exam topper mentor creating concise, high-impact 7-day study plans focused on turning wrong answers into high-accuracy scores.",
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          dailyTargetMinutes: { type: Type.INTEGER },
          focusAreas: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                topic: { type: Type.STRING },
                priority: { type: Type.STRING },
                actionTip: { type: Type.STRING },
              },
              required: ["topic", "priority", "actionTip"],
            },
          },
          sevenDayPlan: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                day: { type: Type.STRING },
                task: { type: Type.STRING },
              },
              required: ["day", "task"],
            },
          },
        },
        required: ["summary", "dailyTargetMinutes", "focusAreas", "sevenDayPlan"],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? "{}").trim()) as Partial<AiStudyPlan>;
  return {
    summary: String(parsed.summary ?? "Focus on accuracy in high-weightage weak topics first, then improve speed."),
    dailyTargetMinutes: Number(parsed.dailyTargetMinutes) || 90,
    focusAreas: Array.isArray(parsed.focusAreas) ? parsed.focusAreas.slice(0, 4) : [],
    sevenDayPlan: Array.isArray(parsed.sevenDayPlan) ? parsed.sevenDayPlan.slice(0, 7) : [],
  };
}

// ============================================================================
// DEDICATED ADMIN LATEST EXAM POST GENERATOR
// Strictly isolated to EXAM_POST_GEMINI_API_KEY (never reads GEMINI_API_KEY)
// ============================================================================

function getExamPostGeminiClient(): GoogleGenAI {
  const apiKey = process.env.EXAM_POST_GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("EXAM_POST_GEMINI_API_KEY is not configured in environment secrets.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

export type GroundedSourceLink = {
  title: string;
  url: string;
};

export type GeneratedExamPostDraft = {
  slug: string;
  category: "latest_jobs" | "admit_card" | "result" | "answer_key" | "syllabus";
  organizationEn: string;
  organizationHi: string;
  titleEn: string;
  titleHi: string;
  summaryEn: string;
  summaryHi: string;
  bodyEn: string;
  bodyHi: string;
  vacancies: string;
  eligibilityEn: string;
  eligibilityHi: string;
  applicationFeeEn: string;
  applicationFeeHi: string;
  ageLimitEn: string;
  ageLimitHi: string;
  selectionProcessEn: string;
  selectionProcessHi: string;
  officialUrl: string;
  statusBadgeEn: string;
  statusBadgeHi: string;
  applyDeadline: string;
  examDateLabel: string;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string[];
  suggestedExamName: string;
  importantDates: Array<{ labelEn: string; labelHi: string; dateEn: string; dateHi: string }>;
  vacancyBreakdown: Array<{ postEn: string; postHi: string; count: string; eligibilityEn: string; eligibilityHi: string }>;
  syllabus: Array<{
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
  }>;
};

function sanitizeDraftSlug(raw: string, fallbackTitle: string): string {
  const src = (raw || fallbackTitle || "exam-update")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 96);
  return src || "exam-update";
}

function parseJsonSafe<T>(rawText: string): Partial<T> {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  const slice = firstBrace >= 0 && lastBrace > firstBrace ? cleaned.slice(firstBrace, lastBrace + 1) : cleaned;
  return JSON.parse(slice || "{}") as Partial<T>;
}

const ALLOWED_POST_CATS = ["latest_jobs", "admit_card", "result", "answer_key", "syllabus"] as const;
const EXAM_POST_PRIMARY_MODEL = "gemini-3.5-flash-lite";

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function classifyGeminiError(err: unknown): {
  status: number;
  retryable: boolean;
  message: string;
} {
  const rawMsg = err instanceof Error ? err.message : String(err ?? "AI service unavailable.");
  const statusProp =
    err && typeof err === "object" && "status" in err && typeof (err as { status?: unknown }).status === "number"
      ? (err as { status: number }).status
      : 0;

  let parsedMsg = rawMsg;
  let parsedCode = statusProp;
  try {
    const jsonMatch = rawMsg.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]) as { error?: { code?: number; message?: string; status?: string } };
      if (parsed.error?.message) parsedMsg = parsed.error.message;
      if (typeof parsed.error?.code === "number") parsedCode = parsed.error.code;
    }
  } catch {
    // Keep raw message when not JSON
  }

  const lower = `${rawMsg} ${parsedMsg}`.toLowerCase();
  const isRateLimit =
    parsedCode === 429 ||
    lower.includes("429") ||
    lower.includes("resource_exhausted") ||
    lower.includes("quota");
  const isHighDemand =
    parsedCode === 503 ||
    lower.includes("503") ||
    lower.includes("unavailable") ||
    lower.includes("high demand") ||
    lower.includes("overloaded");

  if (isRateLimit) {
    return {
      status: 429,
      retryable: true,
      message: `Gemini API rate/quota limit (429) on EXAM_POST_GEMINI_API_KEY: ${parsedMsg}`,
    };
  }
  if (isHighDemand) {
    return {
      status: 503,
      retryable: true,
      message: `Gemini model temporarily overloaded (503): ${parsedMsg}`,
    };
  }
  return {
    status: parsedCode >= 400 && parsedCode < 600 ? parsedCode : 500,
    retryable: parsedCode === 500 || parsedCode === 502 || parsedCode === 504,
    message: parsedMsg,
  };
}

export async function generateAdminExamPost({
  prompt,
  sourceText,
  category,
  examName,
  useWebSearch = true,
}: {
  prompt: string;
  sourceText?: string;
  category?: string;
  examName?: string;
  useWebSearch?: boolean;
}): Promise<{ draft: GeneratedExamPostDraft; sources: GroundedSourceLink[]; searchFallbackUsed: boolean }> {
  const ai = getExamPostGeminiClient();

  const examPostSchema = {
    type: "object",
    properties: {
      slug: { type: "string", description: "Clean SEO-friendly kebab-case URL slug (3-8 words, e.g. ssc-cgl-2026-notification-apply-online)" },
      category: { type: "string", enum: [...ALLOWED_POST_CATS] },
      organizationEn: { type: "string" },
      organizationHi: { type: "string" },
      titleEn: { type: "string", description: "Clear SEO headline under 85 chars with exam name, year & key update" },
      titleHi: { type: "string" },
      summaryEn: { type: "string", description: "Compelling 120-160 character SEO summary" },
      summaryHi: { type: "string" },
      bodyEn: { type: "string", description: "Detailed multi-paragraph English overview covering notification highlights, how to apply, fee, age limit & exam pattern." },
      bodyHi: { type: "string", description: "Detailed Hindi translation of bodyEn." },
      vacancies: { type: "string", description: "e.g. 17,727 Posts or Declared" },
      eligibilityEn: { type: "string" },
      eligibilityHi: { type: "string" },
      applicationFeeEn: { type: "string" },
      applicationFeeHi: { type: "string" },
      ageLimitEn: { type: "string" },
      ageLimitHi: { type: "string" },
      selectionProcessEn: { type: "string" },
      selectionProcessHi: { type: "string" },
      officialUrl: { type: "string", description: "Official https:// website URL" },
      statusBadgeEn: { type: "string", description: "Short badge like Apply Online Open, Admit Card Out, Result Declared" },
      statusBadgeHi: { type: "string" },
      applyDeadline: { type: "string" },
      examDateLabel: { type: "string" },
      seoTitle: { type: "string", description: "SEO meta title between 40 and 60 characters including target exam keywords" },
      seoDescription: { type: "string", description: "SEO meta description between 120 and 160 characters summarizing eligibility, dates & vacancies" },
      seoKeywords: { type: "array", items: { type: "string" }, description: "6 to 10 high-intent SEO keywords" },
      suggestedExamName: { type: "string", description: "Closest matching competitive exam name (e.g. SSC CGL, IBPS PO, RRB NTPC, Rajasthan CET)" },
      importantDates: {
        type: "array",
        items: {
          type: "object",
          properties: {
            labelEn: { type: "string" },
            labelHi: { type: "string" },
            dateEn: { type: "string" },
            dateHi: { type: "string" },
          },
          required: ["labelEn", "labelHi", "dateEn", "dateHi"],
        },
      },
      vacancyBreakdown: {
        type: "array",
        items: {
          type: "object",
          properties: {
            postEn: { type: "string" },
            postHi: { type: "string" },
            count: { type: "string" },
            eligibilityEn: { type: "string" },
            eligibilityHi: { type: "string" },
          },
          required: ["postEn", "postHi", "count", "eligibilityEn", "eligibilityHi"],
        },
      },
      syllabus: {
        type: "array",
        items: {
          type: "object",
          properties: {
            stageEn: { type: "string" },
            stageHi: { type: "string" },
            durationEn: { type: "string" },
            durationHi: { type: "string" },
            negativeMarkingEn: { type: "string" },
            negativeMarkingHi: { type: "string" },
            modeEn: { type: "string" },
            modeHi: { type: "string" },
            totalQuestions: { type: "number" },
            totalMarks: { type: "number" },
            subjects: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  nameEn: { type: "string" },
                  nameHi: { type: "string" },
                  questionCount: { type: "number" },
                  totalMarks: { type: "number" },
                  durationEn: { type: "string" },
                  marks: { type: "string" },
                  topicsEn: { type: "array", items: { type: "string" } },
                  topicsHi: { type: "array", items: { type: "string" } },
                },
                required: ["nameEn", "nameHi", "questionCount", "totalMarks", "marks", "topicsEn", "topicsHi"],
              },
            },
          },
          required: ["stageEn", "stageHi", "durationEn", "negativeMarkingEn", "modeEn", "totalQuestions", "totalMarks", "subjects"],
        },
      },
    },
    required: [
      "slug",
      "category",
      "organizationEn",
      "organizationHi",
      "titleEn",
      "titleHi",
      "summaryEn",
      "summaryHi",
      "bodyEn",
      "bodyHi",
      "vacancies",
      "eligibilityEn",
      "eligibilityHi",
      "applicationFeeEn",
      "applicationFeeHi",
      "ageLimitEn",
      "ageLimitHi",
      "selectionProcessEn",
      "selectionProcessHi",
      "officialUrl",
      "statusBadgeEn",
      "statusBadgeHi",
      "applyDeadline",
      "examDateLabel",
      "seoTitle",
      "seoDescription",
      "seoKeywords",
      "suggestedExamName",
      "importantDates",
      "vacancyBreakdown",
      "syllabus",
    ],
  };

  const userPrompt = [
    `Generate a complete, factual, SEO-optimized bilingual (English + Hindi) Indian government exam update article for our portal.`,
    `Topic / Request: ${prompt}`,
    category && category !== "auto" ? `Preferred Board Category: ${category}` : "",
    examName ? `Target Linked Exam in Catalog: ${examName}` : "",
    sourceText?.trim() ? `Reference Official Notification / Notes:\n${sourceText.trim().slice(0, 12000)}` : "",
    `Requirements:`,
    `- Generate a crisp kebab-case SEO URL slug (no dates stamps unless year like 2026/2027 helps search intent).`,
    `- Keep seoTitle ~45-60 characters and seoDescription ~125-158 characters for high Google CTR.`,
    `- Include accurate official portal https:// URL if known (or official commission domain like https://ssc.gov.in).`,
    `- Provide realistic, helpful importantDates (3-5 entries), vacancyBreakdown (2-5 entries if applicable, or post/stage summary), and a detailed Exam Pattern + Syllabus breakdown (1-3 stages) with exact durationEn, modeEn, negativeMarkingEn, totalQuestions, totalMarks, and for each subject exact questionCount, totalMarks, marks summary (e.g. "50 Marks (25 Qs)"), and 5-10 detailed topic/subtopic entries in both English and Hindi.`,
    `- Only cite facts verified from the provided text or live search; clearly mark tentative/unannounced schedules as "To be notified" rather than inventing false dates.`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const attempts: Array<{ model: string; useSearch: boolean }> = useWebSearch
    ? [
        { model: EXAM_POST_PRIMARY_MODEL, useSearch: true },
        { model: EXAM_POST_PRIMARY_MODEL, useSearch: false },
        { model: GEMINI_MODEL, useSearch: false },
      ]
    : [
        { model: EXAM_POST_PRIMARY_MODEL, useSearch: false },
        { model: GEMINI_MODEL, useSearch: false },
      ];

  let interaction: Awaited<ReturnType<typeof ai.interactions.create>> | null = null;
  let lastClassified: { status: number; retryable: boolean; message: string } | null = null;
  let searchFallbackUsed = false;

  for (let i = 0; i < attempts.length; i++) {
    const attempt = attempts[i];
    try {
      interaction = await ai.interactions.create({
        model: attempt.model,
        input: userPrompt,
        system_instruction:
          "You are the Chief Editor of an Indian competitive exam & Sarkari job portal (like Tayari24 / Sarkari Result). You produce accurate, trustworthy, bilingual (English + Hindi) recruitment notifications, admit card alerts, results, answer keys, and syllabus guides optimized for Google Search SEO.",
        tools: attempt.useSearch ? [{ type: "google_search" }] : undefined,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: examPostSchema,
        },
        store: false,
      });
      searchFallbackUsed = useWebSearch && !attempt.useSearch;
      break;
    } catch (err) {
      const classified = classifyGeminiError(err);
      lastClassified = classified;
      if (!classified.retryable || i === attempts.length - 1) {
        const finalErr = new Error(classified.message) as Error & { httpStatus?: number };
        finalErr.httpStatus = classified.status;
        throw finalErr;
      }
      await waitMs(600);
    }
  }

  if (!interaction) {
    const fallbackErr = new Error(lastClassified?.message || "Gemini service unavailable.") as Error & { httpStatus?: number };
    fallbackErr.httpStatus = lastClassified?.status || 503;
    throw fallbackErr;
  }

  const parsed = parseJsonSafe<GeneratedExamPostDraft>(interaction.output_text ?? "{}");

  const sources: GroundedSourceLink[] = [];
  const seenUrls = new Set<string>();
  for (const step of interaction.steps ?? []) {
    if (step.type !== "model_output" || !Array.isArray(step.content)) continue;
    for (const block of step.content) {
      if (block.type !== "text" || !Array.isArray(block.annotations)) continue;
      for (const ann of block.annotations) {
        if (ann.type === "url_citation" && ann.url && !seenUrls.has(ann.url)) {
          seenUrls.add(ann.url);
          sources.push({
            title: String(ann.title || ann.url),
            url: String(ann.url),
          });
        }
      }
    }
  }

  const titleEn = String(parsed.titleEn || prompt || "Latest Government Exam Notification").trim();
  const safeCat = (ALLOWED_POST_CATS as readonly string[]).includes(String(parsed.category))
    ? (parsed.category as GeneratedExamPostDraft["category"])
    : (ALLOWED_POST_CATS as readonly string[]).includes(String(category))
    ? (category as GeneratedExamPostDraft["category"])
    : "latest_jobs";

  const rawOfficial = String(parsed.officialUrl ?? "").trim();
  const safeOfficial = rawOfficial.startsWith("https://") ? rawOfficial : "";

  const draft: GeneratedExamPostDraft = {
    slug: sanitizeDraftSlug(String(parsed.slug ?? ""), titleEn),
    category: safeCat,
    organizationEn: String(parsed.organizationEn || "Examination Authority").trim(),
    organizationHi: String(parsed.organizationHi || parsed.organizationEn || "परीक्षा आयोग").trim(),
    titleEn,
    titleHi: String(parsed.titleHi || titleEn).trim(),
    summaryEn: String(parsed.summaryEn || titleEn).trim(),
    summaryHi: String(parsed.summaryHi || parsed.summaryEn || titleEn).trim(),
    bodyEn: String(parsed.bodyEn || parsed.summaryEn || titleEn).trim(),
    bodyHi: String(parsed.bodyHi || parsed.bodyEn || titleEn).trim(),
    vacancies: String(parsed.vacancies || "As per notification").trim(),
    eligibilityEn: String(parsed.eligibilityEn || "Check official notification").trim(),
    eligibilityHi: String(parsed.eligibilityHi || parsed.eligibilityEn || "आधिकारिक अधिसूचना देखें").trim(),
    applicationFeeEn: String(parsed.applicationFeeEn || "As per Official Notification").trim(),
    applicationFeeHi: String(parsed.applicationFeeHi || parsed.applicationFeeEn || "आधिकारिक अधिसूचना के अनुसार").trim(),
    ageLimitEn: String(parsed.ageLimitEn || "18–32 Years (Govt Relaxation)").trim(),
    ageLimitHi: String(parsed.ageLimitHi || parsed.ageLimitEn || "18–32 वर्ष (नियमानुसार छूट)").trim(),
    selectionProcessEn: String(parsed.selectionProcessEn || "Written Exam → Document Verification").trim(),
    selectionProcessHi: String(parsed.selectionProcessHi || parsed.selectionProcessEn || "लिखित परीक्षा → दस्तावेज़ सत्यापन").trim(),
    officialUrl: safeOfficial,
    statusBadgeEn: String(parsed.statusBadgeEn || "New Update").trim(),
    statusBadgeHi: String(parsed.statusBadgeHi || parsed.statusBadgeEn || "नया अपडेट").trim(),
    applyDeadline: String(parsed.applyDeadline || "Upcoming").trim(),
    examDateLabel: String(parsed.examDateLabel || "Upcoming").trim(),
    seoTitle: String(parsed.seoTitle || titleEn).trim().slice(0, 75),
    seoDescription: String(parsed.seoDescription || parsed.summaryEn || titleEn).trim().slice(0, 170),
    seoKeywords: Array.isArray(parsed.seoKeywords) ? parsed.seoKeywords.map((k) => String(k).trim()).filter(Boolean).slice(0, 12) : [],
    suggestedExamName: String(parsed.suggestedExamName || examName || "").trim(),
    importantDates: Array.isArray(parsed.importantDates)
      ? parsed.importantDates.slice(0, 8).map((d) => ({
          labelEn: String(d?.labelEn ?? "").trim(),
          labelHi: String(d?.labelHi ?? d?.labelEn ?? "").trim(),
          dateEn: String(d?.dateEn ?? "").trim(),
          dateHi: String(d?.dateHi ?? d?.dateEn ?? "").trim(),
        }))
      : [],
    vacancyBreakdown: Array.isArray(parsed.vacancyBreakdown)
      ? parsed.vacancyBreakdown.slice(0, 10).map((v) => ({
          postEn: String(v?.postEn ?? "").trim(),
          postHi: String(v?.postHi ?? v?.postEn ?? "").trim(),
          count: String(v?.count ?? "").trim(),
          eligibilityEn: String(v?.eligibilityEn ?? "").trim(),
          eligibilityHi: String(v?.eligibilityHi ?? v?.eligibilityEn ?? "").trim(),
        }))
      : [],
    syllabus: Array.isArray(parsed.syllabus)
      ? parsed.syllabus.slice(0, 6).map((st) => {
          const subjects = Array.isArray(st?.subjects)
            ? st.subjects.slice(0, 12).map((sub) => {
                const qCount = typeof sub?.questionCount === "number" && Number.isFinite(sub.questionCount) ? sub.questionCount : null;
                const mCount = typeof sub?.totalMarks === "number" && Number.isFinite(sub.totalMarks) ? sub.totalMarks : null;
                const fallbackMarks =
                  mCount !== null && qCount !== null
                    ? `${mCount} Marks (${qCount} Qs)`
                    : mCount !== null
                    ? `${mCount} Marks`
                    : String(sub?.marks ?? "").trim();
                const topicsEn = Array.isArray(sub?.topicsEn)
                  ? sub.topicsEn.map((t) => String(t).trim()).filter(Boolean).slice(0, 20)
                  : [];
                const topicsHi = Array.isArray(sub?.topicsHi)
                  ? sub.topicsHi.map((t) => String(t).trim()).filter(Boolean).slice(0, 20)
                  : topicsEn;
                return {
                  nameEn: String(sub?.nameEn ?? "").trim(),
                  nameHi: String(sub?.nameHi ?? sub?.nameEn ?? "").trim(),
                  ...(qCount !== null ? { questionCount: qCount } : {}),
                  ...(mCount !== null ? { totalMarks: mCount } : {}),
                  ...(sub?.durationEn ? { durationEn: String(sub.durationEn).trim() } : {}),
                  marks: String(sub?.marks ?? "").trim() || fallbackMarks,
                  topicsEn,
                  topicsHi,
                };
              })
            : [];
          const totalQ =
            typeof st?.totalQuestions === "number" && Number.isFinite(st.totalQuestions)
              ? st.totalQuestions
              : subjects.reduce((n, s) => n + (s.questionCount ?? 0), 0) || null;
          const totalM =
            typeof st?.totalMarks === "number" && Number.isFinite(st.totalMarks)
              ? st.totalMarks
              : subjects.reduce((n, s) => n + (s.totalMarks ?? 0), 0) || null;
          return {
            stageEn: String(st?.stageEn ?? "").trim(),
            stageHi: String(st?.stageHi ?? st?.stageEn ?? "").trim(),
            ...(st?.durationEn ? { durationEn: String(st.durationEn).trim() } : {}),
            ...(st?.durationHi || st?.durationEn ? { durationHi: String(st?.durationHi ?? st?.durationEn ?? "").trim() } : {}),
            ...(st?.negativeMarkingEn ? { negativeMarkingEn: String(st.negativeMarkingEn).trim() } : {}),
            ...(st?.negativeMarkingHi || st?.negativeMarkingEn ? { negativeMarkingHi: String(st?.negativeMarkingHi ?? st?.negativeMarkingEn ?? "").trim() } : {}),
            ...(st?.modeEn ? { modeEn: String(st.modeEn).trim() } : {}),
            ...(st?.modeHi || st?.modeEn ? { modeHi: String(st?.modeHi ?? st?.modeEn ?? "").trim() } : {}),
            ...(totalQ !== null ? { totalQuestions: totalQ } : {}),
            ...(totalM !== null ? { totalMarks: totalM } : {}),
            subjects,
          };
        })
      : [],
  };

  return { draft, sources, searchFallbackUsed };
}

