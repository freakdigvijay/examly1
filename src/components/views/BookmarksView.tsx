"use client";

import { ArrowRight, Bookmark, CheckCircle2, Crown, Lock, Play, Save } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { AdBanner, PageHeading } from "../SharedUi";
import type { BookmarkItem, Dict, Question, Subject, Topic } from "../types";

export default function BookmarksView({
  t,
  lang,
  isPaidMember,
  isAdFree,
  bookmarkQuestions,
  bookmarks,
  subjects,
  topics,
  noteDraft,
  setNoteDraft,
  openUpgradeModal,
  openConfig,
  onRemoveBookmark,
  onSaveNote,
  qPrimaryText,
  optPrimary,
}: {
  t: Dict;
  lang: Lang;
  isPaidMember: boolean;
  isAdFree: boolean;
  bookmarkQuestions: Question[];
  bookmarks: BookmarkItem[];
  subjects: Subject[];
  topics: Topic[];
  noteDraft: Record<string, string>;
  setNoteDraft: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  openUpgradeModal: (feature: string, benefit: string) => void;
  openConfig: (examId?: string, mode?: string, source?: string) => void;
  onRemoveBookmark: (questionId: string) => void;
  onSaveNote: (questionId: string, note: string) => void;
  qPrimaryText: (q: Question) => string;
  optPrimary: (q: Question, idx: number) => string;
}) {
  return (
    <>
      <PageHeading
        eyebrow={t.bookmarksEyebrow}
        title={t.bookmarksTitle}
        desc={t.bookmarksDesc}
        action={
          isPaidMember ? (
            <button className="btn btn-primary" onClick={() => openConfig("", "practice", "bookmarked")}>
              <Play size={16} /> {t.practiceSaved}
            </button>
          ) : (
            <button
              className="btn btn-primary"
              onClick={() =>
                openUpgradeModal(
                  lang === "hi" ? "बुकमार्क और रिवीजन नोट्स (Pro)" : "Bookmarks & Revision Notes",
                  lang === "hi"
                    ? "महत्वपूर्ण प्रश्नों को बुकमार्क करने, नोट्स लिखने और केवल बुकमार्क किए गए प्रश्नों का अभ्यास करने के लिए प्रो सदस्यता लें।"
                    : "Save tricky questions, attach personal revision notes, and launch custom tests from your bookmarked pool with Pro Membership."
                )
              }
            >
              <Crown size={15} /> {t.upgradeCta}
            </button>
          )
        }
      />

      {!isAdFree && <AdBanner label={t.adLabel} title={t.adBannerTitle} body={t.adBannerBody} cta={t.removeAdsCta} />}

      {!isPaidMember ? (
        <section className="card pro-lock-banner pro-gate-card">
          <div className="pro-lock-left">
            <span className="tiny-icon purple"><Lock size={22} /></span>
            <div>
              <span className="tag warning">PRO MEMBERS ONLY</span>
              <h2>{lang === "hi" ? "बुकमार्क संग्रह और व्यक्तिगत नोट्स — केवल प्रो सदस्य" : "Saved Bookmarks & Revision Notes — Pro Only"}</h2>
              <p>
                {lang === "hi"
                  ? "महत्वपूर्ण प्रश्नों को सहेजें, अपने शॉर्टकट नोट्स जोड़ें और किसी भी समय बुकमार्क प्रश्नों का विशेष टेस्ट दें।"
                  : "Bookmark high-yield MCQs during review, add personal formula notes, and build focused practice drills exclusively from your saved questions."}
              </p>
              <div className="pro-gate-bullets">
                <span><CheckCircle2 size={14} /> {lang === "hi" ? "असीमित प्रश्न बुकमार्क करें" : "Unlimited saved question bookmarks"}</span>
                <span><CheckCircle2 size={14} /> {lang === "hi" ? "हर प्रश्न पर व्यक्तिगत रिवीजन नोट्स" : "Personal revision notes per question"}</span>
                <span><CheckCircle2 size={14} /> {lang === "hi" ? "बुकमार्क प्रश्न पूल से डायरेक्ट टेस्ट" : "One-click tests from Bookmarked pool"}</span>
              </div>
            </div>
          </div>
          <div className="pro-gate-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() =>
                openUpgradeModal(
                  lang === "hi" ? "बुकमार्क और रिवीजन नोट्स (Pro)" : "Bookmarks & Revision Notes",
                  lang === "hi"
                    ? "महत्वपूर्ण प्रश्नों को बुकमार्क करने, नोट्स लिखने और केवल बुकमार्क किए गए प्रश्नों का अभ्यास करने के लिए प्रो सदस्यता लें।"
                    : "Save tricky questions, attach personal revision notes, and launch custom tests from your bookmarked pool with Pro Membership."
                )
              }
            >
              <Crown size={15} /> {t.upgradeCta}
            </button>
          </div>
        </section>
      ) : bookmarkQuestions.length ? (
        <div className="bookmark-list">
          {bookmarkQuestions.map((q, i) => (
            <div className="card bookmark-card" key={q.id}>
              <div className="bookmark-top">
                <span className="eyebrow">{t.savedQuestion} {String(i + 1).padStart(2, "0")}</span>
                <button className="icon-button" title="Remove bookmark" onClick={() => onRemoveBookmark(q.id)}>
                  <Bookmark size={19} fill="currentColor" />
                </button>
              </div>
              <h3>
                {qPrimaryText(q)}
                {q.textHi && <span className="bilingual-sub">{lang === "hi" ? q.text : q.textHi}</span>}
              </h3>
              <div className="bookmark-meta">
                <span className="tag neutral">{subjects.find((s) => s.id === q.subjectId)?.name}</span>
                <span className="tag neutral">{q.difficulty}</span>
                <span className="tag neutral">{topics.find((tp) => tp.id === q.topicId)?.name}</span>
              </div>
              <div className="saved-answer">
                <CheckCircle2 size={16} />
                <span>{t.answerLabel} {q.correctAnswers?.map((n) => optPrimary(q, n)).join(", ")}</span>
              </div>
              <div className="note-editor">
                <input
                  placeholder={t.addNotePlaceholder}
                  value={noteDraft[q.id] ?? bookmarks.find((b) => b.questionId === q.id)?.note ?? ""}
                  onChange={(e) => setNoteDraft((n) => ({ ...n, [q.id]: e.target.value }))}
                />
                <button onClick={() => onSaveNote(q.id, noteDraft[q.id] ?? "")}>
                  <Save size={16} /> {t.saveNote}
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="card empty-large">
          <div className="empty-illustration"><Bookmark size={32} /></div>
          <h3>{t.noBookmarksTitle}</h3>
          <p>{t.noBookmarksDesc}</p>
          <button className="btn btn-primary" onClick={() => openConfig()}>{t.startPractice} <ArrowRight size={17} /></button>
        </div>
      )}
    </>
  );
}
