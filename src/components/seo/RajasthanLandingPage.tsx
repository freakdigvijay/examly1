import Link from "next/link";
import { ArrowRight, BookOpen, CheckCircle2, ChevronRight, Clock, FileText, GraduationCap, HelpCircle, Layers, ShieldCheck, Sparkles, Target } from "lucide-react";
import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildOrganizationJsonLd,
  buildQuizJsonLd,
  buildWebPageJsonLd,
  buildWebsiteJsonLd,
  getSiteUrl,
} from "@/lib/seo";
import {
  RAJASTHAN_EXAM_CONFIGS,
  RAJASTHAN_HUB_SLUG,
  type RajasthanLandingData,
} from "@/lib/rajasthan-seo";

function buildPracticeLaunchUrl(params: {
  mockTestId?: string;
  examId?: string;
  subjectId?: string;
  mode?: "mock" | "practice" | "subject";
  lang?: "Bilingual" | "Hindi" | "English";
}) {
  const qs = new URLSearchParams();
  qs.set("autoOpen", "1");
  if (params.mockTestId) qs.set("mockTestId", params.mockTestId);
  if (params.examId) qs.set("examId", params.examId);
  if (params.subjectId) qs.set("subjectId", params.subjectId);
  if (params.mode) qs.set("mode", params.mode);
  if (params.lang) qs.set("lang", params.lang);
  return `/practice?${qs.toString()}`;
}

export default function RajasthanLandingPage({ data }: { data: RajasthanLandingData }) {
  const { config, matchedMockTests, matchedCatalogExams, matchedUpdates, totalMappedQuestions, relatedConfigs } = data;
  const siteUrl = getSiteUrl();
  const primaryExam = matchedCatalogExams[0];
  const preferredSubject =
    primaryExam?.subjects.find((s) =>
      config.preferredSubjectNames.some((pref) => s.name.toLowerCase().includes(pref.toLowerCase()))
    ) ?? primaryExam?.subjects[0];

  const primaryStartUrl =
    matchedMockTests[0]
      ? buildPracticeLaunchUrl({
          mockTestId: matchedMockTests[0].id,
          examId: matchedMockTests[0].examId ?? primaryExam?.id,
          mode: "mock",
          lang: config.preferredPracticeLang,
        })
      : buildPracticeLaunchUrl({
          examId: primaryExam?.id,
          subjectId: preferredSubject?.id,
          mode: preferredSubject ? "subject" : "mock",
          lang: config.preferredPracticeLang,
        });

  const breadcrumbs = config.isHub
    ? [
        { name: "Home", path: "/" },
        { name: config.breadcrumbLabel, path: `/${config.slug}` },
      ]
    : [
        { name: "Home", path: "/" },
        { name: "Rajasthan Free Mock Test", path: `/${RAJASTHAN_HUB_SLUG}` },
        { name: config.breadcrumbLabel, path: `/${config.slug}` },
      ];

  const graphNodes: Array<Record<string, unknown>> = [
    buildOrganizationJsonLd(siteUrl),
    buildWebsiteJsonLd(siteUrl),
    buildBreadcrumbJsonLd(breadcrumbs, siteUrl),
    buildWebPageJsonLd(
      {
        title: config.seoTitle,
        description: config.metaDescription,
        path: `/${config.slug}`,
      },
      siteUrl
    ),
    buildFaqJsonLd(config.faqs),
  ];

  // Emit Quiz schema only when backed by real active question tracks or mock tests on the platform
  if (matchedMockTests.length > 0 || totalMappedQuestions > 0) {
    graphNodes.push(
      buildQuizJsonLd(
        {
          name: config.h1,
          description: config.metaDescription,
          path: `/${config.slug}`,
          educationalAlignment: config.primaryKeyword,
          hasPart: config.sampleQas.slice(0, 3).map((qa) => ({
            name: qa.questionEn,
            text: qa.questionEn,
          })),
        },
        siteUrl
      )
    );
  }

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": graphNodes,
  };

  const categoryExamPages = RAJASTHAN_EXAM_CONFIGS.filter((c) => !c.isHub);

  return (
    <div className="rj-shell">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />

      <header className="rj-header">
        <div className="rj-container rj-header-inner">
          <Link href="/" className="rj-brand" aria-label="AllIndiamocktest Home">
            <span className="brand-icon" aria-hidden="true">
              <GraduationCap size={19} />
            </span>
            <span>
              AllIndia<span className="brand-dot">mocktest</span>
            </span>
          </Link>

          <nav className="rj-top-nav" aria-label="Primary site navigation">
            <Link href="/">Home</Link>
            <Link href="/exams">All Exams</Link>
            <Link href="/practice">Practice Zone</Link>
            <Link href="/latest-job-updates">Exam Updates</Link>
            <Link href={`/${RAJASTHAN_HUB_SLUG}`} className={config.isHub ? "active" : ""}>
              Rajasthan Tests
            </Link>
          </nav>

          <Link href={primaryStartUrl} className="btn btn-primary btn-sm">
            Start Free Test <ArrowRight size={15} />
          </Link>
        </div>
      </header>

      <main className="rj-container rj-main">
        <nav className="rj-breadcrumb" aria-label="Breadcrumb">
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <span key={crumb.path} className="rj-crumb-item">
                {idx > 0 && <ChevronRight size={13} aria-hidden="true" />}
                {isLast ? (
                  <span aria-current="page">{crumb.name}</span>
                ) : (
                  <Link href={crumb.path}>{crumb.name}</Link>
                )}
              </span>
            );
          })}
        </nav>

        <section className="rj-hero card">
          <div className="rj-hero-copy">
            <div className="heading-eyebrow">
              <span className="eyebrow-line" aria-hidden="true" />
              <span>{config.eyebrow}</span>
            </div>
            <h1>{config.h1}</h1>
            <p className="rj-hero-hi" lang="hi">
              {config.h1Hi}
            </p>
            <p className="rj-hero-desc">{config.metaDescription}</p>

            <div className="rj-cta-row">
              <Link href={primaryStartUrl} className="btn btn-primary">
                <Target size={16} />
                {config.slug === "rajasthan-gk-quiz-in-hindi"
                  ? "Start Hindi GK Quiz"
                  : "Start Free Online Test"}
              </Link>
              <Link href="/practice" className="btn btn-outline">
                Open Custom Test Builder
              </Link>
              {!config.isHub && (
                <Link href={`/${RAJASTHAN_HUB_SLUG}`} className="btn btn-outline">
                  All Rajasthan Exams Hub
                </Link>
              )}
            </div>
          </div>

          <aside className="rj-hero-meta" aria-label="Exam quick overview">
            {config.examHighlights.map((item) => (
              <div key={item.label} className="rj-highlight-box">
                <small>{item.label}</small>
                <strong>{item.value}</strong>
              </div>
            ))}
          </aside>
        </section>

        <section className="rj-section" aria-labelledby="intro-heading">
          <h2 id="intro-heading">
            {config.isHub
              ? "Introduction to Rajasthan Government Exam Preparation"
              : `${config.shortLabel} Overview & Free Preparation`}
          </h2>
          <div className="rj-prose card">
            {config.introEn.map((para, idx) => (
              <p key={idx}>{para}</p>
            ))}
          </div>
        </section>

        <section className="rj-section" aria-labelledby="live-tests-heading">
          <div className="rj-section-head">
            <div>
              <h2 id="live-tests-heading">Available Free Mock Tests &amp; Live Practice Tracks</h2>
              <p>
                Directly connected to AllIndiamocktest&apos;s bilingual test engine with real active questions,
                timer, negative marking, and explanations.
              </p>
            </div>
            <Link href="/practice" className="link-button">
              Custom Practice Zone <ArrowRight size={15} />
            </Link>
          </div>

          {matchedMockTests.length > 0 ? (
            <div className="rj-card-grid">
              {matchedMockTests.map((mt) => (
                <article key={mt.id} className="rj-test-card card">
                  <div className="rj-test-top">
                    <span className="tag success">Free Published Mock</span>
                    <span className="rj-test-meta">
                      <Clock size={13} aria-hidden="true" /> {mt.defaultDuration} mins
                    </span>
                  </div>
                  <h3>{mt.title}</h3>
                  <p>
                    {mt.description ||
                      `${mt.questionCount} bilingual questions with ${mt.negativeMarking ? `${mt.negativeMarkRatio} negative marking` : "no negative marking"}.`}
                  </p>
                  <div className="rj-test-footer">
                    <span>{mt.questionCount} Questions</span>
                    <Link
                      href={buildPracticeLaunchUrl({
                        mockTestId: mt.id,
                        examId: mt.examId ?? undefined,
                        mode: "mock",
                        lang: config.preferredPracticeLang,
                      })}
                      className="btn btn-primary btn-sm"
                    >
                      Start Test <ArrowRight size={14} />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="rj-notice-box card">
              <Sparkles size={18} aria-hidden="true" />
              <div>
                <strong>
                  No standalone preset mock paper is currently published for {config.breadcrumbLabel}.
                </strong>
                <p>
                  Instead of listing placeholder or fake tests, you can immediately practice from our real
                  active State PSC and Police question tracks below (or configure a custom timed set in the
                  Practice Zone).
                </p>
              </div>
            </div>
          )}

          {matchedCatalogExams.length > 0 && (
            <div className="rj-track-grid">
              {matchedCatalogExams.map((ex) => (
                <article key={ex.id} className="rj-track-card card">
                  <div className="rj-track-head">
                    <div>
                      <span className="exam-category">{ex.category}</span>
                      <h3>{ex.name} Active Question Track</h3>
                    </div>
                    <span className="tag neutral">
                      {ex.questionCount > 0 ? `${ex.questionCount} Live Qs` : "Practice Track"}
                    </span>
                  </div>
                  <p>{ex.description || "Bilingual mock and subject practice track."}</p>

                  <div className="rj-subject-list">
                    {ex.subjects.map((sub) => (
                      <Link
                        key={sub.id}
                        href={buildPracticeLaunchUrl({
                          examId: ex.id,
                          subjectId: sub.id,
                          mode: "subject",
                          lang: config.preferredPracticeLang,
                        })}
                        className="rj-subject-chip"
                      >
                        <span>{sub.name}</span>
                        {sub.questionCount > 0 && <small>{sub.questionCount} Qs</small>}
                      </Link>
                    ))}
                  </div>

                  <div className="rj-track-actions">
                    <Link
                      href={buildPracticeLaunchUrl({
                        examId: ex.id,
                        mode: "mock",
                        lang: config.preferredPracticeLang,
                      })}
                      className="btn btn-primary btn-sm"
                    >
                      Launch {ex.name} Mock <ArrowRight size={14} />
                    </Link>
                    <Link href={`/exams/${ex.slug}`} className="btn btn-outline btn-sm">
                      Syllabus &amp; Exam Details
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {config.isHub && (
          <section className="rj-section" aria-labelledby="categories-heading">
            <div className="rj-section-head">
              <div>
                <h2 id="categories-heading">Exam-Wise Rajasthan Mock Test Categories</h2>
                <p>
                  Choose your target RPSC, RSSB (RSMSSB), or Rajasthan Police examination page for focused
                  practice and syllabus insights.
                </p>
              </div>
            </div>
            <div className="rj-category-grid">
              {categoryExamPages.map((examPage) => (
                <Link key={examPage.slug} href={`/${examPage.slug}`} className="rj-category-card card">
                  <div className="rj-category-icon">
                    <Layers size={18} aria-hidden="true" />
                  </div>
                  <h3>{examPage.shortLabel}</h3>
                  <p>{examPage.metaDescription}</p>
                  <span className="rj-category-cta">
                    Open Practice Page <ArrowRight size={14} />
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="rj-section" aria-labelledby="hindi-heading" lang="hi">
          <h2 id="hindi-heading">{config.hindiSectionTitle}</h2>
          <div className="rj-prose card rj-hindi-box">
            {config.introHi.map((para, idx) => (
              <p key={idx}>{para}</p>
            ))}
            <p>{config.hindiParagraph}</p>
            <div className="rj-hindi-cta">
              <Link
                href={buildPracticeLaunchUrl({
                  examId: primaryExam?.id,
                  subjectId: preferredSubject?.id,
                  mode: "subject",
                  lang: "Hindi",
                })}
                className="btn btn-primary btn-sm"
              >
                हिंदी माध्यम टेस्ट शुरू करें <ArrowRight size={14} />
              </Link>
              <Link href="/rajasthan-gk-quiz-in-hindi" className="btn btn-outline btn-sm">
                राजस्थान जीके क्विज (Hindi)
              </Link>
            </div>
          </div>
        </section>

        <section className="rj-section" aria-labelledby="pyq-heading">
          <h2 id="pyq-heading">Previous Year Question Paper &amp; Syllabus Focus Areas</h2>
          <div className="rj-focus-grid">
            {config.pyqFocusTopics.map((topic) => (
              <article key={topic.title} className="rj-focus-card card">
                <h3>
                  <BookOpen size={16} aria-hidden="true" /> {topic.title}
                </h3>
                <p>{topic.detail}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="rj-section" aria-labelledby="qa-heading">
          <div className="rj-section-head">
            <div>
              <h2 id="qa-heading">Rajasthan GK Practice Questions &amp; Answers (Bilingual)</h2>
              <p>
                Review high-yield Rajasthan GK questions in English &amp; Hindi with clear explanations
                before starting your timed test.
              </p>
            </div>
          </div>
          <div className="rj-qa-list">
            {config.sampleQas.map((qa, idx) => (
              <details key={idx} className="rj-qa-item card" open={idx === 0}>
                <summary className="rj-qa-summary">
                  <span>
                    <strong>Q{idx + 1}.</strong> {qa.questionEn}
                    <span className="rj-qa-hi" lang="hi">
                      {qa.questionHi}
                    </span>
                  </span>
                </summary>
                <div className="rj-qa-body">
                  <p className="rj-qa-answer">
                    <CheckCircle2 size={15} aria-hidden="true" />
                    <span>
                      <strong>Answer:</strong> {qa.answerEn} ({qa.answerHi})
                    </span>
                  </p>
                  <p>{qa.explanationEn}</p>
                  <p lang="hi" className="rj-qa-exp-hi">
                    {qa.explanationHi}
                  </p>
                </div>
              </details>
            ))}
          </div>
        </section>

        {matchedUpdates.length > 0 && (
          <section className="rj-section" aria-labelledby="updates-heading">
            <div className="rj-section-head">
              <div>
                <h2 id="updates-heading">Rajasthan Exam Updates, Admit Cards &amp; Vacancies</h2>
                <p>Latest official recruitment boards, syllabus patterns, and exam dates.</p>
              </div>
              <Link href="/latest-job-updates" className="link-button">
                All Exam Updates <ArrowRight size={15} />
              </Link>
            </div>
            <div className="rj-update-grid">
              {matchedUpdates.map((post) => (
                <article key={post.id} className="rj-update-card card">
                  <div className="rj-update-top">
                    <span className="tag neutral">{post.organizationEn}</span>
                    <span>{post.examDateLabel}</span>
                  </div>
                  <h3>{post.titleEn}</h3>
                  <p>{post.summaryEn}</p>
                  <div className="rj-update-foot">
                    <span>
                      <FileText size={13} aria-hidden="true" /> {post.vacancies}
                    </span>
                    <Link href={`/latest-job-updates/${post.slug}`} className="link-button">
                      View Details &amp; Syllabus <ArrowRight size={14} />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        <section className="rj-section" aria-labelledby="links-heading">
          <h2 id="links-heading">Related Rajasthan &amp; Competitive Practice Links</h2>
          <div className="rj-links-card card">
            <ul className="rj-link-list">
              <li>
                <Link href={`/${RAJASTHAN_HUB_SLUG}`}>Rajasthan Free Mock Test Hub</Link>
              </li>
              <li>
                <Link href="/rajasthan-gk-online-test">Rajasthan GK Online Test</Link>
              </li>
              <li>
                <Link href="/rajasthan-gk-quiz-in-hindi">Rajasthan GK Quiz in Hindi</Link>
              </li>
              {relatedConfigs.map((rel) => (
                <li key={rel.slug}>
                  <Link href={`/${rel.slug}`}>{rel.shortLabel}</Link>
                </li>
              ))}
              <li>
                <Link href="/exams/state-psc">State PSC Syllabus &amp; Prep</Link>
              </li>
              <li>
                <Link href="/exams/police-recruitment">Police Recruitment Mock Track</Link>
              </li>
              <li>
                <Link href="/latest-job-updates">Latest Exam Updates &amp; Admit Cards</Link>
              </li>
              <li>
                <Link href="/practice">Custom Bilingual Practice Zone</Link>
              </li>
            </ul>
          </div>
        </section>

        <section className="rj-section" aria-labelledby="faq-heading">
          <h2 id="faq-heading">Frequently Asked Questions</h2>
          <div className="rj-faq-list">
            {config.faqs.map((faq, idx) => (
              <details key={idx} className="rj-faq-item card" open={idx === 0}>
                <summary>
                  <HelpCircle size={15} aria-hidden="true" />
                  <span>{faq.question}</span>
                </summary>
                <p>{faq.answer}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="rj-footer">
        <div className="rj-container rj-footer-inner">
          <div>
            <strong>AllIndiamocktest</strong>
            <span>Free Bilingual Government Exam Mock Tests &amp; Exam Updates</span>
          </div>
          <nav className="rj-footer-links" aria-label="Footer links">
            <Link href="/">Home</Link>
            <Link href={`/${RAJASTHAN_HUB_SLUG}`}>Rajasthan Mock Tests</Link>
            <Link href="/exams">Exams</Link>
            <Link href="/practice">Practice Zone</Link>
            <Link href="/latest-job-updates">Exam Updates</Link>
            <Link href="/membership">Ad-Free Membership</Link>
          </nav>
          <span className="rj-footer-badge">
            <ShieldCheck size={14} aria-hidden="true" /> No Paywall Practice
          </span>
        </div>
      </footer>
    </div>
  );
}
