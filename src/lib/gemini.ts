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
