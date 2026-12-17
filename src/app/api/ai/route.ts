import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { db, runWithD1RowBudget, unwrapD1RowLimitError } from "@/db";
import { questions } from "@/db/schema";
import { eq } from "drizzle-orm";
import { ensureSeed } from "@/lib/seed";
import { getUser } from "@/lib/auth";
import { fullTestQuestion } from "@/lib/workspace";
import { isUserAdFree } from "@/lib/youpi";
import { getStaticAllQuestions, getStaticCatalog } from "@/lib/static-data";
import { questionInputToJsonbColumns, rebuildQuestionBankStats, reserveQuestionSequences, rowToQuestionLike } from "@/lib/data-service";
import { normalizeNegativeMarkRatio } from "@/lib/negative-marking";
import {
  consumeAiQuota,
  generateAdminExamPost,
  generateAiStudyPlan,
  generateQuestionAiExplanation,
  generateWeakTopicQuiz,
  getAiQuotaStatus,
} from "@/lib/gemini";

export const dynamic = "force-dynamic";

const err = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

export async function POST(request: NextRequest) {
  return runWithD1RowBudget(async () => {
    try {
      await ensureSeed();
    const user = await getUser();
    if (!user) return err("Please sign in to access AI Mentor features.", 401);

    const body = await request.json();
    const action = String(body.action ?? "");

    if (action === "quota") {
      const quota = await getAiQuotaStatus(user.id);
      return NextResponse.json({ quota });
    }

    if (action === "explain") {
      const questionId = String(body.questionId ?? "").trim();
      if (!questionId) return err("Question ID is required.");
      const [dbQuestion] = await db.select().from(questions).where(eq(questions.id, questionId)).limit(1);
      const q = (dbQuestion && !dbQuestion.deleted ? rowToQuestionLike(dbQuestion) : null) ?? (await getStaticAllQuestions()).find((item) => item.id === questionId);
      if (!q) return err("Question not found.", 404);

      const quota = await consumeAiQuota(user.id);
      const lang = body.lang === "hi" ? "hi" : "en";
      const questionText = lang === "hi" && q.textHi ? q.textHi : q.text;
      const options = lang === "hi" && q.optionsHi?.length === q.options.length ? q.optionsHi : q.options;
      const correctText = q.correctAnswers.map((idx) => options[idx] ?? q.options[idx] ?? "").filter(Boolean).join(", ");

      const insight = await generateQuestionAiExplanation({
        questionText,
        options,
        correctAnswerText: correctText,
        lang,
      });

      return NextResponse.json({ insight, quota });
    }

    if (action === "generateQuiz") {
      const examId = String(body.examId ?? "").trim();
      const subjectName = String(body.subjectName ?? "Quantitative Aptitude").trim();
      const topicName = String(body.topicName ?? "Mixed High-Yield Concepts").trim();
      const difficulty = ["Easy", "Medium", "Hard", "Mixed"].includes(String(body.difficulty)) ? String(body.difficulty) : "Medium";
      const count = Math.min(25, Math.max(10, Number(body.count) || 10));
      const negativeMarkRatio = normalizeNegativeMarkRatio(
        body.negativeMarkRatio !== undefined ? body.negativeMarkRatio : body.negativeMarking,
        0.25
      );
      const negativeMarking = negativeMarkRatio > 0;

      const staticCatalog = await getStaticCatalog();

      const allExams = staticCatalog.exams.filter((e) => !e.deleted && e.active);
      const targetExam = allExams.find((e) => e.id === examId) ?? allExams[0];
      if (!targetExam) return err("No active examination found.", 404);

      const examSubjects = staticCatalog.subjects.filter(
        (s) => !s.deleted && (s.examId === targetExam.id || s.examId === null)
      );
      const targetSubject =
        examSubjects.find((s) => s.name.toLowerCase() === subjectName.toLowerCase()) ??
        examSubjects[0] ??
        staticCatalog.subjects[0];
      if (!targetSubject) return err("No active subject found.", 404);

      const subTopics = staticCatalog.topics.filter(
        (tp) => !tp.deleted && tp.subjectId === targetSubject.id
      );
      const targetTopic = subTopics.find((tp) => tp.name.toLowerCase() === topicName.toLowerCase()) ?? subTopics[0] ?? null;

      const quota = await consumeAiQuota(user.id);
      const generated = await generateWeakTopicQuiz({
        examName: targetExam.name,
        subjectName: targetSubject.name,
        topicName,
        difficulty,
        count,
      });

      if (!generated.length) {
        return err("AI could not generate questions for this topic. Please try again.", 502);
      }

      const reserved = await reserveQuestionSequences(
        generated.map(() => ({ subjectId: targetSubject.id, topicId: targetTopic?.id ?? null }))
      );
      const inserted = [];
      for (let idx = 0; idx < generated.length; idx++) {
        const item = generated[idx];
        const seq = reserved[idx];
        const jsonbCols = questionInputToJsonbColumns({
          text: item.text,
          textHi: item.textHi,
          options: item.options,
          optionsHi: item.optionsHi,
          explanation: item.explanation,
          explanationHi: item.explanationHi,
        });
        const [saved] = await db
          .insert(questions)
          .values({
            topicSeq: seq?.topicSeq ?? idx + 1,
            subjectSeq: seq?.subjectSeq ?? idx + 1,
            globalSeq: seq?.globalSeq ?? idx + 1,
            examId: targetExam.id,
            subjectId: targetSubject.id,
            topicId: targetTopic?.id ?? null,
            ...jsonbCols,
            correctAnswers: [item.correctIndex],
            difficulty: difficulty === "Mixed" ? "Medium" : difficulty,
            language: "Bilingual",
            source: "AI Weak-Topic Generator",
            tags: [topicName, "ai-generated"],
          })
          .returning();
        inserted.push(rowToQuestionLike(saved));
      }

      await rebuildQuestionBankStats();

      const duration = Math.max(10, inserted.length);
      const attempt = {
        id: randomUUID(),
        userId: user.id,
        examId: targetExam.id,
        title: `AI Quiz: ${topicName} (${targetExam.name})`,
        mode: "ai_quiz",
        status: "in_progress",
        questionIds: inserted.map((q) => q.id),
        responses: {},
        duration,
        negativeMarking,
        negativeMarkRatio,
        score: 0,
        maxScore: inserted.reduce((n, q) => n + q.marks, 0),
        correct: 0,
        incorrect: 0,
        timeSpent: 0,
        startedAt: new Date().toISOString(),
        completedAt: null,
      };

      return NextResponse.json({
        attempt,
        questions: inserted.map(fullTestQuestion),
        quota,
      });
    }

    if (action === "studyPlan") {
      const isPaid =
        isUserAdFree(user) ||
        user.role === "admin" ||
        (user.email === "demo@examly.com" && body.previewPaid === true);
      if (!isPaid) {
        return err("Personalized AI Study Plan inside Analytics is reserved for Pro Members.", 403);
      }
      const lang = body.lang === "hi" ? "hi" : "en";
      const weakTopics = Array.isArray(body.weakTopics) ? body.weakTopics.map(String).slice(0, 8) : [];
      const recentMistakes = Array.isArray(body.recentMistakes) ? body.recentMistakes.map(String).slice(0, 8) : [];
      const accuracy = Math.min(100, Math.max(0, Number(body.accuracy) || 0));
      const averageScore = Math.min(100, Math.max(0, Number(body.averageScore) || 0));

      const quota = await consumeAiQuota(user.id);
      const plan = await generateAiStudyPlan({
        accuracy,
        averageScore,
        weakTopics,
        recentMistakes,
        lang,
      });

      return NextResponse.json({ plan, quota });
    }

    if (action === "adminGenerateExamPost") {
      if (user.role !== "admin") {
        return err("Admin privileges required to generate exam updates.", 403);
      }
      const prompt = String(body.prompt ?? "").trim();
      const sourceText = String(body.sourceText ?? "").trim();
      if (!prompt && !sourceText) {
        return err("Enter an exam topic or paste official notification details.");
      }
      const category = String(body.category ?? "auto").trim();
      const examName = String(body.examName ?? "").trim();
      const useWebSearch = body.useWebSearch !== false;

      const { draft, sources, searchFallbackUsed } = await generateAdminExamPost({
        prompt: prompt || `Create a structured exam update from the provided notification details.`,
        sourceText,
        category,
        examName,
        useWebSearch,
      });

      return NextResponse.json({ draft, sources, searchFallbackUsed });
    }

    return err("Unsupported AI action.", 400);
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
      console.error(e);
      const msg = e instanceof Error ? e.message : "AI service unavailable.";
      const explicitStatus =
        e && typeof e === "object" && "httpStatus" in e && typeof (e as { httpStatus?: unknown }).httpStatus === "number"
          ? (e as { httpStatus: number }).httpStatus
          : 0;
      const status =
        explicitStatus ||
        (msg.includes("fair-usage limit") || msg.includes("(429)")
          ? 429
          : msg.includes("GEMINI_API_KEY") || msg.includes("EXAM_POST_GEMINI_API_KEY") || msg.includes("(503)")
          ? 503
          : 500);
      return err(msg, status);
    }
  });
}
