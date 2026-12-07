"use client";

import { ArrowRight, BookOpenCheck, Brain, CheckCircle2, Crown, Lock, RotateCcw, Sparkles } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { AdBanner, PageHeading } from "../SharedUi";
import type { AiExplanation, AiQuota, Dict, MistakeQuestion, Question } from "../types";

export default function MistakeNotebookView({
  t,
  lang,
  busy,
  isPaidMember,
  isAdFree,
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
  isAdFree: boolean;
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
  if (!isPaidMember) {
    return (
      <>
        <PageHeading eyebrow="ERROR LOG & REVISION" title={t.mistakesTitle} desc={t.mistakesDesc} />
        {!isAdFree && <AdBanner label={t.adLabel} title={t.adBannerTitle} body={t.adBannerBody} cta={t.removeAdsCta} />}
        <section className="card pro-lock-banner">
          <div className="pro-lock-left">
            <span className="tiny-icon purple"><Lock size={20} /></span>
            <div>
              <span className="tag warning"><Crown size={11} /> PRO MEMBER ONLY</span>
              <h2>{lang === "hi" ? "मिस्टेक नोटबुक और गलत प्रश्न अभ्यास (Pro)" : "Mistake Notebook & One-Click Re-attempt"}</h2>
              <p>
                {lang === "hi"
                  ? "गलत हुए प्रश्नों का ऑटो-लॉग और एक-क्लिक में केवल गलत प्रश्नों का दोबारा अभ्यास केवल प्रो सदस्यों के लिए उपलब्ध है।"
                  : "Automatic capture of wrong answers and one-click Mistake Re-attempt Drills are exclusively for Pro Members."}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() =>
              openUpgradeModal(
                lang === "hi" ? "मिस्टेक नोटबुक (Pro)" : "Mistake Notebook & Wrong-Question Drills",
                lang === "hi"
                  ? "अपने सभी गलत उत्तरों को सहेजने और दोबारा हल करने के लिए प्रो सदस्यता लें।"
                  : "Track every wrong question automatically and re-attempt your mistakes in focused drills with Pro Membership."
              )
            }
          >
            <Crown size={15} /> {t.upgradeCta}
          </button>
        </section>
      </>
    );
  }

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
            <RotateCcw size={15} />
            {lang === "hi" ? "सभी गलत प्रश्न पुनः हल करें" : "Re-attempt All Mistakes"}
          </button>
        }
      />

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
                      <Sparkles size={13} />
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
