"use client";

import { ArrowRight, BookOpenCheck, Brain, CheckCircle2, Crown, Lock, RotateCcw, Sparkles } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { PageHeading } from "../SharedUi";
import type { AiExplanation, AiQuota, Dict, MistakeQuestion, Question } from "../types";

export default function MistakeNotebookView({
  t,
  lang,
  busy,
  isPaidMember,
  mistakeQuestions,
  aiExplanations,
  aiExplainLoading,
  aiQuota,
  startWrongQuestionsDrill,
  openUpgradeModal,
  explainQuestionWithAi,
  openConfig,
  qPrimaryText,
  optPrimary,
}: {
  t: Dict;
  lang: Lang;
  busy: boolean;
  isPaidMember: boolean;
  mistakeQuestions: MistakeQuestion[];
  aiExplanations: Record<string, AiExplanation>;
  aiExplainLoading: Record<string, boolean>;
  aiQuota: AiQuota;
  startWrongQuestionsDrill: (questionIds?: string[]) => Promise<void>;
  openUpgradeModal: (feature: string, benefit: string) => void;
  explainQuestionWithAi: (questionId: string) => Promise<void>;
  openConfig: () => void;
  qPrimaryText: (q: Question) => string;
  optPrimary: (q: Question, idx: number) => string;
}) {
  return (
    <>
      <PageHeading
        eyebrow="ERROR LOG & REVISION"
        title={t.mistakesTitle}
        desc={t.mistakesDesc}
        action={
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => void startWrongQuestionsDrill(mistakeQuestions.map((m) => m.id))}
          >
            {!isPaidMember ? <Lock size={15} /> : <RotateCcw size={15} />}
            {lang === "hi" ? "सभी गलत प्रश्न पुनः हल करें" : "Re-attempt All Mistakes"}
          </button>
        }
      />

      {!isPaidMember && (
        <section className="card pro-lock-banner">
          <div className="pro-lock-left">
            <span className="tiny-icon orange"><Lock size={20} /></span>
            <div>
              <span className="tag warning">PRO MISTAKE NOTEBOOK</span>
              <h2>{lang === "hi" ? "एक-क्लिक गलत प्रश्न री-टेस्ट और AI शॉर्टकट ट्रिक्स अनलॉक करें" : "Unlock One-Click Mistake Re-testing & AI Explanations"}</h2>
              <p>{lang === "hi" ? "आप अपनी गलत प्रश्नों की सूची देख सकते हैं; री-टेस्ट और AI समाधान प्रो में उपलब्ध हैं।" : "Upgrade to Pro (₹29/mo) to convert all captured mistakes into instant timed drills with AI mnemonics."}</p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => openUpgradeModal(t.mistakesTitle, "Automatically save every wrong question and re-test them in one click with AI shortcut tricks.")}
          >
            <Crown size={15} /> {t.upgradeCta}
          </button>
        </section>
      )}

      {mistakeQuestions.length > 0 ? (
        <div className="bookmark-list">
          {mistakeQuestions.map((q, i) => {
            const aiExp = aiExplanations[q.id];
            const aiBusy = Boolean(aiExplainLoading[q.id]);
            return (
              <div className="card bookmark-card" key={q.id}>
                <div className="bookmark-top">
                  <span className="eyebrow">MISTAKE {String(i + 1).padStart(2, "0")} · WRONG {q.wrongCount ?? 1}×</span>
                  <div className="mistake-card-actions">
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      disabled={aiBusy}
                      onClick={() => void explainQuestionWithAi(q.id)}
                    >
                      {!isPaidMember ? <Lock size={13} /> : <Sparkles size={13} />}
                      {aiBusy ? (lang === "hi" ? "AI सोच रहा है..." : "Thinking...") : t.explainWithAiBtn}
                    </button>
                  </div>
                </div>
                <h3>
                  {qPrimaryText(q)}
                  {q.textHi && <span className="bilingual-sub">{lang === "hi" ? q.text : q.textHi}</span>}
                </h3>
                <div className="bookmark-meta">
                  {q.examName && <span className="tag info">{q.examName}</span>}
                  {q.subjectName && <span className="tag neutral">{q.subjectName}</span>}
                  {q.topicName && <span className="tag neutral">{q.topicName}</span>}
                </div>
                <div className="saved-answer">
                  <CheckCircle2 size={16} />
                  <span>{t.answerLabel} {q.correctAnswers?.map((n) => optPrimary(q, n)).join(", ")}</span>
                </div>
                {aiExp && (
                  <div className="ai-insight-box">
                    <div className="ai-insight-head">
                      <strong><Brain size={15} /> AI Step-by-Step Solution &amp; Trick</strong>
                      <span className="tag info tabular-nums">{aiQuota.remaining}/{aiQuota.limit} AI left today</span>
                    </div>
                    <ol>
                      {aiExp.steps.map((st, idx) => <li key={idx}>{st}</li>)}
                    </ol>
                    <p><strong>Shortcut Trick:</strong> {aiExp.shortcutTrick}</p>
                    <p><strong>Memory Mnemonic:</strong> {aiExp.memoryMnemonic}</p>
                    <p><strong>Common Trap:</strong> {aiExp.commonTrap}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card empty-large">
          <div className="empty-illustration"><BookOpenCheck size={32} /></div>
          <h3>{lang === "hi" ? "अभी कोई गलत प्रश्न नहीं" : "No mistakes captured yet"}</h3>
          <p>{lang === "hi" ? "जब भी किसी टेस्ट में उत्तर गलत होगा, वह स्वतः यहाँ सहेजा जाएगा।" : "Complete any practice or mock test — every wrong question is logged here automatically."}</p>
          <button className="btn btn-primary" onClick={() => openConfig()}>{t.startPractice} <ArrowRight size={17} /></button>
        </div>
      )}
    </>
  );
}
