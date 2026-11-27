"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { AreaChart, Area, CartesianGrid, XAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { LayoutDashboard, BookOpen, ClipboardList, BarChart3, Bookmark, Settings, GraduationCap, Search, Bell, ChevronDown, ChevronRight, Plus, ArrowUpRight, ArrowRight, Clock3, Target, Flame, CheckCircle2, CircleHelp, Play, CalendarDays, TrendingUp, Sparkles, Menu, X, LogOut, Moon, Sun, Shield, Users, Database, Layers3, FileText, Landmark, Building2, TrainFront, LockKeyhole, Mail, Eye, EyeOff, ChevronLeft, Flag, RotateCcw, Download, Filter, SlidersHorizontal, Zap, Trophy, Check, AlertCircle, UserRound, Camera, Trash2, Pencil, Save, Lightbulb, Maximize2, Newspaper, Languages, CalendarClock, Briefcase, ListChecks, Share2 } from "lucide-react";
import { dict, type Lang } from "@/lib/i18n";
import type { ExamDateItem, VacancyRow, SyllabusSection } from "@/db/schema";

type User = { id: string; name: string; email: string; mobile: string | null; avatar: string | null; role: string; theme?: "light" | "dark" };
type Exam = { id: string; name: string; category: string; description: string | null; icon: string; color: string; active: boolean };
type Subject = { id: string; examId: string; name: string };
type Topic = { id: string; subjectId: string; name: string };
type Question = {
  id: string;
  examId: string;
  subjectId: string;
  topicId: string | null;
  text: string;
  textHi?: string | null;
  image?: string | null;
  options: string[];
  optionsHi?: string[] | null;
  difficulty: string;
  marks: number;
  negativeMarks: number;
  language: string;
  type: string;
  correctAnswers?: number[];
  explanation?: string;
  explanationHi?: string | null;
};
type Response = { selected: number[]; review: boolean; time: number };
type Attempt = { id: string; examId: string | null; title: string; mode: string; status: string; questionIds: string[]; responses: Record<string, Response>; duration: number; score: number | null; maxScore: number | null; correct: number | null; incorrect: number | null; timeSpent: number; startedAt: string; completedAt: string | null };
type BookmarkItem = { id: string; questionId: string; note: string | null; collection: string };
type ExamPost = {
  id: string;
  examId: string | null;
  category: string;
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
  applyDeadline: string;
  examDateLabel: string;
  importantDates: ExamDateItem[];
  vacancyBreakdown: VacancyRow[];
  syllabus: SyllabusSection[];
  featured: boolean;
  publishedAt: string;
};
type Data = {
  authOptions?: { google: boolean };
  user: User | null;
  previewUser: User | null;
  exams: Exam[];
  subjects: Subject[];
  topics: Topic[];
  posts: ExamPost[];
  newsletter?: { subscribers: number; subscribed: boolean };
  attempts: Attempt[];
  bookmarks: BookmarkItem[];
  bookmarkQuestions: Question[];
  summary: { totalTests: number; totalQuestions: number; accuracy: number; averageScore: number; studyMinutes: number; streak: number };
  admin: { users: number; questions: Question[]; activeUsers: number } | null;
  counts: { questions: number; users: number };
};

const nav = [
  { key: "Overview" as const, icon: LayoutDashboard },
  { key: "Explore Exams" as const, icon: BookOpen },
  { key: "Practice Zone" as const, icon: Target },
  { key: "Exam Updates" as const, icon: Newspaper },
  { key: "My Tests" as const, icon: ClipboardList },
  { key: "Analytics" as const, icon: BarChart3 },
  { key: "Bookmarks" as const, icon: Bookmark },
];

const modes = [
  { name: "Topic Practice" as const, icon: Layers3, color: "blue" },
  { name: "Full Mock Test" as const, icon: ClipboardList, color: "purple" },
  { name: "Daily Quiz" as const, icon: Zap, color: "orange" },
  { name: "Speed Test" as const, icon: Clock3, color: "teal" },
  { name: "Bookmarked" as const, icon: Bookmark, color: "rose" },
  { name: "Incorrect Questions" as const, icon: RotateCcw, color: "indigo" },
];

const fmtDate = (s: string, lang: Lang) => new Date(s).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-US", { month: "short", day: "numeric", year: "numeric" });
const mins = (n: number, lang: Lang) => {
  if (lang === "hi") return n >= 60 ? `${Math.floor(n / 60)} घं ${n % 60} मि` : `${n} मि`;
  return n >= 60 ? `${Math.floor(n / 60)}h ${n % 60}m` : `${n}m`;
};

export default function ExamlyApp() {
  const [data, setData] = useState<Data | null>(null);
  const [page, setPage] = useState("Overview");
  const [lang, setLang] = useState<Lang>("en");
  const [dark, setDark] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authTab, setAuthTab] = useState<"login" | "register">("login");
  const [authFlow, setAuthFlow] = useState<"login" | "forgot" | "reset">("login");
  const [resetToken, setResetToken] = useState("");
  const [authForm, setAuthForm] = useState({ name: "", email: "", mobile: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [configOpen, setConfigOpen] = useState(false);
  const [config, setConfig] = useState({ examId: "", subjectIds: [] as string[], topicIds: [] as string[], count: 10, difficulty: "Mixed", duration: 20, mode: "practice", source: "all", order: "random", language: "Bilingual", includeBookmarked: false });
  const [testBilingual, setTestBilingual] = useState(true);
  const [activeAttempt, setActiveAttempt] = useState<Attempt | null>(null);
  const [testQuestions, setTestQuestions] = useState<Question[]>([]);
  const [responses, setResponses] = useState<Record<string, Response>>({});
  const [questionIndex, setQuestionIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [result, setResult] = useState<{ attempt: Attempt; questions: Question[] } | null>(null);
  const [adminTab, setAdminTab] = useState("Overview");
  const [adminForm, setAdminForm] = useState({ name: "", category: "SSC Exams", description: "", examId: "", subjectId: "", text: "", textHi: "", options: ["", "", "", ""], optionsHi: ["", "", "", ""], correctAnswer: 0, explanation: "", explanationHi: "", difficulty: "Medium", topicId: "", marks: 1, negativeMarks: 0, id: "" });
  const [postForm, setPostForm] = useState({ examId: "", category: "upcoming", organizationEn: "", organizationHi: "", titleEn: "", titleHi: "", summaryEn: "", summaryHi: "", bodyEn: "", bodyHi: "", vacancies: "", eligibilityEn: "", eligibilityHi: "", applyDeadline: "", examDateLabel: "" });
  const [profile, setProfile] = useState({ name: "", mobile: "", avatar: "", currentPassword: "", newPassword: "" });
  const [noteDraft, setNoteDraft] = useState<Record<string, string>>({});

  // Newsletter / Blog state
  const [postFilter, setPostFilter] = useState<"all" | "upcoming" | "vacancy" | "syllabus">("all");
  const [postSearch, setPostSearch] = useState("");
  const [selectedPost, setSelectedPost] = useState<ExamPost | null>(null);
  const [bilingualReader, setBilingualReader] = useState(false);
  const [newsletterEmail, setNewsletterEmail] = useState("");
  const [newsletterLang, setNewsletterLang] = useState<"en" | "hi" | "both">("both");
  const [subscribedLocal, setSubscribedLocal] = useState(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const t = dict[lang];

  const readStorage = (key: string) => {
    try { return localStorage.getItem(key); } catch { return null; }
  };
  const writeStorage = (key: string, value: string) => {
    try { localStorage.setItem(key, value); } catch {}
  };

  const switchLang = (next: Lang) => {
    setLang(next);
    writeStorage("examly-lang", next);
  };

  const load = useCallback(async () => {
    try {
      setError("");
      const r = await fetch("/api/app", { cache: "no-store" });
      const j = await r.json();
      if (r.ok) {
        setData(j);
        if (j.user) {
          setProfile(p => ({ ...p, name: j.user.name, mobile: j.user.mobile || "", avatar: j.user.avatar || "" }));
          setNewsletterEmail(prev => prev || j.user.email || "");
          if (j.user.theme === "dark" || j.user.theme === "light") {
            const isDark = j.user.theme === "dark";
            setDark(isDark);
            writeStorage("examly-dark", String(isDark));
          }
        }
        const sharedPostId = new URLSearchParams(window.location.search).get("post");
        if (sharedPostId && Array.isArray(j.posts)) {
          const matched = j.posts.find((p: ExamPost) => p.id === sharedPostId);
          if (matched) {
            setSelectedPost(matched);
            setPage("Exam Updates");
          }
        }
      } else setError(j.error || "Unable to load workspace.");
    } catch {
      setError("Unable to connect. Please refresh the page.");
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      const savedDark = readStorage("examly-dark");
      if (savedDark === "true") setDark(true);
      const savedLang = readStorage("examly-lang");
      if (savedLang === "hi" || savedLang === "en") setLang(savedLang);
      void load();
      const code = new URLSearchParams(window.location.search).get("authError");
      if (code) {
        const messages: Record<string, string> = {
          "google-not-configured": "Google sign-in is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, or use email sign-in.",
          "google-denied": "Google sign-in was cancelled.",
          "google-invalid-state": "The Google sign-in session expired. Please try again.",
          "google-email-unverified": "Please use a Google account with a verified email address.",
          "google-failed": "Google sign-in could not be completed. Please try again.",
        };
        setError(messages[code] ?? "Google sign-in failed. Please try again.");
        setAuthOpen(true);
        window.history.replaceState({}, "", "/");
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  async function post(payload: Record<string, unknown>) {
    const r = await fetch("/api/app", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || "Something went wrong");
    return j;
  }

  const toggleDark = () => {
    const nextDark = !dark;
    const nextTheme = nextDark ? "dark" : "light";
    setDark(nextDark);
    writeStorage("examly-dark", String(nextDark));
    if (data?.user) {
      setData(prev => prev && prev.user ? { ...prev, user: { ...prev.user, theme: nextTheme } } : prev);
      void post({ action: "theme", theme: nextTheme })
        .then(res => {
          if (res?.user) {
            setData(prev => prev ? { ...prev, user: res.user } : prev);
          }
        })
        .catch(() => {});
    }
  };

  const sharePost = async (item: ExamPost) => {
    const shareUrl = `${window.location.origin}/?post=${encodeURIComponent(item.id)}`;
    const title = lang === "hi" ? item.titleHi : item.titleEn;
    const text = lang === "hi" ? item.summaryHi : item.summaryEn;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text, url: shareUrl });
        setNotice(t.shareSuccess);
        return;
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
      }
    }
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setNotice(t.shareCopied);
        return;
      }
    } catch {}
    setNotice(shareUrl);
  };

  async function run(fn: () => Promise<void>) {
    setError("");
    setBusy(true);
    try { await fn(); }
    catch (e) { setError(e instanceof Error ? e.message : "Something went wrong"); }
    finally { setBusy(false); }
  }

  const requireLogin = () => {
    if (!data?.user) {
      setAuthOpen(true);
      setError(lang === "hi" ? "अपनी प्रगति सहेजने और अभ्यास शुरू करने के लिए साइन इन करें।" : "Sign in to save your progress and start practicing.");
      return false;
    }
    return true;
  };

  const go = (p: string) => {
    setPage(p);
    setMobileOpen(false);
    setSearch("");
    setError("");
    setResult(null);
    if (p !== "Exam Updates") setSelectedPost(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openConfig = (examId = "", mode = "practice", source = "all") => {
    if (!requireLogin()) return;
    setConfig(c => ({
      ...c,
      examId: examId || c.examId || data?.exams[0]?.id || "",
      subjectIds: [],
      topicIds: [],
      mode,
      source,
      count: source === "bookmarked" || source === "incorrect" ? 10 : mode === "mock" ? 25 : 10,
      duration: mode === "mock" ? 45 : mode === "speed" ? 10 : 20,
      language: lang === "hi" ? "Hindi" : "Bilingual",
    }));
    setConfigOpen(true);
  };

  const submitTest = useCallback(async () => {
    if (!activeAttempt || busy) return;
    setConfirmSubmit(false);
    setBusy(true);
    try {
      const j = await post({ action: "submit", attemptId: activeAttempt.id, responses });
      setResult(j);
      setActiveAttempt(null);
      setPage("Results");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Submission failed");
    } finally {
      setBusy(false);
    }
  }, [activeAttempt, responses, busy, load]);

  useEffect(() => {
    if (!activeAttempt || activeAttempt.duration === 0) return;
    timerRef.current = setInterval(() => setSecondsLeft(s => Math.max(0, s - 1)), 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [activeAttempt]);

  useEffect(() => {
    if (activeAttempt && activeAttempt.duration > 0 && secondsLeft === 0) {
      const timer = setTimeout(() => void submitTest(), 0);
      return () => clearTimeout(timer);
    }
  }, [secondsLeft, activeAttempt, submitTest]);

  useEffect(() => {
    if (!activeAttempt) return;
    const qid = testQuestions[questionIndex]?.id;
    if (!qid) return;
    const tick = setInterval(() => setResponses(prev => ({ ...prev, [qid]: { ...(prev[qid] || { selected: [], review: false, time: 0 }), time: (prev[qid]?.time || 0) + 1 } })), 1000);
    return () => clearInterval(tick);
  }, [activeAttempt, questionIndex, testQuestions]);

  useEffect(() => {
    if (!activeAttempt || confirmSubmit) return;
    const keydown = (e: KeyboardEvent) => {
      if (e.altKey || e.metaKey || e.ctrlKey || ["INPUT", "TEXTAREA", "SELECT"].includes((e.target as HTMLElement)?.tagName)) return;
      if (e.key === "ArrowRight") setQuestionIndex(i => Math.min(testQuestions.length - 1, i + 1));
      if (e.key === "ArrowLeft") setQuestionIndex(i => Math.max(0, i - 1));
      const option = Number(e.key) - 1;
      const q = testQuestions[questionIndex];
      if (q && option >= 0 && option < q.options.length) setResponses(prev => ({ ...prev, [q.id]: { ...(prev[q.id] || { review: false, time: 0 }), selected: [option] } }));
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [activeAttempt, confirmSubmit, questionIndex, testQuestions]);

  const allExams = data?.exams.filter(e => e.active) ?? [];
  const selectedExamSubjects = data?.subjects.filter(s => s.examId === config.examId) ?? [];
  const selectedTopics = data?.topics.filter(t => config.subjectIds.length ? config.subjectIds.includes(t.subjectId) : selectedExamSubjects.some(s => s.id === t.subjectId)) ?? [];
  const filteredExams = allExams.filter(e => `${e.name} ${e.category}`.toLowerCase().includes(search.toLowerCase()));
  const completed = data?.attempts.filter(a => a.status === "completed") ?? [];
  const displayUser = data?.user ?? data?.previewUser;
  const chartData = [...completed].slice(0, 7).reverse().map((a, i) => ({ name: new Date(a.startedAt).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-US", { weekday: "short" }), score: Math.round((a.score ?? 0) / Math.max(1, a.maxScore ?? 1) * 100), tests: i + 1 }));
  const chartShown = chartData.length ? chartData : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(name => ({ name, score: 0, tests: 0 }));
  const subjectChart = [
    { en: "Quantitative", hi: "गणित (Quant)", val: 76 },
    { en: "Reasoning", hi: "तर्कशक्ति", val: 85 },
    { en: "English", hi: "अंग्रेजी", val: 68 },
    { en: "General Awareness", hi: "सामान्य ज्ञान", val: 72 },
  ].map(s => ({ name: lang === "hi" ? s.hi : s.en, score: completed.length ? s.val : 0 }));
  const stats = data?.summary;

  const allPosts = data?.posts ?? [];
  const filteredPosts = allPosts.filter(p => {
    const matchesCat = postFilter === "all" || p.category === postFilter;
    const q = postSearch.trim().toLowerCase();
    const matchesQuery = !q || `${p.titleEn} ${p.titleHi} ${p.organizationEn} ${p.organizationHi} ${p.summaryEn} ${p.summaryHi}`.toLowerCase().includes(q);
    return matchesCat && matchesQuery;
  });

  const qPrimaryText = (q: Question) => lang === "hi" && q.textHi ? q.textHi : q.text;
  const qSecondaryText = (q: Question) => (testBilingual && q.textHi) ? (lang === "hi" ? q.text : q.textHi) : null;
  const optPrimary = (q: Question, idx: number) => (lang === "hi" && q.optionsHi?.[idx]) ? q.optionsHi[idx] : q.options[idx];
  const optSecondary = (q: Question, idx: number) => (testBilingual && q.optionsHi?.[idx] && q.optionsHi[idx] !== q.options[idx]) ? (lang === "hi" ? q.options[idx] : q.optionsHi[idx]) : null;
  const expPrimary = (q: Question) => (lang === "hi" && q.explanationHi) ? q.explanationHi : (q.explanation || "");
  const expSecondary = (q: Question) => (q.explanationHi && q.explanation) ? (lang === "hi" ? q.explanation : q.explanationHi) : null;

  const postCategoryTag = (cat: string) => {
    if (cat === "vacancy") return { label: lang === "hi" ? "भर्ती अलर्ट" : "Vacancy Alert", cls: "success" };
    if (cat === "syllabus") return { label: lang === "hi" ? "सिलेबस गाइड" : "Exam Syllabus", cls: "info" };
    return { label: lang === "hi" ? "आगामी परीक्षा" : "Upcoming Exam", cls: "warning" };
  };

  if (!data) {
    return (
      <div className={`loading-screen ${dark ? "dark" : ""}`}>
        <div className="loading-logo"><GraduationCap size={30} /></div>
        {error ? (
          <div className="loading-error-box">
            <p>{error}</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void load()}>Retry</button>
          </div>
        ) : (
          <>
            <div className="loading-spinner" />
            <p>Preparing your workspace...</p>
          </>
        )}
      </div>
    );
  }

  if (activeAttempt) {
    const q = testQuestions[questionIndex];
    const answered = Object.values(responses).filter(r => r.selected.length).length;
    const marked = Object.values(responses).filter(r => r.review).length;
    return (
      <div className={`exam-screen ${dark ? "dark" : ""}`}>
        <header className="exam-header">
          <div className="exam-brand">
            <span className="brand-icon"><GraduationCap size={20} /></span>
            <span>examly<span className="brand-dot">.</span></span>
            <span className="exam-header-divider" />
            <span className="exam-title">{activeAttempt.title}</span>
          </div>
          <div className="exam-header-right">
            <div className="lang-switch" role="group" aria-label="Language toggle">
              <button type="button" className={lang === "en" ? "active" : ""} onClick={() => switchLang("en")}>EN</button>
              <button type="button" className={lang === "hi" ? "active" : ""} onClick={() => switchLang("hi")}>हिंदी</button>
            </div>
            <button type="button" className={`btn btn-sm ${testBilingual ? "btn-primary" : "btn-outline"}`} onClick={() => setTestBilingual(b => !b)} title="Toggle bilingual view">
              <Languages size={14} /> {lang === "hi" ? "द्विभाषी" : "EN+HI"}
            </button>
            <span className="exam-progress-label">{t.questionOf} {questionIndex + 1} {t.of} {testQuestions.length}</span>
            {activeAttempt.duration > 0 && (
              <div className={`exam-timer ${secondsLeft < 60 ? "urgent" : ""}`}>
                <Clock3 size={17} />
                {String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:{String(secondsLeft % 60).padStart(2, "0")}
              </div>
            )}
            <button className="icon-button fullscreen-button" title="Toggle full screen" onClick={() => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()}><Maximize2 size={19} /></button>
            <button className="btn btn-primary btn-sm" onClick={() => setConfirmSubmit(true)}>{t.submitTest}</button>
          </div>
        </header>
        <div className="exam-layout">
          <main className="question-area">
            <div className="question-topline">
              <span className="eyebrow">{t.questionOf.toUpperCase()} {String(questionIndex + 1).padStart(2, "0")}</span>
              <div className="question-tags">
                <span className="tag neutral">{q.difficulty}</span>
                <span className="tag neutral">+{q.marks} {lang === "hi" ? "अंक" : "marks"}</span>
              </div>
            </div>
            <h2 className="question-text">
              {qPrimaryText(q)}
              {qSecondaryText(q) && <span className="bilingual-sub">{qSecondaryText(q)}</span>}
            </h2>
            {q.image && <img className="question-image" src={q.image} alt="Question illustration" />}
            <p className="select-hint">{t.selectHint}{q.type === "multiple" ? "s" : ""}</p>
            <div className="option-list">
              {q.options.map((_, i) => (
                <button
                  key={i}
                  className={`answer-option ${responses[q.id]?.selected.includes(i) ? "selected" : ""}`}
                  onClick={() => setResponses(prev => {
                    const r = prev[q.id] || { selected: [], review: false, time: 0 };
                    const selected = q.type === "multiple" ? (r.selected.includes(i) ? r.selected.filter(x => x !== i) : [...r.selected, i]) : [i];
                    return { ...prev, [q.id]: { ...r, selected } };
                  })}
                >
                  <span className="option-letter">{String.fromCharCode(65 + i)}</span>
                  <span>
                    {optPrimary(q, i)}
                    {optSecondary(q, i) && <span className="bilingual-sub">{optSecondary(q, i)}</span>}
                  </span>
                  <span className="option-check"><Check size={16} /></span>
                </button>
              ))}
            </div>
            <div className="question-actions">
              <button className={`text-action ${responses[q.id]?.review ? "marked" : ""}`} onClick={() => setResponses(prev => ({ ...prev, [q.id]: { ...(prev[q.id] || { selected: [], time: 0 }), review: !prev[q.id]?.review } }))}>
                <Flag size={16} />{responses[q.id]?.review ? t.markedReview : t.markReview}
              </button>
              <button className="text-action" onClick={() => setResponses(prev => ({ ...prev, [q.id]: { ...(prev[q.id] || { review: false, time: 0 }), selected: [] } }))}>
                <RotateCcw size={15} />{t.clearResponse}
              </button>
            </div>
            <div className="exam-nav">
              <button className="btn btn-outline" disabled={questionIndex === 0} onClick={() => setQuestionIndex(i => i - 1)}><ChevronLeft size={17} /> {t.previous}</button>
              <span>{t.autoSaved}</span>
              <button className="btn btn-primary" onClick={() => questionIndex === testQuestions.length - 1 ? setConfirmSubmit(true) : setQuestionIndex(i => i + 1)}>
                {questionIndex === testQuestions.length - 1 ? t.finishTest : t.saveNext}<ArrowRight size={17} />
              </button>
            </div>
          </main>
          <aside className="palette-panel">
            <div className="palette-heading"><h3>{t.questionPalette}</h3><p>{t.trackProgress}</p></div>
            <div className="palette-stats">
              <div><strong>{answered}</strong><span>{t.answered}</span></div>
              <div><strong>{testQuestions.length - answered}</strong><span>{t.remaining}</span></div>
              <div><strong>{marked}</strong><span>{t.forReview}</span></div>
            </div>
            <div className="palette-grid">
              {testQuestions.map((item, i) => (
                <button key={item.id} onClick={() => setQuestionIndex(i)} className={`palette-number ${questionIndex === i ? "current" : ""} ${responses[item.id]?.selected.length ? "done" : ""} ${responses[item.id]?.review ? "review" : ""}`}>{i + 1}</button>
              ))}
            </div>
            <div className="palette-legend">
              <span><i className="legend-dot done" />{t.answered}</span>
              <span><i className="legend-dot review" />{t.forReview}</span>
              <span><i className="legend-dot" />{t.notAnswered}</span>
            </div>
            <div className="exam-tip"><Lightbulb size={18} /><p>{t.examTipText}</p></div>
          </aside>
        </div>
        {confirmSubmit && (
          <div className="modal-backdrop">
            <div className="modal-card confirm-modal">
              <div className="modal-icon orange"><AlertCircle size={25} /></div>
              <h2>{t.submitTitle}</h2>
              <p>{lang === "hi" ? `आपने ${testQuestions.length} में से ${answered} प्रश्नों के उत्तर दिए हैं। ${testQuestions.length - answered} प्रश्न अनुत्तरित हैं।` : `You've answered ${answered} of ${testQuestions.length} questions. ${testQuestions.length - answered} questions are still unanswered.`}</p>
              <div className="modal-actions">
                <button className="btn btn-outline" onClick={() => setConfirmSubmit(false)}>{t.keepReviewing}</button>
                <button className="btn btn-primary" onClick={submitTest} disabled={busy}>{busy ? t.submitting : t.submitTest}</button>
              </div>
            </div>
          </div>
        )}
        {error && <div className="toast error-toast" onClick={() => setError("")}>{error}<X size={16} /></div>}
      </div>
    );
  }

  const currentNavLabel = page === "Results" ? (lang === "hi" ? "टेस्ट परिणाम" : "Test Results") : (t.nav[page as keyof typeof t.nav] ?? page);
  const greetingText = new Date().getHours() < 12 ? t.greetingMorning : new Date().getHours() < 17 ? t.greetingAfternoon : t.greetingEvening;

  return (
    <div className={`app-shell ${dark ? "dark" : ""}`}>
      <aside className={`sidebar ${mobileOpen ? "open" : ""}`}>
        <div className="sidebar-head">
          <div className="brand"><span className="brand-icon"><GraduationCap size={22} strokeWidth={2.5} /></span><span>examly<span className="brand-dot">.</span></span></div>
          <button className="mobile-close icon-button" onClick={() => setMobileOpen(false)}><X size={20} /></button>
        </div>
        <div className="sidebar-scroll">
          <div className="nav-caption">{t.workspace}</div>
          <nav className="side-nav">
            {nav.map(({ key, icon: Icon }) => (
              <button key={key} className={`nav-item ${page === key || (page === "Results" && key === "My Tests") ? "active" : ""}`} onClick={() => go(key)}>
                <Icon size={19} strokeWidth={1.9} />
                <span>{t.nav[key]}</span>
                {key === "Bookmarks" && data.bookmarks.length > 0 && <span className="nav-count">{data.bookmarks.length}</span>}
                {key === "Exam Updates" && allPosts.length > 0 && <span className="nav-count">{allPosts.length}</span>}
              </button>
            ))}
          </nav>
          <div className="nav-caption nav-caption-second">{t.account}</div>
          <nav className="side-nav">
            <button className={`nav-item ${page === "Settings" ? "active" : ""}`} onClick={() => go("Settings")}><Settings size={19} /><span>{t.nav.Settings}</span></button>
            {data.user?.role === "admin" && <button className={`nav-item ${page === "Admin" ? "active" : ""}`} onClick={() => go("Admin")}><Shield size={19} /><span>{t.nav.Admin}</span></button>}
          </nav>
          <div className="sidebar-promo">
            <div className="promo-stars"><Sparkles size={21} /></div>
            <h4>{t.promoTitle}</h4>
            <p>{t.promoBody}</p>
            <button onClick={() => openConfig()} className="promo-link">{t.promoCta} <ArrowRight size={15} /></button>
          </div>
        </div>
        <div className="sidebar-bottom">
          <button type="button" role="switch" aria-checked={dark} className="theme-toggle" onClick={toggleDark}>
            {dark ? <Sun size={18} /> : <Moon size={18} />}
            <span>{dark ? t.lightMode : t.darkMode}</span>
            <span className="theme-switch"><i /></span>
          </button>
          <div className="sidebar-user" onClick={() => data.user ? go("Settings") : setAuthOpen(true)}>
            <Avatar user={displayUser} />
            <div>
              <strong>{displayUser?.name || t.guestStudent}</strong>
              <small>{data.user?.role === "admin" ? t.adminRole : data.user ? t.studentAccount : t.previewWorkspace}</small>
            </div>
            <ChevronRight size={16} />
          </div>
        </div>
      </aside>
      {mobileOpen && <div className="sidebar-scrim" onClick={() => setMobileOpen(false)} />}

      <div className="main-column">
        <header className="topbar">
          <div className="topbar-left">
            <button className="mobile-menu icon-button" onClick={() => setMobileOpen(true)}><Menu size={23} /></button>
            <div className="breadcrumb">{t.breadcrumbWorkspace} <ChevronRight size={14} /> <strong>{currentNavLabel}</strong></div>
          </div>
          <div className="topbar-right">
            <div className="top-search">
              <Search size={18} />
              <input placeholder={t.searchPlaceholder} value={search} onChange={e => { setSearch(e.target.value); if (e.target.value && page !== "Explore Exams" && page !== "Exam Updates") setPage("Explore Exams"); }} />
              <kbd>⌘ K</kbd>
            </div>
            <div className="lang-switch" role="group" aria-label="Display language">
              <button type="button" className={lang === "en" ? "active" : ""} onClick={() => switchLang("en")}>EN</button>
              <button type="button" className={lang === "hi" ? "active" : ""} onClick={() => switchLang("hi")}>हिंदी</button>
            </div>
            <button className="icon-button notification" title="Notifications" onClick={() => setNotice(t.notificationsUpToDate)}><Bell size={20} /><i /></button>
            <span className="topbar-separator" />
            <button className="top-profile" onClick={() => data.user ? go("Settings") : setAuthOpen(true)}>
              <Avatar user={displayUser} />
              <span>{displayUser?.name?.split(" ")[0] || "Guest"}</span>
              <ChevronDown size={15} />
            </button>
          </div>
        </header>

        <main className="content">
          {page === "Overview" && (
            <>
              <section className="page-heading heading-with-action">
                <div>
                  <div className="heading-eyebrow"><span className="eyebrow-line" />{t.eyebrowSpace}</div>
                  <h1>{greetingText}, {displayUser?.name?.split(" ")[0] || (lang === "hi" ? "मित्र" : "student")} <span className="wave">👋</span></h1>
                  <p>{t.overviewSubtitle}</p>
                </div>
                <div className="heading-actions">
                  <span className="today-date"><CalendarDays size={16} />{new Date().toLocaleDateString(lang === "hi" ? "hi-IN" : "en-US", { weekday: "short", month: "long", day: "numeric", year: "numeric" })}</span>
                  <button className="btn btn-primary" onClick={() => openConfig()}><Plus size={18} /> {t.createTest}</button>
                </div>
              </section>

              {!data.user && (
                <div className="preview-banner">
                  <div><Sparkles size={18} /><span>{t.previewBanner}</span></div>
                  <button onClick={() => run(async () => { await post({ action: "demoLogin" }); await load(); setNotice(lang === "hi" ? "डेमो खाते में आपका स्वागत है!" : "Welcome to your demo account!"); })}>{t.tryDemo} <ArrowRight size={15} /></button>
                </div>
              )}

              {allPosts.length > 0 && (
                <div className="gazette-strip">
                  <div className="gazette-strip-left">
                    <span className="tiny-icon blue"><Newspaper size={18} /></span>
                    <div className="gazette-strip-text">
                      <strong>{t.upcomingAlertStrip}</strong>
                      <p>{t.upcomingAlertSub}</p>
                      <div className="gazette-strip-pills">
                        {allPosts.slice(0, 3).map(p => (
                          <button key={p.id} className="gazette-pill" onClick={() => { setSelectedPost(p); setPage("Exam Updates"); }}>
                            <Flame size={12} /> {lang === "hi" ? p.titleHi.slice(0, 36) : p.titleEn.slice(0, 36)}… · {p.vacancies}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                  <button className="btn btn-outline btn-sm" onClick={() => go("Exam Updates")}>{t.readNewsletter} <ArrowRight size={14} /></button>
                </div>
              )}

              <div className="stat-grid">
                <StatCard icon={ClipboardList} label={t.statTests} value={stats?.totalTests ?? 0} note={t.statTestsNote} color="blue" />
                <StatCard icon={Target} label={t.statSolved} value={stats?.totalQuestions ?? 0} note={t.statSolvedNote} color="purple" />
                <StatCard icon={CheckCircle2} label={t.statAccuracy} value={`${stats?.accuracy ?? 0}%`} note={t.statAccuracyNote} color="green" />
                <StatCard icon={Clock3} label={t.statTime} value={mins(stats?.studyMinutes ?? 0, lang)} note={t.statTimeNote} color="orange" />
              </div>

              <div className="dashboard-grid">
                <section className="card activity-card">
                  <div className="card-heading">
                    <div><h2>{t.perfOverview}</h2><p>{t.perfSubtitle}</p></div>
                    <span className="subtle-select">{t.last7Tests} <ChevronDown size={15} /></span>
                  </div>
                  <div className="chart-summary"><strong>{stats?.averageScore ?? 0}%</strong><span>{t.avgScore}</span><span className="trend-pill"><TrendingUp size={13} /> {t.keepItUp}</span></div>
                  <div className="area-chart">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartShown} margin={{ top: 12, right: 10, left: -32, bottom: 0 }}>
                        <defs><linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#4263e9" stopOpacity={0.23} /><stop offset="95%" stopColor="#4263e9" stopOpacity={0} /></linearGradient></defs>
                        <CartesianGrid strokeDasharray="4 5" vertical={false} stroke="#e9edf4" />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "#9aa5b5", fontSize: 11 }} dy={10} />
                        <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #e9edf4", boxShadow: "0 10px 30px #16234213" }} formatter={(v) => [`${v}%`, t.score]} />
                        <Area type="monotone" dataKey="score" stroke="#4263e9" strokeWidth={2.8} fill="url(#areaFill)" dot={{ fill: "white", stroke: "#4263e9", strokeWidth: 2, r: 4 }} activeDot={{ r: 6 }} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </section>
                <section className="card goal-card">
                  <div className="card-heading"><div><h2>{t.dailyGoal}</h2><p>{t.dailyGoalSub}</p></div><span className="tiny-icon orange"><Flame size={19} /></span></div>
                  <div className="goal-main">
                    <div className="goal-ring" style={{ background: `conic-gradient(#4968ef ${Math.min(100, Math.round((stats?.totalQuestions ?? 0) / 100 * 100))}%, #eef1f7 0)` }}>
                      <div><strong>{Math.min(100, stats?.totalQuestions ?? 0)}<small>/100</small></strong><span>{t.questionsUnit}</span></div>
                    </div>
                  </div>
                  <div className="goal-bottom"><div><span className="flame-emoji">🔥</span><strong>{stats?.streak ?? 0} {t.dayStreak}</strong></div><p>{t.streakMessage}</p></div>
                  <button className="goal-link" onClick={() => openConfig()}>{t.continuePracticing} <ArrowRight size={16} /></button>
                </section>
              </div>

              <section className="section-block">
                <div className="section-title">
                  <div><h2>{t.explorePopular}</h2><p>{t.explorePopularSub}</p></div>
                  <button className="link-button" onClick={() => go("Explore Exams")}>{t.viewAllExams} <ArrowRight size={17} /></button>
                </div>
                <div className="exam-card-grid">
                  {allExams.slice(0, 4).map(e => (
                    <ExamCard key={e.id} exam={e} ctaLabel={t.startPractice} questionsUnit={t.questionsUnit} questions={data.admin?.questions.filter(q => q.examId === e.id).length ?? Math.round(data.counts.questions / Math.max(1, data.exams.length))} onClick={() => openConfig(e.id)} />
                  ))}
                </div>
              </section>

              <div className="bottom-grid">
                <section className="card recent-card">
                  <div className="card-heading"><div><h2>{t.recentActivity}</h2><p>{t.recentSubtitle}</p></div><button className="link-button" onClick={() => go("My Tests")}>{t.viewAll} <ArrowRight size={16} /></button></div>
                  {completed.length ? (
                    <div className="recent-list">
                      {completed.slice(0, 3).map(a => (
                        <div className="recent-row" key={a.id}>
                          <div className={`recent-icon ${a.mode === "mock" ? "purple" : "blue"}`}>{a.mode === "mock" ? <ClipboardList size={19} /> : <Target size={19} />}</div>
                          <div className="recent-info"><strong>{a.title}</strong><span>{fmtDate(a.startedAt, lang)} <i /> {a.questionIds.length} {t.questionsUnit}</span></div>
                          <div className="recent-score"><strong>{Math.round((a.score ?? 0) / Math.max(1, a.maxScore ?? 1) * 100)}%</strong><span>{t.score}</span></div>
                          <ChevronRight size={17} className="muted-chevron" />
                        </div>
                      ))}
                    </div>
                  ) : <Empty text={t.noTestsYet} />}
                </section>
                <section className="card quick-card">
                  <div className="card-heading"><div><h2>{t.quickPractice}</h2><p>{t.quickSubtitle}</p></div><span className="tiny-icon purple"><Zap size={18} /></span></div>
                  <div className="quick-list">
                    {modes.slice(0, 3).map(m => (
                      <button key={m.name} onClick={() => openConfig("", m.name === "Full Mock Test" ? "mock" : "practice")}>
                        <span className={`quick-icon ${m.color}`}><m.icon size={19} /></span>
                        <span><strong>{t.modes[m.name].name}</strong><small>{t.modes[m.name].desc}</small></span>
                        <ArrowUpRight size={17} />
                      </button>
                    ))}
                  </div>
                </section>
              </div>
            </>
          )}

          {page === "Exam Updates" && !selectedPost && (
            <>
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

              <section className="newsletter-box">
                <div>
                  <span className="newsletter-eyebrow"><Mail size={14} /> EXAMLY WEEKLY NEWSLETTER</span>
                  <h2>{t.newsletterCardTitle}</h2>
                  <p>{t.newsletterCardDesc}</p>
                </div>
                <form
                  className="newsletter-form"
                  onSubmit={e => {
                    e.preventDefault();
                    run(async () => {
                      await post({ action: "subscribeNewsletter", email: newsletterEmail, language: newsletterLang });
                      setSubscribedLocal(true);
                      await load();
                      setNotice(lang === "hi" ? "न्यूज़लेटर सदस्यता सफल रही!" : "Subscribed to bilingual exam alerts!");
                    });
                  }}
                >
                  <div className="newsletter-input-row">
                    <input
                      type="email"
                      required
                      placeholder={t.newsletterEmailPlaceholder}
                      value={newsletterEmail}
                      onChange={e => setNewsletterEmail(e.target.value)}
                    />
                    <button type="submit" className="btn btn-white btn-sm" disabled={busy}>
                      {(subscribedLocal || data.newsletter?.subscribed) ? <><Check size={14} /> {t.subscribedDone}</> : t.subscribeSubmit}
                    </button>
                  </div>
                  <div className="newsletter-langs">
                    <span>{t.newsletterLangLabel}:</span>
                    <button type="button" className={newsletterLang === "en" ? "selected" : ""} onClick={() => setNewsletterLang("en")}>{t.langEn}</button>
                    <button type="button" className={newsletterLang === "hi" ? "selected" : ""} onClick={() => setNewsletterLang("hi")}>{t.langHi}</button>
                    <button type="button" className={newsletterLang === "both" ? "selected" : ""} onClick={() => setNewsletterLang("both")}>{t.langBoth}</button>
                  </div>
                  <div className="newsletter-meta">
                    <Users size={13} />
                    <span>{1420 + (data.newsletter?.subscribers ?? 0)} {t.subscribersCountSuffix}</span>
                  </div>
                </form>
              </section>

              <div className="updates-toolbar">
                <div className="updates-tabs">
                  <button className={`updates-tab ${postFilter === "all" ? "active" : ""}`} onClick={() => setPostFilter("all")}>{t.filterAll}</button>
                  <button className={`updates-tab ${postFilter === "upcoming" ? "active" : ""}`} onClick={() => setPostFilter("upcoming")}>{t.filterUpcoming}</button>
                  <button className={`updates-tab ${postFilter === "vacancy" ? "active" : ""}`} onClick={() => setPostFilter("vacancy")}>{t.filterVacancy}</button>
                  <button className={`updates-tab ${postFilter === "syllabus" ? "active" : ""}`} onClick={() => setPostFilter("syllabus")}>{t.filterSyllabus}</button>
                </div>
                <div className="explore-search">
                  <Search size={18} />
                  <input placeholder={t.searchUpdatesPlaceholder} value={postSearch} onChange={e => setPostSearch(e.target.value)} />
                </div>
              </div>

              {filteredPosts.length ? (
                <div className="updates-grid">
                  {filteredPosts.map(p => {
                    const tag = postCategoryTag(p.category);
                    return (
                      <article className="card update-card" key={p.id}>
                        <div className="update-card-top">
                          <span className={`tag ${tag.cls}`}>{tag.label}</span>
                          <span className="update-org">{lang === "hi" ? p.organizationHi : p.organizationEn}</span>
                        </div>
                        <h3>{lang === "hi" ? p.titleHi : p.titleEn}</h3>
                        <p className="update-summary">{lang === "hi" ? p.summaryHi : p.summaryEn}</p>
                        <div className="update-meta-grid">
                          <div className="update-meta-item"><small>{t.vacanciesLabel}</small><strong>{p.vacancies}</strong></div>
                          <div className="update-meta-item"><small>{t.deadlineLabel}</small><strong>{p.applyDeadline}</strong></div>
                          <div className="update-meta-item"><small>{t.examDateLabel}</small><strong>{p.examDateLabel}</strong></div>
                        </div>
                        <div className="update-card-footer">
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => { setSelectedPost(p); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                            {t.readFullGuide} <ArrowRight size={14} />
                          </button>
                          <div className="update-card-actions">
                            {p.examId && (
                              <button type="button" className="btn btn-outline btn-sm" onClick={() => openConfig(p.examId ?? "")}>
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
              ) : <Empty text={lang === "hi" ? "कोई परीक्षा समाचार नहीं मिला।" : "No exam updates matched your filter."} />}
            </>
          )}

          {page === "Exam Updates" && selectedPost && (
            <div className="article-wrap">
              <div className="article-topbar">
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setSelectedPost(null)}>
                  <ChevronLeft size={16} /> {t.backToUpdates}
                </button>
                <div className="heading-actions">
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => void sharePost(selectedPost)}>
                    <Share2 size={14} /> {t.sharePost}
                  </button>
                  <button type="button" className={`btn btn-sm ${bilingualReader ? "btn-primary" : "btn-outline"}`} onClick={() => setBilingualReader(b => !b)}>
                    <Languages size={15} /> {t.bilingualMode}
                  </button>
                  {selectedPost.examId && (
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => openConfig(selectedPost.examId ?? "")}>
                      <Play size={14} /> {t.practiceExamCta}
                    </button>
                  )}
                </div>
              </div>

              <section className="card article-hero">
                <div className="update-card-top">
                  <span className={`tag ${postCategoryTag(selectedPost.category).cls}`}>{postCategoryTag(selectedPost.category).label}</span>
                  <span className="update-org">{bilingualReader ? `${selectedPost.organizationEn} · ${selectedPost.organizationHi}` : (lang === "hi" ? selectedPost.organizationHi : selectedPost.organizationEn)}</span>
                </div>
                <h1>
                  {lang === "hi" ? selectedPost.titleHi : selectedPost.titleEn}
                  {bilingualReader && <span className="bilingual-sub">{lang === "hi" ? selectedPost.titleEn : selectedPost.titleHi}</span>}
                </h1>
                <p className="article-lead">
                  {lang === "hi" ? selectedPost.summaryHi : selectedPost.summaryEn}
                </p>

                <div className="update-meta-grid" style={{ marginBottom: 18 }}>
                  <div className="update-meta-item"><small>{t.vacanciesLabel}</small><strong>{selectedPost.vacancies}</strong></div>
                  <div className="update-meta-item"><small>{t.deadlineLabel}</small><strong>{selectedPost.applyDeadline}</strong></div>
                  <div className="update-meta-item"><small>{t.eligibilityLabel}</small><strong>{lang === "hi" ? selectedPost.eligibilityHi : selectedPost.eligibilityEn}</strong></div>
                </div>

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
                  <div className="dates-grid">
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
                  <div style={{ overflowX: "auto" }}>
                    <table className="vacancy-table">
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
                            <td>
                              <strong>{lang === "hi" ? v.postHi : v.postEn}</strong>
                              {bilingualReader && <span className="bilingual-sub">{lang === "hi" ? v.postEn : v.postHi}</span>}
                            </td>
                            <td><span className="tag success">{v.count}</span></td>
                            <td>
                              {lang === "hi" ? v.eligibilityHi : v.eligibilityEn}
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
                              <span className="tag neutral">{sub.marks}</span>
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
            </div>
          )}

          {page === "Explore Exams" && (
            <>
              <PageHeading eyebrow={t.exploreEyebrow} title={t.exploreTitle} desc={t.exploreDesc} action={<button className="btn btn-primary" onClick={() => openConfig()}><Plus size={17} /> {t.customTest}</button>} />
              <div className="explore-toolbar">
                <div className="explore-search"><Search size={19} /><input placeholder={t.exploreSearch} value={search} onChange={e => setSearch(e.target.value)} /></div>
                <span><Filter size={17} /> {filteredExams.length} {t.examinationsCount}</span>
              </div>
              {[...new Set(filteredExams.map(e => e.category))].map(category => (
                <section className="section-block" key={category}>
                  <div className="section-title"><div><h2>{category}</h2><p>{t.explorePopularSub}</p></div></div>
                  <div className="exam-card-grid explore-grid">
                    {filteredExams.filter(e => e.category === category).map(e => (
                      <ExamCard key={e.id} exam={e} ctaLabel={t.startPractice} questionsUnit={t.questionsUnit} questions={data.admin?.questions.filter(q => q.examId === e.id).length ?? Math.round(data.counts.questions / Math.max(1, data.exams.length))} onClick={() => openConfig(e.id)} />
                    ))}
                  </div>
                </section>
              ))}
              {!filteredExams.length && <Empty text={lang === "hi" ? "कोई परीक्षा नहीं मिली।" : "No exams found. Try another search."} />}
            </>
          )}

          {page === "Practice Zone" && (
            <>
              <PageHeading eyebrow={t.practiceEyebrow} title={t.practiceTitle} desc={t.practiceDesc} action={<button className="btn btn-primary" onClick={() => openConfig()}><SlidersHorizontal size={17} /> {t.customTest}</button>} />
              <div className="practice-hero">
                <div className="practice-hero-copy">
                  <span><Sparkles size={15} /> {t.practiceHeroTag}</span>
                  <h2>{t.practiceHeroTitle}</h2>
                  <p>{t.practiceHeroBody}</p>
                  <button className="btn btn-white" onClick={() => openConfig()}>{t.createOwnTest} <ArrowRight size={17} /></button>
                </div>
                <div className="hero-decoration"><div className="hero-circle circle-one" /><div className="hero-circle circle-two" /><div className="hero-paper"><div className="paper-dot" /><div className="paper-lines"><i /><i /><i /></div><div className="paper-check"><Check size={26} /></div></div></div>
              </div>
              <div className="section-title"><div><h2>{t.chooseMode}</h2><p>{t.chooseModeSub}</p></div></div>
              <div className="mode-grid">
                {modes.map(m => (
                  <button className="mode-card" key={m.name} onClick={() => openConfig("", m.name === "Full Mock Test" ? "mock" : m.name === "Speed Test" ? "speed" : "practice", m.name === "Bookmarked" ? "bookmarked" : m.name === "Incorrect Questions" ? "incorrect" : "all")}>
                    <span className={`mode-icon ${m.color}`}><m.icon size={24} /></span>
                    <strong>{t.modes[m.name].name}</strong>
                    <p>{t.modes[m.name].desc}</p>
                    <span className="mode-arrow"><ArrowUpRight size={18} /></span>
                  </button>
                ))}
              </div>
            </>
          )}

          {page === "My Tests" && (
            <>
              <PageHeading eyebrow={t.historyEyebrow} title={t.historyTitle} desc={t.historyDesc} action={<button className="btn btn-primary" onClick={() => openConfig()}><Plus size={17} /> {t.newTest}</button>} />
              <div className="history-stats">
                <div><span>{t.testsCompleted}</span><strong>{stats?.totalTests}</strong></div>
                <div><span>{t.avgScore}</span><strong>{stats?.averageScore}%</strong></div>
                <div><span>{t.questionsAnswered}</span><strong>{stats?.totalQuestions}</strong></div>
              </div>
              <div className="card history-card">
                <div className="card-heading"><div><h2>{t.allAttempts}</h2><p>{t.allAttemptsSub}</p></div></div>
                {completed.length ? (
                  <div className="history-list">
                    {completed.map(a => (
                      <div className="history-row" key={a.id}>
                        <div className={`recent-icon ${a.mode === "mock" ? "purple" : "blue"}`}>{a.mode === "mock" ? <ClipboardList size={20} /> : <Target size={20} />}</div>
                        <div className="history-name"><strong>{a.title}</strong><span>{fmtDate(a.startedAt, lang)} · {a.questionIds.length} {t.questionsUnit} · {Math.round(a.timeSpent / 60)} {lang === "hi" ? "मि" : "min"}</span></div>
                        <span className="tag neutral">{a.mode === "mock" ? t.mockTest : t.practice}</span>
                        <div className="history-score"><strong>{Math.round((a.score ?? 0) / Math.max(1, a.maxScore ?? 1) * 100)}%</strong><span>{t.score}</span></div>
                        <button className="btn btn-outline btn-sm" onClick={() => openConfig(a.examId ?? "", a.mode)}>{t.retake} <ArrowRight size={15} /></button>
                      </div>
                    ))}
                  </div>
                ) : <Empty text={t.noTestsYet} />}
              </div>
            </>
          )}

          {page === "Analytics" && (
            <>
              <PageHeading eyebrow={t.analyticsEyebrow} title={t.analyticsTitle} desc={t.analyticsDesc} />
              <div className="stat-grid">
                <StatCard icon={Trophy} label={t.avgScore} value={`${stats?.averageScore ?? 0}%`} note={t.statAccuracyNote} color="purple" />
                <StatCard icon={CheckCircle2} label={t.accuracyRate} value={`${stats?.accuracy ?? 0}%`} note={t.correctAnswers} color="green" />
                <StatCard icon={Flame} label={t.currentStreak} value={`${stats?.streak ?? 0} ${t.days}`} note={t.keepShowingUp} color="orange" />
                <StatCard icon={Clock3} label={t.studyTime} value={mins(stats?.studyMinutes ?? 0, lang)} note={t.totalInvested} color="blue" />
              </div>
              <div className="dashboard-grid analytics-grid">
                <div className="card analytics-chart-card">
                  <div className="card-heading"><div><h2>{t.scoreProgression}</h2><p>{t.scoreProgressionSub}</p></div></div>
                  <div className="analytics-chart">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartShown} margin={{ top: 20, right: 15, left: -25, bottom: 0 }}>
                        <defs><linearGradient id="analyticFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#4b69ee" stopOpacity={0.27} /><stop offset="100%" stopColor="#4b69ee" stopOpacity={0} /></linearGradient></defs>
                        <CartesianGrid strokeDasharray="4 5" vertical={false} stroke="#e9edf4" />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "#9aa5b5", fontSize: 12 }} />
                        <Tooltip />
                        <Area type="monotone" dataKey="score" stroke="#4b69ee" strokeWidth={3} fill="url(#analyticFill)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                <div className="card insight-card">
                  <div className="card-heading"><div><h2>{t.atAGlance}</h2><p>{t.answerBreakdown}</p></div></div>
                  <div className="donut-wrap">
                    <ResponsiveContainer width="100%" height={190}>
                      <PieChart><Pie data={[{ name: t.correct, value: completed.reduce((n, a) => n + (a.correct ?? 0), 0) || 1 }, { name: t.incorrect, value: completed.reduce((n, a) => n + (a.incorrect ?? 0), 0) || 1 }]} dataKey="value" innerRadius={65} outerRadius={85} paddingAngle={3} stroke="none"><Cell fill="#4c6df0" /><Cell fill="#e9edf8" /></Pie></PieChart>
                    </ResponsiveContainer>
                    <div className="donut-center"><strong>{stats?.accuracy}%</strong><span>{t.accuracy}</span></div>
                  </div>
                  <div className="insight-legend"><span><i className="legend-dot blue" />{t.correct}</span><span><i className="legend-dot" />{t.incorrect}</span></div>
                </div>
              </div>
              <div className="card subject-card">
                <div className="card-heading"><div><h2>{t.subjectPerformance}</h2><p>{t.subjectPerformanceSub}</p></div></div>
                <div className="subject-bars">
                  {subjectChart.map(s => (
                    <div key={s.name} className="subject-bar"><div><strong>{s.name}</strong><span>{s.score}%</span></div><div className="bar-track"><i style={{ width: `${s.score}%` }} /></div></div>
                  ))}
                </div>
                <div className="recommendation"><Sparkles size={19} /><span><strong>{t.nextStepLabel}</strong> {t.nextStepText}</span><button onClick={() => openConfig()}>{t.practiceNow} <ArrowRight size={15} /></button></div>
              </div>
            </>
          )}

          {page === "Bookmarks" && (
            <>
              <PageHeading eyebrow={t.bookmarksEyebrow} title={t.bookmarksTitle} desc={t.bookmarksDesc} action={<button className="btn btn-primary" onClick={() => openConfig("", "practice", "bookmarked")}><Play size={16} /> {t.practiceSaved}</button>} />
              {data.bookmarkQuestions.length ? (
                <div className="bookmark-list">
                  {data.bookmarkQuestions.map((q, i) => (
                    <div className="card bookmark-card" key={q.id}>
                      <div className="bookmark-top">
                        <span className="eyebrow">{t.savedQuestion} {String(i + 1).padStart(2, "0")}</span>
                        <button className="icon-button" title="Remove bookmark" onClick={() => run(async () => { await post({ action: "bookmark", questionId: q.id }); await load(); setNotice(lang === "hi" ? "बुकमार्क हटाया गया" : "Bookmark removed"); })}><Bookmark size={19} fill="currentColor" /></button>
                      </div>
                      <h3>
                        {qPrimaryText(q)}
                        {q.textHi && <span className="bilingual-sub">{lang === "hi" ? q.text : q.textHi}</span>}
                      </h3>
                      <div className="bookmark-meta">
                        <span className="tag neutral">{data.subjects.find(s => s.id === q.subjectId)?.name}</span>
                        <span className="tag neutral">{q.difficulty}</span>
                        <span className="tag neutral">{data.topics.find(tp => tp.id === q.topicId)?.name}</span>
                      </div>
                      <div className="saved-answer">
                        <CheckCircle2 size={16} />
                        <span>{t.answerLabel} {q.correctAnswers?.map(n => optPrimary(q, n)).join(", ")}</span>
                      </div>
                      <div className="note-editor">
                        <input placeholder={t.addNotePlaceholder} value={noteDraft[q.id] ?? data.bookmarks.find(b => b.questionId === q.id)?.note ?? ""} onChange={e => setNoteDraft(n => ({ ...n, [q.id]: e.target.value }))} />
                        <button onClick={() => run(async () => { await post({ action: "bookmarkNote", questionId: q.id, note: noteDraft[q.id] ?? "" }); await load(); setNotice(lang === "hi" ? "नोट सहेजा गया" : "Note saved"); })}><Save size={16} /> {t.saveNote}</button>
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
          )}

          {page === "Settings" && (
            <>
              <PageHeading eyebrow={t.settingsEyebrow} title={t.settingsTitle} desc={t.settingsDesc} />
              <div className="settings-grid">
                <div className="card settings-card">
                  <div className="card-heading"><div><h2>{t.personalInfo}</h2><p>{t.personalInfoSub}</p></div></div>
                  <div className="profile-upload">
                    <Avatar user={{ ...displayUser!, avatar: profile.avatar || displayUser?.avatar || null }} />
                    <div><strong>{t.profilePic}</strong><p>JPG / PNG, max 250 KB</p></div>
                    <label className="btn btn-outline btn-sm"><Camera size={16} /> {t.uploadPhoto}<input hidden type="file" accept="image/png,image/jpeg" onChange={e => { const file = e.target.files?.[0]; if (!file) return; if (file.size > 250000) { setError("Please choose an image smaller than 250 KB."); return; } const reader = new FileReader(); reader.onload = () => setProfile(p => ({ ...p, avatar: String(reader.result) })); reader.readAsDataURL(file); }} /></label>
                  </div>
                  <div className="field-grid">
                    <label className="field"><span>{t.fullName}</span><input value={profile.name} onChange={e => setProfile(p => ({ ...p, name: e.target.value }))} disabled={!data.user} /></label>
                    <label className="field"><span>{t.emailAddress}</span><input value={data.user?.email || "Sign in to view"} disabled /></label>
                    <label className="field"><span>{t.mobileNumber}</span><input placeholder={t.mobileNumber} value={profile.mobile} onChange={e => setProfile(p => ({ ...p, mobile: e.target.value }))} disabled={!data.user} /></label>
                  </div>
                  <button className="btn btn-primary settings-save" onClick={() => { if (!requireLogin()) return; run(async () => { await post({ action: "profile", ...profile }); await load(); setNotice(lang === "hi" ? "प्रोफ़ाइल अपडेट की गई" : "Profile updated successfully"); }); }} disabled={busy}>{t.saveChanges}</button>
                </div>

                <div className="card settings-card">
                  <div className="card-heading"><div><h2>{t.security}</h2><p>{t.securitySub}</p></div><span className="tiny-icon blue"><LockKeyhole size={18} /></span></div>
                  <div className="field-grid single">
                    <label className="field"><span>{t.currentPassword}</span><input type="password" value={profile.currentPassword} onChange={e => setProfile(p => ({ ...p, currentPassword: e.target.value }))} /></label>
                    <label className="field"><span>{t.newPassword}</span><input type="password" value={profile.newPassword} onChange={e => setProfile(p => ({ ...p, newPassword: e.target.value }))} /></label>
                  </div>
                  <button className="btn btn-outline settings-save" onClick={() => { if (!requireLogin()) return; run(async () => { await post({ action: "password", currentPassword: profile.currentPassword, newPassword: profile.newPassword }); setProfile(p => ({ ...p, currentPassword: "", newPassword: "" })); setNotice(lang === "hi" ? "पासवर्ड बदल दिया गया" : "Password changed successfully"); }); }} disabled={busy}>{t.updatePassword}</button>
                  <div className="settings-divider" />
                  <div className="settings-preference" style={{ marginBottom: 18 }}>
                    <span className="tiny-icon blue"><Languages size={18} /></span>
                    <div><strong>{t.languagePref}</strong><p>{t.languagePrefSub}</p></div>
                    <div className="lang-switch">
                      <button type="button" className={lang === "en" ? "active" : ""} onClick={() => switchLang("en")}>EN</button>
                      <button type="button" className={lang === "hi" ? "active" : ""} onClick={() => switchLang("hi")}>हिंदी</button>
                    </div>
                  </div>
                  <div className="settings-preference">
                    <span className="tiny-icon purple">{dark ? <Moon size={18} /> : <Sun size={18} />}</span>
                    <div><strong>{t.appearance}</strong><p>{t.appearanceSub}</p></div>
                    <button type="button" role="switch" aria-checked={dark} aria-label={t.appearance} className={`toggle-button ${dark ? "on" : ""}`} onClick={toggleDark}><i /></button>
                  </div>
                  {data.user && <button className="logout-button" onClick={() => run(async () => { await post({ action: "logout" }); await load(); go("Overview"); setNotice(lang === "hi" ? "आप साइन आउट हो गए हैं" : "You have been signed out"); })}><LogOut size={18} /> {t.signOut}</button>}
                </div>
              </div>
            </>
          )}

          {page === "Results" && result && (
            <>
              <div className="results-back"><button onClick={() => go("My Tests")}><ChevronLeft size={17} /> {lang === "hi" ? "मेरे टेस्ट पर वापस जाएं" : "Back to my tests"}</button></div>
              <div className="results-hero">
                <div className="result-trophy"><Trophy size={35} /></div>
                <span className="eyebrow">{lang === "hi" ? "टेस्ट पूर्ण" : "TEST COMPLETED"}</span>
                <h1>{lang === "hi" ? `शाबाश, ${displayUser?.name?.split(" ")[0]}!` : `Great work, ${displayUser?.name?.split(" ")[0]}!`}</h1>
                <p>{lang === "hi" ? "हर टेस्ट आपको सफलता के एक कदम करीब लाता है।" : "Every test is a step forward. Here's how you did."}</p>
                <div className="result-score"><strong>{result.attempt.score}<span> / {result.attempt.maxScore}</span></strong><small>{t.score}</small></div>
              </div>
              <div className="result-metrics">
                <StatCard icon={CheckCircle2} label={t.correct} value={result.attempt.correct ?? 0} note={t.keepItUp} color="green" />
                <StatCard icon={X} label={t.incorrect} value={result.attempt.incorrect ?? 0} note={lang === "hi" ? "सीखते रहें" : "Keep learning"} color="rose" />
                <StatCard icon={CircleHelp} label={lang === "hi" ? "अनुत्तरित" : "Unattempted"} value={result.questions.length - (result.attempt.correct ?? 0) - (result.attempt.incorrect ?? 0)} note={lang === "hi" ? "अगली बार प्रयास करें" : "Give them a try next time"} color="orange" />
                <StatCard icon={Clock3} label={t.studyTime} value={mins(Math.round(result.attempt.timeSpent / 60), lang)} note={lang === "hi" ? "इस टेस्ट में" : "On this test"} color="blue" />
              </div>
              <div className="result-actions">
                <button className="btn btn-primary" onClick={() => openConfig(result.attempt.examId ?? "", result.attempt.mode)}><RotateCcw size={17} /> {t.retake}</button>
                <button className="btn btn-outline" onClick={() => window.print()}><Download size={17} /> {lang === "hi" ? "प्रिंट / PDF डाउनलोड" : "Download / Print PDF"}</button>
                <button className="btn btn-outline" onClick={() => openConfig(result.attempt.examId ?? "", "practice", "incorrect")}><Target size={17} /> {t.modes["Incorrect Questions"].name}</button>
              </div>
              <div className="section-title"><div><h2>{lang === "hi" ? "प्रश्न-वार समीक्षा" : "Question-by-question review"}</h2><p>{lang === "hi" ? "विस्तृत व्याख्या के साथ प्रत्येक उत्तर समझें" : "Learn from every answer with detailed explanations"}</p></div></div>
              <div className="review-list">
                {result.questions.map((q, i) => {
                  const r = result.attempt.responses[q.id];
                  const isCorrect = JSON.stringify([...(r?.selected || [])].sort()) === JSON.stringify([...(q.correctAnswers || [])].sort());
                  return (
                    <div className="card review-card" key={q.id}>
                      <div className="review-heading">
                        <span className="eyebrow">{t.questionOf.toUpperCase()} {String(i + 1).padStart(2, "0")}</span>
                        <div className="review-status">
                          <span className="review-time"><Clock3 size={13} />{r?.time || 0}s</span>
                          <span className={`tag ${!r?.selected.length ? "neutral" : isCorrect ? "success" : "danger"}`}>{!r?.selected.length ? (lang === "hi" ? "अनुत्तरित" : "Unattempted") : isCorrect ? t.correct : t.incorrect}</span>
                        </div>
                      </div>
                      <h3>
                        {qPrimaryText(q)}
                        {q.textHi && <span className="bilingual-sub">{lang === "hi" ? q.text : q.textHi}</span>}
                      </h3>
                      <div className="review-options">
                        {q.options.map((_, j) => (
                          <div key={j} className={`review-option ${q.correctAnswers?.includes(j) ? "right" : r?.selected.includes(j) ? "wrong" : ""}`}>
                            <span>{String.fromCharCode(65 + j)}</span>
                            <span>{optPrimary(q, j)}</span>
                            {q.correctAnswers?.includes(j) && <CheckCircle2 size={17} />}
                          </div>
                        ))}
                      </div>
                      <div className="explanation">
                        <Lightbulb size={18} />
                        <div>
                          <strong>{lang === "hi" ? "व्याख्या" : "Explanation"}</strong>
                          <p>{expPrimary(q)}</p>
                          {expSecondary(q) && <p style={{ opacity: 0.8, marginTop: 6 }}>{expSecondary(q)}</p>}
                        </div>
                      </div>
                      <button className="text-action" onClick={() => run(async () => { await post({ action: "bookmark", questionId: q.id }); await load(); setNotice(lang === "hi" ? "बुकमार्क अपडेट किया गया" : "Bookmark updated"); })}>
                        <Bookmark size={16} fill={data.bookmarks.some(b => b.questionId === q.id) ? "currentColor" : "none"} />
                        {data.bookmarks.some(b => b.questionId === q.id) ? (lang === "hi" ? "सहेजा गया" : "Saved") : (lang === "hi" ? "प्रश्न बुकमार्क करें" : "Bookmark question")}
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {page === "Admin" && data.user?.role === "admin" && (
            <>
              <PageHeading eyebrow="PLATFORM CONTROL" title={t.nav.Admin} desc="Manage exams, questions, and bilingual newsletter posts from one place." />
              <div className="admin-tabs">
                {["Overview", "Examinations", "Subjects & Topics", "Question Bank", "Exam Updates"].map(tab => (
                  <button key={tab} className={adminTab === tab ? "selected" : ""} onClick={() => setAdminTab(tab)}>{tab}</button>
                ))}
              </div>
              {adminTab === "Overview" && (
                <>
                  <div className="stat-grid">
                    <StatCard icon={Users} label="Registered users" value={data.admin?.users ?? 0} note="On the platform" color="blue" />
                    <StatCard icon={Database} label="Total questions" value={data.admin?.questions.length ?? 0} note="In the question bank" color="purple" />
                    <StatCard icon={BookOpen} label="Examinations" value={data.exams.length} note="Available categories" color="green" />
                    <StatCard icon={Newspaper} label="Newsletter posts" value={allPosts.length} note="Bilingual exam articles" color="orange" />
                  </div>
                  <div className="card admin-welcome"><span className="tiny-icon blue"><Shield size={25} /></span><div><h2>Content management made simple</h2><p>Add exams, bilingual questions, and upcoming exam & syllabus updates to keep students informed.</p></div><button className="btn btn-primary" onClick={() => setAdminTab("Question Bank")}>Manage questions <ArrowRight size={16} /></button></div>
                </>
              )}
              {adminTab === "Examinations" && (
                <div className="admin-two-col">
                  <div className="card admin-form">
                    <h2>{adminForm.id ? "Edit examination" : "Add an examination"}</h2>
                    <label className="field"><span>Exam name</span><input placeholder="e.g. SSC MTS" value={adminForm.name} onChange={e => setAdminForm(f => ({ ...f, name: e.target.value }))} /></label>
                    <label className="field"><span>Category</span><select value={adminForm.category} onChange={e => setAdminForm(f => ({ ...f, category: e.target.value }))}>{["SSC Exams", "Banking Exams", "Civil Services", "Railway Exams", "Defence Exams", "Teaching Exams", "Other Exams"].map(c => <option key={c}>{c}</option>)}</select></label>
                    <label className="field"><span>Description</span><input placeholder="Brief description" value={adminForm.description} onChange={e => setAdminForm(f => ({ ...f, description: e.target.value }))} /></label>
                    <button className="btn btn-primary" disabled={busy} onClick={() => run(async () => { await post({ action: "adminExam", ...adminForm }); setAdminForm(f => ({ ...f, name: "", description: "", id: "" })); await load(); setNotice("Examination saved"); })}>{adminForm.id ? "Save changes" : "Add examination"}</button>
                  </div>
                  <div className="card admin-table">
                    <h2>Examinations <span>({data.exams.length})</span></h2>
                    {data.exams.map(e => (
                      <div className="admin-list-row" key={e.id}>
                        <span className={`exam-icon ${e.color}`}><BookOpen size={18} /></span>
                        <div><strong>{e.name}</strong><small>{e.category}</small></div>
                        <span className={`tag ${e.active ? "success" : "neutral"}`}>{e.active ? "Active" : "Inactive"}</span>
                        <button className="icon-button" title="Edit" onClick={() => setAdminForm(f => ({ ...f, id: e.id, name: e.name, category: e.category, description: e.description || "" }))}><Pencil size={16} /></button>
                        <button className="icon-button" title={e.active ? "Deactivate" : "Activate"} onClick={() => run(async () => { await post({ action: "adminToggleExam", id: e.id, active: !e.active }); await load(); })}><Eye size={16} /></button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {adminTab === "Subjects & Topics" && (
                <div className="admin-two-col">
                  <div className="card admin-form">
                    <h2>Add a subject</h2>
                    <label className="field"><span>Examination</span><select value={adminForm.examId} onChange={e => setAdminForm(f => ({ ...f, examId: e.target.value }))}><option value="">Select examination</option>{data.exams.map(e => <option value={e.id} key={e.id}>{e.name}</option>)}</select></label>
                    <label className="field"><span>Subject name</span><input placeholder="e.g. Mathematics" value={adminForm.name} onChange={e => setAdminForm(f => ({ ...f, name: e.target.value }))} /></label>
                    <button className="btn btn-primary" onClick={() => run(async () => { await post({ action: "adminSubject", examId: adminForm.examId, name: adminForm.name }); setAdminForm(f => ({ ...f, name: "" })); await load(); setNotice("Subject added"); })}>Add subject</button>
                    <div className="settings-divider" />
                    <h2>Add a topic</h2>
                    <label className="field"><span>Subject</span><select value={adminForm.subjectId} onChange={e => setAdminForm(f => ({ ...f, subjectId: e.target.value }))}><option value="">Select subject</option>{data.subjects.filter(s => !adminForm.examId || s.examId === adminForm.examId).map(s => <option value={s.id} key={s.id}>{s.name} · {data.exams.find(e => e.id === s.examId)?.name}</option>)}</select></label>
                    <label className="field"><span>Topic name</span><input placeholder="e.g. Percentage" value={adminForm.description} onChange={e => setAdminForm(f => ({ ...f, description: e.target.value }))} /></label>
                    <button className="btn btn-outline" onClick={() => run(async () => { await post({ action: "adminTopic", subjectId: adminForm.subjectId, name: adminForm.description }); setAdminForm(f => ({ ...f, description: "" })); await load(); setNotice("Topic added"); })}>Add topic</button>
                  </div>
                  <div className="card admin-table">
                    <h2>Subject directory <span>({data.subjects.length})</span></h2>
                    {data.exams.map(e => <div className="directory-group" key={e.id}><h3>{e.name}</h3>{data.subjects.filter(s => s.examId === e.id).map(s => <div key={s.id} className="directory-item"><strong>{s.name}</strong><small>{data.topics.filter(tp => tp.subjectId === s.id).length} topics</small></div>)}</div>)}
                  </div>
                </div>
              )}
              {adminTab === "Question Bank" && (
                <div className="admin-two-col question-admin">
                  <div className="card admin-form">
                    <h2>{adminForm.id ? "Edit question" : "Add a bilingual question"}</h2>
                    <label className="field"><span>Examination</span><select value={adminForm.examId} onChange={e => setAdminForm(f => ({ ...f, examId: e.target.value, subjectId: "", topicId: "" }))}><option value="">Select examination</option>{data.exams.map(e => <option value={e.id} key={e.id}>{e.name}</option>)}</select></label>
                    <label className="field"><span>Subject</span><select value={adminForm.subjectId} onChange={e => setAdminForm(f => ({ ...f, subjectId: e.target.value, topicId: "" }))}><option value="">Select subject</option>{data.subjects.filter(s => s.examId === adminForm.examId).map(s => <option value={s.id} key={s.id}>{s.name}</option>)}</select></label>
                    <label className="field"><span>Topic</span><select value={adminForm.topicId} onChange={e => setAdminForm(f => ({ ...f, topicId: e.target.value }))}><option value="">Select topic</option>{data.topics.filter(tp => tp.subjectId === adminForm.subjectId).map(tp => <option value={tp.id} key={tp.id}>{tp.name}</option>)}</select></label>
                    <label className="field"><span>Question text (English)</span><textarea placeholder="Type your question in English..." value={adminForm.text} onChange={e => setAdminForm(f => ({ ...f, text: e.target.value }))} /></label>
                    <label className="field"><span>Question text (हिंदी - optional)</span><textarea placeholder="प्रश्न हिंदी में लिखें..." value={adminForm.textHi} onChange={e => setAdminForm(f => ({ ...f, textHi: e.target.value }))} /></label>
                    <div className="option-inputs">{adminForm.options.map((o, i) => <label className="field" key={i}><span>Option {String.fromCharCode(65 + i)}</span><input value={o} onChange={e => setAdminForm(f => ({ ...f, options: f.options.map((v, j) => j === i ? e.target.value : v) }))} /></label>)}</div>
                    <div className="field-grid"><label className="field"><span>Correct answer</span><select value={adminForm.correctAnswer} onChange={e => setAdminForm(f => ({ ...f, correctAnswer: Number(e.target.value) }))}>{[0, 1, 2, 3].map(i => <option value={i} key={i}>Option {String.fromCharCode(65 + i)}</option>)}</select></label><label className="field"><span>Difficulty</span><select value={adminForm.difficulty} onChange={e => setAdminForm(f => ({ ...f, difficulty: e.target.value }))}>{["Easy", "Medium", "Hard"].map(x => <option key={x}>{x}</option>)}</select></label></div>
                    <label className="field"><span>Explanation (English)</span><textarea placeholder="Explain the correct answer..." value={adminForm.explanation} onChange={e => setAdminForm(f => ({ ...f, explanation: e.target.value }))} /></label>
                    <label className="field"><span>Explanation (हिंदी - optional)</span><textarea placeholder="सही उत्तर की व्याख्या हिंदी में लिखें..." value={adminForm.explanationHi} onChange={e => setAdminForm(f => ({ ...f, explanationHi: e.target.value }))} /></label>
                    <div className="field-grid"><label className="field"><span>Marks</span><input type="number" min="1" value={adminForm.marks} onChange={e => setAdminForm(f => ({ ...f, marks: Number(e.target.value) }))} /></label><label className="field"><span>Negative marks</span><input type="number" min="0" value={adminForm.negativeMarks} onChange={e => setAdminForm(f => ({ ...f, negativeMarks: Number(e.target.value) }))} /></label></div>
                    <button className="btn btn-primary" disabled={busy} onClick={() => run(async () => { await post({ action: "adminQuestion", ...adminForm }); setAdminForm(f => ({ ...f, id: "", text: "", textHi: "", options: ["", "", "", ""], optionsHi: ["", "", "", ""], explanation: "", explanationHi: "" })); await load(); setNotice("Question saved successfully"); })}>{adminForm.id ? "Save question" : "Add question"}</button>
                  </div>
                  <div className="card admin-table">
                    <h2>Question bank <span>({data.admin?.questions.length})</span></h2>
                    <div className="question-admin-list">
                      {data.admin?.questions.slice(0, 40).map(q => (
                        <div className="admin-question-row" key={q.id}>
                          <span className="tag neutral">{q.difficulty}</span>
                          <strong>{q.text}</strong>
                          <small>{data.exams.find(e => e.id === q.examId)?.name} · {data.subjects.find(s => s.id === q.subjectId)?.name}</small>
                          <div>
                            <button onClick={() => setAdminForm(f => ({ ...f, id: q.id, examId: q.examId, subjectId: q.subjectId, topicId: q.topicId || "", text: q.text, textHi: q.textHi || "", options: q.options, optionsHi: q.optionsHi || ["", "", "", ""], correctAnswer: q.correctAnswers?.[0] ?? 0, explanation: q.explanation || "", explanationHi: q.explanationHi || "", difficulty: q.difficulty, marks: q.marks, negativeMarks: q.negativeMarks }))}><Pencil size={15} /> Edit</button>
                            <button onClick={() => { if (confirm("Delete this question permanently?")) run(async () => { await post({ action: "adminDeleteQuestion", id: q.id }); await load(); setNotice("Question deleted"); }); }}><Trash2 size={15} /> Delete</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              {adminTab === "Exam Updates" && (
                <div className="admin-two-col">
                  <div className="card admin-form">
                    <h2>Publish bilingual exam update</h2>
                    <div className="field-grid">
                      <label className="field"><span>Related exam</span><select value={postForm.examId} onChange={e => setPostForm(f => ({ ...f, examId: e.target.value }))}><option value="">General</option>{data.exams.map(e => <option value={e.id} key={e.id}>{e.name}</option>)}</select></label>
                      <label className="field"><span>Category</span><select value={postForm.category} onChange={e => setPostForm(f => ({ ...f, category: e.target.value }))}><option value="upcoming">Upcoming Exam</option><option value="vacancy">Vacancy Alert</option><option value="syllabus">Exam Syllabus</option></select></label>
                    </div>
                    <div className="field-grid">
                      <label className="field"><span>Organization (EN)</span><input placeholder="e.g. SSC" value={postForm.organizationEn} onChange={e => setPostForm(f => ({ ...f, organizationEn: e.target.value }))} /></label>
                      <label className="field"><span>संगठन (हिंदी)</span><input placeholder="जैसे: कर्मचारी चयन आयोग" value={postForm.organizationHi} onChange={e => setPostForm(f => ({ ...f, organizationHi: e.target.value }))} /></label>
                    </div>
                    <label className="field"><span>Title (English)</span><input placeholder="Notification / Vacancy headline" value={postForm.titleEn} onChange={e => setPostForm(f => ({ ...f, titleEn: e.target.value }))} /></label>
                    <label className="field"><span>शीर्षक (हिंदी)</span><input placeholder="अधिसूचना / भर्ती शीर्षक" value={postForm.titleHi} onChange={e => setPostForm(f => ({ ...f, titleHi: e.target.value }))} /></label>
                    <div className="field-grid triple">
                      <label className="field"><span>Vacancies</span><input placeholder="e.g. 5,400 Posts" value={postForm.vacancies} onChange={e => setPostForm(f => ({ ...f, vacancies: e.target.value }))} /></label>
                      <label className="field"><span>Apply Deadline</span><input placeholder="e.g. 30 Apr 2027" value={postForm.applyDeadline} onChange={e => setPostForm(f => ({ ...f, applyDeadline: e.target.value }))} /></label>
                      <label className="field"><span>Exam Window</span><input placeholder="e.g. Jul 2027" value={postForm.examDateLabel} onChange={e => setPostForm(f => ({ ...f, examDateLabel: e.target.value }))} /></label>
                    </div>
                    <label className="field"><span>Summary & Syllabus Notes (English)</span><textarea placeholder="Key details, eligibility, and syllabus highlights..." value={postForm.summaryEn} onChange={e => setPostForm(f => ({ ...f, summaryEn: e.target.value }))} /></label>
                    <label className="field"><span>सारांश एवं सिलेबस (हिंदी)</span><textarea placeholder="मुख्य विवरण, योग्यता और सिलेबस..." value={postForm.summaryHi} onChange={e => setPostForm(f => ({ ...f, summaryHi: e.target.value }))} /></label>
                    <button className="btn btn-primary" disabled={busy} onClick={() => run(async () => { await post({ action: "adminPost", ...postForm }); setPostForm({ examId: "", category: "upcoming", organizationEn: "", organizationHi: "", titleEn: "", titleHi: "", summaryEn: "", summaryHi: "", bodyEn: "", bodyHi: "", vacancies: "", eligibilityEn: "", eligibilityHi: "", applyDeadline: "", examDateLabel: "" }); await load(); setNotice("Exam update published"); })}>Publish update</button>
                  </div>
                  <div className="card admin-table">
                    <h2>Published articles <span>({allPosts.length})</span></h2>
                    <div className="question-admin-list">
                      {allPosts.map(p => (
                        <div className="admin-question-row" key={p.id}>
                          <span className={`tag ${postCategoryTag(p.category).cls}`}>{postCategoryTag(p.category).label}</span>
                          <strong>{p.titleEn}</strong>
                          <small>{p.titleHi}</small>
                          <div>
                            <button onClick={() => { setSelectedPost(p); go("Exam Updates"); }}><Eye size={14} /> View</button>
                            <button onClick={() => run(async () => { await post({ action: "adminDeletePost", id: p.id }); await load(); setNotice("Post deleted"); })}><Trash2 size={14} /> Delete</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          <footer className="footer">© {new Date().getFullYear()} {t.footerText} <span>{t.footerTagline}</span></footer>
        </main>
      </div>

      {configOpen && (
        <div className="modal-backdrop" onClick={() => setConfigOpen(false)}>
          <div className="modal-card config-modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div><span className="eyebrow">{t.buildPractice}</span><h2>{t.customizeTest}</h2><p>{t.customizeSub}</p></div>
              <button className="icon-button" onClick={() => setConfigOpen(false)}><X size={21} /></button>
            </div>
            <div className="config-body">
              <div className="field-grid">
                <label className="field"><span>{t.examination}</span><select value={config.examId} onChange={e => setConfig(c => ({ ...c, examId: e.target.value, subjectIds: [], topicIds: [] }))}>{allExams.map(e => <option value={e.id} key={e.id}>{e.name}</option>)}</select></label>
                <label className="field"><span>{t.difficulty}</span><select value={config.difficulty} onChange={e => setConfig(c => ({ ...c, difficulty: e.target.value }))}>{["Mixed", "Easy", "Medium", "Hard"].map(x => <option key={x}>{x}</option>)}</select></label>
              </div>
              <div className="field">
                <span>{t.subjects}</span>
                <div className="chip-list">
                  {selectedExamSubjects.map(s => (
                    <button key={s.id} className={`filter-chip ${config.subjectIds.includes(s.id) ? "chosen" : ""}`} onClick={() => setConfig(c => ({ ...c, subjectIds: c.subjectIds.includes(s.id) ? c.subjectIds.filter(x => x !== s.id) : [...c.subjectIds, s.id], topicIds: [] }))}>
                      {config.subjectIds.includes(s.id) && <Check size={13} />} {s.name}
                    </button>
                  ))}
                </div>
              </div>
              <div className="field">
                <span>{t.topics}</span>
                <div className="chip-list topics-list">
                  {selectedTopics.slice(0, 20).map(tp => (
                    <button key={tp.id} className={`filter-chip ${config.topicIds.includes(tp.id) ? "chosen" : ""}`} onClick={() => setConfig(c => ({ ...c, topicIds: c.topicIds.includes(tp.id) ? c.topicIds.filter(x => x !== tp.id) : [...c.topicIds, tp.id] }))}>{tp.name}</button>
                  ))}
                </div>
              </div>
              <div className="field-grid triple">
                <label className="field"><span>{t.questionsLabel}</span><select value={config.count} onChange={e => setConfig(c => ({ ...c, count: Number(e.target.value) }))}>{[5, 10, 15, 20, 25, 50, 100].map(n => <option value={n} key={n}>{n} {t.questionsUnit}</option>)}</select></label>
                <label className="field"><span>{t.durationLabel}</span><select value={config.duration} onChange={e => setConfig(c => ({ ...c, duration: Number(e.target.value) }))}>{[0, 10, 15, 20, 30, 45, 60, 90].map(n => <option value={n} key={n}>{n === 0 ? (lang === "hi" ? "बिना समय सीमा" : "Untimed") : `${n} min`}</option>)}</select></label>
                <label className="field"><span>{t.languageLabel}</span><select value={config.language} onChange={e => setConfig(c => ({ ...c, language: e.target.value }))}><option value="Bilingual">Bilingual (EN + हिंदी)</option><option value="English">English</option><option value="Hindi">हिंदी (Hindi)</option></select></label>
              </div>
              <div className="field-grid">
                <label className="field"><span>{t.questionPool}</span><select value={config.source} onChange={e => setConfig(c => ({ ...c, source: e.target.value }))}><option value="all">All questions</option><option value="unattempted">Unattempted only</option><option value="attempted">Previously attempted</option><option value="bookmarked">Bookmarked only</option><option value="incorrect">Incorrect only</option></select></label>
                <label className="field"><span>{t.questionOrder}</span><select value={config.order} onChange={e => setConfig(c => ({ ...c, order: e.target.value }))}><option value="random">Random</option><option value="sequential">Sequential</option></select></label>
              </div>
              <label className="checkbox-row"><input type="checkbox" checked={config.includeBookmarked} onChange={e => setConfig(c => ({ ...c, includeBookmarked: e.target.checked }))} /> {t.prioritizeBookmarked}</label>
            </div>
            <div className="config-footer">
              <span><Shield size={16} /> {t.autoSavedNote}</span>
              <button className="btn btn-primary" disabled={busy} onClick={() => run(async () => {
                const j = await post({ action: "start", ...config });
                if (config.language === "Hindi") switchLang("hi");
                setTestBilingual(config.language === "Bilingual");
                setActiveAttempt(j.attempt);
                setTestQuestions(j.questions);
                setResponses({});
                setQuestionIndex(0);
                setSecondsLeft(j.attempt.duration * 60);
                setConfigOpen(false);
              })}>
                {busy ? t.creating : t.startTest}<ArrowRight size={17} />
              </button>
            </div>
          </div>
        </div>
      )}

      {authOpen && (
        <div className="modal-backdrop" onClick={() => { setAuthOpen(false); setError(""); }}>
          <div className="modal-card auth-modal" onClick={e => e.stopPropagation()}>
            <button className="auth-close icon-button" onClick={() => { setAuthOpen(false); setError(""); }}><X size={20} /></button>
            <div className="auth-brand"><span className="brand-icon"><GraduationCap size={24} /></span></div>
            <h2>{authFlow === "forgot" ? "Reset your password" : authFlow === "reset" ? "Choose a new password" : authTab === "login" ? (lang === "hi" ? "वापस स्वागत है" : "Welcome back") : (lang === "hi" ? "नया खाता बनाएं" : "Create your account")}</h2>
            <p>{authFlow === "forgot" ? "Enter your registered email or mobile number." : authFlow === "reset" ? "Your one-time reset link is ready. Choose a strong new password." : authTab === "login" ? (lang === "hi" ? "अपनी तैयारी जारी रखने के लिए साइन इन करें।" : "Sign in to continue your preparation journey.") : (lang === "hi" ? "हज़ारों अभ्यर्थियों के साथ जुड़ें।" : "Join thousands of students preparing smarter.")}</p>
            {authFlow === "login" && (
              <>
                <button className="google-button" type="button" onClick={() => { if (!data?.authOptions?.google) { setError("Google sign-in is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env, or use email sign-in."); return; } window.location.assign("/api/auth/google"); }}><span className="google-g">G</span> Continue with Google</button>
                <div className="auth-divider">or continue with email</div>
              </>
            )}
            {authFlow === "login" && (
              <div className="auth-tabs">
                <button className={authTab === "login" ? "active" : ""} onClick={() => { setAuthTab("login"); setError(""); }}>Sign in</button>
                <button className={authTab === "register" ? "active" : ""} onClick={() => { setAuthTab("register"); setError(""); }}>Create account</button>
              </div>
            )}
            {error && <div className="inline-error"><AlertCircle size={16} />{error}</div>}
            <form onSubmit={e => {
              e.preventDefault();
              run(async () => {
                if (authFlow === "forgot") { const j = await post({ action: "forgot", email: authForm.email }); setResetToken(j.token); setAuthFlow("reset"); setError(""); setNotice("Reset link created. It expires in 30 minutes."); return; }
                if (authFlow === "reset") { await post({ action: "reset", token: resetToken, newPassword: authForm.password }); setAuthFlow("login"); setAuthForm(f => ({ ...f, password: "" })); setError(""); setNotice("Password updated. Please sign in with your new password."); return; }
                await post({ action: authTab, ...authForm }); await load(); setAuthOpen(false); setAuthFlow("login"); setNotice(authTab === "register" ? "Account created! Welcome to Examly." : "Welcome back!");
              });
            }}>
              <div className="auth-fields">
                {authFlow === "login" && authTab === "register" && (
                  <>
                    <label className="field"><span>Full name</span><input required placeholder="Your full name" value={authForm.name} onChange={e => setAuthForm(f => ({ ...f, name: e.target.value }))} /></label>
                    <label className="field"><span>Mobile number <small>(optional)</small></span><input placeholder="Your mobile number" value={authForm.mobile} onChange={e => setAuthForm(f => ({ ...f, mobile: e.target.value }))} /></label>
                  </>
                )}
                {authFlow === "reset" ? (
                  <>
                    <div className="reset-link-box"><Mail size={16} /><div><strong>One-time reset link</strong><code>{resetToken}</code></div><button type="button" onClick={() => { navigator.clipboard?.writeText(resetToken); setNotice("Reset token copied"); }}>Copy</button></div>
                    <label className="field"><span>New password</span><div className="input-with-icon"><LockKeyhole size={18} /><input required minLength={8} type={showPassword ? "text" : "password"} placeholder="At least 8 characters" value={authForm.password} onChange={e => setAuthForm(f => ({ ...f, password: e.target.value }))} /><button type="button" onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
                  </>
                ) : (
                  <>
                    <label className="field"><span>{authTab === "login" ? "Email or mobile number" : "Email address"}</span><div className="input-with-icon"><Mail size={18} /><input required placeholder={authTab === "login" ? "you@example.com or mobile" : "you@example.com"} value={authForm.email} onChange={e => setAuthForm(f => ({ ...f, email: e.target.value }))} /></div></label>
                    {authFlow === "login" && <label className="field"><span>Password</span><div className="input-with-icon"><LockKeyhole size={18} /><input required minLength={authTab === "register" ? 8 : undefined} type={showPassword ? "text" : "password"} placeholder="Enter your password" value={authForm.password} onChange={e => setAuthForm(f => ({ ...f, password: e.target.value }))} /><button type="button" onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>}
                  </>
                )}
                {authFlow === "login" && authTab === "login" && <button className="auth-forgot" type="button" onClick={() => { setAuthFlow("forgot"); setError(""); }}>Forgot password?</button>}
              </div>
              <button className="btn btn-primary auth-submit" disabled={busy} type="submit">{busy ? "Please wait..." : authFlow === "forgot" ? "Get reset link" : authFlow === "reset" ? "Update password" : authTab === "login" ? "Sign in" : "Create account"}<ArrowRight size={17} /></button>
            </form>
            {authFlow !== "login" ? (
              <button className="auth-back" onClick={() => { setAuthFlow("login"); setError(""); }}><ChevronLeft size={15} /> Back to sign in</button>
            ) : (
              <>
                <div className="auth-divider">or try a demo account</div>
                <div className="demo-buttons">
                  <button onClick={() => run(async () => { await post({ action: "demoLogin" }); await load(); setAuthOpen(false); setNotice("Welcome to the student demo workspace!"); })}><UserRound size={17} /> Student demo</button>
                  <button onClick={() => run(async () => { await post({ action: "demoLogin", admin: true }); await load(); setAuthOpen(false); setPage("Admin"); setNotice("Welcome to the admin dashboard!"); })}><Shield size={17} /> Admin demo</button>
                </div>
                <div className="demo-credentials">
                  <strong>Quick sign in</strong>
                  <button onClick={() => { setAuthForm(f => ({ ...f, email: "demo@examly.com", password: "Demo@123" })); setError(""); }}><UserRound size={13} /> Student: demo@examly.com · Demo@123</button>
                  <button onClick={() => { setAuthForm(f => ({ ...f, email: "admin@examly.com", password: "Admin@123" })); setError(""); }}><Shield size={13} /> Admin: admin@examly.com · Admin@123</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {notice && <div className="toast"><CheckCircle2 size={18} />{notice}<button onClick={() => setNotice("")}><X size={16} /></button></div>}
      {error && !authOpen && <div className="toast error-toast" onClick={() => setError("")}><AlertCircle size={18} />{error}<X size={16} /></div>}
    </div>
  );
}

function Avatar({ user }: { user: User | null | undefined }) {
  return user?.avatar ? <img className="avatar" src={user.avatar} alt={user.name} /> : <span className="avatar">{user?.name?.split(" ").map(x => x[0]).slice(0, 2).join("").toUpperCase() || "G"}</span>;
}
function StatCard({ icon: Icon, label, value, note, color }: { icon: typeof Target; label: string; value: string | number; note: string; color: string }) {
  return <div className="card stat-card"><span className={`stat-icon ${color}`}><Icon size={22} strokeWidth={2} /></span><div className="stat-value">{value}</div><div className="stat-label">{label}</div><div className="stat-note"><span className="note-dot" />{note}</div></div>;
}
function PageHeading({ eyebrow, title, desc, action }: { eyebrow: string; title: string; desc: string; action?: React.ReactNode }) {
  return <section className="page-heading heading-with-action"><div><div className="heading-eyebrow"><span className="eyebrow-line" />{eyebrow}</div><h1>{title}</h1><p>{desc}</p></div>{action && <div className="heading-actions">{action}</div>}</section>;
}
function ExamIcon({ icon }: { icon: string }) {
  if (icon === "landmark") return <Landmark size={25} strokeWidth={1.9} />;
  if (icon === "building") return <Building2 size={25} strokeWidth={1.9} />;
  if (icon === "train") return <TrainFront size={25} strokeWidth={1.9} />;
  if (icon === "file") return <FileText size={25} strokeWidth={1.9} />;
  if (icon === "shield") return <Shield size={25} strokeWidth={1.9} />;
  return <Layers3 size={25} strokeWidth={1.9} />;
}
function ExamCard({ exam, questions, ctaLabel, questionsUnit, onClick }: { exam: Exam; questions: number; ctaLabel: string; questionsUnit: string; onClick: () => void }) {
  return (
    <button className="exam-card" onClick={onClick}>
      <div className="exam-card-top"><span className={`exam-icon ${exam.color}`}><ExamIcon icon={exam.icon} /></span><span className="exam-card-arrow"><ArrowUpRight size={18} /></span></div>
      <div className="exam-card-content"><span className="exam-category">{exam.category}</span><h3>{exam.name}</h3><p>{exam.description}</p></div>
      <div className="exam-card-bottom"><span><CircleHelp size={15} />{questions} {questionsUnit}</span><span>{ctaLabel} <ArrowRight size={15} /></span></div>
    </button>
  );
}
function Empty({ text }: { text: string }) {
  return <div className="empty-text"><CircleHelp size={25} /><p>{text}</p></div>;
}
