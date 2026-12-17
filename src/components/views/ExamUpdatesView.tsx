"use client";

import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  CalendarClock,
  Check,
  ChevronLeft,
  ExternalLink,
  FileCheck,
  KeyRound,
  Languages,
  ListChecks,
  Mail,
  Play,
  Search,
  Share2,
  Users,
} from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { AdBanner, Empty, PageHeading } from "../SharedUi";
import type { Dict, Exam, ExamPost } from "../types";

export default function ExamUpdatesView({
  t,
  lang,
  switchLang,
  busy,
  isAdFree,
  allPosts,
  filteredPosts,
  postFilter,
  setPostFilter,
  postSearch,
  setPostSearch,
  selectedPost,
  setSelectedPost,
  bilingualReader,
  setBilingualReader,
  newsletterEmail,
  setNewsletterEmail,
  newsletterLang,
  setNewsletterLang,
  subscribedLocal,
  newsletterInfo,
  onSubscribeNewsletter,
  sharePost,
  openConfig,
  onStartExamPractice,
  exams = [],
  postCategoryTag,
}: {
  t: Dict;
  lang: Lang;
  switchLang: (next: Lang) => void;
  busy: boolean;
  isAdFree: boolean;
  allPosts: ExamPost[];
  filteredPosts: ExamPost[];
  postFilter: "all" | "latest_jobs" | "admit_card" | "result" | "answer_key" | "syllabus";
  setPostFilter: (f: "all" | "latest_jobs" | "admit_card" | "result" | "answer_key" | "syllabus") => void;
  postSearch: string;
  setPostSearch: (s: string) => void;
  selectedPost: ExamPost | null;
  setSelectedPost: (p: ExamPost | null) => void;
  bilingualReader: boolean;
  setBilingualReader: React.Dispatch<React.SetStateAction<boolean>>;
  newsletterEmail: string;
  setNewsletterEmail: (s: string) => void;
  newsletterLang: "en" | "hi" | "both";
  setNewsletterLang: (l: "en" | "hi" | "both") => void;
  subscribedLocal: boolean;
  newsletterInfo?: { subscribers: number; subscribed: boolean };
  onSubscribeNewsletter: () => void;
  sharePost: (item: ExamPost) => Promise<void>;
  openConfig: (examId?: string) => void;
  onStartExamPractice?: (exam: Exam) => void;
  exams?: Exam[];
  postCategoryTag: (cat: string) => { label: string; cls: string };
}) {
  const resolveExamTarget = (examId: string | null) => {
    if (!examId) return null;
    const exam = exams.find((e) => e.id === examId);
    if (!exam) return null;
    const slug =
      exam.slug ||
      exam.name
        .toLowerCase()
        .replace(/&/g, " and ")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") ||
      exam.id;
    return { exam, href: `/exams/${slug}` };
  };

  if (selectedPost) {
    const selectedExamTarget = resolveExamTarget(selectedPost.examId);
    return (
      <div className="article-wrap">
        <div className="article-topbar">
          <Link href="/latest-job-updates" prefetch={false} className="btn btn-outline btn-sm article-back-btn" onClick={() => setSelectedPost(null)}>
            <ChevronLeft size={16} /> {t.backToUpdates}
          </Link>
          <div className="article-topbar-actions">
            <button type="button" className="btn btn-outline btn-sm" onClick={() => void sharePost(selectedPost)}>
              <Share2 size={14} /> {t.sharePost}
            </button>
            <button type="button" className={`btn btn-sm ${bilingualReader ? "btn-primary" : "btn-outline"}`} onClick={() => setBilingualReader((b) => !b)}>
              <Languages size={15} /> {t.bilingualMode}
            </button>
            {selectedPost.officialUrl && selectedPost.officialUrl.startsWith("https://") && (
              <a href={selectedPost.officialUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">
                <ExternalLink size={14} /> {t.officialPortalBtn}
              </a>
            )}
            {selectedExamTarget && (
              <Link href={selectedExamTarget.href} prefetch={false} className="btn btn-outline btn-sm article-exam-link">
                <BookOpen size={14} /> <span className="btn-truncate">{t.goToExamBtn}: {selectedExamTarget.exam.name}</span>
              </Link>
            )}
            {selectedPost.examId && (
              <button type="button" className="btn btn-primary btn-sm article-practice-btn" onClick={() => openConfig(selectedPost.examId ?? "")}>
                <Play size={14} /> {t.practiceExamCta}
              </button>
            )}
          </div>
        </div>

        {!isAdFree && <AdBanner label={t.adLabel} title={t.adBannerTitle} body={t.adBannerBody} cta={t.removeAdsCta} />}

        <section className="card article-hero">
          <div className="update-card-top">
            <span className={`tag ${postCategoryTag(selectedPost.category).cls}`}>
              {(lang === "hi" ? selectedPost.statusBadgeHi : selectedPost.statusBadgeEn) || postCategoryTag(selectedPost.category).label}
            </span>
            <span className="update-org">{bilingualReader ? `${selectedPost.organizationEn} · ${selectedPost.organizationHi}` : (lang === "hi" ? selectedPost.organizationHi : selectedPost.organizationEn)}</span>
          </div>
          <h1>
            {lang === "hi" ? selectedPost.titleHi : selectedPost.titleEn}
            {bilingualReader && <span className="bilingual-sub">{lang === "hi" ? selectedPost.titleEn : selectedPost.titleHi}</span>}
          </h1>
          <p className="article-lead">
            {lang === "hi" ? selectedPost.summaryHi : selectedPost.summaryEn}
          </p>

          <div className="update-meta-grid article-meta-spacer tabular-nums">
            <div className="update-meta-item"><small>{t.vacanciesLabel}</small><strong>{selectedPost.vacancies}</strong></div>
            <div className="update-meta-item"><small>{t.deadlineLabel}</small><strong>{selectedPost.applyDeadline}</strong></div>
            <div className="update-meta-item update-meta-item-wide"><small>{t.eligibilityLabel}</small><strong>{lang === "hi" ? selectedPost.eligibilityHi : selectedPost.eligibilityEn}</strong></div>
          </div>

          {selectedExamTarget && (
            <div className="linked-exam-callout">
              <div className="linked-exam-callout-copy">
                <div className="linked-exam-callout-title">
                  <BookOpen size={16} />
                  <strong>
                    {t.practiceLinkedExamTitle}: {selectedExamTarget.exam.name}
                  </strong>
                </div>
                <p>{t.practiceLinkedExamDesc}</p>
              </div>
              <div className="linked-exam-callout-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={busy}
                  onClick={() =>
                    onStartExamPractice
                      ? onStartExamPractice(selectedExamTarget.exam)
                      : openConfig(selectedExamTarget.exam.id)
                  }
                >
                  <Play size={14} /> <span className="btn-truncate">{t.startExamPracticeBtn}: {selectedExamTarget.exam.name}</span>
                </button>
                <Link href={selectedExamTarget.href} prefetch={false} className="btn btn-outline btn-sm">
                  <BookOpen size={14} /> {t.goToExamBtn}
                </Link>
              </div>
            </div>
          )}

          {(selectedPost.applicationFeeEn || selectedPost.ageLimitEn || selectedPost.selectionProcessEn) && (
            <div className="article-facts-grid">
              {selectedPost.applicationFeeEn && (
                <div className="article-fact-box">
                  <small>{t.feeLabel}</small>
                  <strong>{lang === "hi" ? (selectedPost.applicationFeeHi || selectedPost.applicationFeeEn) : selectedPost.applicationFeeEn}</strong>
                </div>
              )}
              {selectedPost.ageLimitEn && (
                <div className="article-fact-box">
                  <small>{t.ageLimitLabel}</small>
                  <strong>{lang === "hi" ? (selectedPost.ageLimitHi || selectedPost.ageLimitEn) : selectedPost.ageLimitEn}</strong>
                </div>
              )}
              {selectedPost.selectionProcessEn && (
                <div className="article-fact-box article-fact-box-wide">
                  <small>{t.selectionLabel}</small>
                  <strong>{lang === "hi" ? (selectedPost.selectionProcessHi || selectedPost.selectionProcessEn) : selectedPost.selectionProcessEn}</strong>
                </div>
              )}
            </div>
          )}

          {bilingualReader ? (
            <div className="article-bilingual-grid">
              <div className="article-bilingual-col">
                <h4>English Overview</h4>
                <p>{selectedPost.bodyEn}</p>
              </div>
              <div className="article-bilingual-col">
                <h4>हिंदी विवरण</h4>
                <p>{selectedPost.bodyHi}</p>
              </div>
            </div>
          ) : (
            <div className="article-body-box">{lang === "hi" ? selectedPost.bodyHi : selectedPost.bodyEn}</div>
          )}
        </section>

        {selectedPost.importantDates.length > 0 && (
          <section className="card section-card">
            <div className="card-heading">
              <div><h2>{t.importantDatesTitle}</h2></div>
              <span className="tiny-icon blue"><CalendarClock size={18} /></span>
            </div>
            <div className="dates-grid tabular-nums">
              {selectedPost.importantDates.map((d, i) => (
                <div className="date-box" key={i}>
                  <small>{bilingualReader ? `${d.labelEn} / ${d.labelHi}` : (lang === "hi" ? d.labelHi : d.labelEn)}</small>
                  <strong>{bilingualReader ? `${d.dateEn} (${d.dateHi})` : (lang === "hi" ? d.dateHi : d.dateEn)}</strong>
                </div>
              ))}
            </div>
          </section>
        )}

        {selectedPost.vacancyBreakdown.length > 0 && (
          <section className="card section-card">
            <div className="card-heading">
              <div><h2>{t.vacancyBreakdownTitle}</h2></div>
              <span className="tiny-icon green"><Briefcase size={18} /></span>
            </div>
            <div className="table-scroll">
              <table className="vacancy-table tabular-nums">
                <thead>
                  <tr>
                    <th>{t.postColumn}</th>
                    <th>{t.countColumn}</th>
                    <th>{t.eligibilityColumn}</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedPost.vacancyBreakdown.map((v, i) => (
                    <tr key={i}>
                      <td data-label={t.postColumn}>
                        <strong>{lang === "hi" ? v.postHi : v.postEn}</strong>
                        {bilingualReader && <span className="bilingual-sub">{lang === "hi" ? v.postEn : v.postHi}</span>}
                      </td>
                      <td data-label={t.countColumn}><span className="tag success">{v.count}</span></td>
                      <td data-label={t.eligibilityColumn}>
                        <span>{lang === "hi" ? v.eligibilityHi : v.eligibilityEn}</span>
                        {bilingualReader && <span className="bilingual-sub">{lang === "hi" ? v.eligibilityEn : v.eligibilityHi}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {selectedPost.syllabus.length > 0 && (
          <section className="card section-card">
            <div className="card-heading">
              <div><h2>{t.syllabusTitle}</h2></div>
              <span className="tiny-icon purple"><ListChecks size={18} /></span>
            </div>
            {selectedPost.syllabus.map((stage, i) => (
              <div className="syllabus-stage" key={i}>
                <div className="syllabus-stage-head">
                  <span>{bilingualReader ? `${stage.stageEn} · ${stage.stageHi}` : (lang === "hi" ? stage.stageHi : stage.stageEn)}</span>
                </div>
                <div className="syllabus-subjects">
                  {stage.subjects.map((sub, j) => (
                    <div className="syllabus-subject" key={j}>
                      <div className="syllabus-subject-top">
                        <strong>{bilingualReader ? `${sub.nameEn} / ${sub.nameHi}` : (lang === "hi" ? sub.nameHi : sub.nameEn)}</strong>
                        <span className="tag neutral tabular-nums">{sub.marks}</span>
                      </div>
                      <ul className="syllabus-topics">
                        {sub.topicsEn.map((topicEn, k) => (
                          <li key={k}>
                            {bilingualReader
                              ? `${topicEn} (${sub.topicsHi[k] ?? ""})`
                              : (lang === "hi" ? (sub.topicsHi[k] ?? topicEn) : topicEn)}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </section>
        )}

        {selectedPost.faqs && selectedPost.faqs.length > 0 && (
          <section className="card section-card">
            <div className="card-heading">
              <div><h2>{lang === "hi" ? "अक्सर पूछे जाने वाले प्रश्न (FAQ)" : "Frequently Asked Questions (FAQ)"}</h2></div>
              <span className="tiny-icon indigo"><BookOpen size={18} /></span>
            </div>
            <div className="post-faq-list">
              {selectedPost.faqs.map((fq, idx) => (
                <details className="post-faq-item" key={idx} open={idx === 0}>
                  <summary className="post-faq-summary">
                    <span>{lang === "hi" ? (fq.questionHi || fq.questionEn) : fq.questionEn}</span>
                    {bilingualReader && (
                      <small className="bilingual-sub">
                        {lang === "hi" ? fq.questionEn : (fq.questionHi || fq.questionEn)}
                      </small>
                    )}
                  </summary>
                  <div className="post-faq-answer">
                    <p>{lang === "hi" ? (fq.answerHi || fq.answerEn) : fq.answerEn}</p>
                    {bilingualReader && (
                      <p className="bilingual-sub">
                        {lang === "hi" ? fq.answerEn : (fq.answerHi || fq.answerEn)}
                      </p>
                    )}
                  </div>
                </details>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="exam-updates-page">
      <PageHeading
        eyebrow={t.updatesEyebrow}
        title={t.updatesTitle}
        desc={t.updatesDesc}
        action={
          <div className="lang-switch">
            <button type="button" className={lang === "en" ? "active" : ""} onClick={() => switchLang("en")}>English</button>
            <button type="button" className={lang === "hi" ? "active" : ""} onClick={() => switchLang("hi")}>हिंदी</button>
          </div>
        }
      />

      <section className="tayari-boards" aria-label="Latest Sarkari job boards">
        {[
          { key: "latest_jobs", title: t.filterLatestJobs, icon: Briefcase, items: allPosts.filter((p) => p.category === "latest_jobs") },
          { key: "admit_card", title: t.filterAdmitCard, icon: FileCheck, items: allPosts.filter((p) => p.category === "admit_card") },
          { key: "result", title: t.filterResult, icon: Award, items: allPosts.filter((p) => p.category === "result") },
          { key: "answer_key", title: `${t.filterAnswerKey} & ${t.filterSyllabus}`, icon: KeyRound, items: allPosts.filter((p) => p.category === "answer_key" || p.category === "syllabus") },
        ].map((board) => (
          <div className="tayari-board" key={board.key}>
            <div className="tayari-board-head">
              <h3><board.icon size={14} /> {board.title}</h3>
              <span className="tabular-nums">{board.items.length}</span>
            </div>
            <div className="tayari-board-list">
              {board.items.slice(0, 4).map((p) => (
                <Link key={p.id} href={`/latest-job-updates/${p.slug}`} prefetch={false} className="tayari-board-link">
                  <span className="tayari-board-copy">
                    <span className="tayari-board-title">{lang === "hi" ? p.titleHi : p.titleEn}</span>
                    <small>{lang === "hi" ? p.organizationHi : p.organizationEn} · {p.vacancies}</small>
                  </span>
                  <span className="tayari-status">{(lang === "hi" ? p.statusBadgeHi : p.statusBadgeEn) || p.applyDeadline}</span>
                </Link>
              ))}
            </div>
          </div>
        ))}
      </section>

      {!isAdFree && <AdBanner label={t.adLabel} title={t.adBannerTitle} body={t.adBannerBody} cta={t.removeAdsCta} />}

      <section className="newsletter-box">
        <div>
          <span className="newsletter-eyebrow"><Mail size={14} /> ALLINDIAMOCKTEST WEEKLY ALERTS</span>
          <h2>{t.newsletterCardTitle}</h2>
          <p>{t.newsletterCardDesc}</p>
        </div>
        <form
          className="newsletter-form"
          onSubmit={(e) => {
            e.preventDefault();
            onSubscribeNewsletter();
          }}
        >
          <div className="newsletter-input-row">
            <input
              type="email"
              required
              placeholder={t.newsletterEmailPlaceholder}
              value={newsletterEmail}
              onChange={(e) => setNewsletterEmail(e.target.value)}
            />
            <button type="submit" className="btn btn-white btn-sm" disabled={busy}>
              {(subscribedLocal || newsletterInfo?.subscribed) ? <><Check size={14} /> {t.subscribedDone}</> : t.subscribeSubmit}
            </button>
          </div>
          <div className="newsletter-langs">
            <span>{t.newsletterLangLabel}:</span>
            <button type="button" className={newsletterLang === "en" ? "selected" : ""} onClick={() => setNewsletterLang("en")}>{t.langEn}</button>
            <button type="button" className={newsletterLang === "hi" ? "selected" : ""} onClick={() => setNewsletterLang("hi")}>{t.langHi}</button>
            <button type="button" className={newsletterLang === "both" ? "selected" : ""} onClick={() => setNewsletterLang("both")}>{t.langBoth}</button>
          </div>
          <div className="newsletter-meta tabular-nums">
            <Users size={13} />
            <span>{1420 + (newsletterInfo?.subscribers ?? 0)} {t.subscribersCountSuffix}</span>
          </div>
        </form>
      </section>

      <div className="updates-toolbar">
        <div className="updates-tabs" role="tablist" aria-label="Exam update categories">
          <button type="button" className={`updates-tab ${postFilter === "all" ? "active" : ""}`} onClick={() => setPostFilter("all")}>{t.filterAll}</button>
          <button type="button" className={`updates-tab ${postFilter === "latest_jobs" ? "active" : ""}`} onClick={() => setPostFilter("latest_jobs")}>{t.filterLatestJobs}</button>
          <button type="button" className={`updates-tab ${postFilter === "admit_card" ? "active" : ""}`} onClick={() => setPostFilter("admit_card")}>{t.filterAdmitCard}</button>
          <button type="button" className={`updates-tab ${postFilter === "result" ? "active" : ""}`} onClick={() => setPostFilter("result")}>{t.filterResult}</button>
          <button type="button" className={`updates-tab ${postFilter === "answer_key" ? "active" : ""}`} onClick={() => setPostFilter("answer_key")}>{t.filterAnswerKey}</button>
          <button type="button" className={`updates-tab ${postFilter === "syllabus" ? "active" : ""}`} onClick={() => setPostFilter("syllabus")}>{t.filterSyllabus}</button>
        </div>
        <div className="explore-search">
          <Search size={18} />
          <input placeholder={t.searchUpdatesPlaceholder} value={postSearch} onChange={(e) => setPostSearch(e.target.value)} />
        </div>
      </div>

      {filteredPosts.length ? (
        <div className="updates-grid">
          {filteredPosts.map((p) => {
            const tag = postCategoryTag(p.category);
            const statusLabel = lang === "hi" ? p.statusBadgeHi : p.statusBadgeEn;
            const examTarget = resolveExamTarget(p.examId);
            return (
              <article className="card update-card" key={p.id}>
                <div className="update-card-top">
                  <span className={`tag ${tag.cls}`}>{statusLabel || tag.label}</span>
                  <span className="update-org">{lang === "hi" ? p.organizationHi : p.organizationEn}</span>
                </div>
                <h3>{lang === "hi" ? p.titleHi : p.titleEn}</h3>
                <p className="update-summary">{lang === "hi" ? p.summaryHi : p.summaryEn}</p>
                <div className="update-meta-grid tabular-nums">
                  <div className="update-meta-item"><small>{t.vacanciesLabel}</small><strong>{p.vacancies}</strong></div>
                  <div className="update-meta-item"><small>{t.deadlineLabel}</small><strong>{p.applyDeadline}</strong></div>
                  <div className="update-meta-item update-meta-item-wide"><small>{t.examDateLabel}</small><strong>{p.examDateLabel}</strong></div>
                </div>
                <div className="update-card-footer">
                  <Link href={`/latest-job-updates/${p.slug}`} prefetch={false} className="btn btn-primary btn-sm update-card-read">
                    {t.readFullGuide} <ArrowRight size={14} />
                  </Link>
                  <div className="update-card-actions">
                    {examTarget && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm update-action-practice"
                        disabled={busy}
                        onClick={() =>
                          onStartExamPractice ? onStartExamPractice(examTarget.exam) : openConfig(examTarget.exam.id)
                        }
                      >
                        <Play size={13} /> <span className="btn-truncate">{t.startExamPracticeBtn}: {examTarget.exam.name}</span>
                      </button>
                    )}
                    {examTarget && (
                      <Link href={examTarget.href} prefetch={false} className="btn btn-outline btn-sm">
                        <BookOpen size={13} /> {t.goToExamBtn}
                      </Link>
                    )}
                    {!examTarget && p.examId && (
                      <button type="button" className="btn btn-outline btn-sm update-action-practice" onClick={() => openConfig(p.examId ?? "")}>
                        <Play size={13} /> {t.practiceExamCta}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      aria-label={`${t.sharePost}: ${lang === "hi" ? p.titleHi : p.titleEn}`}
                      onClick={() => void sharePost(p)}
                    >
                      <Share2 size={13} /> {t.sharePost}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <Empty text={lang === "hi" ? "कोई परीक्षा समाचार नहीं मिला।" : "No exam updates matched your filter."} />
      )}
    </div>
  );
}
