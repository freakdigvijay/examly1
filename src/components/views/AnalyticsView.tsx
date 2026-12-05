"use client";

import {
  ArrowRight,
  Brain,
  CheckCircle2,
  Clock3,
  Crown,
  Flame,
  Lock,
  Sparkles,
  Trophy,
} from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { AccuracyDonutChart, PerformanceAreaChart, TopperComparisonChart, type AreaChartPoint, type TopperPoint } from "../Charts";
import { AdBanner, PageHeading, StatCard } from "../SharedUi";
import { mins, type AiQuota, type AiStudyPlan, type Attempt, type Dict } from "../types";

export default function AnalyticsView({
  t,
  lang,
  isAdFree,
  isPaidMember,
  stats,
  completed,
  chartShown,
  subjectChart,
  topperSpeedCompare,
  simulatedPercentile,
  simulatedAir,
  aiQuota,
  aiStudyPlan,
  aiStudyPlanLoading,
  generateAiStudyRoadmap,
  openUpgradeModal,
  openConfig,
  onPracticeTopic,
}: {
  t: Dict;
  lang: Lang;
  isAdFree: boolean;
  isPaidMember: boolean;
  stats: {
    totalTests: number;
    totalQuestions: number;
    accuracy: number;
    averageScore: number;
    studyMinutes: number;
    streak: number;
  };
  completed: Attempt[];
  chartShown: AreaChartPoint[];
  subjectChart: Array<{ name: string; score: number; topper: number }>;
  topperSpeedCompare: TopperPoint[];
  simulatedPercentile: number;
  simulatedAir: number;
  aiQuota: AiQuota;
  aiStudyPlan: AiStudyPlan | null;
  aiStudyPlanLoading: boolean;
  generateAiStudyRoadmap: () => Promise<void>;
  openUpgradeModal: (feature: string, benefit: string) => void;
  openConfig: (examId?: string, mode?: string, source?: string) => void;
  onPracticeTopic: (topic: string) => void;
}) {
  const totalCorrect = completed.reduce((n, a) => n + (a.correct ?? 0), 0);
  const totalIncorrect = completed.reduce((n, a) => n + (a.incorrect ?? 0), 0);

  return (
    <>
      <PageHeading eyebrow={t.analyticsEyebrow} title={t.analyticsTitle} desc={t.analyticsDesc} />
      {!isAdFree && <AdBanner label={t.adLabel} title={t.adBannerTitle} body={t.adBannerBody} cta={t.removeAdsCta} />}

      {!isPaidMember ? (
        <section className="card pro-lock-banner pro-gate-card">
          <div className="pro-lock-left">
            <span className="tiny-icon purple"><Lock size={22} /></span>
            <div>
              <span className="tag warning">PRO MEMBERS ONLY</span>
              <h2>{lang === "hi" ? "पूर्ण प्रदर्शन विश्लेषण और AI स्टडी प्लान अनलॉक करें" : "Performance Analytics & AI Study Plan — Pro Only"}</h2>
              <p>
                {lang === "hi"
                  ? "फ्री प्लान में एनालिटिक्स लॉक है। स्कोर प्रोग्रेशन चार्ट, सटीकता विश्लेषण, विषय-वार बेंचमार्क, ऑल-इंडिया पर्सेंटाइल सिम्युलेटर और AI स्टडी प्लान पाने के लिए प्रो अपग्रेड करें।"
                  : "Detailed performance analytics are reserved for Pro members. Upgrade from ₹29/month to unlock score progression graphs, accuracy breakdown, subject benchmarks, All-India Percentile Simulator, and personalized 7-day AI Study Plans."}
              </p>
              <div className="pro-gate-bullets">
                <span><CheckCircle2 size={14} /> {lang === "hi" ? "स्कोर प्रोग्रेशन व सटीकता चार्ट" : "Score progression & accuracy charts"}</span>
                <span><CheckCircle2 size={14} /> {lang === "hi" ? "टॉपर स्पीड तुलना व AIR सिम्युलेटर" : "Topper speed & All-India Rank simulator"}</span>
                <span><CheckCircle2 size={14} /> {lang === "hi" ? "7-दिवसीय AI स्टडी रोडमैप" : "Personalized 7-day AI revision roadmap"}</span>
              </div>
            </div>
          </div>
          <div className="pro-gate-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => openUpgradeModal(
                lang === "hi" ? "प्रो परफॉर्मेंस एनालिटिक्स" : "Pro Performance Analytics & AI Study Plan",
                lang === "hi"
                  ? "स्कोर ट्रेंड, विषय-वार सटीकता, ऑल-इंडिया पर्सेंटाइल और AI स्टडी प्लान अनलॉक करें।"
                  : "Unlock score trends, subject-wise benchmarks, All-India Percentile ranking, Time-per-question vs Topper average, and 7-day AI Study Plans."
              )}
            >
              <Crown size={15} /> {t.upgradeCta}
            </button>
          </div>
        </section>
      ) : (
        <>
          <div className="stat-grid">
            <StatCard icon={Trophy} label={t.avgScore} value={`${stats.averageScore}%`} note={t.statAccuracyNote} color="purple" />
            <StatCard icon={CheckCircle2} label={t.accuracyRate} value={`${stats.accuracy}%`} note={t.correctAnswers} color="green" />
            <StatCard icon={Flame} label={t.currentStreak} value={`${stats.streak} ${t.days}`} note={t.keepShowingUp} color="orange" />
            <StatCard icon={Clock3} label={t.studyTime} value={mins(stats.studyMinutes, lang)} note={t.totalInvested} color="blue" />
          </div>

          <div className="percentile-grid">
            <section className="card percentile-card">
              <span className="eyebrow">ALL-INDIA PERCENTILE SIMULATOR</span>
              <div className="percentile-score tabular-nums">
                <strong>{simulatedPercentile}%ile</strong>
                <span>Est. AIR #{simulatedAir.toLocaleString("en-IN")} / 1,00,000</span>
              </div>
              <p>{lang === "hi" ? "आपकी सटीकता, गति और निगेटिव मार्किंग नियंत्रण के आधार पर अनुमानित रैंक।" : "Simulated against 1,00,000+ SSC, Banking & RRB aspirants based on your accuracy and test consistency."}</p>
            </section>
            <section className="card analytics-chart-card">
              <div className="card-heading">
                <div>
                  <h2>{lang === "hi" ? "प्रति प्रश्न समय बनाम टॉपर औसत (सेकंड)" : "Time-Spent Per Question vs. Topper Average (sec)"}</h2>
                  <p>{lang === "hi" ? "प्रत्येक विषय में अपनी गति की तुलना शीर्ष 1% से करें" : "Lower is faster — compare your pacing against top-1% toppers"}</p>
                </div>
              </div>
              <div className="analytics-chart">
                <TopperComparisonChart
                  data={topperSpeedCompare}
                  youLabel={lang === "hi" ? "आपका समय (s)" : "Your Avg (s)"}
                  topperLabel={lang === "hi" ? "टॉपर औसत (s)" : "Topper Avg (s)"}
                />
              </div>
            </section>
          </div>

          <section className="card ai-plan-card">
            <div className="card-heading">
              <div>
                <span className="tag info"><Brain size={12} /> AI STUDY PLAN · {aiQuota.remaining}/{aiQuota.limit} left today</span>
                <h2>{lang === "hi" ? "व्यक्तिगत AI स्टडी प्लान और रिवीजन रोडमैप" : "Personalized AI Study Plan Based on Your Mistakes"}</h2>
                <p>{lang === "hi" ? "आपके गलत उत्तरों और कमजोर विषयों के आधार पर 7-दिवसीय रोडमैप।" : "Analyzes your Mistake Notebook and accuracy to prescribe exact daily revision targets."}</p>
              </div>
              <button type="button" className="btn btn-primary btn-sm" disabled={aiStudyPlanLoading} onClick={() => void generateAiStudyRoadmap()}>
                <Sparkles size={14} /> {aiStudyPlanLoading ? (lang === "hi" ? "तैयार हो रहा है..." : "Generating Plan...") : (lang === "hi" ? "AI स्टडी प्लान बनाएं" : "Generate AI Study Plan")}
              </button>
            </div>
            {aiStudyPlan && (
              <div className="ai-plan-body">
                <div className="ai-plan-headline">
                  <strong>{aiStudyPlan.headline}</strong>
                  <p>{aiStudyPlan.summary}</p>
                </div>
                <div className="ai-priority-grid">
                  {aiStudyPlan.priorityTopics.map((pt, idx) => (
                    <div className="ai-priority-item" key={idx}>
                      <div className="ai-priority-top">
                        <strong>{pt.topic}</strong>
                        <span className="tag warning tabular-nums">{pt.dailyMinutes} min/day · {pt.targetAccuracy}% target</span>
                      </div>
                      <p>{pt.reason}</p>
                      <button type="button" className="link-button" onClick={() => onPracticeTopic(pt.topic)}>
                        {t.practiceNow} <ArrowRight size={14} />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="ai-schedule-strip">
                  {aiStudyPlan.weeklySchedule.map((d, idx) => (
                    <div className="ai-day-box" key={idx}>
                      <small>{d.day}</small>
                      <strong>{d.focus}</strong>
                      <span>{d.task}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </>
      )}

      <div className="dashboard-grid analytics-grid">
        <div className="card analytics-chart-card">
          <div className="card-heading"><div><h2>{t.scoreProgression}</h2><p>{t.scoreProgressionSub}</p></div></div>
          <div className="analytics-chart">
            <PerformanceAreaChart data={chartShown} scoreLabel={t.score} height={235} />
          </div>
        </div>
        <div className="card insight-card">
          <div className="card-heading"><div><h2>{t.atAGlance}</h2><p>{t.answerBreakdown}</p></div></div>
          <AccuracyDonutChart
            correct={totalCorrect || 1}
            incorrect={totalIncorrect || (totalCorrect ? 0 : 1)}
            accuracyPct={stats.accuracy}
            accuracyLabel={t.accuracy}
          />
          <div className="insight-legend"><span><i className="legend-dot blue" />{t.correct}</span><span><i className="legend-dot" />{t.incorrect}</span></div>
        </div>
      </div>

      <div className="card subject-card">
        <div className="card-heading"><div><h2>{t.subjectPerformance}</h2><p>{t.subjectPerformanceSub}</p></div></div>
        <div className="subject-bars">
          {subjectChart.map((s) => (
            <div key={s.name} className="subject-bar">
              <div><strong>{s.name}</strong><span className="tabular-nums">{s.score}%</span></div>
              <div className="bar-track"><i style={{ width: `${s.score}%` }} /></div>
            </div>
          ))}
        </div>
        <div className="recommendation">
          <Sparkles size={19} />
          <span><strong>{t.nextStepLabel}</strong> {t.nextStepText}</span>
          <button onClick={() => openConfig()}>{t.practiceNow} <ArrowRight size={15} /></button>
        </div>
      </div>
    </>
  );
}
