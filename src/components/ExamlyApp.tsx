"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  LayoutDashboard,
  BookOpen,
  ClipboardList,
  BarChart3,
  Bookmark,
  Settings,
  GraduationCap,
  Search,
  Bell,
  ChevronDown,
  ChevronRight,
  Plus,
  ArrowUpRight,
  ArrowRight,
  Clock3,
  Target,
  Flame,
  CheckCircle2,
  Play,
  CalendarDays,
  TrendingUp,
  Sparkles,
  Menu,
  X,
  LogOut,
  Moon,
  Sun,
  Shield,
  Users,
  Layers3,
  FileText,
  Landmark,
  Building2,
  TrainFront,
  LockKeyhole,
  Mail,
  Eye,
  EyeOff,
  ChevronLeft,
  Flag,
  RotateCcw,
  Download,
  Filter,
  SlidersHorizontal,
  Zap,
  Trophy,
  Check,
  AlertCircle,
  Camera,
  Lightbulb,
  Maximize2,
  Newspaper,
  Languages,
  Crown,
  Lock,
  Brain,
  Wand2,
  Radio,
  BookOpenCheck,
  LayoutGrid,
  MessageSquare,
  Loader2,
} from "lucide-react";
import { dict, type Lang } from "@/lib/i18n";
import { PerformanceAreaChart } from "./Charts";
import { AdBanner, DashboardSkeleton, Empty, PageHeading, StatCard } from "./SharedUi";
import SupportChatDrawer from "./SupportChatDrawer";
import type {
  AiExplanation,
  AiStudyPlan,
  Attempt,
  CategoryItem,
  Exam,
  ExamPost,
  MockTestTemplate,
  Question,
  Response,
  Subject,
  Topic,
  User,
  WorkspaceData,
  YoupiCheckoutSession,
} from "./types";
import {
  GUEST_MAX_QUESTIONS,
  NEGATIVE_MARK_OPTIONS,
  computeQuestionPenalty,
  fmtDate,
  formatNegativeMarkTag,
  mergeCategoryLists,
  mins,
  normalizeNegativeMarkRatio,
  resolveExamDefaultNegativeMark,
} from "./types";
import type { AdminFormState, PostFormState } from "./views/AdminView";
import ExamPatternDisplay from "./ExamPatternDisplay";
import { computeExamOverallTotals } from "@/lib/exam-pattern";
import {
  getDailyCaBundle,
  getStaticCatalogBundle,
  getStaticHindiBundle,
  getStaticQuestionsBundle,
  peekStaticCatalogBundle,
  peekStaticHindiBundle,
  updateStaticCatalogCache,
  updateStaticUpdatesHiCache,
  type RawExamsEn,
  type RawExamsHi,
  type RawPostEn,
  type RawQuestionHiMap,
  type RawUpdatesHi,
} from "@/lib/static-client-cache";
import {
  PROGRESSIVE_BATCH_SIZE,
  PREFETCH_REMAINING_THRESHOLD,
  buildSeenScopeKey,
  clearSeenScope,
  getExcludeIdsForFetch,
  recordSeenQuestionIds,
  type ProgressiveBatchMeta,
  type ProgressiveFetchFilters,
} from "@/lib/testBatchCache";

const AnalyticsView = dynamic(() => import("./views/AnalyticsView"), {
  loading: () => <div className="card view-skeleton">Loading analytics...</div>,
});
const MistakeNotebookView = dynamic(() => import("./views/MistakeNotebookView"), {
  loading: () => <div className="card view-skeleton">Loading mistake notebook...</div>,
});
const BookmarksView = dynamic(() => import("./views/BookmarksView"), {
  loading: () => <div className="card view-skeleton">Loading bookmarks...</div>,
});
const ExamUpdatesView = dynamic(() => import("./views/ExamUpdatesView"), {
  loading: () => <div className="card view-skeleton">Loading exam updates...</div>,
});
const MembershipView = dynamic(() => import("./views/MembershipView"), {
  loading: () => <div className="card view-skeleton">Loading membership...</div>,
});
const LeaderboardView = dynamic(() => import("./views/LeaderboardView"), {
  loading: () => <div className="card view-skeleton">Loading leaderboard...</div>,
});
const AdminView = dynamic(() => import("./views/AdminView"), {
  loading: () => <div className="card view-skeleton">Loading admin...</div>,
});

const STATIC_MUTATING_ACTIONS = new Set([
  "adminCategory",
  "adminToggleCategory",
  "adminDeleteCategory",
  "adminExam",
  "adminToggleExam",
  "adminDeleteExam",
  "adminSubject",
  "adminDeleteSubject",
  "adminTopic",
  "adminDeleteTopic",
  "adminPost",
  "adminTogglePostFeatured",
  "adminDeletePost",
  "adminBulkQuestions",
  "adminExamAddQuestions",
  "adminExamRemoveQuestion",
]);

const nav = [
  { key: "Overview" as const, href: "/", icon: LayoutDashboard },
  { key: "Explore Exams" as const, href: "/exams", icon: BookOpen },
  { key: "Practice Zone" as const, href: "/practice", icon: Target },
  { key: "Exam Updates" as const, href: "/latest-job-updates", icon: Newspaper },
  { key: "My Tests" as const, href: null, icon: ClipboardList },
  { key: "Analytics" as const, href: null, icon: BarChart3 },
  { key: "Leaderboard" as const, href: "/leaderboard", icon: Trophy },
  { key: "Bookmarks" as const, href: null, icon: Bookmark },
  { key: "Mistake Notebook" as const, href: null, icon: BookOpenCheck },
  { key: "Membership" as const, href: "/membership", icon: Crown },
];

const modes = [
  { name: "Topic Practice" as const, icon: Layers3, color: "blue" },
  { name: "Subject-Wise Test" as const, icon: BookOpen, color: "teal" },
  { name: "Full Mock Test" as const, icon: ClipboardList, color: "purple" },
  { name: "Daily Quiz" as const, icon: Zap, color: "orange" },
  { name: "Bookmarked" as const, icon: Bookmark, color: "rose" },
  { name: "Incorrect Questions" as const, icon: RotateCcw, color: "indigo" },
];

const ACTIVE_TEST_STORAGE_KEY = "aimt_active_test_v1";
const ACTIVE_TEST_QUESTIONS_SESSION_KEY = "aimt_active_test_questions_v1";
const DEMO_WORKSPACE_STORAGE_KEY = "aimt_demo_workspace_v1";
const GUEST_USED_STORAGE_KEY = "aimt_guest_attempted_v1";

type PersistedActiveTest = {
  attempt: Attempt;
  testQuestions: Question[];
  responses: Record<string, Response>;
  visitedIds: Record<string, boolean>;
  questionIndex: number;
  secondsLeft: number;
  sectionSecondsLeft: Record<string, number>;
  activeSectionId: string;
  activeNegativeMarking: boolean;
  activeNegativeMarkRatio?: number;
  testBilingual: boolean;
  batchMeta?: ProgressiveBatchMeta | null;
  savedAt: number;
};

function createClientAttemptId(prefix: string) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function ExamlyApp({
  initialData,
  initialPage = "Overview",
  initialExamSlug,
  initialPostSlug,
  pendingAuthSync = false,
}: {
  initialData?: WorkspaceData;
  initialPage?: string;
  initialExamSlug?: string;
  initialPostSlug?: string;
  pendingAuthSync?: boolean;
}) {
  const [data, setData] = useState<WorkspaceData | null>(() => initialData ?? null);
  const [dashboardLoading, setDashboardLoading] = useState<boolean>(() => Boolean(pendingAuthSync && !initialData?.user));
  const [demoQuestionsPool, setDemoQuestionsPool] = useState<Question[] | null>(null);
  const [staticCategoriesEn, setStaticCategoriesEn] = useState<CategoryItem[] | null>(() => peekStaticCatalogBundle()?.categories ?? null);
  const [staticCatalogEn, setStaticCatalogEn] = useState<RawExamsEn | null>(() => peekStaticCatalogBundle()?.catalog ?? null);
  const [staticUpdatesEn, setStaticUpdatesEn] = useState<RawPostEn[] | null>(() => peekStaticCatalogBundle()?.updates ?? null);
  const [hiExamsDict, setHiExamsDict] = useState<RawExamsHi | null>(() => peekStaticHindiBundle()?.exHi ?? null);
  const [hiUpdatesDict, setHiUpdatesDict] = useState<RawUpdatesHi | null>(() => peekStaticHindiBundle()?.upHi ?? null);
  const [hiQuestionsDict, setHiQuestionsDict] = useState<RawQuestionHiMap | null>(() => peekStaticHindiBundle()?.qMap ?? null);

  const [page, setPage] = useState(() => initialPage);
  const [lang, setLang] = useState<Lang>("en");
  const [dark, setDark] = useState(() => initialData?.user?.theme === "dark");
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
  const [config, setConfig] = useState({
    examId: "",
    subjectIds: [] as string[],
    topicIds: [] as string[],
    count: 10,
    difficulty: "Mixed",
    duration: 20,
    mode: "practice",
    source: "all",
    order: "random",
    language: "Bilingual",
    includeBookmarked: false,
    negativeMarking: true,
    negativeMarkRatio: 0.25,
    mockTestId: "",
    customTitle: "",
    useQuestionMix: false,
    mixEasy: 8,
    mixMedium: 12,
    mixHard: 5,
  });
  const [testBilingual, setTestBilingual] = useState(false);
  const [activeAttempt, setActiveAttempt] = useState<Attempt | null>(null);
  const [testQuestions, setTestQuestions] = useState<Question[]>([]);
  const [responses, setResponses] = useState<Record<string, Response>>({});
  const [visitedIds, setVisitedIds] = useState<Record<string, boolean>>({});
  const [activeNegativeMarkRatio, setActiveNegativeMarkRatio] = useState(0.25);
  const activeNegativeMarking = activeNegativeMarkRatio > 0;
  const [guestUsedQuestions, setGuestUsedQuestions] = useState(0);
  const [guestPromptedLogin, setGuestPromptedLogin] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState("");
  const [sectionSecondsLeft, setSectionSecondsLeft] = useState<Record<string, number>>({});
  const [questionIndex, setQuestionIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);
  const [result, setResult] = useState<{ attempt: Attempt; questions: Question[]; negativePenalty?: number } | null>(null);
  const [batchMeta, setBatchMeta] = useState<ProgressiveBatchMeta | null>(null);
  const [batchFetchStatus, setBatchFetchStatus] = useState<"idle" | "loading">("idle");
  const [waitingForNextBatch, setWaitingForNextBatch] = useState(false);

  // Freemium vs Paid Role & Retention States
  const [rolePreview, setRolePreview] = useState<"auto" | "FREE_USER" | "PAID_MEMBER">("auto");
  const [upgradeModal, setUpgradeModal] = useState<{ feature: string; benefit: string } | null>(null);
  const [localTopicDelta, setLocalTopicDelta] = useState(0);
  const [localWeeklyMocks, setLocalWeeklyMocks] = useState<Array<{ id: string; startedAt: string }>>([]);
  const [supportChatOpen, setSupportChatOpen] = useState(false);
  const [supportUnread, setSupportUnread] = useState(0);

  // AI Mentor states (Explain, Weak-Topic Quiz, Study Plan)
  const [aiQuotaOverride, setAiQuotaOverride] = useState<{ used: number; remaining: number; limit: number } | null>(null);
  const [aiExplanations, setAiExplanations] = useState<Record<string, AiExplanation>>({});
  const [aiExplainLoading, setAiExplainLoading] = useState<Record<string, boolean>>({});
  const [aiQuizOpen, setAiQuizOpen] = useState(false);
  const [aiQuizForm, setAiQuizForm] = useState({
    examId: initialData?.exams[0]?.id ?? "",
    subjectName: "Quantitative Aptitude",
    topicName: "Percentage & Profit Loss",
    difficulty: "Medium",
    count: 10,
    negativeMarking: true,
    negativeMarkRatio: resolveExamDefaultNegativeMark(initialData?.exams[0], 0.25),
  });
  const [aiStudyPlan, setAiStudyPlan] = useState<AiStudyPlan | null>(null);
  const [aiStudyPlanLoading, setAiStudyPlanLoading] = useState(false);
  const [adminTab, setAdminTab] = useState("Overview");
  const [adminForm, setAdminForm] = useState<AdminFormState>({
    name: "",
    category: "SSC Exams",
    description: "",
    defaultNegativeMark: 0.25,
    subjectWeightages: [],
    syllabus: [],
    examId: "",
    subjectId: "",
    text: "",
    textHi: "",
    options: ["", "", "", ""],
    optionsHi: ["", "", "", ""],
    correctAnswer: 0,
    explanation: "",
    explanationHi: "",
    difficulty: "Medium",
    topicId: "",
    marks: 1,
    negativeMarks: 0,
    id: "",
  });
  const [postForm, setPostForm] = useState<PostFormState>({
    id: "",
    examId: "",
    slug: "",
    category: "latest_jobs",
    organizationEn: "",
    organizationHi: "",
    titleEn: "",
    titleHi: "",
    summaryEn: "",
    summaryHi: "",
    bodyEn: "",
    bodyHi: "",
    vacancies: "",
    eligibilityEn: "",
    eligibilityHi: "",
    applicationFeeEn: "",
    applicationFeeHi: "",
    ageLimitEn: "",
    ageLimitHi: "",
    selectionProcessEn: "",
    selectionProcessHi: "",
    officialUrl: "",
    statusBadgeEn: "",
    statusBadgeHi: "",
    applyDeadline: "",
    examDateLabel: "",
    seoTitle: "",
    seoDescription: "",
    seoKeywords: "",
    focusKeyword: "",
    canonicalUrl: "",
    ogImage: "",
    noIndex: false,
    featured: false,
    importantDates: [],
    vacancyBreakdown: [],
    syllabus: [],
    faqs: [],
  });
  const [upiForm, setUpiForm] = useState(() => ({
    upiVpa: initialData?.upiSettings?.upiVpa ?? "allindiamocktest@upi",
    payeeName: initialData?.upiSettings?.payeeName ?? "AllIndiamocktest",
    customQrDataUrl: initialData?.upiSettings?.customQrDataUrl ?? "",
  }));
  const [profile, setProfile] = useState(() => ({
    name: initialData?.user?.name ?? "",
    mobile: initialData?.user?.mobile ?? "",
    avatar: initialData?.user?.avatar ?? "",
    currentPassword: "",
    newPassword: "",
  }));
  const [noteDraft, setNoteDraft] = useState<Record<string, string>>({});

  // Latest Job Updates & Newsletter state
  const [postFilter, setPostFilter] = useState<"all" | "latest_jobs" | "admit_card" | "result" | "answer_key" | "syllabus">("all");
  const [postSearch, setPostSearch] = useState("");
  const [selectedPostSlugOverride, setSelectedPostSlugOverride] = useState<string | null>(initialPostSlug ?? null);
  const [selectedPostOverride, setSelectedPostOverride] = useState<ExamPost | null>(null);
  const [bilingualReader, setBilingualReader] = useState(false);
  const [newsletterEmail, setNewsletterEmail] = useState(() => initialData?.user?.email ?? "");
  const [newsletterLang, setNewsletterLang] = useState<"en" | "hi" | "both">("both");
  const [subscribedLocal, setSubscribedLocal] = useState(false);

  // YouPI-PG UPI Checkout state
  const [youpiCheckout, setYoupiCheckout] = useState<YoupiCheckoutSession | null>(null);
  const [utrInput, setUtrInput] = useState("");

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const restoredActiveTestRef = useRef(false);
  const handledAutoOpenRef = useRef(false);
  const autoOpenHandlerRef = useRef<(() => void) | null>(null);
  const lastSavedTickAtRef = useRef(0);
  const latestActiveTestRef = useRef<PersistedActiveTest | null>(null);
  const secondsLeftRef = useRef(0);
  const sectionSecondsLeftRef = useRef<Record<string, number>>({});
  const prefetchPromiseRef = useRef<Promise<number> | null>(null);
  const waitingForNextBatchRef = useRef(false);
  const testQuestionsRef = useRef<Question[]>([]);
  const activeAttemptRef = useRef<Attempt | null>(null);
  const batchMetaRef = useRef<ProgressiveBatchMeta | null>(null);
  const t = dict[lang];

  const readStorage = (key: string) => {
    try { return localStorage.getItem(key); } catch { return null; }
  };
  const writeStorage = (key: string, value: string) => {
    try { localStorage.setItem(key, value); } catch {}
  };
  const removeStorage = (key: string) => {
    try { localStorage.removeItem(key); } catch {}
  };
  const readSessionStorage = (key: string) => {
    try { return sessionStorage.getItem(key); } catch { return null; }
  };
  const writeSessionStorage = (key: string, value: string) => {
    try { sessionStorage.setItem(key, value); } catch {}
  };
  const removeSessionStorage = (key: string) => {
    try { sessionStorage.removeItem(key); } catch {}
  };

  const isDemoClient = false;

  const persistActiveTest = useCallback((snapshot: PersistedActiveTest) => {
    writeStorage(ACTIVE_TEST_STORAGE_KEY, JSON.stringify(snapshot));
  }, []);

  const ensureHindiLoaded = useCallback(async () => {
    if (hiExamsDict && hiUpdatesDict && hiQuestionsDict) return;
    try {
      const bundle = await getStaticHindiBundle();
      if (bundle.exHi) setHiExamsDict(bundle.exHi);
      if (bundle.upHi) setHiUpdatesDict(bundle.upHi);
      setHiQuestionsDict(bundle.qMap);
    } catch {}
  }, [hiExamsDict, hiUpdatesDict, hiQuestionsDict]);

  const switchLang = (next: Lang) => {
    setLang(next);
    writeStorage("examly-lang", next);
    if (next === "hi") {
      void ensureHindiLoaded();
    }
  };

  const applyStaticCatalogBundle = useCallback((bundle: { categories: CategoryItem[] | null; catalog: RawExamsEn | null; updates: RawPostEn[] | null }) => {
    if (Array.isArray(bundle.categories)) setStaticCategoriesEn(bundle.categories);
    if (bundle.catalog) setStaticCatalogEn(bundle.catalog);
    if (Array.isArray(bundle.updates)) setStaticUpdatesEn(bundle.updates);
  }, []);

  const load = useCallback(async (silent = false) => {
    if (!silent) setDashboardLoading(true);
    try {
      setError("");
      const r = await fetch("/api/app", { cache: "no-store" });
      const j = await r.json();
      if (r.ok) {
        setData(j);
        if (j.upiSettings) {
          setUpiForm({
            upiVpa: j.upiSettings.upiVpa || "allindiamocktest@upi",
            payeeName: j.upiSettings.payeeName || "AllIndiamocktest",
            customQrDataUrl: j.upiSettings.customQrDataUrl || "",
          });
        }
        if (j.user) {
          removeStorage(DEMO_WORKSPACE_STORAGE_KEY);
          setGuestPromptedLogin(false);
          setProfile((p) => ({ ...p, name: j.user.name, mobile: j.user.mobile || "", avatar: j.user.avatar || "" }));
          setNewsletterEmail((prev) => prev || j.user.email || "");
          if (j.user.theme === "dark" || j.user.theme === "light") {
            const isDark = j.user.theme === "dark";
            setDark(isDark);
            writeStorage("examly-dark", String(isDark));
          }
        }
        const sharedPostId = new URLSearchParams(window.location.search).get("post");
        if (sharedPostId) {
          setSelectedPostSlugOverride(sharedPostId);
          setPage("Exam Updates");
        }
      } else {
        setError(j.error || "Unable to load workspace.");
      }
    } catch {
      setError("Unable to connect. Please refresh the page.");
    } finally {
      setDashboardLoading(false);
    }
  }, []);

  // Load static English JSON datasets once per session via deduplicated client cache
  useEffect(() => {
    let cancelled = false;
    void getStaticCatalogBundle()
      .then((bundle) => {
        if (!cancelled) applyStaticCatalogBundle(bundle);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [applyStaticCatalogBundle]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const savedDark = readStorage("examly-dark");
      if (!initialData?.user && savedDark === "true") setDark(true);
      const savedLang = readStorage("examly-lang");
      if (savedLang === "hi" || savedLang === "en") {
        setLang(savedLang);
        if (savedLang === "hi") {
          void ensureHindiLoaded();
        }
      }
      const savedRole = readStorage("allindiamocktest-role-preview");
      if (savedRole === "FREE_USER" || savedRole === "PAID_MEMBER") {
        setRolePreview(savedRole);
      }
      const todayKey = `aimt-topic-delta-${new Date().toISOString().slice(0, 10)}`;
      const savedDelta = Number(readStorage(todayKey) || "0");
      if (Number.isFinite(savedDelta) && savedDelta > 0) setLocalTopicDelta(savedDelta);
      const savedWeeklyMocks = readStorage("aimt-weekly-mocks-v1");
      if (savedWeeklyMocks) {
        try {
          const parsed = JSON.parse(savedWeeklyMocks) as Array<{ id?: unknown; startedAt?: unknown }>;
          const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
          if (Array.isArray(parsed)) {
            setLocalWeeklyMocks(
              parsed
                .filter((m) => typeof m?.id === "string" && typeof m?.startedAt === "string" && new Date(m.startedAt).getTime() >= cutoff)
                .map((m) => ({ id: String(m.id), startedAt: String(m.startedAt) }))
            );
          }
        } catch {}
      }

      const savedGuestUsed = Math.min(
        GUEST_MAX_QUESTIONS,
        Math.max(0, Math.floor(Number(readStorage(GUEST_USED_STORAGE_KEY) || "0") || 0))
      );
      setGuestUsedQuestions(savedGuestUsed);

      // Restore active test session from sessionStorage/localStorage (survives page reloads with zero DB reads)
      if (!restoredActiveTestRef.current) {
        restoredActiveTestRef.current = true;
        const savedTestRaw = readStorage(ACTIVE_TEST_STORAGE_KEY);
        if (savedTestRaw) {
          try {
            const parsed = JSON.parse(savedTestRaw) as PersistedActiveTest;
            const ageMs = Date.now() - Number(parsed.savedAt || 0);
            let sessionQs: Question[] | null = null;
            const sessionRaw = readSessionStorage(ACTIVE_TEST_QUESTIONS_SESSION_KEY);
            if (sessionRaw) {
              try {
                const sessionParsed = JSON.parse(sessionRaw) as { attemptId?: string; questions?: Question[] };
                if (sessionParsed?.attemptId === parsed?.attempt?.id && Array.isArray(sessionParsed.questions) && sessionParsed.questions.length > 0) {
                  sessionQs = sessionParsed.questions;
                }
              } catch {}
            }
            const restoredQs = sessionQs ?? parsed?.testQuestions;
            if (parsed?.attempt?.id && Array.isArray(restoredQs) && restoredQs.length > 0 && ageMs >= 0 && ageMs < 6 * 3600 * 1000) {
              const elapsedSec = Math.floor(ageMs / 1000);
              const nextSecondsLeft = parsed.attempt.duration > 0 ? Math.max(1, Number(parsed.secondsLeft || 0) - elapsedSec) : 0;
              const restoredRatio = normalizeNegativeMarkRatio(
                parsed.activeNegativeMarkRatio ?? (parsed.activeNegativeMarking ? 0.25 : 0),
                0.25
              );
              const restoredBatchMeta = parsed.batchMeta ?? null;
              activeAttemptRef.current = parsed.attempt;
              testQuestionsRef.current = restoredQs;
              batchMetaRef.current = restoredBatchMeta;
              setActiveAttempt(parsed.attempt);
              setTestQuestions(restoredQs);
              setBatchMeta(restoredBatchMeta);
              setBatchFetchStatus("idle");
              setWaitingForNextBatch(false);
              waitingForNextBatchRef.current = false;
              setResponses(parsed.responses || {});
              setVisitedIds(parsed.visitedIds || {});
              setQuestionIndex(Math.min(Math.max(0, Number(parsed.questionIndex) || 0), restoredQs.length - 1));
              secondsLeftRef.current = nextSecondsLeft;
              sectionSecondsLeftRef.current = parsed.sectionSecondsLeft || {};
              setSecondsLeft(nextSecondsLeft);
              setSectionSecondsLeft(parsed.sectionSecondsLeft || {});
              setActiveSectionId(parsed.activeSectionId || restoredQs[0]?.subjectId || "");
              setActiveNegativeMarkRatio(restoredRatio);
              setTestBilingual(Boolean(parsed.testBilingual));
              if (parsed.testBilingual) void ensureHindiLoaded();
              setNotice(savedLang === "hi" ? "आपका अधूरा टेस्ट पुनः लोड किया गया।" : "Resumed your in-progress test.");
            } else {
              removeStorage(ACTIVE_TEST_STORAGE_KEY);
              removeSessionStorage(ACTIVE_TEST_QUESTIONS_SESSION_KEY);
            }
          } catch {
            removeStorage(ACTIVE_TEST_STORAGE_KEY);
            removeSessionStorage(ACTIVE_TEST_QUESTIONS_SESSION_KEY);
          }
        }
      }

      const hasQueryAction = Boolean(window.location.search);
      removeStorage(DEMO_WORKSPACE_STORAGE_KEY);

      if (!initialData || pendingAuthSync || hasQueryAction) {
        void load();
      }
      const code = new URLSearchParams(window.location.search).get("authError");
      if (code) {
        const messages: Record<string, string> = {
          "google-not-configured": "Google sign-in is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in your environment or Cloudflare Worker secrets, or use email sign-in below.",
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
  }, [initialData, pendingAuthSync, load, ensureHindiLoaded]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  async function post(payload: Record<string, unknown>) {
    const r = await fetch("/api/app", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const j = await r.json();
    if (!r.ok) {
      const err = new Error(j.error || "Something went wrong") as Error & {
        status?: number;
        requiresForce?: boolean;
        inUseExams?: Array<{ id: string; name: string }>;
      };
      err.status = r.status;
      err.requiresForce = Boolean(j.requiresForce);
      if (Array.isArray(j.inUseExams)) err.inUseExams = j.inUseExams;
      throw err;
    }
    if (typeof payload.action === "string" && STATIC_MUTATING_ACTIONS.has(payload.action)) {
      if (j.catalogPatch && typeof j.catalogPatch === "object") {
        const patchObj = j.catalogPatch as Partial<{
          categories: CategoryItem[] | null;
          catalog: RawExamsEn | null;
          updates: RawPostEn[] | null;
          updatesHi?: RawUpdatesHi | null;
        }>;
        if (patchObj.updatesHi && typeof patchObj.updatesHi === "object") {
          updateStaticUpdatesHiCache(patchObj.updatesHi);
          setHiUpdatesDict(patchObj.updatesHi);
        }
        const merged = updateStaticCatalogCache(patchObj);
        applyStaticCatalogBundle(merged);
      }
      if (j.questionBankStats && typeof j.questionBankStats === "object") {
        const stats = j.questionBankStats as {
          totalActive?: number;
          examQuestionCounts?: Record<string, number>;
          subjectQuestionCounts?: Record<string, number>;
          examSubjectCounts?: Record<string, Record<string, number>>;
        };
        setData((prev) =>
          prev
            ? {
                ...prev,
                ...(stats.examQuestionCounts ? { examQuestionCounts: stats.examQuestionCounts } : {}),
                ...(stats.subjectQuestionCounts ? { subjectQuestionCounts: stats.subjectQuestionCounts } : {}),
                ...(stats.examSubjectCounts ? { examSubjectCounts: stats.examSubjectCounts } : {}),
                ...(typeof stats.totalActive === "number"
                  ? {
                      counts: { ...prev.counts, questions: stats.totalActive },
                      admin: prev.admin
                        ? { ...prev.admin, totalQuestions: stats.totalActive, hasMore: stats.totalActive > prev.admin.questions.length }
                        : prev.admin,
                    }
                  : {}),
              }
            : prev
        );
      }
    }
    return j;
  }

  const toggleDark = () => {
    const nextDark = !dark;
    const nextTheme = nextDark ? "dark" : "light";
    setDark(nextDark);
    writeStorage("examly-dark", String(nextDark));
    if (data?.user) {
      setData((prev) => (prev && prev.user ? { ...prev, user: { ...prev.user, theme: nextTheme } } : prev));
      void post({ action: "theme", theme: nextTheme })
        .then((res) => {
          if (res?.user) {
            setData((prev) => (prev ? { ...prev, user: res.user } : prev));
          }
        })
        .catch(() => {});
    }
  };

  const sharePost = async (item: ExamPost) => {
    const shareUrl = `${window.location.origin}/latest-job-updates/${encodeURIComponent(item.slug || item.id)}`;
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
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const guestRemaining = Math.max(0, GUEST_MAX_QUESTIONS - guestUsedQuestions);

  const promptGuestLogin = useCallback(
    (customMsg?: string) => {
      setGuestPromptedLogin(true);
      setAuthOpen(true);
      setError(
        customMsg ||
          (lang === "hi"
            ? "बिना लॉगिन के आपकी 15 प्रश्नों की फ्री सीमा पूरी हो गई है। आगे अभ्यास जारी रखने और परिणाम सहेजने के लिए साइन इन करें।"
            : "You have used your 15 free guest questions. Sign in with Google or Email to continue practicing and save your progress.")
      );
    },
    [lang]
  );

  const requireLogin = () => {
    if (!data?.user) {
      setAuthOpen(true);
      setError(lang === "hi" ? "अपनी प्रगति सहेजने और आगे बढ़ने के लिए साइन इन करें।" : "Sign in to save your progress and continue.");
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
    if (p !== "Exam Updates") {
      setSelectedPostOverride(null);
      setSelectedPostSlugOverride(null);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Merge cached catalog datasets + authoritative admin D1 state + on-demand Hindi overlay
  const catalogAuthoritative = Boolean(data?.catalogAuthoritative);
  const dataExams = data?.exams;
  const dataSubjects = data?.subjects;
  const dataTopics = data?.topics;
  const dataCategories = data?.categories;
  const dataPosts = data?.posts;

  const mergedExams = useMemo(() => {
    if (catalogAuthoritative && Array.isArray(dataExams)) {
      return dataExams.filter((e) => !e.deleted);
    }
    const map = new Map<string, Exam>();
    for (const e of staticCatalogEn?.exams ?? []) map.set(e.id, e);
    for (const e of dataExams ?? []) map.set(e.id, e);
    return Array.from(map.values()).filter((e) => !e.deleted);
  }, [staticCatalogEn, dataExams, catalogAuthoritative]);

  const mergedSubjects = useMemo(() => {
    const validExamIds = new Set(mergedExams.map((e) => e.id));
    const sourceSubjects = catalogAuthoritative && Array.isArray(dataSubjects)
      ? dataSubjects
      : (() => {
          const map = new Map<string, Subject>();
          for (const s of staticCatalogEn?.subjects ?? []) map.set(s.id, s);
          for (const s of dataSubjects ?? []) map.set(s.id, s);
          return Array.from(map.values());
        })();
    return sourceSubjects
      .filter((s) => !s.deleted && (!s.examId || !validExamIds.size || validExamIds.has(s.examId)))
      .map((s) => {
        const hiName = lang === "hi" ? hiExamsDict?.subjects?.[s.id] : undefined;
        return hiName ? { ...s, name: hiName } : s;
      });
  }, [staticCatalogEn, dataSubjects, catalogAuthoritative, mergedExams, lang, hiExamsDict]);

  const mergedTopics = useMemo(() => {
    const validSubjectIds = new Set(mergedSubjects.map((s) => s.id));
    const sourceTopics = catalogAuthoritative && Array.isArray(dataTopics)
      ? dataTopics
      : (() => {
          const map = new Map<string, Topic>();
          for (const tp of staticCatalogEn?.topics ?? []) map.set(tp.id, tp);
          for (const tp of dataTopics ?? []) map.set(tp.id, tp);
          return Array.from(map.values());
        })();
    return sourceTopics
      .filter((tp) => !tp.deleted && (!validSubjectIds.size || validSubjectIds.has(tp.subjectId)))
      .map((tp) => {
        const hiName = lang === "hi" ? hiExamsDict?.topics?.[tp.id] : undefined;
        return hiName ? { ...tp, name: hiName } : tp;
      });
  }, [staticCatalogEn, dataTopics, catalogAuthoritative, mergedSubjects, lang, hiExamsDict]);

  const mergedCategories = useMemo(() => {
    const baseCats = catalogAuthoritative && Array.isArray(dataCategories)
      ? dataCategories
      : (staticCategoriesEn ?? dataCategories ?? []);
    return mergeCategoryLists(
      baseCats,
      mergedExams.map((e) => e.category),
      baseCats.length === 0
    );
  }, [staticCategoriesEn, dataCategories, catalogAuthoritative, mergedExams]);

  const distinctSubjectCards = useMemo(() => {
    const map = new Map<string, { id: string; bestCount: number; name: string; examIds: string[]; count: number }>();
    for (const s of mergedSubjects) {
      const key = s.name.trim().toLowerCase();
      const existing = map.get(key);
      const qCount = data?.subjectQuestionCounts?.[s.id] ?? 0;
      if (existing) {
        if (s.examId) existing.examIds.push(s.examId);
        existing.count += qCount;
        if (qCount > existing.bestCount) {
          existing.id = s.id;
          existing.bestCount = qCount;
        }
      } else {
        map.set(key, {
          id: s.id,
          bestCount: qCount,
          name: s.name,
          examIds: s.examId ? [s.examId] : [],
          count: qCount,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [mergedSubjects, data?.subjectQuestionCounts]);

  const mergedPosts = useMemo(() => {
    if (catalogAuthoritative && Array.isArray(dataPosts)) {
      return dataPosts;
    }
    const map = new Map<string, ExamPost>();
    for (const p of staticUpdatesEn ?? []) {
      const hi = hiUpdatesDict?.[p.id];
      map.set(p.id, {
        id: p.id,
        slug: p.slug,
        examId: p.examId,
        category: p.category,
        organizationEn: p.organizationEn,
        organizationHi: hi?.organizationHi ?? p.organizationEn,
        titleEn: p.titleEn,
        titleHi: hi?.titleHi ?? p.titleEn,
        summaryEn: p.summaryEn,
        summaryHi: hi?.summaryHi ?? p.summaryEn,
        bodyEn: p.bodyEn,
        bodyHi: hi?.bodyHi ?? p.bodyEn,
        vacancies: p.vacancies,
        eligibilityEn: p.eligibilityEn,
        eligibilityHi: hi?.eligibilityHi ?? p.eligibilityEn,
        applicationFeeEn: p.applicationFeeEn ?? null,
        applicationFeeHi: hi?.applicationFeeHi ?? p.applicationFeeEn ?? null,
        ageLimitEn: p.ageLimitEn ?? null,
        ageLimitHi: hi?.ageLimitHi ?? p.ageLimitEn ?? null,
        selectionProcessEn: p.selectionProcessEn ?? null,
        selectionProcessHi: hi?.selectionProcessHi ?? p.selectionProcessEn ?? null,
        officialUrl: p.officialUrl ?? null,
        statusBadgeEn: p.statusBadgeEn ?? null,
        statusBadgeHi: hi?.statusBadgeHi ?? p.statusBadgeEn ?? null,
        applyDeadline: p.applyDeadline,
        examDateLabel: p.examDateLabel,
        importantDates: p.importantDates.map((d, idx) => ({
          labelEn: d.labelEn,
          dateEn: d.dateEn,
          labelHi: hi?.importantDatesHi?.[idx]?.labelHi ?? d.labelEn,
          dateHi: hi?.importantDatesHi?.[idx]?.dateHi ?? d.dateEn,
        })),
        vacancyBreakdown: p.vacancyBreakdown.map((v, idx) => ({
          postEn: v.postEn,
          count: v.count,
          eligibilityEn: v.eligibilityEn,
          postHi: hi?.vacancyBreakdownHi?.[idx]?.postHi ?? v.postEn,
          eligibilityHi: hi?.vacancyBreakdownHi?.[idx]?.eligibilityHi ?? v.eligibilityEn,
        })),
        syllabus: p.syllabus.map((st, sIdx) => {
          const stHi = hi?.syllabusHi?.[sIdx];
          return {
            stageEn: st.stageEn,
            stageHi: stHi?.stageHi ?? st.stageEn,
            ...(st.durationEn ? { durationEn: st.durationEn } : {}),
            ...(stHi?.durationHi || st.durationEn ? { durationHi: stHi?.durationHi ?? st.durationEn } : {}),
            ...(st.negativeMarkingEn ? { negativeMarkingEn: st.negativeMarkingEn } : {}),
            ...(stHi?.negativeMarkingHi || st.negativeMarkingEn ? { negativeMarkingHi: stHi?.negativeMarkingHi ?? st.negativeMarkingEn } : {}),
            ...(st.modeEn ? { modeEn: st.modeEn } : {}),
            ...(stHi?.modeHi || st.modeEn ? { modeHi: stHi?.modeHi ?? st.modeEn } : {}),
            ...(st.totalQuestions !== undefined ? { totalQuestions: st.totalQuestions } : {}),
            ...(st.totalMarks !== undefined ? { totalMarks: st.totalMarks } : {}),
            subjects: st.subjects.map((sub, subIdx) => {
              const subHi = stHi?.subjectsHi?.[subIdx];
              return {
                nameEn: sub.nameEn,
                ...(sub.questionCount !== undefined ? { questionCount: sub.questionCount } : {}),
                ...(sub.totalMarks !== undefined ? { totalMarks: sub.totalMarks } : {}),
                ...(sub.durationEn ? { durationEn: sub.durationEn } : {}),
                marks: sub.marks,
                topicsEn: sub.topicsEn,
                nameHi: subHi?.nameHi ?? sub.nameEn,
                topicsHi: subHi?.topicsHi ?? sub.topicsEn,
              };
            }),
          };
        }),
        faqs: (p.faqs ?? []).map((fq, idx) => ({
          questionEn: fq.questionEn,
          answerEn: fq.answerEn,
          questionHi: hi?.faqsHi?.[idx]?.questionHi ?? fq.questionEn,
          answerHi: hi?.faqsHi?.[idx]?.answerHi ?? fq.answerEn,
        })),
        seoTitle: p.seoTitle ?? null,
        seoDescription: p.seoDescription ?? null,
        seoKeywords: Array.isArray(p.seoKeywords) ? p.seoKeywords : [],
        focusKeyword: p.focusKeyword ?? null,
        canonicalUrl: p.canonicalUrl ?? null,
        ogImage: p.ogImage ?? null,
        noIndex: Boolean(p.noIndex),
        featured: p.featured,
        publishedAt: p.publishedAt,
        updatedAt: p.updatedAt ?? p.publishedAt,
      });
    }
    for (const p of dataPosts ?? []) {
      map.set(p.id, p);
    }
    return Array.from(map.values());
  }, [staticUpdatesEn, hiUpdatesDict, dataPosts, catalogAuthoritative]);

  const selectedPost = useMemo(() => {
    if (selectedPostOverride) {
      return mergedPosts.find((p) => p.id === selectedPostOverride.id) ?? selectedPostOverride;
    }
    if (selectedPostSlugOverride) {
      return mergedPosts.find((p) => p.slug === selectedPostSlugOverride || p.id === selectedPostSlugOverride) ?? null;
    }
    return null;
  }, [selectedPostOverride, selectedPostSlugOverride, mergedPosts]);

  const hydrateQuestion = useCallback(
    (q: Question): Question => {
      const hi = hiQuestionsDict?.[q.id];
      if (!hi) return q;
      return {
        ...q,
        textHi: q.textHi || hi.textHi,
        optionsHi: q.optionsHi?.length ? q.optionsHi : hi.optionsHi,
        explanationHi: q.explanationHi || hi.explanationHi,
      };
    },
    [hiQuestionsDict]
  );

  const hydratedTestQuestions = useMemo(() => testQuestions.map(hydrateQuestion), [testQuestions, hydrateQuestion]);
  const hydratedBookmarkQuestions = useMemo(
    () => (data?.bookmarkQuestions ?? []).map(hydrateQuestion),
    [data?.bookmarkQuestions, hydrateQuestion]
  );
  const hydratedMistakeQuestions = useMemo(
    () => (data?.mistakeQuestions ?? []).map(hydrateQuestion),
    [data?.mistakeQuestions, hydrateQuestion]
  );
  const hydratedResult = useMemo(
    () => (result ? { ...result, questions: result.questions.map(hydrateQuestion) } : null),
    [result, hydrateQuestion]
  );

  const resultStats = useMemo(() => {
    if (!hydratedResult) return null;
    const totalQs = Math.max(1, hydratedResult.questions.length);
    const corr = hydratedResult.attempt.correct ?? 0;
    const incorr = hydratedResult.attempt.incorrect ?? 0;
    const accuracyPct = Math.round((corr / totalQs) * 100);
    const avgTimePerQ = Math.max(1, Math.round((hydratedResult.attempt.timeSpent || totalQs * 25) / totalQs));
    const wrongQuestionIds = hydratedResult.questions
      .filter((q) => {
        const r = hydratedResult.attempt.responses[q.id];
        return (r?.selected.length ?? 0) > 0 && JSON.stringify([...(r?.selected || [])].sort()) !== JSON.stringify([...(q.correctAnswers || [])].sort());
      })
      .map((q) => q.id);
    return { totalQs, corr, incorr, accuracyPct, avgTimePerQ, wrongQuestionIds };
  }, [hydratedResult]);

  const examDisplayName = (e: Exam) => (lang === "hi" && hiExamsDict?.exams?.[e.id]?.nameHi) || e.name;
  const examDisplayCategory = (e: Exam) => (lang === "hi" && hiExamsDict?.exams?.[e.id]?.categoryHi) || e.category;
  const examDisplayDesc = (e: Exam) => (lang === "hi" && hiExamsDict?.exams?.[e.id]?.descriptionHi) || e.description || "";

  const realIsPaid = Boolean(data?.user?.isAdFree ?? data?.isAdFree);
  const isPaidMember = rolePreview === "PAID_MEMBER" ? true : rolePreview === "FREE_USER" ? false : realIsPaid;
  const isAdFree = isPaidMember;

  const setRoleState = (next: "FREE_USER" | "PAID_MEMBER") => {
    setRolePreview(next);
    writeStorage("allindiamocktest-role-preview", next);
    setNotice(
      next === "PAID_MEMBER"
        ? (lang === "hi" ? "PAID_MEMBER व्यू सक्रिय: विज्ञापन-मुक्त अनुभव, असीमित मॉक, एनालिटिक्स, बुकमार्क और मिस्टेक नोटबुक अनलॉक।" : "Switched to PAID_MEMBER view: Ad-free, unlimited mocks, Analytics, Bookmarks & Mistake Notebook unlocked.")
        : (lang === "hi" ? "FREE_USER व्यू सक्रिय: विज्ञापन चालू, 1 मॉक/सप्ताह (एनालिटिक्स, बुकमार्क व मिस्टेक नोटबुक लॉक)।" : "Switched to FREE_USER view: Ads active, 1 mock/week (Analytics, Bookmarks & Mistake Notebook Pro-only).")
    );
  };

  const openUpgradeModal = (feature: string, benefit: string) => {
    setUpgradeModal({ feature, benefit });
  };

  const openWeeklyMockUpgradeModal = (featureTitle?: string) => {
    openUpgradeModal(
      featureTitle || (lang === "hi" ? "साप्ताहिक फ्री मॉक सीमा पूर्ण (1/सप्ताह)" : "Weekly Free Mock Test Limit Reached"),
      lang === "hi"
        ? "फ्री खातों में प्रति सप्ताह 1 फुल मॉक टेस्ट और विज्ञापन होते हैं। असीमित मॉक टेस्ट और विज्ञापन-मुक्त तैयारी के लिए प्रो अपग्रेड करें।"
        : "Free accounts include 1 full mock test per week (with unlimited daily practice questions). Upgrade to Pro from ₹29/month for unlimited mock tests and a 100% ad-free experience."
    );
  };

  const todayTopicUsed = Math.max(data?.todayTopicCount ?? 0, localTopicDelta);
  const [weekCutoffMs] = useState(() => Date.now() - 7 * 24 * 60 * 60 * 1000);
  const recentServerMockIds = new Set(
    (data?.attempts ?? [])
      .filter((a) => (a.mode === "mock" || a.mode === "weekly_mock") && new Date(a.startedAt).getTime() >= weekCutoffMs)
      .map((a) => a.id)
  );
  const extraLocalMockCount = localWeeklyMocks.filter(
    (m) => !recentServerMockIds.has(m.id) && new Date(m.startedAt).getTime() >= weekCutoffMs
  ).length;
  const weeklyMockUsed = Math.max(data?.weeklyMockUsedCount ?? 0, recentServerMockIds.size) + extraLocalMockCount;
  const WEEKLY_FREE_MOCK_LIMIT = data?.weeklyMockLimit ?? 1;
  const weeklyMockRemaining = Math.max(0, WEEKLY_FREE_MOCK_LIMIT - weeklyMockUsed);
  const canAttemptMock = isPaidMember || weeklyMockRemaining > 0;
  const aiQuota = aiQuotaOverride ?? data?.aiQuota ?? { used: 0, remaining: 30, limit: 30 };

  const fetchStaticQuestionsClient = useCallback(async (): Promise<Question[]> => {
    if (demoQuestionsPool && demoQuestionsPool.length > 0) return demoQuestionsPool;
    const combined = await getStaticQuestionsBundle();
    setDemoQuestionsPool(combined);
    return combined;
  }, [demoQuestionsPool]);

  const launchAttemptSession = useCallback(
    (
      attempt: Attempt,
      qs: Question[],
      negRatioOrFlag: number | boolean,
      initialBatchMeta: ProgressiveBatchMeta | null = null
    ) => {
      const nextRatio = normalizeNegativeMarkRatio(negRatioOrFlag, 0);
      const totalSec = Math.max(0, attempt.duration * 60);
      const countsBySub: Record<string, number> = {};
      for (const q of qs) countsBySub[q.subjectId] = (countsBySub[q.subjectId] || 0) + 1;
      const secMap: Record<string, number> = {};
      if (totalSec > 0 && qs.length > 0) {
        for (const [sid, cnt] of Object.entries(countsBySub)) {
          secMap[sid] = Math.max(60, Math.round((cnt / qs.length) * totalSec));
        }
      }
      const initialVisited = qs[0]?.id ? { [qs[0].id]: true } : {};
      const firstSubId = qs[0]?.subjectId ?? "";
      prefetchPromiseRef.current = null;
      waitingForNextBatchRef.current = false;
      setWaitingForNextBatch(false);
      setBatchFetchStatus("idle");
      activeAttemptRef.current = attempt;
      testQuestionsRef.current = qs;
      batchMetaRef.current = initialBatchMeta;
      setActiveAttempt(attempt);
      setTestQuestions(qs);
      setBatchMeta(initialBatchMeta);
      setResponses({});
      setQuestionIndex(0);
      setActiveNegativeMarkRatio(nextRatio);
      setVisitedIds(initialVisited);
      secondsLeftRef.current = totalSec;
      sectionSecondsLeftRef.current = secMap;
      setSecondsLeft(totalSec);
      setSectionSecondsLeft(secMap);
      setActiveSectionId(firstSubId);
      setConfigOpen(false);
      setAiQuizOpen(false);
      writeSessionStorage(
        ACTIVE_TEST_QUESTIONS_SESSION_KEY,
        JSON.stringify({ attemptId: attempt.id, questions: qs })
      );
      persistActiveTest({
        attempt,
        testQuestions: qs,
        responses: {},
        visitedIds: initialVisited,
        questionIndex: 0,
        secondsLeft: totalSec,
        sectionSecondsLeft: secMap,
        activeSectionId: firstSubId,
        activeNegativeMarking: nextRatio > 0,
        activeNegativeMarkRatio: nextRatio,
        testBilingual,
        batchMeta: initialBatchMeta,
        savedAt: Date.now(),
      });
    },
    [persistActiveTest, testBilingual]
  );

  const startProgressiveTest = useCallback(
    async ({
      filters,
      targetCount,
      duration,
      negativeMarkRatio,
      customTitle,
    }: {
      filters: ProgressiveFetchFilters;
      targetCount: number;
      duration: number;
      negativeMarkRatio: number;
      customTitle?: string;
    }) => {
      const isGuest = !data?.user;
      if (isGuest && guestRemaining <= 0) {
        promptGuestLogin();
        return;
      }
      const effectiveTarget = isGuest ? Math.min(targetCount, Math.max(1, guestRemaining)) : targetCount;
      const scopeKey = buildSeenScopeKey(filters);
      const initialBatchSize = Math.min(PROGRESSIVE_BATCH_SIZE, effectiveTarget);
      const excludeIds = getExcludeIdsForFetch(scopeKey, []);
      if (filters.language !== "English") {
        void ensureHindiLoaded();
      }
      const res = await post({
        action: isGuest ? "startGuest" : "start",
        examId: filters.examId || "",
        subjectIds: filters.subjectIds ?? [],
        topicIds: filters.topicIds ?? [],
        mode: filters.mode,
        source: filters.source ?? "all",
        difficulty: filters.difficulty ?? "Mixed",
        language: filters.language ?? (lang === "hi" ? "Hindi" : "English"),
        order: filters.order ?? "random",
        includeBookmarked: filters.includeBookmarked ?? false,
        mockTestId: filters.mockTestId || undefined,
        customTitle: customTitle || undefined,
        count: effectiveTarget,
        batchSize: initialBatchSize,
        excludeIds,
        duration,
        negativeMarking: negativeMarkRatio > 0,
        negativeMarkRatio,
        questionMix: filters.useQuestionMix
          ? { easy: filters.mixEasy ?? 0, medium: filters.mixMedium ?? 0, hard: filters.mixHard ?? 0 }
          : undefined,
        ...(isGuest ? {} : { previewPaid: isPaidMember }),
      });

      const pickedQs = Array.isArray(res.questions) ? (res.questions as Question[]) : [];
      if (res.resetSeenScope) {
        clearSeenScope(scopeKey);
      }
      recordSeenQuestionIds(
        scopeKey,
        pickedQs.map((q) => q.id)
      );

      const canPrefetchMore =
        effectiveTarget > initialBatchSize &&
        pickedQs.length >= initialBatchSize &&
        res.hasMorePool !== false;

      const nextBatchMeta: ProgressiveBatchMeta = {
        enabled: canPrefetchMore,
        targetCount: effectiveTarget,
        batchSize: PROGRESSIVE_BATCH_SIZE,
        poolExhausted: !canPrefetchMore,
        scopeKey,
        filters,
      };

      if (filters.language === "Hindi") switchLang("hi");
      setTestBilingual(filters.language === "Bilingual");
      launchAttemptSession(
        res.attempt,
        pickedQs,
        res.attempt?.negativeMarkRatio ?? negativeMarkRatio,
        nextBatchMeta
      );
    },
    [data?.user, guestRemaining, isPaidMember, lang, launchAttemptSession, promptGuestLogin, ensureHindiLoaded]
  );

  const startQuickSubjectTest = async (sub: { id: string; name: string }) => {
    if (!data?.user && guestRemaining <= 0) {
      promptGuestLogin();
      return;
    }
    await run(async () => {
      const sysDefaultNeg = normalizeNegativeMarkRatio(
        data?.systemSettings?.defaultNegativeMarkRatio ?? (data?.systemSettings?.defaultNegativeMarking === false ? 0 : 0.25),
        0.25
      );
      await startProgressiveTest({
        filters: {
          examId: "",
          subjectIds: [sub.id],
          topicIds: [],
          mode: "subject",
          source: "all",
          difficulty: "Mixed",
          language: lang === "hi" ? "Hindi" : "English",
          order: "random",
          includeBookmarked: false,
        },
        targetCount: 25,
        duration: 20,
        negativeMarkRatio: sysDefaultNeg,
        customTitle: `${sub.name} Sectional Test`,
      });
    });
  };

  const startQuickExamPractice = async (exam: Exam) => {
    if (!data?.user && guestRemaining <= 0) {
      promptGuestLogin();
      return;
    }
    await run(async () => {
      const defaultNegRatio =
        exam.defaultNegativeMark !== undefined ? resolveExamDefaultNegativeMark(exam, 0) : 0;
      await startProgressiveTest({
        filters: {
          examId: exam.id,
          subjectIds: [],
          topicIds: [],
          mode: "practice",
          source: "all",
          difficulty: "Mixed",
          language: lang === "hi" ? "Hindi" : "English",
          order: "random",
          includeBookmarked: false,
        },
        targetCount: 25,
        duration: 20,
        negativeMarkRatio: defaultNegRatio,
      });
    });
  };

  const prefetchNextBatch = useCallback(
    async (advanceOnComplete = false): Promise<number> => {
      if (advanceOnComplete) {
        waitingForNextBatchRef.current = true;
        setWaitingForNextBatch(true);
      }
      if (prefetchPromiseRef.current) {
        return prefetchPromiseRef.current;
      }

      const meta = batchMetaRef.current;
      const attempt = activeAttemptRef.current;
      const currentQs = testQuestionsRef.current;

      if (!attempt || !meta || !meta.enabled || meta.poolExhausted || currentQs.length >= meta.targetCount) {
        if (advanceOnComplete) {
          waitingForNextBatchRef.current = false;
          setWaitingForNextBatch(false);
        }
        return 0;
      }

      const remainingTarget = Math.max(0, meta.targetCount - currentQs.length);
      const batchSize = Math.min(meta.batchSize, remainingTarget);
      if (batchSize <= 0) {
        waitingForNextBatchRef.current = false;
        setWaitingForNextBatch(false);
        return 0;
      }

      const runPromise = (async () => {
        setBatchFetchStatus("loading");
        try {
          const isGuest = !data?.user;
          const excludeIds = getExcludeIdsForFetch(
            meta.scopeKey,
            currentQs.map((q) => q.id)
          );
          const j = await post({
            action: isGuest ? "fetchGuestBatch" : "fetchTestBatch",
            attemptId: attempt.id,
            alreadyFetchedCount: currentQs.length,
            batchSize,
            examId: meta.filters.examId || "",
            subjectIds: meta.filters.subjectIds ?? [],
            topicIds: meta.filters.topicIds ?? [],
            mode: meta.filters.mode,
            source: meta.filters.source ?? "all",
            difficulty: meta.filters.difficulty ?? "Mixed",
            language: meta.filters.language ?? (lang === "hi" ? "Hindi" : "English"),
            order: meta.filters.order ?? "random",
            includeBookmarked: meta.filters.includeBookmarked ?? false,
            mockTestId: meta.filters.mockTestId || undefined,
            questionMix: meta.filters.useQuestionMix
              ? {
                  easy: meta.filters.mixEasy ?? 0,
                  medium: meta.filters.mixMedium ?? 0,
                  hard: meta.filters.mixHard ?? 0,
                }
              : undefined,
            excludeIds,
            ...(isGuest ? {} : { previewPaid: isPaidMember }),
          });

          if (activeAttemptRef.current?.id !== attempt.id) {
            return 0;
          }

          const latestQs = testQuestionsRef.current;
          const existingSet = new Set(latestQs.map((q) => q.id));
          const incoming = Array.isArray(j.questions) ? (j.questions as Question[]) : [];
          const freshQs = incoming.filter((q) => q?.id && !existingSet.has(q.id));
          const nextQs = freshQs.length > 0 ? [...latestQs, ...freshQs] : latestQs;

          if (freshQs.length > 0) {
            recordSeenQuestionIds(
              meta.scopeKey,
              freshQs.map((q) => q.id)
            );
            testQuestionsRef.current = nextQs;
            setTestQuestions(nextQs);

            const latestAttempt = activeAttemptRef.current;
            if (latestAttempt) {
              const addedMarks = freshQs.reduce((sum, q) => sum + (Number(q.marks) || 1), 0);
              const updatedAttempt: Attempt = {
                ...latestAttempt,
                questionIds: [...latestAttempt.questionIds, ...freshQs.map((q) => q.id)],
                maxScore: Number(((latestAttempt.maxScore ?? 0) + addedMarks).toFixed(2)),
              };
              activeAttemptRef.current = updatedAttempt;
              setActiveAttempt(updatedAttempt);
            }

            setSectionSecondsLeft((prev) => {
              let changed = false;
              const nextSec = { ...prev };
              for (const q of freshQs) {
                if (q.subjectId && nextSec[q.subjectId] === undefined) {
                  nextSec[q.subjectId] = Math.max(60, Math.round((secondsLeftRef.current || 600) * 0.25));
                  changed = true;
                }
              }
              if (changed) sectionSecondsLeftRef.current = nextSec;
              return changed ? nextSec : prev;
            });

            writeSessionStorage(
              ACTIVE_TEST_QUESTIONS_SESSION_KEY,
              JSON.stringify({ attemptId: attempt.id, questions: nextQs })
            );
          }

          const nextExhausted =
            j.hasMore === false ||
            freshQs.length === 0 ||
            incoming.length < batchSize ||
            nextQs.length >= meta.targetCount;

          const updatedMeta: ProgressiveBatchMeta = {
            ...meta,
            poolExhausted: nextExhausted,
          };
          batchMetaRef.current = updatedMeta;
          setBatchMeta(updatedMeta);

          if (waitingForNextBatchRef.current) {
            if (freshQs.length > 0) {
              const nextIdx = latestQs.length;
              const firstNew = freshQs[0];
              setQuestionIndex(nextIdx);
              if (firstNew) {
                setVisitedIds((prev) => (prev[firstNew.id] ? prev : { ...prev, [firstNew.id]: true }));
                setActiveSectionId(firstNew.subjectId);
              }
            } else {
              setConfirmSubmit(true);
            }
          }
          return freshQs.length;
        } catch {
          return 0;
        } finally {
          prefetchPromiseRef.current = null;
          setBatchFetchStatus("idle");
          if (waitingForNextBatchRef.current) {
            waitingForNextBatchRef.current = false;
            setWaitingForNextBatch(false);
          }
        }
      })();

      prefetchPromiseRef.current = runPromise;
      return runPromise;
    },
    [data?.user, isPaidMember, lang]
  );

  const jumpToQuestion = (idx: number) => {
    if (idx < 0 || idx >= hydratedTestQuestions.length) return;
    const target = hydratedTestQuestions[idx];
    setQuestionIndex(idx);
    if (target) {
      setVisitedIds((prev) => (prev[target.id] ? prev : { ...prev, [target.id]: true }));
      setActiveSectionId(target.subjectId);
    }
  };

  const handleNextQuestionAction = useCallback(() => {
    const atLastLoaded = questionIndex >= hydratedTestQuestions.length - 1;
    if (!atLastLoaded) {
      jumpToQuestion(questionIndex + 1);
      return;
    }
    const meta = batchMetaRef.current;
    const hasMoreToFetch = Boolean(
      meta?.enabled && !meta.poolExhausted && hydratedTestQuestions.length < meta.targetCount
    );
    if (hasMoreToFetch) {
      void prefetchNextBatch(true);
    } else {
      setConfirmSubmit(true);
    }
  }, [questionIndex, hydratedTestQuestions, prefetchNextBatch]);

  const activeMockTests = useMemo(
    () => (data?.mockTests ?? []).filter((m) => m.active),
    [data?.mockTests]
  );

  const applyMockPreset = (preset: MockTestTemplate) => {
    const mixTotal = preset.easyCount + preset.mediumCount + preset.hardCount;
    const presetExam = mergedExams.find((e) => e.id === preset.examId);
    const presetNegRatio = normalizeNegativeMarkRatio(
      preset.negativeMarkRatio ?? (preset.negativeMarking ? resolveExamDefaultNegativeMark(presetExam, 0.25) : 0),
      0
    );
    const rawCount = mixTotal > 0 ? mixTotal : preset.questionCount;
    const isGuest = !data?.user;
    const cappedCount = isGuest ? Math.min(rawCount, Math.max(1, guestRemaining)) : rawCount;
    const allowMix = mixTotal > 0 && (!isGuest || mixTotal <= guestRemaining);
    setConfig((c) => ({
      ...c,
      mockTestId: preset.id,
      customTitle: preset.title,
      examId: preset.examId ?? "",
      subjectIds: [...preset.subjectIds],
      topicIds: [...preset.topicIds],
      mode: "mock",
      duration: preset.defaultDuration,
      count: cappedCount,
      useQuestionMix: allowMix,
      mixEasy: preset.easyCount,
      mixMedium: preset.mediumCount,
      mixHard: preset.hardCount,
      difficulty: "Mixed",
      negativeMarking: presetNegRatio > 0,
      negativeMarkRatio: presetNegRatio,
      source: !isPaidMember && (c.source === "bookmarked" || c.source === "incorrect") ? "all" : c.source,
      includeBookmarked: isPaidMember ? c.includeBookmarked : false,
      language: lang === "hi" ? "Hindi" : "English",
    }));
  };

  const openMockTestConfig = (preset: MockTestTemplate) => {
    if (!data?.user) {
      if (guestRemaining <= 0) {
        promptGuestLogin();
        return;
      }
      applyMockPreset(preset);
      setConfigOpen(true);
      return;
    }
    if (!canAttemptMock) {
      openWeeklyMockUpgradeModal();
      return;
    }
    applyMockPreset(preset);
    setConfigOpen(true);
  };

  const openConfig = (examId = "", mode = "practice", source = "all", subjectId = "") => {
    if (!isPaidMember && (source === "bookmarked" || source === "incorrect")) {
      openUpgradeModal(
        source === "bookmarked"
          ? (lang === "hi" ? "बुकमार्क प्रश्नों का अभ्यास (Pro)" : "Bookmarked Question Pool")
          : (lang === "hi" ? "गलत प्रश्नों का अभ्यास (Pro)" : "Incorrect Question Pool"),
        lang === "hi"
          ? "बुकमार्क और गलत प्रश्नों का कस्टम अभ्यास केवल प्रो सदस्यों के लिए उपलब्ध है।"
          : "Practicing saved bookmarks and Mistake Notebook pools is exclusively for Pro Members."
      );
      return;
    }
    if (!data?.user && guestRemaining <= 0) {
      promptGuestLogin();
      return;
    }
    const isSubjectMode = mode === "subject";
    const targetExamId = isSubjectMode && subjectId && !examId
      ? ""
      : examId || config.examId || mergedExams[0]?.id || "";
    if (data?.user && mode === "mock" && !canAttemptMock) {
      openWeeklyMockUpgradeModal();
      return;
    }
    const targetExam = mergedExams.find((e) => e.id === targetExamId);
    const sysDefaultNeg = normalizeNegativeMarkRatio(
      data?.systemSettings?.defaultNegativeMarkRatio ?? (data?.systemSettings?.defaultNegativeMarking === false ? 0 : 0.25),
      0.25
    );
    const defaultNegRatio =
      mode === "practice"
        ? (targetExam?.defaultNegativeMark !== undefined ? resolveExamDefaultNegativeMark(targetExam, 0) : 0)
        : resolveExamDefaultNegativeMark(targetExam, sysDefaultNeg);

    const maxCount = mode === "mock" || isSubjectMode ? 25 : 10;
    const safeSource = !isPaidMember && (source === "bookmarked" || source === "incorrect") ? "all" : source || "all";
    const baseCount =
      safeSource === "bookmarked" || safeSource === "incorrect"
        ? Math.min(10, maxCount)
        : mode === "mock" || isSubjectMode
        ? Math.min(25, maxCount)
        : Math.max(5, maxCount);
    const finalCount = !data?.user ? Math.min(baseCount, Math.max(1, guestRemaining)) : baseCount;

    setConfig((c) => ({
      ...c,
      mockTestId: "",
      customTitle: "",
      useQuestionMix: false,
      mixEasy: 8,
      mixMedium: 12,
      mixHard: 5,
      examId: targetExamId,
      subjectIds: subjectId ? [subjectId] : [],
      topicIds: [],
      mode,
      source: safeSource,
      includeBookmarked: isPaidMember ? c.includeBookmarked : false,
      count: finalCount,
      duration: mode === "mock" ? (data?.systemSettings?.defaultTestDuration ?? 45) : isSubjectMode ? 20 : mode === "speed" ? 10 : 20,
      language: lang === "hi" ? "Hindi" : "English",
      negativeMarking: defaultNegRatio > 0,
      negativeMarkRatio: defaultNegRatio,
    }));
    setConfigOpen(true);
  };

  useEffect(() => {
    autoOpenHandlerRef.current = () => {
      if (handledAutoOpenRef.current || activeAttempt) return;
      if (typeof window === "undefined") return;
      const params = new URLSearchParams(window.location.search);
      if (params.get("autoOpen") !== "1") return;
      const mockTestId = params.get("mockTestId") || "";
      const examId = params.get("examId") || "";
      const subjectId = params.get("subjectId") || "";
      const modeParam = params.get("mode") || (subjectId ? "subject" : "mock");
      const langParam = params.get("lang");
      const validLang = langParam === "Hindi" || langParam === "English" || langParam === "Bilingual" ? langParam : null;

      if (mockTestId) {
        const preset = activeMockTests.find((mt) => mt.id === mockTestId);
        if (!preset) return;
        handledAutoOpenRef.current = true;
        openMockTestConfig(preset);
        if (validLang) {
          setConfig((c) => ({ ...c, language: validLang }));
        }
        return;
      }

      if (examId && mergedExams.length > 0 && !mergedExams.some((e) => e.id === examId)) {
        return;
      }

      handledAutoOpenRef.current = true;
      openConfig(examId, modeParam, "all", subjectId);
      if (validLang) {
        setConfig((c) => ({ ...c, language: validLang }));
      }
      if (validLang === "Hindi") {
        void ensureHindiLoaded();
      }
    };
  });

  useEffect(() => {
    if (handledAutoOpenRef.current || initialPage !== "Practice Zone") return;
    const timer = setTimeout(() => {
      autoOpenHandlerRef.current?.();
    }, 0);
    return () => clearTimeout(timer);
  }, [initialPage, activeMockTests.length, mergedExams.length]);

  const startDailyCAQuiz = async () => {
    if (!data?.user && guestRemaining <= 0) {
      promptGuestLogin();
      return;
    }
    await run(async () => {
      if (lang === "hi") void ensureHindiLoaded();
      const allCa = await getDailyCaBundle();
      const maxAllowed = !data?.user ? Math.min(20, guestRemaining) : 20;
      const picked = allCa.slice(0, maxAllowed);
      if (!picked.length) throw new Error("Daily Current Affairs quiz is currently unavailable.");
      const attemptId = createClientAttemptId("ca");
      const attempt: Attempt = {
        id: attemptId,
        examId: picked[0].examId ?? null,
        title: `Daily Current Affairs Quiz (${picked.length} MCQs)`,
        mode: "daily_ca",
        status: "in_progress",
        questionIds: picked.map((q) => q.id),
        responses: {},
        duration: Math.max(5, Math.min(15, picked.length)),
        negativeMarking: false,
        negativeMarkRatio: 0,
        score: 0,
        maxScore: picked.reduce((n, q) => n + (Number(q.marks) || 1), 0),
        correct: 0,
        incorrect: 0,
        timeSpent: 0,
        startedAt: new Date().toISOString(),
        completedAt: null,
        isLocalOnly: !data?.user || isDemoClient,
      };
      setTestBilingual(lang === "hi");
      launchAttemptSession(attempt, picked, 0);
    });
  };

  const startDemoClientTest = async (opts: {
    title: string;
    mode: string;
    examId?: string;
    subjectIds?: string[];
    topicIds?: string[];
    difficulty?: string;
    count?: number;
    duration?: number;
    negativeMarking?: boolean;
    negativeMarkRatio?: number;
    questionIds?: string[];
    source?: string;
  }) => {
    const allStatic = await fetchStaticQuestionsClient();
    const targetExam = opts.examId ? mergedExams.find((e) => e.id === opts.examId) : undefined;
    const examWeights = (targetExam?.subjectWeightages ?? []).filter((w) => w.percentage > 0);
    const excludedMap = new Map<string, Set<string>>();
    for (const w of targetExam?.subjectWeightages ?? []) {
      const list = (w.excludedSubtopics ?? []).map((st) => st.trim().toLowerCase()).filter(Boolean);
      if (list.length) excludedMap.set(w.subjectId, new Set(list));
    }
    let pool = allStatic.filter((q) => {
      if (!opts.examId || excludedMap.size === 0) return true;
      const st = q.subtopic ? q.subtopic.trim().toLowerCase() : "";
      if (!st) return true;
      return !(excludedMap.get(q.subjectId)?.has(st) ?? false);
    });
    if (opts.questionIds?.length) {
      pool = allStatic.filter((q) => opts.questionIds!.includes(q.id));
    } else {
      if (opts.source === "bookmarked") {
        const bmSet = new Set((data?.bookmarks ?? []).map((b) => b.questionId));
        pool = pool.filter((q) => bmSet.has(q.id));
      } else if (opts.source === "incorrect") {
        const mSet = new Set((data?.mistakeQuestions ?? []).map((q) => q.id));
        pool = pool.filter((q) => mSet.has(q.id));
      }
      if (opts.subjectIds?.length) {
        const subFiltered = pool.filter((q) => opts.subjectIds!.includes(q.subjectId));
        if (subFiltered.length) pool = subFiltered;
      } else if (opts.examId && !examWeights.length) {
        const exFiltered = pool.filter((q) => q.examId === opts.examId);
        if (exFiltered.length) pool = exFiltered;
      }
      if (opts.topicIds?.length) {
        const tpFiltered = pool.filter((q) => q.topicId && opts.topicIds!.includes(q.topicId));
        if (tpFiltered.length) pool = tpFiltered;
      }
      if (opts.difficulty && opts.difficulty !== "Mixed") {
        const diffFiltered = pool.filter((q) => q.difficulty === opts.difficulty);
        if (diffFiltered.length) pool = diffFiltered;
      }
    }
    const want = Math.min(pool.length, Math.max(1, opts.count ?? 10));
    let picked = [...pool].sort(() => Math.random() - 0.5).slice(0, want);
    if (!opts.questionIds?.length && !opts.subjectIds?.length && !opts.topicIds?.length && examWeights.length > 0 && pool.length > 0) {
      const totalPct = examWeights.reduce((n, w) => n + w.percentage, 0);
      const weightedPicked: Question[] = [];
      const seenIds = new Set<string>();
      for (const w of examWeights) {
        const target = Math.round((w.percentage / totalPct) * want);
        const subPool = pool.filter((q) => q.subjectId === w.subjectId && !seenIds.has(q.id)).sort(() => Math.random() - 0.5);
        for (const q of subPool.slice(0, target)) {
          weightedPicked.push(q);
          seenIds.add(q.id);
        }
      }
      for (const q of [...pool].sort(() => Math.random() - 0.5)) {
        if (weightedPicked.length >= want) break;
        if (!seenIds.has(q.id)) {
          weightedPicked.push(q);
          seenIds.add(q.id);
        }
      }
      if (weightedPicked.length) picked = weightedPicked.slice(0, want);
    }
    if (!picked.length) throw new Error("No matching demo questions found.");
    const negRatio = normalizeNegativeMarkRatio(opts.negativeMarkRatio ?? opts.negativeMarking, 0);
    const attempt: Attempt = {
      id: createClientAttemptId("demo-live"),
      examId: opts.examId ?? picked[0].examId ?? null,
      title: opts.title,
      mode: opts.mode,
      status: "in_progress",
      questionIds: picked.map((q) => q.id),
      responses: {},
      duration: opts.duration ?? 20,
      negativeMarking: negRatio > 0,
      negativeMarkRatio: negRatio,
      score: 0,
      maxScore: picked.reduce((n, q) => n + (Number(q.marks) || 1), 0),
      correct: 0,
      incorrect: 0,
      timeSpent: 0,
      startedAt: new Date().toISOString(),
      completedAt: null,
      isLocalOnly: true,
    };
    setTestBilingual(lang === "hi");
    launchAttemptSession(attempt, picked, negRatio);
  };

  const startWeeklyLiveMock = async () => {
    const sysDefaultNeg = normalizeNegativeMarkRatio(
      data?.systemSettings?.defaultNegativeMarkRatio ?? (data?.systemSettings?.defaultNegativeMarking === false ? 0 : 0.25),
      0.25
    );
    if (!data?.user) {
      if (guestRemaining <= 0) {
        promptGuestLogin();
        return;
      }
      await run(async () => {
        if (lang === "hi") void ensureHindiLoaded();
        const j = await post({
          action: "startGuest",
          mode: "weekly_mock",
          title: `All-India Live Weekly Mock (Guest Trial · ${Math.min(25, guestRemaining)} Qs)`,
          count: Math.min(25, guestRemaining),
          duration: Math.min(30, Math.max(5, guestRemaining * 2)),
          negativeMarkRatio: sysDefaultNeg,
        });
        setTestBilingual(lang === "hi");
        launchAttemptSession(j.attempt, j.questions, j.attempt?.negativeMarkRatio ?? sysDefaultNeg);
      });
      return;
    }
    if (!canAttemptMock) {
      openWeeklyMockUpgradeModal();
      return;
    }
    await run(async () => {
      if (lang === "hi") void ensureHindiLoaded();
      if (isDemoClient) {
        await startDemoClientTest({
          title: "All-India Live Weekly Mock",
          mode: "weekly_mock",
          count: 25,
          duration: 30,
          negativeMarking: sysDefaultNeg > 0,
          negativeMarkRatio: sysDefaultNeg,
        });
        return;
      }
      const j = await post({
        action: "startWeeklyMock",
        negativeMarking: sysDefaultNeg > 0,
        negativeMarkRatio: sysDefaultNeg,
        previewPaid: isPaidMember,
      });
      setTestBilingual(lang === "hi");
      launchAttemptSession(j.attempt, j.questions, j.attempt?.negativeMarkRatio ?? sysDefaultNeg);
    });
  };

  const startWrongQuestionsDrill = async (questionIds?: string[]) => {
    if (!requireLogin()) return;
    if (!isPaidMember) {
      openUpgradeModal(
        lang === "hi" ? "मिस्टेक नोटबुक और गलत प्रश्न अभ्यास (Pro)" : "Mistake Notebook & Wrong-Question Drills",
        lang === "hi"
          ? "गलत हुए प्रश्नों को दोबारा हल करने और मिस्टेक नोटबुक का उपयोग करने के लिए प्रो सदस्य बनें।"
          : "Automatically capture wrong answers and re-attempt your mistakes in focused drills with Pro Membership."
      );
      return;
    }
    await run(async () => {
      if (lang === "hi") void ensureHindiLoaded();
      if (isDemoClient) {
        await startDemoClientTest({
          title: "Mistake Re-attempt Drill",
          mode: "practice",
          questionIds,
          source: "incorrect",
          count: 25,
          duration: 15,
          negativeMarking: false,
          negativeMarkRatio: 0,
        });
        return;
      }
      const j = await post({ action: "startWrongQuestions", questionIds, previewPaid: isPaidMember });
      setTestBilingual(lang === "hi");
      launchAttemptSession(j.attempt, j.questions, 0);
    });
  };

  const explainQuestionWithAi = async (questionId: string) => {
    if (!requireLogin()) return;
    setAiExplainLoading((prev) => ({ ...prev, [questionId]: true }));
    setError("");
    try {
      const r = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "explain", questionId, lang }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Unable to generate AI explanation.");
      setAiExplanations((prev) => ({ ...prev, [questionId]: j.insight }));
      if (j.quota) setAiQuotaOverride(j.quota);
    } catch (e) {
      setError(e instanceof Error ? e.message : "AI explanation failed.");
    } finally {
      setAiExplainLoading((prev) => ({ ...prev, [questionId]: false }));
    }
  };

  const generateWeakTopicAiQuiz = async () => {
    if (!requireLogin()) return;
    await run(async () => {
      const resolvedExamId = aiQuizForm.examId || mergedExams[0]?.id || "";
      const r = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generateQuiz",
          ...aiQuizForm,
          negativeMarking: aiQuizForm.negativeMarkRatio > 0,
          negativeMarkRatio: aiQuizForm.negativeMarkRatio,
          examId: resolvedExamId,
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Unable to generate custom AI quiz.");
      if (j.quota) setAiQuotaOverride(j.quota);
      setTestBilingual(true);
      launchAttemptSession(j.attempt, j.questions, j.attempt?.negativeMarkRatio ?? aiQuizForm.negativeMarkRatio);
      setNotice(lang === "hi" ? "कस्टम AI क्विज़ तैयार है!" : "Custom AI Weak-Topic Quiz started!");
    });
  };

  const generateAiStudyRoadmap = async () => {
    if (!requireLogin()) return;
    if (!isPaidMember) {
      openUpgradeModal(
        lang === "hi" ? "व्यक्तिगत AI स्टडी प्लान (Pro)" : "Personalized AI Study Plan (Analytics)",
        lang === "hi"
          ? "Analytics और AI स्टडी प्लान केवल प्रो सदस्यों के लिए उपलब्ध हैं।"
          : "Performance Analytics and Personalized AI Study Plans are exclusively for Pro Members."
      );
      return;
    }
    setAiStudyPlanLoading(true);
    setError("");
    try {
      const weakTopicList = Array.from(new Set((data?.mistakeQuestions ?? []).map((m) => m.topicName || m.subjectName).filter(Boolean))) as string[];
      const recentMistakes = (data?.mistakeQuestions ?? []).slice(0, 5).map((m) => m.text.slice(0, 90));
      const r = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "studyPlan",
          accuracy: data?.summary.accuracy ?? 0,
          averageScore: data?.summary.averageScore ?? 0,
          weakTopics: weakTopicList.length ? weakTopicList : ["Quantitative Aptitude", "General Awareness"],
          recentMistakes,
          lang,
          previewPaid: isPaidMember,
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Unable to generate AI Study Plan.");
      setAiStudyPlan(j.plan);
      if (j.quota) setAiQuotaOverride(j.quota);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not generate AI Study Plan.");
    } finally {
      setAiStudyPlanLoading(false);
    }
  };

  // Dynamically import qrcode strictly when user opens Go Pro YouPI-PG UPI checkout
  const startYoupiCheckout = async (planId: string) => {
    if (!requireLogin()) return;
    await run(async () => {
      const r = await fetch("/api/payments/youpi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create", planId }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Unable to create YouPI-PG UPI session.");

      let qrDataUrl: string = j.qrDataUrl || "";
      if (!qrDataUrl && j.upiIntentUrl) {
        const QRCode = await import("qrcode");
        qrDataUrl = await QRCode.toDataURL(j.upiIntentUrl, {
          width: 240,
          margin: 2,
          color: { dark: "#1d2a44", light: "#ffffff" },
        });
      }

      setYoupiCheckout({ ...j, qrDataUrl });
      setUtrInput("");
      await load();
      setNotice(lang === "hi" ? "YouPI-PG UPI QR तैयार है। भुगतान पूरा करें।" : "YouPI-PG UPI QR generated. Complete payment below.");
    });
  };

  const verifyYoupiOrder = async (demoConfirm = false) => {
    if (!youpiCheckout) return;
    await run(async () => {
      const r = await fetch("/api/payments/youpi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify",
          orderId: youpiCheckout.order.id,
          utrNumber: utrInput.trim(),
          demoConfirm,
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Could not verify UPI payment.");
      setYoupiCheckout(null);
      setUtrInput("");
      setRolePreview("PAID_MEMBER");
      writeStorage("allindiamocktest-role-preview", "PAID_MEMBER");
      await load();
      setNotice(lang === "hi" ? "प्रो सदस्यता सक्रिय हो गई है!" : "Pro Membership activated! All features unlocked & ads removed.");
    });
  };

  const gradeAttemptLocally = useCallback(
    (
      attempt: Attempt,
      questionsToGrade: Question[],
      respMap: Record<string, Response>,
      negRatioOrFlag: number | boolean
    ) => {
      const ratio = normalizeNegativeMarkRatio(negRatioOrFlag, 0);
      const useNeg = ratio > 0;
      let score = 0;
      let maxScore = 0;
      let correct = 0;
      let incorrect = 0;
      let totalPenalty = 0;
      let qTimeSum = 0;
      const cleanResponses: Record<string, Response> = {};

      for (const q of questionsToGrade) {
        const marks = Number(q.marks) || 1;
        const penalty = useNeg ? computeQuestionPenalty(marks, ratio) : 0;
        maxScore += marks;
        const r = respMap[q.id];
        const selected = Array.isArray(r?.selected) ? r.selected : [];
        const time = Math.max(0, Math.round(Number(r?.time) || 0));
        qTimeSum += time;
        cleanResponses[q.id] = { selected, review: Boolean(r?.review), time };

        if (selected.length > 0 && Array.isArray(q.correctAnswers)) {
          const isRight =
            JSON.stringify([...selected].sort()) === JSON.stringify([...q.correctAnswers].sort());
          if (isRight) {
            correct++;
            score += marks;
          } else {
            incorrect++;
            if (useNeg && penalty > 0) {
              score -= penalty;
              totalPenalty += penalty;
            }
          }
        }
      }

      const startedMs = new Date(attempt.startedAt).getTime();
      const elapsedSec = Math.max(
        1,
        qTimeSum || (Number.isFinite(startedMs) ? Math.round((Date.now() - startedMs) / 1000) : 60)
      );
      const completedAttempt: Attempt = {
        ...attempt,
        status: "completed",
        responses: cleanResponses,
        negativeMarking: useNeg,
        negativeMarkRatio: ratio,
        score: Number(score.toFixed(2)),
        maxScore: Number(maxScore.toFixed(2)),
        correct,
        incorrect,
        timeSpent: elapsedSec,
        completedAt: new Date().toISOString(),
        isLocalOnly: true,
      };
      return {
        attempt: completedAttempt,
        negativePenalty: Number(totalPenalty.toFixed(2)),
        questions: questionsToGrade,
      };
    },
    []
  );

  const submitTest = useCallback(async () => {
    if (!activeAttempt || busy) return;
    setConfirmSubmit(false);
    setBusy(true);
    try {
      const elapsedSec = Math.max(
        1,
        activeAttempt.duration > 0
          ? activeAttempt.duration * 60 - secondsLeft
          : Math.round((Date.now() - new Date(activeAttempt.startedAt).getTime()) / 1000)
      );

      let submitPayload: { attempt: Attempt; questions: Question[]; negativePenalty?: number; summary?: WorkspaceData["summary"] };
      const isGuestSession = !data?.user;

      if (isGuestSession) {
        // Guest session: grade in-memory without writing any analytics or attempts to DB or local analytics
        if (activeAttempt.id.startsWith("ca-") || activeAttempt.isLocalOnly) {
          submitPayload = gradeAttemptLocally(activeAttempt, hydratedTestQuestions, responses, activeNegativeMarkRatio);
        } else {
          const j = await post({
            action: "gradeGuest",
            attemptId: activeAttempt.id,
            attemptMeta: {
              examId: activeAttempt.examId,
              title: activeAttempt.title,
              mode: activeAttempt.mode,
              questionIds: activeAttempt.questionIds,
              duration: activeAttempt.duration,
              startedAt: activeAttempt.startedAt,
            },
            responses,
            negativeMarking: activeNegativeMarkRatio > 0,
            negativeMarkRatio: activeNegativeMarkRatio,
            timeSpent: elapsedSec,
          });
          submitPayload = {
            attempt: j.attempt,
            negativePenalty: j.negativePenalty,
            questions: Array.isArray(j.questions) && j.questions.length ? j.questions : hydratedTestQuestions,
          };
        }

        const solvedInRun = Object.values(submitPayload.attempt.responses || {}).filter(
          (r) => Array.isArray(r?.selected) && r.selected.length > 0
        ).length;
        const nextGuestUsed = Math.min(GUEST_MAX_QUESTIONS, guestUsedQuestions + solvedInRun);
        setGuestUsedQuestions(nextGuestUsed);
        writeStorage(GUEST_USED_STORAGE_KEY, String(nextGuestUsed));

        if (batchMetaRef.current?.scopeKey) {
          recordSeenQuestionIds(batchMetaRef.current.scopeKey, submitPayload.attempt.questionIds || []);
        }
        removeStorage(ACTIVE_TEST_STORAGE_KEY);
        removeSessionStorage(ACTIVE_TEST_QUESTIONS_SESSION_KEY);
        latestActiveTestRef.current = null;
        activeAttemptRef.current = null;
        testQuestionsRef.current = [];
        batchMetaRef.current = null;
        prefetchPromiseRef.current = null;
        waitingForNextBatchRef.current = false;
        setBatchMeta(null);
        setBatchFetchStatus("idle");
        setWaitingForNextBatch(false);
        setResult(submitPayload);
        setActiveAttempt(null);
        setPage("Results");

        if (nextGuestUsed >= GUEST_MAX_QUESTIONS) {
          promptGuestLogin(
            lang === "hi"
              ? "आपने बिना लॉगिन के 15 फ्री प्रश्न हल कर लिए हैं! आगे जारी रखने और भविष्य का एनालिटिक्स सहेजने के लिए साइन इन करें।"
              : "You have completed your 15 free guest questions! Sign in with Google or Email to continue practicing and save future analytics."
          );
        }
        return;
      }

      // Single-write atomic submission to D1 for authenticated users
      const j = await post({
        action: "submit",
        attemptId: activeAttempt.id,
        attemptMeta: {
          examId: activeAttempt.examId,
          title: activeAttempt.title,
          mode: activeAttempt.mode,
          questionIds: activeAttempt.questionIds,
          duration: activeAttempt.duration,
          startedAt: activeAttempt.startedAt,
        },
        responses,
        negativeMarking: activeNegativeMarkRatio > 0,
        negativeMarkRatio: activeNegativeMarkRatio,
        timeSpent: elapsedSec,
      });
      submitPayload = {
        attempt: j.attempt,
        negativePenalty: j.negativePenalty,
        summary: j.summary,
        questions: Array.isArray(j.questions) && j.questions.length ? j.questions : hydratedTestQuestions,
      };
      if (j.summary || j.attempt) {
        setData((prev) =>
          prev
            ? {
                ...prev,
                attempts: j.attempt ? [j.attempt, ...prev.attempts.filter((a) => a.id !== j.attempt.id)].slice(0, 20) : prev.attempts,
                summary: j.summary ?? prev.summary,
                todayTopicCount:
                  activeAttempt.mode === "practice" || activeAttempt.mode === "speed" || activeAttempt.mode === "subject"
                    ? (prev.todayTopicCount ?? 0) + activeAttempt.questionIds.length
                    : prev.todayTopicCount,
                weeklyMockUsedCount:
                  activeAttempt.mode === "mock" || activeAttempt.mode === "weekly_mock"
                    ? (prev.weeklyMockUsedCount ?? 0) + 1
                    : prev.weeklyMockUsedCount,
              }
            : prev
        );
      }

      if (activeAttempt.mode === "practice" || activeAttempt.mode === "speed" || activeAttempt.mode === "subject") {
        const nextDelta = localTopicDelta + activeAttempt.questionIds.length;
        setLocalTopicDelta(nextDelta);
        writeStorage(`aimt-topic-delta-${new Date().toISOString().slice(0, 10)}`, String(nextDelta));
      }
      if (activeAttempt.mode === "mock" || activeAttempt.mode === "weekly_mock") {
        const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
        const nextWeeklyMocks = [
          ...localWeeklyMocks.filter((m) => m.id !== activeAttempt.id && new Date(m.startedAt).getTime() >= cutoff),
          { id: activeAttempt.id, startedAt: activeAttempt.startedAt || new Date().toISOString() },
        ];
        setLocalWeeklyMocks(nextWeeklyMocks);
        writeStorage("aimt-weekly-mocks-v1", JSON.stringify(nextWeeklyMocks));
      }

      if (batchMetaRef.current?.scopeKey) {
        recordSeenQuestionIds(batchMetaRef.current.scopeKey, activeAttempt.questionIds || []);
      }
      removeStorage(ACTIVE_TEST_STORAGE_KEY);
      removeSessionStorage(ACTIVE_TEST_QUESTIONS_SESSION_KEY);
      latestActiveTestRef.current = null;
      activeAttemptRef.current = null;
      testQuestionsRef.current = [];
      batchMetaRef.current = null;
      prefetchPromiseRef.current = null;
      waitingForNextBatchRef.current = false;
      setBatchMeta(null);
      setBatchFetchStatus("idle");
      setWaitingForNextBatch(false);
      setResult(submitPayload);
      setActiveAttempt(null);
      setPage("Results");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Submission failed");
    } finally {
      setBusy(false);
    }
  }, [
    activeAttempt,
    busy,
    data,
    gradeAttemptLocally,
    guestUsedQuestions,
    hydratedTestQuestions,
    lang,
    localTopicDelta,
    localWeeklyMocks,
    promptGuestLogin,
    responses,
    activeNegativeMarkRatio,
    secondsLeft,
  ]);

  // Keep refs and latest active test snapshot synchronized with localStorage (survives reloads & drops)
  useEffect(() => {
    activeAttemptRef.current = activeAttempt;
    testQuestionsRef.current = testQuestions;
    batchMetaRef.current = batchMeta;
  }, [activeAttempt, testQuestions, batchMeta]);

  useEffect(() => {
    if (!activeAttempt) {
      latestActiveTestRef.current = null;
      return;
    }
    const snapshot: PersistedActiveTest = {
      attempt: activeAttempt,
      testQuestions,
      responses,
      visitedIds,
      questionIndex,
      secondsLeft: secondsLeftRef.current,
      sectionSecondsLeft: sectionSecondsLeftRef.current,
      activeSectionId,
      activeNegativeMarking: activeNegativeMarkRatio > 0,
      activeNegativeMarkRatio,
      testBilingual,
      batchMeta,
      savedAt: Date.now(),
    };
    latestActiveTestRef.current = snapshot;
    persistActiveTest(snapshot);
  }, [
    activeAttempt,
    testQuestions,
    responses,
    visitedIds,
    questionIndex,
    activeSectionId,
    activeNegativeMarkRatio,
    testBilingual,
    batchMeta,
    persistActiveTest,
  ]);

  // Background prefetch when student reaches within 2 questions of the end of the loaded batch
  useEffect(() => {
    if (!activeAttempt || !batchMeta?.enabled || batchMeta.poolExhausted) return;
    if (testQuestions.length >= batchMeta.targetCount) return;
    const remainingInLoaded = testQuestions.length - 1 - questionIndex;
    if (remainingInLoaded <= PREFETCH_REMAINING_THRESHOLD) {
      void prefetchNextBatch(false);
    }
  }, [activeAttempt, batchMeta, questionIndex, testQuestions.length, prefetchNextBatch]);

  useEffect(() => {
    secondsLeftRef.current = secondsLeft;
    sectionSecondsLeftRef.current = sectionSecondsLeft;
    if (!activeAttempt) return;
    const now = Date.now();
    if (latestActiveTestRef.current) {
      latestActiveTestRef.current = {
        ...latestActiveTestRef.current,
        secondsLeft,
        sectionSecondsLeft,
        savedAt: now,
      };
    }
    if (now - lastSavedTickAtRef.current >= 5000 && latestActiveTestRef.current) {
      lastSavedTickAtRef.current = now;
      persistActiveTest(latestActiveTestRef.current);
    }
  }, [activeAttempt, secondsLeft, sectionSecondsLeft, persistActiveTest]);

  useEffect(() => {
    const handleBeforeUnload = () => {
      if (latestActiveTestRef.current) {
        persistActiveTest({
          ...latestActiveTestRef.current,
          savedAt: Date.now(),
        });
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [persistActiveTest]);

  useEffect(() => {
    if (!activeAttempt || activeAttempt.duration === 0) return;
    timerRef.current = setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
      if (activeSectionId) {
        setSectionSecondsLeft((prev) => ({
          ...prev,
          [activeSectionId]: Math.max(0, (prev[activeSectionId] ?? 0) - 1),
        }));
      }
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [activeAttempt, activeSectionId]);

  useEffect(() => {
    if (activeAttempt && activeAttempt.duration > 0 && secondsLeft === 0) {
      const timer = setTimeout(() => void submitTest(), 0);
      return () => clearTimeout(timer);
    }
  }, [secondsLeft, activeAttempt, submitTest]);

  useEffect(() => {
    if (!activeAttempt) return;
    const qid = hydratedTestQuestions[questionIndex]?.id;
    if (!qid) return;
    const tick = setInterval(
      () => setResponses((prev) => ({ ...prev, [qid]: { ...(prev[qid] || { selected: [], review: false, time: 0 }), time: (prev[qid]?.time || 0) + 1 } })),
      1000
    );
    return () => clearInterval(tick);
  }, [activeAttempt, questionIndex, hydratedTestQuestions]);

  useEffect(() => {
    if (!activeAttempt || confirmSubmit) return;
    const keydown = (e: KeyboardEvent) => {
      if (e.altKey || e.metaKey || e.ctrlKey || ["INPUT", "TEXTAREA", "SELECT"].includes((e.target as HTMLElement)?.tagName)) return;
      if (e.key === "ArrowRight") {
        if (questionIndex < hydratedTestQuestions.length - 1) {
          jumpToQuestion(questionIndex + 1);
        } else if (batchMetaRef.current?.enabled && !batchMetaRef.current.poolExhausted && hydratedTestQuestions.length < batchMetaRef.current.targetCount) {
          void prefetchNextBatch(true);
        }
      }
      if (e.key === "ArrowLeft" && questionIndex > 0) {
        jumpToQuestion(questionIndex - 1);
      }
      const option = Number(e.key) - 1;
      const q = hydratedTestQuestions[questionIndex];
      if (q && option >= 0 && option < q.options.length) {
        setResponses((prev) => ({ ...prev, [q.id]: { ...(prev[q.id] || { review: false, time: 0 }), selected: [option] } }));
      }
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [activeAttempt, confirmSubmit, questionIndex, hydratedTestQuestions, prefetchNextBatch]);

  const inactiveCategoryNames = useMemo(
    () => new Set(mergedCategories.filter((c) => !c.active).map((c) => c.name.toLowerCase())),
    [mergedCategories]
  );
  const allExams = mergedExams.filter((e) => e.active && !inactiveCategoryNames.has(e.category.toLowerCase()));
  const matchedExamDetail = initialExamSlug ? allExams.find((e) => e.slug === initialExamSlug) : undefined;
  const selectedExamObj = useMemo(
    () => (config.examId ? mergedExams.find((e) => e.id === config.examId) : undefined),
    [config.examId, mergedExams]
  );
  const selectedExamSubjects = useMemo(() => {
    const ensureSelectedIncluded = (base: Array<{ id: string; examId: string | null; name: string }>) => {
      const seen = new Set(base.map((s) => s.id));
      const extras = mergedSubjects.filter((s) => config.subjectIds.includes(s.id) && !seen.has(s.id));
      return [...base, ...extras];
    };
    if (!config.examId) {
      return ensureSelectedIncluded(distinctSubjectCards.map((c) => ({ id: c.id, examId: null, name: c.name })));
    }
    const weightedSubIds = new Set(
      (selectedExamObj?.subjectWeightages ?? []).map((w) => w.subjectId)
    );
    const mappedQuestionIds = new Set(
      (data?.examQuestions ?? []).filter((m) => m.examId === config.examId && !m.deleted).map((m) => m.questionId)
    );
    const mappedSubIds = new Set(
      (data?.admin?.questions ?? [])
        .filter((q) => mappedQuestionIds.has(q.id))
        .map((q) => q.subjectId)
    );
    const directOrMapped = mergedSubjects.filter(
      (s) => s.examId === config.examId || mappedSubIds.has(s.id) || weightedSubIds.has(s.id)
    );
    const baseList = directOrMapped.length ? directOrMapped : distinctSubjectCards.map((c) => ({ id: c.id, examId: null, name: c.name }));
    return ensureSelectedIncluded(baseList);
  }, [mergedSubjects, config.examId, config.subjectIds, selectedExamObj, data?.examQuestions, data?.admin?.questions, distinctSubjectCards]);
  const selectedTopics = mergedTopics.filter((tp) =>
    config.topicIds.includes(tp.id) ||
    (config.subjectIds.length ? config.subjectIds.includes(tp.subjectId) : selectedExamSubjects.some((s) => s.id === tp.subjectId))
  );
  const filteredExams = allExams.filter((e) => `${e.name} ${examDisplayName(e)} ${e.category}`.toLowerCase().includes(search.toLowerCase()));
  const completed = data?.attempts.filter((a) => a.status === "completed") ?? [];
  const displayUser = data?.user ?? data?.previewUser;
  const chartData = [...completed]
    .slice(0, 7)
    .reverse()
    .map((a, i) => ({
      name: new Date(a.startedAt).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-US", { weekday: "short" }),
      score: Math.round(((a.score ?? 0) / Math.max(1, a.maxScore ?? 1)) * 100),
      tests: i + 1,
    }));
  const chartShown = chartData.length ? chartData : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((name) => ({ name, score: 0, tests: 0 }));
  const subjectChart = [
    { en: "Quantitative", hi: "गणित (Quant)", val: 76, topper: 88 },
    { en: "Reasoning", hi: "तर्कशक्ति", val: 85, topper: 92 },
    { en: "English", hi: "अंग्रेजी", val: 68, topper: 84 },
    { en: "General Awareness", hi: "सामान्य ज्ञान", val: 72, topper: 81 },
  ].map((s) => ({ name: lang === "hi" ? s.hi : s.en, score: completed.length ? s.val : 0, topper: s.topper }));
  const stats = data?.summary;
  const simulatedPercentile = Math.min(
    99.8,
    Math.max(
      52.4,
      Number(((stats?.accuracy ?? 65) * 0.58 + (stats?.averageScore ?? 60) * 0.36 + Math.min(8, (stats?.totalTests ?? 0) * 0.8)).toFixed(1))
    )
  );
  const simulatedAir = Math.max(120, Math.round(((100 - simulatedPercentile) / 100) * 100000));
  const topperSpeedCompare = [
    { metric: lang === "hi" ? "गणित" : "Quant", youSec: completed.length ? 48 : 0, topperSec: 34 },
    { metric: lang === "hi" ? "रीजनिंग" : "Reasoning", youSec: completed.length ? 36 : 0, topperSec: 27 },
    { metric: lang === "hi" ? "अंग्रेजी" : "English", youSec: completed.length ? 29 : 0, topperSec: 21 },
    { metric: lang === "hi" ? "सामान्य ज्ञान" : "GK / CA", youSec: completed.length ? 22 : 0, topperSec: 15 },
  ];

  const filteredPosts = mergedPosts.filter((p) => {
    const matchesCat = postFilter === "all" || p.category === postFilter;
    const q = postSearch.trim().toLowerCase();
    const matchesQuery = !q || `${p.titleEn} ${p.titleHi} ${p.organizationEn} ${p.organizationHi} ${p.summaryEn} ${p.summaryHi}`.toLowerCase().includes(q);
    return matchesCat && matchesQuery;
  });

  const qPrimaryText = (q: Question) => (lang === "hi" && q.textHi ? q.textHi : q.text);
  const qSecondaryText = (q: Question) => (testBilingual && q.textHi ? (lang === "hi" ? q.text : q.textHi) : null);
  const optPrimary = (q: Question, idx: number) => (lang === "hi" && q.optionsHi?.[idx] ? q.optionsHi[idx] : q.options[idx]);
  const optSecondary = (q: Question, idx: number) =>
    testBilingual && q.optionsHi?.[idx] && q.optionsHi[idx] !== q.options[idx] ? (lang === "hi" ? q.options[idx] : q.optionsHi[idx]) : null;
  const expPrimary = (q: Question) => (lang === "hi" && q.explanationHi ? q.explanationHi : q.explanation || "");
  const expSecondary = (q: Question) => (q.explanationHi && q.explanation ? (lang === "hi" ? q.explanation : q.explanationHi) : null);

  const postCategoryTag = (cat: string) => {
    if (cat === "admit_card") return { label: lang === "hi" ? "एडमिट कार्ड" : "Admit Card", cls: "warning" };
    if (cat === "result") return { label: lang === "hi" ? "परीक्षा परिणाम" : "Result", cls: "success" };
    if (cat === "answer_key") return { label: lang === "hi" ? "उत्तर कुंजी" : "Answer Key", cls: "info" };
    if (cat === "syllabus") return { label: lang === "hi" ? "सिलेबस" : "Syllabus", cls: "neutral" };
    return { label: lang === "hi" ? "नवीनतम भर्ती" : "Latest Job", cls: "info" };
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
            <p>Preparing AllIndiamocktest...</p>
          </>
        )}
      </div>
    );
  }

  if (activeAttempt) {
    const q = hydratedTestQuestions[questionIndex];
    const answeredCount = hydratedTestQuestions.filter((item) => (responses[item.id]?.selected.length ?? 0) > 0).length;
    const markedCount = hydratedTestQuestions.filter((item) => responses[item.id]?.review).length;
    const notVisitedCount = hydratedTestQuestions.filter(
      (item) => !visitedIds[item.id] && !(responses[item.id]?.selected.length) && !responses[item.id]?.review
    ).length;
    const notAnsweredCount = Math.max(0, hydratedTestQuestions.length - answeredCount - notVisitedCount);

    const uniqueSubjectIds = Array.from(new Set(hydratedTestQuestions.map((item) => item.subjectId)));
    const examSections = uniqueSubjectIds.map((sid, idx) => ({
      id: sid,
      name: mergedSubjects.find((s) => s.id === sid)?.name || `Section ${idx + 1}`,
      firstIndex: hydratedTestQuestions.findIndex((item) => item.subjectId === sid),
      total: hydratedTestQuestions.filter((item) => item.subjectId === sid).length,
      answered: hydratedTestQuestions.filter((item) => item.subjectId === sid && (responses[item.id]?.selected.length ?? 0) > 0).length,
    }));

    return (
      <div className={`exam-screen ${dark ? "dark" : ""}`}>
        <header className="exam-header">
          <div className="exam-brand">
            <span className="brand-icon"><GraduationCap size={20} /></span>
            <span className="exam-brand-text">Allindiamocktest<span className="brand-dot">.</span>com</span>
            <span className="exam-header-divider" />
            <span className="exam-title">{activeAttempt.title}</span>
            <span className="exam-mobile-qcount tabular-nums">Q {questionIndex + 1}/{hydratedTestQuestions.length}</span>
          </div>
          <div className="exam-header-right">
            <select
              aria-label="Negative Marking Ratio"
              className="btn btn-sm btn-outline exam-desktop-control"
              value={String(activeNegativeMarkRatio)}
              onChange={(e) => setActiveNegativeMarkRatio(normalizeNegativeMarkRatio(e.target.value, 0))}
              title={lang === "hi" ? "निगेटिव मार्किंग चुनें" : "Select negative marking"}
              style={{ width: "auto", minWidth: "120px" }}
            >
              {NEGATIVE_MARK_OPTIONS.map((opt) => (
                <option key={opt.value} value={String(opt.value)}>
                  {lang === "hi" ? `निगेटिव: ${opt.shortHi}` : `Neg: ${opt.shortEn}`}
                </option>
              ))}
            </select>
            <div className="lang-switch exam-desktop-control" role="group" aria-label="Language toggle">
              <button type="button" className={lang === "en" ? "active" : ""} onClick={() => switchLang("en")}>EN</button>
              <button type="button" className={lang === "hi" ? "active" : ""} onClick={() => switchLang("hi")}>हिंदी</button>
            </div>
            <button
              type="button"
              className={`btn btn-sm exam-desktop-control ${testBilingual ? "btn-primary" : "btn-outline"}`}
              onClick={() => {
                const next = !testBilingual;
                setTestBilingual(next);
                if (next) void ensureHindiLoaded();
              }}
              title="Toggle bilingual view"
            >
              <Languages size={14} /> {lang === "hi" ? "द्विभाषी" : "EN+HI"}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline mobile-palette-btn"
              onClick={() => setMobilePaletteOpen(true)}
              title="View Question Palette"
            >
              <LayoutGrid size={14} />
              <span>{answeredCount}/{hydratedTestQuestions.length}</span>
            </button>
            <span className="exam-progress-label tabular-nums">{t.questionOf} {questionIndex + 1} {t.of} {hydratedTestQuestions.length}</span>
            {activeAttempt.duration > 0 && (
              <div className={`exam-timer tabular-nums ${secondsLeft < 60 ? "urgent" : ""}`}>
                <Clock3 size={16} />
                {String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:{String(secondsLeft % 60).padStart(2, "0")}
              </div>
            )}
            <button
              className="icon-button fullscreen-button"
              title="Toggle full screen"
              onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}
            >
              <Maximize2 size={19} />
            </button>
            <button className="btn btn-primary btn-sm" onClick={() => setConfirmSubmit(true)}>{t.submitTest}</button>
          </div>
        </header>
        <div className="exam-mobile-subbar">
          <select
            aria-label="Negative Marking Ratio"
            className="btn btn-sm btn-outline"
            value={String(activeNegativeMarkRatio)}
            onChange={(e) => setActiveNegativeMarkRatio(normalizeNegativeMarkRatio(e.target.value, 0))}
            style={{ width: "auto", minWidth: "110px" }}
          >
            {NEGATIVE_MARK_OPTIONS.map((opt) => (
              <option key={opt.value} value={String(opt.value)}>
                {lang === "hi" ? `निगेटिव: ${opt.shortHi}` : `Neg: ${opt.shortEn}`}
              </option>
            ))}
          </select>
          <div className="lang-switch" role="group" aria-label="Language toggle">
            <button type="button" className={lang === "en" ? "active" : ""} onClick={() => switchLang("en")}>EN</button>
            <button type="button" className={lang === "hi" ? "active" : ""} onClick={() => switchLang("hi")}>हिंदी</button>
          </div>
          <button
            type="button"
            className={`btn btn-sm ${testBilingual ? "btn-primary" : "btn-outline"}`}
            onClick={() => {
              const next = !testBilingual;
              setTestBilingual(next);
              if (next) void ensureHindiLoaded();
            }}
          >
            <Languages size={14} /> {lang === "hi" ? "द्विभाषी" : "EN+HI"}
          </button>
        </div>

        {examSections.length > 0 && (
          <div className="tcs-sections-bar">
            <div className="tcs-sections-inner">
              <span className="tcs-bar-label">{lang === "hi" ? "सेक्शन:" : "Sections:"}</span>
              <div className="tcs-section-tabs">
                {examSections.map((sec) => {
                  const secSec = sectionSecondsLeft[sec.id] ?? 0;
                  const isCurrentSec = q.subjectId === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      className={`tcs-sec-tab ${isCurrentSec ? "active" : ""}`}
                      onClick={() => jumpToQuestion(sec.firstIndex)}
                    >
                      <span>{sec.name}</span>
                      <small className="tabular-nums">{sec.answered}/{sec.total}</small>
                      {activeAttempt.duration > 0 && (
                        <em className="tabular-nums">
                          {String(Math.floor(secSec / 60)).padStart(2, "0")}:{String(secSec % 60).padStart(2, "0")}
                        </em>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        <div className="exam-layout">
          <main className="question-area">
            <div className="question-topline">
              <span className="eyebrow">{t.questionOf.toUpperCase()} {String(questionIndex + 1).padStart(2, "0")}</span>
              <div className="question-tags">
                <span className="tag neutral">{q.difficulty}</span>
                <span className="tag success tabular-nums">+{q.marks}</span>
                <span className={`tag ${activeNegativeMarking ? "danger" : "neutral"} tabular-nums`}>
                  {activeNegativeMarking
                    ? `-${computeQuestionPenalty(q.marks, activeNegativeMarkRatio)}`
                    : lang === "hi"
                    ? "निगेटिव: बंद"
                    : "No Neg"}
                </span>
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
                  onClick={() => {
                    setVisitedIds((prev) => ({ ...prev, [q.id]: true }));
                    setResponses((prev) => {
                      const r = prev[q.id] || { selected: [], review: false, time: 0 };
                      const selected =
                        q.type === "multiple"
                          ? r.selected.includes(i)
                            ? r.selected.filter((x) => x !== i)
                            : [...r.selected, i]
                          : [i];
                      return { ...prev, [q.id]: { ...r, selected } };
                    });
                  }}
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
              <button
                className={`text-action ${responses[q.id]?.review ? "marked" : ""}`}
                onClick={() =>
                  setResponses((prev) => ({
                    ...prev,
                    [q.id]: { ...(prev[q.id] || { selected: [], time: 0 }), review: !prev[q.id]?.review },
                  }))
                }
              >
                <Flag size={16} />{responses[q.id]?.review ? t.markedReview : t.markReview}
              </button>
              <button
                className="text-action"
                onClick={() =>
                  setResponses((prev) => ({
                    ...prev,
                    [q.id]: { ...(prev[q.id] || { review: false, time: 0 }), selected: [] },
                  }))
                }
              >
                <RotateCcw size={15} />{t.clearResponse}
              </button>
              <button
                type="button"
                className="text-action mobile-palette-action"
                onClick={() => setMobilePaletteOpen(true)}
              >
                <LayoutGrid size={15} />{lang === "hi" ? "प्रश्न पैलेट" : "Question Palette"} ({answeredCount}/{hydratedTestQuestions.length})
              </button>
            </div>
            {(waitingForNextBatch || (batchFetchStatus === "loading" && questionIndex >= hydratedTestQuestions.length - 3)) && (
              <div className="batch-loading-inline" role="status" aria-live="polite">
                <Loader2 size={15} className="spin" />
                <span>
                  {waitingForNextBatch
                    ? (lang === "hi" ? "अगले 10 प्रश्न लोड हो रहे हैं..." : "Loading next 10 questions...")
                    : (lang === "hi" ? "पृष्ठभूमि में अगले प्रश्न तैयार हो रहे हैं..." : "Preparing next batch of questions...")}
                </span>
              </div>
            )}
            <div className="exam-nav">
              <button className="btn btn-outline" disabled={questionIndex === 0} onClick={() => jumpToQuestion(questionIndex - 1)}>
                <ChevronLeft size={17} /> {t.previous}
              </button>
              <span>
                {batchMeta?.enabled && !batchMeta.poolExhausted && hydratedTestQuestions.length < batchMeta.targetCount
                  ? (lang === "hi"
                    ? `${hydratedTestQuestions.length}/${batchMeta.targetCount} लोड · ${t.autoSaved}`
                    : `${hydratedTestQuestions.length}/${batchMeta.targetCount} loaded · ${t.autoSaved}`)
                  : t.autoSaved}
              </span>
              {(() => {
                const isAtLastLoaded = questionIndex === hydratedTestQuestions.length - 1;
                const hasMoreUnfetched = Boolean(
                  batchMeta?.enabled && !batchMeta.poolExhausted && hydratedTestQuestions.length < batchMeta.targetCount
                );
                const isFinishing = isAtLastLoaded && !hasMoreUnfetched;
                return (
                  <button
                    className="btn btn-primary"
                    disabled={waitingForNextBatch}
                    onClick={handleNextQuestionAction}
                  >
                    {waitingForNextBatch ? (
                      <>
                        <Loader2 size={16} className="spin" />{" "}
                        {lang === "hi" ? "लोड हो रहा है..." : "Loading..."}
                      </>
                    ) : (
                      <>
                        {isFinishing ? t.finishTest : t.saveNext}
                        <ArrowRight size={17} />
                      </>
                    )}
                  </button>
                );
              })()}
            </div>
          </main>
          <aside className="palette-panel desktop-palette">
            <div className="palette-heading"><h3>{t.questionPalette}</h3><p>TCS iON Exam Palette</p></div>
            <div className="palette-stats tcs-stats tabular-nums">
              <div><strong>{answeredCount}</strong><span>{t.answered}</span></div>
              <div><strong>{notAnsweredCount}</strong><span>{t.notAnswered}</span></div>
              <div><strong>{markedCount}</strong><span>{t.forReview}</span></div>
              <div><strong>{notVisitedCount}</strong><span>{t.notVisited}</span></div>
            </div>
            <div className="palette-grid">
              {hydratedTestQuestions.map((item, i) => {
                const resp = responses[item.id];
                const hasAns = (resp?.selected.length ?? 0) > 0;
                const isMarked = Boolean(resp?.review);
                const isVisited = Boolean(visitedIds[item.id]);
                const stateClass =
                  hasAns && isMarked
                    ? "answered-review"
                    : isMarked
                    ? "review"
                    : hasAns
                    ? "done"
                    : isVisited
                    ? "not-answered"
                    : "";
                return (
                  <button
                    key={item.id}
                    onClick={() => jumpToQuestion(i)}
                    className={`palette-number ${questionIndex === i ? "current" : ""} ${stateClass}`}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
            <div className="palette-legend tcs-palette-legend">
              <span><i className="legend-dot done" />{t.answered}</span>
              <span><i className="legend-dot not-answered" />{t.notAnswered}</span>
              <span><i className="legend-dot review" />{t.forReview}</span>
              <span><i className="legend-dot" />{t.notVisited}</span>
            </div>
            <div className="exam-tip"><Lightbulb size={18} /><p>{t.examTipText}</p></div>
          </aside>
        </div>

        {mobilePaletteOpen && (
          <div className="mobile-palette-overlay" onClick={() => setMobilePaletteOpen(false)}>
            <div className="mobile-palette-sheet" onClick={(e) => e.stopPropagation()}>
              <div className="mobile-palette-sheet-header">
                <div>
                  <h3>{t.questionPalette}</h3>
                  <p>{answeredCount}/{hydratedTestQuestions.length} {t.answered} · TCS iON Palette</p>
                </div>
                <button className="icon-button" onClick={() => setMobilePaletteOpen(false)} aria-label="Close palette">
                  <X size={20} />
                </button>
              </div>
              <div className="palette-stats tcs-stats tabular-nums">
                <div><strong>{answeredCount}</strong><span>{t.answered}</span></div>
                <div><strong>{notAnsweredCount}</strong><span>{t.notAnswered}</span></div>
                <div><strong>{markedCount}</strong><span>{t.forReview}</span></div>
                <div><strong>{notVisitedCount}</strong><span>{t.notVisited}</span></div>
              </div>
              <div className="palette-grid">
                {hydratedTestQuestions.map((item, i) => {
                  const resp = responses[item.id];
                  const hasAns = (resp?.selected.length ?? 0) > 0;
                  const isMarked = Boolean(resp?.review);
                  const isVisited = Boolean(visitedIds[item.id]);
                  const stateClass =
                    hasAns && isMarked
                      ? "answered-review"
                      : isMarked
                      ? "review"
                      : hasAns
                      ? "done"
                      : isVisited
                      ? "not-answered"
                      : "";
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        jumpToQuestion(i);
                        setMobilePaletteOpen(false);
                      }}
                      className={`palette-number ${questionIndex === i ? "current" : ""} ${stateClass}`}
                    >
                      {i + 1}
                    </button>
                  );
                })}
              </div>
              <div className="palette-legend tcs-palette-legend">
                <span><i className="legend-dot done" />{t.answered}</span>
                <span><i className="legend-dot not-answered" />{t.notAnswered}</span>
                <span><i className="legend-dot review" />{t.forReview}</span>
                <span><i className="legend-dot" />{t.notVisited}</span>
              </div>
              <button
                type="button"
                className="btn btn-primary mobile-palette-sheet-close"
                onClick={() => setMobilePaletteOpen(false)}
              >
                {lang === "hi" ? "प्रश्न पर लौटें" : "Back to Question"}
              </button>
            </div>
          </div>
        )}
        {confirmSubmit && (
          <div className="modal-backdrop">
            <div className="modal-card confirm-modal">
              <div className="modal-icon orange"><AlertCircle size={25} /></div>
              <h2>{t.submitTitle}</h2>
              <p>
                {lang === "hi"
                  ? `आपने ${hydratedTestQuestions.length} में से ${answeredCount} प्रश्नों के उत्तर दिए हैं। ${hydratedTestQuestions.length - answeredCount} प्रश्न अनुत्तरित हैं।`
                  : `You've answered ${answeredCount} of ${hydratedTestQuestions.length} questions. ${hydratedTestQuestions.length - answeredCount} questions are still unanswered.`}
              </p>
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
          <Link href="/" className="brand"><span className="brand-icon"><GraduationCap size={20} strokeWidth={2.5} /></span><span>Allindiamocktest<span className="brand-dot">.</span>com</span></Link>
          <button className="mobile-close icon-button" onClick={() => setMobileOpen(false)}><X size={20} /></button>
        </div>
        <div className="sidebar-scroll">
          <div className="nav-caption">{t.workspace}</div>
          <nav className="side-nav">
            {nav.map(({ key, href, icon: Icon }) => {
              const isActive = page === key || (page === "Results" && key === "My Tests");
              const isProLocked = !isPaidMember && (key === "Analytics" || key === "Bookmarks" || key === "Mistake Notebook");
              const content = (
                <>
                  <Icon size={18} strokeWidth={1.9} />
                  <span>{t.nav[key]}</span>
                  {isProLocked && <Lock size={13} className="nav-lock" aria-label="Pro only" />}
                  {key === "Bookmarks" && isPaidMember && data.bookmarks.length > 0 && <span className="nav-count tabular-nums">{data.bookmarks.length}</span>}
                  {key === "Mistake Notebook" && isPaidMember && (data.mistakeQuestions?.length ?? 0) > 0 && <span className="nav-count tabular-nums">{data.mistakeQuestions!.length}</span>}
                  {key === "Exam Updates" && mergedPosts.length > 0 && <span className="nav-count tabular-nums">{mergedPosts.length}</span>}
                  {key === "Membership" && isAdFree && <span className="nav-count">PRO</span>}
                </>
              );
              return href ? (
                <Link key={key} href={href} className={`nav-item ${isActive ? "active" : ""}`} onClick={() => setMobileOpen(false)}>
                  {content}
                </Link>
              ) : (
                <button key={key} type="button" className={`nav-item ${isActive ? "active" : ""}`} onClick={() => go(key)}>
                  {content}
                </button>
              );
            })}
          </nav>
          <div className="nav-caption nav-caption-second">{t.account}</div>
          <nav className="side-nav">
            <button
              type="button"
              className={`nav-item ${supportChatOpen ? "active" : ""}`}
              onClick={() => {
                setMobileOpen(false);
                setSupportChatOpen(true);
              }}
            >
              <MessageSquare size={18} />
              <span>{lang === "hi" ? "सहायता चैट" : "Support Chat"}</span>
              {supportUnread > 0 && <span className="nav-count tabular-nums">{supportUnread}</span>}
            </button>
            <button type="button" className={`nav-item ${page === "Settings" ? "active" : ""}`} onClick={() => go("Settings")}><Settings size={18} /><span>{t.nav.Settings}</span></button>
            {data.user?.role === "admin" && <button type="button" className={`nav-item ${page === "Admin" ? "active" : ""}`} onClick={() => go("Admin")}><Shield size={18} /><span>{t.nav.Admin}</span></button>}
          </nav>
          <div className="sidebar-promo">
            <div className="promo-stars"><Sparkles size={21} /></div>
            <h4>{t.promoTitle}</h4>
            <p>{t.promoBody}</p>
            <button type="button" onClick={() => openConfig()} className="promo-link">{t.promoCta} <ArrowRight size={15} /></button>
          </div>
        </div>
        <div className="sidebar-bottom">
          {data.user?.role === "admin" && (
            <div className="mobile-drawer-role" role="group" aria-label="Developer role view switch">
              <button type="button" className={!isPaidMember ? "active free" : ""} onClick={() => setRoleState("FREE_USER")}>FREE_USER</button>
              <button type="button" className={isPaidMember ? "active paid" : ""} onClick={() => setRoleState("PAID_MEMBER")}>PAID_MEMBER</button>
            </div>
          )}
          <button type="button" role="switch" aria-checked={dark} className="theme-toggle" onClick={toggleDark}>
            {dark ? <Sun size={18} /> : <Moon size={18} />}
            <span>{dark ? t.lightMode : t.darkMode}</span>
            <span className="theme-switch"><i /></span>
          </button>
          <div className="sidebar-user" onClick={() => (data.user ? go("Settings") : setAuthOpen(true))}>
            <Avatar user={displayUser} />
            <div>
              <strong>{displayUser?.name || t.guestStudent}</strong>
              <small>{isPaidMember ? "PAID_MEMBER · Pro" : data.user?.role === "admin" ? t.adminRole : "FREE_USER"}</small>
            </div>
            <ChevronRight size={16} />
          </div>
        </div>
      </aside>
      {mobileOpen && <div className="sidebar-scrim" onClick={() => setMobileOpen(false)} />}

      <div className="main-column">
        <header className="topbar">
          <div className="topbar-left">
            <button className="mobile-menu icon-button" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu size={22} /></button>
            <div className="breadcrumb"><span className="breadcrumb-prefix">{t.breadcrumbWorkspace}</span> <ChevronRight size={14} className="breadcrumb-prefix" /> <strong>{currentNavLabel}</strong></div>
          </div>
          <div className="topbar-right">
            {data.user?.role === "admin" && (
              <div className="role-toggle topbar-role-toggle" role="group" aria-label="Developer role view switch">
                <span className="role-toggle-label">VIEW:</span>
                <button type="button" className={!isPaidMember ? "active free" : ""} onClick={() => setRoleState("FREE_USER")}>FREE_USER</button>
                <button type="button" className={isPaidMember ? "active paid" : ""} onClick={() => setRoleState("PAID_MEMBER")}>PAID_MEMBER</button>
              </div>
            )}
            <div className="top-search">
              <Search size={18} />
              <input
                placeholder={t.searchPlaceholder}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  if (e.target.value && page !== "Explore Exams" && page !== "Exam Updates") setPage("Explore Exams");
                }}
              />
              <kbd>⌘ K</kbd>
            </div>
            <div className="lang-switch" role="group" aria-label="Display language">
              <button type="button" className={lang === "en" ? "active" : ""} onClick={() => switchLang("en")}>EN</button>
              <button type="button" className={lang === "hi" ? "active" : ""} onClick={() => switchLang("hi")}>हिंदी</button>
            </div>
            {!isAdFree && (
              <Link href="/membership" prefetch={false} className="btn btn-outline btn-sm topbar-pro-btn">
                <Crown size={14} /> {t.removeAdsCta}
              </Link>
            )}
            <button className="icon-button notification" title="Notifications" onClick={() => setNotice(t.notificationsUpToDate)}><Bell size={20} /><i /></button>
            <span className="topbar-separator" />
            <button className="top-profile" onClick={() => (data.user ? go("Settings") : setAuthOpen(true))}>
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

              {!data.user && !dashboardLoading && (
                <div className="preview-banner">
                  <div>
                    <Sparkles size={18} />
                    <span>
                      {guestRemaining > 0
                        ? lang === "hi"
                          ? `निःशुल्क गेस्ट ट्रायल: बिना लॉगिन ${guestRemaining}/${GUEST_MAX_QUESTIONS} प्रश्न शेष (एनालिटिक्स सहेजे नहीं जाते)।`
                          : `Free Guest Trial: Attempt up to ${guestRemaining}/${GUEST_MAX_QUESTIONS} questions without login (analytics are not stored for guests).`
                        : lang === "hi"
                        ? `15/15 फ्री गेस्ट प्रश्न पूरे! आगे अभ्यास करने और परिणाम सहेजने के लिए साइन इन करें।`
                        : `15/15 free guest questions attempted! Sign in with Google or Email to continue and save analytics.`}
                    </span>
                  </div>
                  <button type="button" onClick={() => setAuthOpen(true)}>
                    {lang === "hi" ? "साइन इन / खाता बनाएं" : "Sign in / Create account"} <ArrowRight size={15} />
                  </button>
                </div>
              )}

              {dashboardLoading && !data.user && <DashboardSkeleton />}

              {mergedPosts.length > 0 && (
                <div className="gazette-strip">
                  <div className="gazette-strip-left">
                    <span className="tiny-icon blue"><Newspaper size={18} /></span>
                    <div className="gazette-strip-text">
                      <strong>{t.upcomingAlertStrip}</strong>
                      <p>{t.upcomingAlertSub}</p>
                      <div className="gazette-strip-pills">
                        {mergedPosts.slice(0, 3).map((p) => (
                          <Link key={p.id} href={`/latest-job-updates/${p.slug}`} prefetch={false} className="gazette-pill">
                            <Flame size={12} /> {lang === "hi" ? p.titleHi.slice(0, 34) : p.titleEn.slice(0, 34)}… · {p.vacancies}
                          </Link>
                        ))}
                      </div>
                    </div>
                  </div>
                  <Link href="/latest-job-updates" prefetch={false} className="btn btn-outline btn-sm">{t.readNewsletter} <ArrowRight size={14} /></Link>
                </div>
              )}

              {!isAdFree && <AdBanner label={t.adLabel} title={t.adBannerTitle} body={t.adBannerBody} cta={t.removeAdsCta} />}

              <section className={`card weekly-mock-banner ${!canAttemptMock ? "closed" : ""}`}>
                <div className="weekly-mock-left">
                  <span className={`tiny-icon ${canAttemptMock ? "green" : "purple"}`}><Radio size={19} /></span>
                  <div>
                    <div className="weekly-mock-kicker">
                      <span className={`tag ${canAttemptMock ? "success" : "warning"}`}>
                        {isPaidMember
                          ? (lang === "hi" ? "प्रो · असीमित मॉक टेस्ट" : "PRO · UNLIMITED MOCKS")
                          : canAttemptMock
                          ? (lang === "hi" ? "निःशुल्क · 1/1 साप्ताहिक मॉक उपलब्ध" : "FREE · 1/1 MOCK LEFT THIS WEEK")
                          : (lang === "hi" ? "साप्ताहिक सीमा पूर्ण · 1/1 उपयोग" : "WEEKLY FREE MOCK USED · 1/1")}
                      </span>
                      <span className="weekly-countdown tabular-nums">
                        <Clock3 size={13} />{" "}
                        {isPaidMember
                          ? (lang === "hi" ? "विज्ञापन-मुक्त व असीमित" : "Unlimited Weekly & Full Mocks")
                          : canAttemptMock
                          ? (lang === "hi" ? "फ्री खाता: प्रति सप्ताह 1 मॉक टेस्ट" : "Free plan includes 1 mock test / week")
                          : (lang === "hi" ? "असीमित मॉक के लिए Pro चुनें" : "Upgrade to Pro for unlimited mocks")}
                      </span>
                    </div>
                    <h2>{t.weeklyMockTitle} — SSC CGL / Banking / RRB Combined Challenge</h2>
                    <p>
                      {canAttemptMock
                        ? (lang === "hi" ? "असीमित अभ्यास प्रश्नों के साथ प्रति सप्ताह 1 निःशुल्क मॉक टेस्ट। लाइव रैंकिंग और वास्तविक निगेटिव मार्किंग।" : "Attempt 25 curated MCQs with real negative marking & percentile. Free accounts include 1 full mock test every week.")
                        : (lang === "hi" ? "आप इस सप्ताह का 1 निःशुल्क मॉक टेस्ट उपयोग कर चुके हैं। असीमित मॉक टेस्ट और विज्ञापन-मुक्त अनुभव के लिए Pro में अपग्रेड करें।" : "You have used your 1 free mock test for this week. Upgrade to Pro for unlimited mock tests and a 100% ad-free experience.")}
                    </p>
                  </div>
                </div>
                <div className="weekly-mock-actions">
                  <button
                    type="button"
                    className={`btn btn-sm ${!canAttemptMock ? "btn-outline" : "btn-primary"}`}
                    disabled={busy}
                    onClick={() => (!canAttemptMock ? openWeeklyMockUpgradeModal() : void startWeeklyLiveMock())}
                  >
                    {!canAttemptMock ? <Lock size={14} /> : <Play size={14} />}
                    {!canAttemptMock ? (lang === "hi" ? "असीमित मॉक अनलॉक करें" : "Unlock Unlimited Mocks") : (lang === "hi" ? "लाइव मॉक शुरू करें" : "Attempt Live Mock")}
                  </button>
                </div>
              </section>

              <div className="retention-row">
                <section className="card ca-quiz-card">
                  <div className="ca-quiz-head">
                    <span className="tiny-icon orange"><Zap size={18} /></span>
                    <div>
                      <span className="tag success">{lang === "hi" ? "सभी के लिए निःशुल्क" : "FREE FOR ALL"}</span>
                      <h3>{t.dailyCaTitle} ({data.dailyCaCount ?? 20} Static MCQs)</h3>
                    </div>
                  </div>
                  <p>{lang === "hi" ? "बिना किसी API खर्च के आज के 20 महत्वपूर्ण करंट अफेयर्स प्रश्न हल करें (हिंदी + English)।" : "20 bilingual static daily current affairs MCQs covering RBI, Defence, Appointments, Awards & Schemes."}</p>
                  <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => void startDailyCAQuiz()}>
                    <Play size={14} /> {lang === "hi" ? "20 MCQ क्विज़ शुरू करें" : "Start 20-MCQ Daily Quiz"}
                  </button>
                </section>

                <section className="card ca-quiz-card ai-generator-teaser">
                  <div className="ca-quiz-head">
                    <span className="tiny-icon purple"><Wand2 size={18} /></span>
                    <div>
                      <span className="tag info">
                        {lang === "hi" ? `AI मेंटर · ${aiQuota.remaining}/${aiQuota.limit} शेष` : `AI MENTOR · ${aiQuota.remaining}/${aiQuota.limit} left today`}
                      </span>
                      <h3>{t.aiQuizTitle}</h3>
                    </div>
                  </div>
                  <p>{lang === "hi" ? "अपना कमजोर विषय चुनें और 10–25 प्रश्नों का कस्टम AI मिनी-टेस्ट तुरंत बनाएं।" : "Select a weak subject/sub-topic and difficulty to dynamically generate a 10–25 MCQ timed mini-test."}</p>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setAiQuizOpen(true)}
                  >
                    <Sparkles size={14} />
                    {lang === "hi" ? "AI क्विज़ जनरेट करें" : "Build AI Weak-Topic Quiz"}
                  </button>
                </section>
              </div>

              {(!dashboardLoading || data.user) && (
                <>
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
                      <div className="chart-summary"><strong className="tabular-nums">{stats?.averageScore ?? 0}%</strong><span>{t.avgScore}</span><span className="trend-pill"><TrendingUp size={13} /> {t.keepItUp}</span></div>
                      <div className="area-chart">
                        <PerformanceAreaChart data={chartShown} scoreLabel={t.score} height={178} />
                      </div>
                    </section>
                    <section className="card goal-card">
                      <div className="card-heading"><div><h2>{t.dailyGoal}</h2><p>{t.dailyGoalSub}</p></div><span className="tiny-icon orange"><Flame size={19} /></span></div>
                      <div className="goal-main">
                        <div className="goal-ring" style={{ background: `conic-gradient(#4968ef ${Math.min(100, Math.round((todayTopicUsed / 25) * 100))}%, #eef1f7 0)` }}>
                          <div><strong className="tabular-nums">{Math.min(25, todayTopicUsed)}<small>/25</small></strong><span>{t.questionsUnit} today</span></div>
                        </div>
                      </div>
                      <div className="goal-bottom"><div><span className="flame-emoji">🔥</span><strong className="tabular-nums">{stats?.streak ?? 0} {t.dayStreak}</strong></div><p>{t.streakMessage}</p></div>
                      <button className="goal-link" onClick={() => openConfig()}>{t.continuePracticing} <ArrowRight size={16} /></button>
                    </section>
                  </div>
                </>
              )}

              {activeMockTests.length > 0 && (
                <section className="section-block">
                  <div className="section-title">
                    <div>
                      <h2>{lang === "hi" ? "विशेष मॉक टेस्ट सीरीज़" : "Curated Mock Tests"}</h2>
                      <p>{lang === "hi" ? "एडमिन द्वारा निर्धारित डिफ़ॉल्ट समय, प्रश्न मिश्रण व विषयों के साथ — शुरू करने से पहले आप इसे बदल सकते हैं" : "Admin-configured time, Easy/Medium/Hard mix, negative marking & topics — customize any setting before starting"}</p>
                    </div>
                    <button type="button" className="link-button" onClick={() => go("Practice Zone")}>
                      {lang === "hi" ? "सभी मॉक देखें" : "View All Mocks"} <ArrowRight size={17} />
                    </button>
                  </div>
                  <div className="subject-test-grid">
                    {activeMockTests.slice(0, 4).map((mt) => {
                      const subNames = mt.subjectIds
                        .map((sid) => mergedSubjects.find((s) => s.id === sid)?.name)
                        .filter((n): n is string => Boolean(n));
                      const topicNames = mt.topicIds
                        .map((tid) => mergedTopics.find((tp) => tp.id === tid)?.name)
                        .filter((n): n is string => Boolean(n));
                      return (
                        <div className="subject-test-card card" key={mt.id}>
                          <div className="subject-test-top">
                            <span className="subject-test-icon"><ClipboardList size={20} /></span>
                            <div className="subject-test-info">
                              <h4>{mt.title}</h4>
                              <span className="subject-test-meta tabular-nums">
                                {mt.defaultDuration === 0 ? "Untimed" : `${mt.defaultDuration} min`} · {mt.questionCount} Qs ({mt.easyCount}E/{mt.mediumCount}M/{mt.hardCount}H) · {formatNegativeMarkTag(normalizeNegativeMarkRatio(mt.negativeMarkRatio ?? (mt.negativeMarking ? 0.25 : 0), 0), lang)}
                              </span>
                            </div>
                          </div>
                          <p className="subject-test-desc">
                            {mt.description || (subNames.length ? `Subjects: ${subNames.slice(0, 3).join(", ")}${topicNames.length ? ` · Topics: ${topicNames.slice(0, 2).join(", ")}` : ""}` : "Balanced mock test ready to attempt or customize.")}
                          </p>
                          <div className="subject-test-actions">
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => openMockTestConfig(mt)}
                            >
                              <SlidersHorizontal size={14} /> {lang === "hi" ? "कस्टमाइज़ व शुरू करें" : "Customize & Start"}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              <section className="section-block">
                <div className="section-title">
                  <div><h2>{t.explorePopular}</h2><p>{t.explorePopularSub}</p></div>
                  <Link href="/exams" prefetch={false} className="link-button">{t.viewAllExams} <ArrowRight size={17} /></Link>
                </div>
                <div className="exam-card-grid">
                  {allExams.slice(0, 4).map((e) => (
                    <ExamCard
                      key={e.id}
                      exam={{ ...e, name: examDisplayName(e), category: examDisplayCategory(e), description: examDisplayDesc(e) }}
                      ctaLabel={t.startPractice}
                      customLabel={t.customTest}
                      questionsUnit={t.questionsUnit}
                      questions={data.examQuestionCounts?.[e.id] ?? (data.admin?.questions.filter((q) => q.examId === e.id).length || Math.round((data.counts.questions || 182) / Math.max(1, allExams.length)))}
                      busy={busy}
                      onStartPractice={() => void startQuickExamPractice(e)}
                      onCustomTest={() => openConfig(e.id)}
                    />
                  ))}
                </div>
              </section>

              <div className="bottom-grid">
                <section className="card recent-card">
                  <div className="card-heading"><div><h2>{t.recentActivity}</h2><p>{t.recentSubtitle}</p></div><button className="link-button" onClick={() => go("My Tests")}>{t.viewAll} <ArrowRight size={16} /></button></div>
                  {completed.length ? (
                    <div className="recent-list">
                      {completed.slice(0, 3).map((a) => (
                        <div className="recent-row" key={a.id}>
                          <div className={`recent-icon ${a.mode === "mock" ? "purple" : "blue"}`}>{a.mode === "mock" ? <ClipboardList size={19} /> : <Target size={19} />}</div>
                          <div className="recent-info"><strong>{a.title}</strong><span>{fmtDate(a.startedAt, lang)} <i /> {a.questionIds.length} {t.questionsUnit}</span></div>
                          <div className="recent-score"><strong className="tabular-nums">{Math.round(((a.score ?? 0) / Math.max(1, a.maxScore ?? 1)) * 100)}%</strong><span>{t.score}</span></div>
                          <ChevronRight size={17} className="muted-chevron" />
                        </div>
                      ))}
                    </div>
                  ) : <Empty text={t.noTestsYet} />}
                </section>
                <section className="card quick-card">
                  <div className="card-heading"><div><h2>{t.quickPractice}</h2><p>{t.quickSubtitle}</p></div><span className="tiny-icon purple"><Zap size={18} /></span></div>
                  <div className="quick-list">
                    {modes.slice(0, 3).map((m) => (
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

          {page === "Exam Updates" && (
            <ExamUpdatesView
              t={t}
              lang={lang}
              switchLang={switchLang}
              busy={busy}
              isAdFree={isAdFree}
              allPosts={mergedPosts}
              filteredPosts={filteredPosts}
              postFilter={postFilter}
              setPostFilter={setPostFilter}
              postSearch={postSearch}
              setPostSearch={setPostSearch}
              selectedPost={selectedPost}
              setSelectedPost={(p) => {
                setSelectedPostOverride(p);
                if (!p) setSelectedPostSlugOverride(null);
              }}
              bilingualReader={bilingualReader}
              setBilingualReader={(next) => {
                const val = typeof next === "function" ? next(bilingualReader) : next;
                setBilingualReader(val);
                if (val) void ensureHindiLoaded();
              }}
              newsletterEmail={newsletterEmail}
              setNewsletterEmail={setNewsletterEmail}
              newsletterLang={newsletterLang}
              setNewsletterLang={setNewsletterLang}
              subscribedLocal={subscribedLocal}
              newsletterInfo={data.newsletter}
              onSubscribeNewsletter={() => {
                void run(async () => {
                  await post({ action: "subscribeNewsletter", email: newsletterEmail, language: newsletterLang });
                  setSubscribedLocal(true);
                  await load();
                  setNotice(lang === "hi" ? "न्यूज़लेटर सदस्यता सफल रही!" : "Subscribed to bilingual job alerts!");
                });
              }}
              sharePost={sharePost}
              openConfig={openConfig}
              onStartExamPractice={(exam) => void startQuickExamPractice(exam)}
              exams={mergedExams}
              postCategoryTag={postCategoryTag}
            />
          )}

          {page === "Explore Exams" && (
            <>
              <PageHeading
                eyebrow={t.exploreEyebrow}
                title={matchedExamDetail ? `${examDisplayName(matchedExamDetail)} — ${examDisplayCategory(matchedExamDetail)}` : t.exploreTitle}
                desc={(matchedExamDetail && examDisplayDesc(matchedExamDetail)) || t.exploreDesc}
                action={<button className="btn btn-primary" onClick={() => openConfig(matchedExamDetail?.id || "")}><Plus size={17} /> {t.customTest}</button>}
              />

              {matchedExamDetail && (() => {
                const linkedPostSyllabus = mergedPosts.find(
                  (p) => p.examId === matchedExamDetail.id && Array.isArray(p.syllabus) && p.syllabus.length > 0
                )?.syllabus;
                const examPatternSections =
                  matchedExamDetail.syllabus && matchedExamDetail.syllabus.length > 0
                    ? matchedExamDetail.syllabus
                    : (linkedPostSyllabus ?? []);
                const patternTotals = computeExamOverallTotals(examPatternSections);
                return (
                  <>
                    <section className="card exam-detail-banner">
                      <div className="exam-detail-copy">
                        <span className="eyebrow">{examDisplayCategory(matchedExamDetail)}</span>
                        <h2>{examDisplayName(matchedExamDetail)}</h2>
                        <p>{examDisplayDesc(matchedExamDetail)}</p>
                        <div className="exam-detail-subjects">
                          {mergedSubjects.filter((s) => s.examId === matchedExamDetail.id).map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              className="subject-chip-button"
                              onClick={() => openConfig(matchedExamDetail.id, "subject", "all", s.id)}
                              title={`${s.name} Sectional Test`}
                            >
                              <BookOpen size={13} />
                              <span>{s.name}</span>
                              <span className="pill-cta">{t.takeSubjectTest}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="exam-detail-actions">
                        <Link href="/exams" prefetch={false} className="btn btn-outline btn-sm">{t.viewAllExams}</Link>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => openConfig(matchedExamDetail.id)}>
                          <SlidersHorizontal size={14} /> {t.customTest}
                        </button>
                        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void startQuickExamPractice(matchedExamDetail)}>
                          <Play size={15} /> {t.startPractice}
                        </button>
                      </div>
                    </section>
                    {examPatternSections.length > 0 && (
                      <section className="card section-card exam-pattern-card">
                        <div className="card-heading">
                          <div>
                            <h2>{t.syllabusTitle}</h2>
                            <p className="tabular-nums">
                              {patternTotals.stagesCount} {lang === "hi" ? "चरण" : `Stage${patternTotals.stagesCount === 1 ? "" : "s"}`}
                              {patternTotals.totalQuestions > 0 ? ` · ${patternTotals.totalQuestions} ${lang === "hi" ? "कुल प्रश्न" : "Total Questions"}` : ""}
                              {patternTotals.totalMarks > 0 ? ` · ${patternTotals.totalMarks} ${lang === "hi" ? "कुल अंक" : "Total Marks"}` : ""}
                            </p>
                          </div>
                          <span className="tiny-icon purple"><BookOpen size={18} /></span>
                        </div>
                        <ExamPatternDisplay sections={examPatternSections} lang={lang} />
                      </section>
                    )}
                  </>
                );
              })()}

              {!isAdFree && <AdBanner label={t.adLabel} title={t.adBannerTitle} body={t.adBannerBody} cta={t.removeAdsCta} />}

              {!isPaidMember && (
                <div className="daily-quota-bar">
                  <div>
                    <strong>{lang === "hi" ? "असीमित फ्री अभ्यास + 1 मॉक टेस्ट/सप्ताह" : "Unlimited Practice Questions · Weekly Mock Allowance"}</strong>
                    <span>
                      {lang === "hi"
                        ? `अभ्यास प्रश्न: असीमित · इस सप्ताह शेष मॉक टेस्ट: ${weeklyMockRemaining}/1`
                        : `Practice Questions: Unlimited · ${weeklyMockRemaining}/1 free mock test left this week`}
                    </span>
                  </div>
                  <Link href="/membership" prefetch={false} className="btn btn-primary btn-sm"><Crown size={14} /> {t.removeAdsCta}</Link>
                </div>
              )}

              <div className="explore-toolbar">
                <div className="explore-search"><Search size={19} /><input placeholder={t.exploreSearch} value={search} onChange={(e) => setSearch(e.target.value)} /></div>
                <span className="tabular-nums"><Filter size={17} /> {filteredExams.length} {t.examinationsCount}</span>
              </div>
              {activeMockTests.length > 0 && (
                <section className="section-block">
                  <div className="section-title">
                    <div>
                      <h2>{lang === "hi" ? "प्रकाशित मॉक टेस्ट" : "Published Mock Tests"}</h2>
                      <p>{lang === "hi" ? "डिफ़ॉल्ट समय, प्रश्न मिश्रण व निगेटिव मार्किंग के साथ — आप किसी भी विकल्प को बदल सकते हैं" : "Pre-configured with default time, question mix, negative marking & subjects — editable before you begin"}</p>
                    </div>
                  </div>
                  <div className="mock-series-grid">
                    {activeMockTests.map((mt) => {
                      const subCount = mt.subjectIds.length;
                      const topicCount = mt.topicIds.length;
                      return (
                        <button
                          key={mt.id}
                          type="button"
                          className="mock-series-card"
                          onClick={() => openMockTestConfig(mt)}
                        >
                          <div>
                            <strong>{mt.title}</strong>
                            <small className="tabular-nums">
                              {mt.defaultDuration === 0 ? "Untimed" : `${mt.defaultDuration} min`} · {mt.questionCount} Qs ({mt.easyCount}E/{mt.mediumCount}M/{mt.hardCount}H) · {formatNegativeMarkTag(normalizeNegativeMarkRatio(mt.negativeMarkRatio ?? (mt.negativeMarking ? 0.25 : 0), 0), lang)}
                              {subCount > 0 ? ` · ${subCount} Sub` : ""}
                              {topicCount > 0 ? ` · ${topicCount} Topic${topicCount === 1 ? "" : "s"}` : ""}
                            </small>
                          </div>
                          <span className="tag success">
                            <SlidersHorizontal size={11} /> Customize &amp; Start
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}
              {[...new Set(filteredExams.map((e) => e.category))].map((category) => {
                const catExam = filteredExams.find((e) => e.category === category);
                const catDisplay = catExam ? examDisplayCategory(catExam) : category;
                return (
                  <section className="section-block" key={category}>
                    <div className="section-title">
                      <div><h2>{catDisplay}</h2><p>{t.explorePopularSub}</p></div>
                    </div>
                    <div className="exam-card-grid explore-grid">
                      {filteredExams.filter((e) => e.category === category).map((e) => (
                        <ExamCard
                          key={e.id}
                          exam={{ ...e, name: examDisplayName(e), category: examDisplayCategory(e), description: examDisplayDesc(e) }}
                          ctaLabel={t.startPractice}
                          customLabel={t.customTest}
                          questionsUnit={t.questionsUnit}
                          questions={data.examQuestionCounts?.[e.id] ?? (data.admin?.questions.filter((q) => q.examId === e.id).length || Math.round((data.counts.questions || 182) / Math.max(1, allExams.length)))}
                          busy={busy}
                          onStartPractice={() => void startQuickExamPractice(e)}
                          onCustomTest={() => openConfig(e.id)}
                        />
                      ))}
                    </div>
                    {catExam && (
                      <div className="mock-series-grid">
                        {[
                          { num: 1, title: `${catDisplay} Mock Test #1`, sub: !canAttemptMock ? "Weekly free mock used (1/1) · Upgrade for unlimited" : isPaidMember ? "Pro Unlimited Access · Ad-Free" : "Includes 1 Free Mock Test / Week" },
                          { num: 2, title: `${catDisplay} Mock Test #2 (Tier-II Level)`, sub: "TCS iON Sectional Timers + Detailed Solutions" },
                          { num: 3, title: `${catDisplay} Mock Test #3 (PYQ Pattern)`, sub: "All-India Percentile + Mistake Capture" },
                        ].map((m) => (
                          <button
                            key={m.num}
                            type="button"
                            className={`mock-series-card ${!canAttemptMock ? "locked" : ""}`}
                            onClick={() =>
                              !canAttemptMock
                                ? openWeeklyMockUpgradeModal(m.title)
                                : openConfig(catExam.id, "mock")
                            }
                          >
                            <div>
                              <strong>{m.title}</strong>
                              <small>{m.sub}</small>
                            </div>
                            <span className={`tag ${!canAttemptMock ? "warning" : "success"}`}>
                              {!canAttemptMock ? <><Lock size={11} /> Pro</> : <><Play size={11} /> Start</>}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </section>
                );
              })}
              {!filteredExams.length && <Empty text={lang === "hi" ? "कोई परीक्षा नहीं मिली।" : "No exams found. Try another search."} />}
            </>
          )}

          {page === "Practice Zone" && (
            <>
              <PageHeading eyebrow={t.practiceEyebrow} title={t.practiceTitle} desc={t.practiceDesc} action={<button className="btn btn-primary" onClick={() => openConfig()}><SlidersHorizontal size={17} /> {t.customTest}</button>} />
              {!isAdFree && <AdBanner label={t.adLabel} title={t.adBannerTitle} body={t.adBannerBody} cta={t.removeAdsCta} />}

              {!isPaidMember && (
                <div className="daily-quota-bar">
                  <div>
                    <strong>{lang === "hi" ? "असीमित फ्री अभ्यास प्रश्न" : "Unlimited Free Practice Questions"}</strong>
                    <span>
                      {lang === "hi"
                        ? `टॉपिक, विषय व कस्टम अभ्यास की कोई सीमा नहीं · मॉक टेस्ट: ${weeklyMockRemaining}/1 इस सप्ताह शेष`
                        : `Practice unlimited questions daily · ${weeklyMockRemaining}/1 free mock test left this week`}
                    </span>
                  </div>
                  <Link href="/membership" prefetch={false} className="btn btn-primary btn-sm"><Crown size={14} /> {t.removeAdsCta}</Link>
                </div>
              )}

              <div className="practice-hero">
                <div className="practice-hero-copy">
                  <span><Sparkles size={15} /> {t.practiceHeroTag}</span>
                  <h2>{t.practiceHeroTitle}</h2>
                  <p>{t.practiceHeroBody}</p>
                  <div className="practice-hero-btns">
                    <button className="btn btn-white" onClick={() => openConfig()}>{t.createOwnTest} <ArrowRight size={17} /></button>
                    <button
                      className="btn btn-outline hero-ai-btn"
                      onClick={() => setAiQuizOpen(true)}
                    >
                      <Wand2 size={16} /> {t.aiQuizTitle}
                    </button>
                  </div>
                </div>
                <div className="hero-decoration"><div className="hero-circle circle-one" /><div className="hero-circle circle-two" /><div className="hero-paper"><div className="paper-dot" /><div className="paper-lines"><i /><i /><i /></div><div className="paper-check"><Check size={26} /></div></div></div>
              </div>
              <div className="section-title"><div><h2>{t.chooseMode}</h2><p>{t.chooseModeSub}</p></div></div>
              <div className="mode-grid">
                {modes.map((m) => {
                  const locked = !isPaidMember && (m.name === "Incorrect Questions" || m.name === "Bookmarked");
                  return (
                    <button
                      className="mode-card"
                      key={m.name}
                      onClick={() => {
                        if (m.name === "Daily Quiz") { void startDailyCAQuiz(); return; }
                        if (m.name === "Incorrect Questions") { void startWrongQuestionsDrill(); return; }
                        if (m.name === "Subject-Wise Test") { openConfig("", "subject"); return; }
                        openConfig("", m.name === "Full Mock Test" ? "mock" : "practice", m.name === "Bookmarked" ? "bookmarked" : "all");
                      }}
                    >
                      <span className={`mode-icon ${m.color}`}><m.icon size={24} /></span>
                      <strong>
                        {m.name === "Daily Quiz" ? t.dailyCaTitle : t.modes[m.name].name}
                        {locked && <span className="tag warning pro-inline-tag"><Lock size={10} /> Pro</span>}
                      </strong>
                      <p>{m.name === "Daily Quiz" ? "20 Static Bilingual MCQs · Free for All" : t.modes[m.name].desc}</p>
                      <span className="mode-arrow"><ArrowUpRight size={18} /></span>
                    </button>
                  );
                })}
              </div>

              {activeMockTests.length > 0 && (
                <>
                  <div className="section-title" style={{ marginTop: "28px" }}>
                    <div>
                      <h2>{lang === "hi" ? "क्यूरेटेड मॉक टेस्ट (कस्टमाइज़ेबल)" : "Curated Mock Tests (Customizable)"}</h2>
                      <p>{lang === "hi" ? "एडमिन द्वारा बनाए गए मॉक टेस्ट — आप समय, प्रश्न मिश्रण, निगेटिव मार्किंग व विषय बदल सकते हैं" : "Admin-created mock tests with default time, mix, negative marking & subjects — change anything before starting"}</p>
                    </div>
                  </div>
                  <div className="subject-test-grid">
                    {activeMockTests.map((mt) => {
                      const subNames = mt.subjectIds
                        .map((sid) => mergedSubjects.find((s) => s.id === sid)?.name)
                        .filter((n): n is string => Boolean(n));
                      const topicNames = mt.topicIds
                        .map((tid) => mergedTopics.find((tp) => tp.id === tid)?.name)
                        .filter((n): n is string => Boolean(n));
                      return (
                        <div className="subject-test-card card" key={mt.id}>
                          <div className="subject-test-top">
                            <span className="subject-test-icon"><ClipboardList size={20} /></span>
                            <div className="subject-test-info">
                              <h4>{mt.title}</h4>
                              <span className="subject-test-meta tabular-nums">
                                {mt.defaultDuration === 0 ? "Untimed" : `${mt.defaultDuration} min`} · {mt.questionCount} Qs ({mt.easyCount}E/{mt.mediumCount}M/{mt.hardCount}H) · {formatNegativeMarkTag(normalizeNegativeMarkRatio(mt.negativeMarkRatio ?? (mt.negativeMarking ? 0.25 : 0), 0), lang)}
                              </span>
                            </div>
                          </div>
                          <p className="subject-test-desc">
                            {mt.description || (
                              <>
                                {subNames.length ? `Subjects: ${subNames.join(", ")}` : "All Subjects"}
                                {topicNames.length ? ` · Topics: ${topicNames.slice(0, 3).join(", ")}${topicNames.length > 3 ? ` +${topicNames.length - 3}` : ""}` : ""}
                              </>
                            )}
                          </p>
                          <div className="subject-test-actions">
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => openMockTestConfig(mt)}
                            >
                              <SlidersHorizontal size={14} /> {lang === "hi" ? "कस्टमाइज़ व शुरू करें" : "Customize & Start"}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              <div className="section-title">
                <div>
                  <h2>{t.subjectWiseTests}</h2>
                  <p>{t.subjectWiseDesc}</p>
                </div>
              </div>
              <div className="subject-test-grid">
                {distinctSubjectCards.map((sub) => {
                  const defaultSubNegLabel = formatNegativeMarkTag(
                    normalizeNegativeMarkRatio(
                      data?.systemSettings?.defaultNegativeMarkRatio ?? (data?.systemSettings?.defaultNegativeMarking === false ? 0 : 0.25),
                      0.25
                    ),
                    lang
                  );
                  return (
                  <div className="subject-test-card card" key={sub.id}>
                    <div className="subject-test-top">
                      <span className="subject-test-icon"><BookOpen size={20} /></span>
                      <div className="subject-test-info">
                        <h4>{sub.name}</h4>
                        <span className="subject-test-meta">
                          {sub.count > 0 ? `${sub.count} ${t.questionsUnit}` : t.allSubjects} · 25 Qs · 20 min · {defaultSubNegLabel}
                        </span>
                      </div>
                    </div>
                    <p className="subject-test-desc">
                      {lang === "hi"
                        ? `25 समयबद्ध प्रश्नों और ${defaultSubNegLabel} के साथ ${sub.name} का सेक्शनल टेस्ट दें।`
                        : `Timed 25-MCQ sectional test (${defaultSubNegLabel}) for ${sub.name}.`}
                    </p>
                    <div className="subject-test-actions">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={busy}
                        onClick={() => void startQuickSubjectTest(sub)}
                      >
                        <Play size={14} /> {t.startSubjectTest}
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => openConfig("", "subject", "all", sub.id)}
                      >
                        <SlidersHorizontal size={14} /> {t.customTest}
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>
            </>
          )}

          {page === "Membership" && (
            <MembershipView
              t={t}
              lang={lang}
              busy={busy}
              user={data.user}
              isAdFree={isAdFree}
              youpiCheckout={youpiCheckout}
              utrInput={utrInput}
              setUtrInput={setUtrInput}
              paymentOrders={data.paymentOrders ?? []}
              startYoupiCheckout={startYoupiCheckout}
              verifyYoupiOrder={verifyYoupiOrder}
              onOpenAdminUpi={() => {
                setPage("Admin");
                setAdminTab("UPI & QR Settings");
              }}
              onCopyVpa={(vpa) => {
                navigator.clipboard?.writeText(vpa);
                setNotice(lang === "hi" ? "UPI ID कॉपी की गई" : "UPI ID copied");
              }}
            />
          )}

          {page === "My Tests" && (
            <>
              <PageHeading eyebrow={t.historyEyebrow} title={t.historyTitle} desc={t.historyDesc} action={<button className="btn btn-primary" onClick={() => openConfig()}><Plus size={17} /> {t.newTest}</button>} />
              {dashboardLoading && !data.user ? (
                <DashboardSkeleton />
              ) : (
                <>
                  <div className="history-stats tabular-nums">
                    <div><span>{t.testsCompleted}</span><strong>{stats?.totalTests}</strong></div>
                    <div><span>{t.avgScore}</span><strong>{stats?.averageScore}%</strong></div>
                    <div><span>{t.questionsAnswered}</span><strong>{stats?.totalQuestions}</strong></div>
                  </div>
                  <div className="card history-card">
                    <div className="card-heading"><div><h2>{t.allAttempts}</h2><p>{t.allAttemptsSub}</p></div></div>
                    {completed.length ? (
                      <div className="history-list">
                        {completed.map((a) => (
                          <div className="history-row" key={a.id}>
                            <div className={`recent-icon ${a.mode === "mock" ? "purple" : a.mode === "subject" ? "teal" : "blue"}`}>
                              {a.mode === "mock" ? <ClipboardList size={20} /> : a.mode === "subject" ? <BookOpen size={20} /> : <Target size={20} />}
                            </div>
                            <div className="history-name"><strong>{a.title}</strong><span>{fmtDate(a.startedAt, lang)} · {a.questionIds.length} {t.questionsUnit} · {Math.round(a.timeSpent / 60)} {lang === "hi" ? "मि" : "min"}</span></div>
                            <span className={`tag ${a.mode === "mock" ? "purple" : a.mode === "subject" ? "success" : "neutral"}`}>
                              {a.mode === "mock" ? t.mockTest : a.mode === "subject" ? (lang === "hi" ? "विषय टेस्ट" : "Subject Test") : t.practice}
                            </span>
                            <div className="history-score tabular-nums"><strong>{Math.round(((a.score ?? 0) / Math.max(1, a.maxScore ?? 1)) * 100)}%</strong><span>{t.score}</span></div>
                            <button className="btn btn-outline btn-sm" onClick={() => openConfig(a.examId ?? "", a.mode)}>{t.retake} <ArrowRight size={15} /></button>
                          </div>
                        ))}
                      </div>
                    ) : <Empty text={t.noTestsYet} />}
                  </div>
                </>
              )}
            </>
          )}

          {page === "Analytics" && (
            dashboardLoading && !data.user ? (
              <DashboardSkeleton />
            ) : (
              <AnalyticsView
                t={t}
                lang={lang}
                isAdFree={isAdFree}
                isPaidMember={isPaidMember}
                stats={stats ?? { totalTests: 0, totalQuestions: 0, accuracy: 0, averageScore: 0, studyMinutes: 0, streak: 0 }}
                completed={completed}
                chartShown={chartShown}
                subjectChart={subjectChart}
                topperSpeedCompare={topperSpeedCompare}
                simulatedPercentile={simulatedPercentile}
                simulatedAir={simulatedAir}
                aiQuota={aiQuota}
                aiStudyPlan={aiStudyPlan}
                aiStudyPlanLoading={aiStudyPlanLoading}
                generateAiStudyRoadmap={generateAiStudyRoadmap}
                openUpgradeModal={openUpgradeModal}
                openConfig={openConfig}
                onPracticeTopic={(topic) => {
                  setAiQuizForm((f) => ({ ...f, topicName: topic }));
                  setAiQuizOpen(true);
                }}
              />
            )
          )}

          {page === "Leaderboard" && (
            dashboardLoading && !data.user ? (
              <DashboardSkeleton />
            ) : (
              <LeaderboardView
                leaderboard={data?.leaderboard ?? []}
                lang={lang}
              />
            )
          )}

          {page === "Bookmarks" && (
            dashboardLoading && !data.user ? (
              <DashboardSkeleton />
            ) : (
              <BookmarksView
                t={t}
                lang={lang}
                isPaidMember={isPaidMember}
                isAdFree={isAdFree}
                bookmarkQuestions={hydratedBookmarkQuestions}
                bookmarks={data.bookmarks}
                subjects={mergedSubjects}
                topics={mergedTopics}
                noteDraft={noteDraft}
                setNoteDraft={setNoteDraft}
                openUpgradeModal={openUpgradeModal}
                openConfig={openConfig}
                onRemoveBookmark={(questionId) => {
                  if (!isPaidMember) {
                    openUpgradeModal(
                      lang === "hi" ? "बुकमार्क और रिवीजन नोट्स (Pro)" : "Bookmarks & Revision Notes",
                      lang === "hi"
                        ? "महत्वपूर्ण प्रश्नों को बुकमार्क करने और सहेजने के लिए प्रो सदस्यता लें।"
                        : "Save important questions and manage revision notes with Pro Membership."
                    );
                    return;
                  }
                  if (isDemoClient && data) {
                    const nextBm = data.bookmarks.filter((b) => b.questionId !== questionId);
                    const nextBmQs = data.bookmarkQuestions.filter((q) => q.id !== questionId);
                    const nextDemo = { ...data, bookmarks: nextBm, bookmarkQuestions: nextBmQs };
                    setData(nextDemo);
                    writeStorage(DEMO_WORKSPACE_STORAGE_KEY, JSON.stringify(nextDemo));
                    setNotice(lang === "hi" ? "बुकमार्क हटाया गया" : "Bookmark removed");
                    return;
                  }
                  void run(async () => {
                    await post({ action: "bookmark", questionId, previewPaid: isPaidMember });
                    await load(true);
                    setNotice(lang === "hi" ? "बुकमार्क हटाया गया" : "Bookmark removed");
                  });
                }}
                onSaveNote={(questionId, note) => {
                  if (!isPaidMember) {
                    openUpgradeModal(
                      lang === "hi" ? "बुकमार्क और रिवीजन नोट्स (Pro)" : "Bookmarks & Revision Notes",
                      lang === "hi"
                        ? "प्रश्नों पर नोट्स सहेजने के लिए प्रो सदस्यता लें।"
                        : "Attach personal revision notes to bookmarked questions with Pro Membership."
                    );
                    return;
                  }
                  if (isDemoClient && data) {
                    const nextBm = data.bookmarks.map((b) => (b.questionId === questionId ? { ...b, note } : b));
                    const nextDemo = { ...data, bookmarks: nextBm };
                    setData(nextDemo);
                    writeStorage(DEMO_WORKSPACE_STORAGE_KEY, JSON.stringify(nextDemo));
                    setNotice(lang === "hi" ? "नोट सहेजा गया" : "Note saved");
                    return;
                  }
                  void run(async () => {
                    await post({ action: "bookmarkNote", questionId, note, previewPaid: isPaidMember });
                    await load(true);
                    setNotice(lang === "hi" ? "नोट सहेजा गया" : "Note saved");
                  });
                }}
                qPrimaryText={qPrimaryText}
                optPrimary={optPrimary}
              />
            )
          )}

          {page === "Mistake Notebook" && (
            dashboardLoading && !data.user ? (
              <DashboardSkeleton />
            ) : (
              <MistakeNotebookView
                t={t}
                lang={lang}
                busy={busy}
                isPaidMember={isPaidMember}
                isAdFree={isAdFree}
                mistakeQuestions={hydratedMistakeQuestions}
                aiExplanations={aiExplanations}
                aiExplainLoading={aiExplainLoading}
                aiQuota={aiQuota}
                startWrongQuestionsDrill={startWrongQuestionsDrill}
                openUpgradeModal={openUpgradeModal}
                explainQuestionWithAi={explainQuestionWithAi}
                openConfig={() => openConfig()}
                qPrimaryText={qPrimaryText}
                optPrimary={optPrimary}
              />
            )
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
                    <label className="btn btn-outline btn-sm">
                      <Camera size={16} /> {t.uploadPhoto}
                      <input
                        hidden
                        type="file"
                        accept="image/png,image/jpeg"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          if (file.size > 250000) {
                            setError("Please choose an image smaller than 250 KB.");
                            return;
                          }
                          const reader = new FileReader();
                          reader.onload = () => setProfile((p) => ({ ...p, avatar: String(reader.result) }));
                          reader.readAsDataURL(file);
                        }}
                      />
                    </label>
                  </div>
                  <div className="field-grid">
                    <label className="field"><span>{t.fullName}</span><input value={profile.name} onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))} disabled={!data.user} /></label>
                    <label className="field"><span>{t.emailAddress}</span><input value={data.user?.email || "Sign in to view"} disabled /></label>
                    <label className="field"><span>{t.mobileNumber}</span><input placeholder={t.mobileNumber} value={profile.mobile} onChange={(e) => setProfile((p) => ({ ...p, mobile: e.target.value }))} disabled={!data.user} /></label>
                  </div>
                  <button
                    className="btn btn-primary settings-save"
                    onClick={() => {
                      if (!requireLogin()) return;
                      void run(async () => {
                        await post({ action: "profile", ...profile });
                        await load();
                        setNotice(lang === "hi" ? "प्रोफ़ाइल अपडेट की गई" : "Profile updated successfully");
                      });
                    }}
                    disabled={busy}
                  >
                    {t.saveChanges}
                  </button>
                </div>

                <div className="card settings-card">
                  <div className="card-heading"><div><h2>{t.security}</h2><p>{t.securitySub}</p></div><span className="tiny-icon blue"><LockKeyhole size={18} /></span></div>
                  <div className="field-grid single">
                    <label className="field"><span>{t.currentPassword}</span><input type="password" value={profile.currentPassword} onChange={(e) => setProfile((p) => ({ ...p, currentPassword: e.target.value }))} /></label>
                    <label className="field"><span>{t.newPassword}</span><input type="password" value={profile.newPassword} onChange={(e) => setProfile((p) => ({ ...p, newPassword: e.target.value }))} /></label>
                  </div>
                  <button
                    className="btn btn-outline settings-save"
                    onClick={() => {
                      if (!requireLogin()) return;
                      void run(async () => {
                        await post({ action: "password", currentPassword: profile.currentPassword, newPassword: profile.newPassword });
                        setProfile((p) => ({ ...p, currentPassword: "", newPassword: "" }));
                        setNotice(lang === "hi" ? "पासवर्ड बदल दिया गया" : "Password changed successfully");
                      });
                    }}
                    disabled={busy}
                  >
                    {t.updatePassword}
                  </button>
                  <div className="settings-divider" />
                  <div className="settings-preference pref-spacer">
                    <span className="tiny-icon blue"><Languages size={18} /></span>
                    <div><strong>{t.languagePref}</strong><p>{t.languagePrefSub}</p></div>
                    <div className="lang-switch">
                      <button type="button" className={lang === "en" ? "active" : ""} onClick={() => switchLang("en")}>EN</button>
                      <button type="button" className={lang === "hi" ? "active" : ""} onClick={() => switchLang("hi")}>हिंदी</button>
                    </div>
                  </div>
                  <div className="settings-preference pref-spacer">
                    <span className="tiny-icon purple">{dark ? <Moon size={18} /> : <Sun size={18} />}</span>
                    <div><strong>{t.appearance}</strong><p>{t.appearanceSub}</p></div>
                    <button type="button" role="switch" aria-checked={dark} aria-label={t.appearance} className={`toggle-button ${dark ? "on" : ""}`} onClick={toggleDark}><i /></button>
                  </div>
                  <div className="settings-preference">
                    <span className="tiny-icon green"><Crown size={18} /></span>
                    <div><strong>{t.nav.Membership}</strong><p>{isAdFree ? t.adFreeActiveTitle : t.adBannerTitle}</p></div>
                    <Link href="/membership" prefetch={false} className="btn btn-outline btn-sm">{isAdFree ? "PRO" : t.removeAdsCta}</Link>
                  </div>
                  {data.user && (
                    <button
                      className="logout-button"
                      onClick={() =>
                        void run(async () => {
                          if (isDemoClient) {
                            removeStorage(DEMO_WORKSPACE_STORAGE_KEY);
                            setData((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    user: null,
                                    attempts: [],
                                    bookmarks: [],
                                    bookmarkQuestions: [],
                                    mistakeQuestions: [],
                                    summary: { totalTests: 0, totalQuestions: 0, accuracy: 0, averageScore: 0, studyMinutes: 0, streak: 0 },
                                  }
                                : prev
                            );
                          } else {
                            await post({ action: "logout" });
                            await load();
                          }
                          go("Overview");
                          setNotice(lang === "hi" ? "आप साइन आउट हो गए हैं" : "You have been signed out");
                        })
                      }
                    >
                      <LogOut size={18} /> {t.signOut}
                    </button>
                  )}
                </div>
              </div>
            </>
          )}

          {page === "Results" && hydratedResult && resultStats && (
            <>
              <div className="results-back">
                <button onClick={() => go(data.user ? "My Tests" : "Overview")}>
                  <ChevronLeft size={17} /> {data.user ? (lang === "hi" ? "मेरे टेस्ट पर वापस जाएं" : "Back to my tests") : (lang === "hi" ? "डैशबोर्ड पर वापस जाएं" : "Back to dashboard")}
                </button>
              </div>
              {!isAdFree && <AdBanner label={t.adLabel} title={t.adBannerTitle} body={t.adBannerBody} cta={t.removeAdsCta} />}
              {!data.user && (
                <div className="preview-banner" style={{ marginBottom: "16px" }}>
                  <div>
                    <Sparkles size={18} />
                    <span>
                      {guestRemaining > 0
                        ? lang === "hi"
                          ? `गेस्ट परिणाम (सहेजा नहीं गया): गेस्ट उपयोगकर्ताओं का एनालिटिक्स डेटा सहेजा नहीं जाता। ${guestRemaining}/${GUEST_MAX_QUESTIONS} फ्री प्रश्न शेष।`
                          : `Guest Result (Not Saved): Analytics are not stored for non-logged-in users. ${guestRemaining}/${GUEST_MAX_QUESTIONS} free guest questions left.`
                        : lang === "hi"
                        ? `15/15 फ्री गेस्ट प्रश्न पूरे हो गए! आगे अभ्यास जारी रखने और भविष्य का एनालिटिक्स सहेजने के लिए साइन इन करें।`
                        : `15/15 free guest questions completed! Sign in now to continue practicing and save future test analytics.`}
                    </span>
                  </div>
                  <button type="button" onClick={() => setAuthOpen(true)}>
                    {lang === "hi" ? "साइन इन करें" : "Sign in to Continue"} <ArrowRight size={15} />
                  </button>
                </div>
              )}
              <div className="results-hero">
                <div className="result-trophy"><Trophy size={35} /></div>
                <span className="eyebrow">{lang === "hi" ? "टेस्ट पूर्ण" : "TEST COMPLETED"} · {isPaidMember ? "PRO AD-FREE SCORECARD" : data.user ? "DETAILED SCORECARD" : "GUEST SCORECARD (UNSAVED)"}</span>
                <h1>{lang === "hi" ? `शाबाश, ${displayUser?.name?.split(" ")[0] || "अभ्यर्थी"}!` : `Great work, ${displayUser?.name?.split(" ")[0] || "Guest"}!`}</h1>
                <p>{lang === "hi" ? "हर टेस्ट आपको सफलता के एक कदम करीब लाता है।" : "Every test is a step forward. Here's how you did."}</p>
                <div className="result-score tabular-nums"><strong>{hydratedResult.attempt.score}<span> / {hydratedResult.attempt.maxScore}</span></strong><small>{t.score} {hydratedResult.negativePenalty ? `(-${hydratedResult.negativePenalty} neg)` : ""}</small></div>
              </div>

              <div className="result-metrics">
                <StatCard icon={CheckCircle2} label={t.correct} value={resultStats.corr} note={t.keepItUp} color="green" />
                <StatCard icon={X} label={t.incorrect} value={resultStats.incorr} note={hydratedResult.negativePenalty ? `-${hydratedResult.negativePenalty} penalty` : "No penalty"} color="rose" />
                <StatCard icon={Trophy} label="All-India Percentile" value={`${Math.min(99.7, Math.max(48, resultStats.accuracyPct + 12))}%ile`} note={`Est. Rank #${Math.max(150, Math.round((100 - resultStats.accuracyPct) * 850))}`} color="purple" />
                <StatCard icon={Clock3} label="Avg Time / Q" value={`${resultStats.avgTimePerQ}s`} note="Topper Avg: 22s/Q" color="blue" />
              </div>

              <div className="result-actions">
                <button className="btn btn-primary" onClick={() => openConfig(hydratedResult.attempt.examId ?? "", hydratedResult.attempt.mode)}><RotateCcw size={17} /> {t.retake}</button>
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={busy || (isPaidMember && resultStats.wrongQuestionIds.length === 0)}
                  onClick={() => void startWrongQuestionsDrill(resultStats.wrongQuestionIds)}
                >
                  {!isPaidMember ? <Lock size={15} /> : <Target size={16} />}
                  {t.reattemptWrongBtn} {resultStats.wrongQuestionIds.length > 0 ? `(${resultStats.wrongQuestionIds.length})` : ""}
                </button>
                <button className="btn btn-outline" onClick={() => window.print()}><Download size={17} /> {lang === "hi" ? "प्रिंट / PDF डाउनलोड" : "Download / Print PDF"}</button>
              </div>

              <div className="section-title">
                <div>
                  <h2>{lang === "hi" ? "प्रश्न-वार समीक्षा" : "Question-by-question review"}</h2>
                  <p>
                    {lang === "hi" ? "विस्तृत व्याख्या और AI स्टेप-बाय-स्टेप समाधान उपलब्ध" : "Detailed explanations & AI Step-by-Step Shortcut Tricks enabled"} ({aiQuota.remaining}/{aiQuota.limit} left today)
                  </p>
                </div>
              </div>
              <div className="review-list">
                {hydratedResult.questions.map((q, i) => {
                  const r = hydratedResult.attempt.responses[q.id];
                  const isCorrect = JSON.stringify([...(r?.selected || [])].sort()) === JSON.stringify([...(q.correctAnswers || [])].sort());
                  const fullExp = expPrimary(q);
                  const aiExp = aiExplanations[q.id];
                  const aiBusy = Boolean(aiExplainLoading[q.id]);
                  return (
                    <div className="card review-card" key={q.id}>
                      <div className="review-heading">
                        <span className="eyebrow">{t.questionOf.toUpperCase()} {String(i + 1).padStart(2, "0")}</span>
                        <div className="review-status">
                          <span className="review-time tabular-nums"><Clock3 size={13} />{r?.time || 0}s</span>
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
                          <p>{fullExp}</p>
                          {expSecondary(q) && <p className="exp-sub">{expSecondary(q)}</p>}
                        </div>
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
                      <div className="review-card-footer">
                        <button
                          className="text-action"
                          onClick={() => {
                            if (!isPaidMember) {
                              openUpgradeModal(
                                lang === "hi" ? "प्रश्न बुकमार्क करें (Pro)" : "Bookmark Questions & Notes",
                                lang === "hi"
                                  ? "महत्वपूर्ण प्रश्नों को बुकमार्क करने और व्यक्तिगत नोट्स लिखने के लिए प्रो सदस्यता लें।"
                                  : "Save tricky questions, attach revision notes, and practice bookmarked pools exclusively with Pro Membership."
                              );
                              return;
                            }
                            if (isDemoClient && data) {
                              const already = data.bookmarks.some((b) => b.questionId === q.id);
                              const nextBm = already
                                ? data.bookmarks.filter((b) => b.questionId !== q.id)
                                : [{ id: `demo-bm-${q.id}`, questionId: q.id, note: null, collection: "Saved questions" }, ...data.bookmarks];
                              const nextBmQs = already
                                ? data.bookmarkQuestions.filter((bq) => bq.id !== q.id)
                                : [q, ...data.bookmarkQuestions];
                              const nextDemo = { ...data, bookmarks: nextBm, bookmarkQuestions: nextBmQs };
                              setData(nextDemo);
                              writeStorage(DEMO_WORKSPACE_STORAGE_KEY, JSON.stringify(nextDemo));
                              setNotice(lang === "hi" ? "बुकमार्क अपडेट किया गया" : "Bookmark updated");
                              return;
                            }
                            void run(async () => {
                              await post({ action: "bookmark", questionId: q.id, previewPaid: isPaidMember });
                              await load(true);
                              setNotice(lang === "hi" ? "बुकमार्क अपडेट किया गया" : "Bookmark updated");
                            });
                          }}
                        >
                          {!isPaidMember && <Lock size={13} />}
                          <Bookmark size={16} fill={isPaidMember && data.bookmarks.some((b) => b.questionId === q.id) ? "currentColor" : "none"} />
                          {isPaidMember && data.bookmarks.some((b) => b.questionId === q.id)
                            ? (lang === "hi" ? "सहेजा गया" : "Saved")
                            : (lang === "hi" ? "प्रश्न बुकमार्क करें" : "Bookmark question")}
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          disabled={aiBusy}
                          onClick={() => void explainQuestionWithAi(q.id)}
                        >
                          <Sparkles size={13} />
                          {aiBusy ? (lang === "hi" ? "AI सोच रहा है..." : "Generating AI Trick...") : t.explainWithAiBtn}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {page === "Admin" && data.user?.role === "admin" && (
            <AdminView
              t={t}
              data={{ ...data, categories: mergedCategories, exams: mergedExams, subjects: mergedSubjects, topics: mergedTopics }}
              allPosts={mergedPosts}
              adminTab={adminTab}
              setAdminTab={setAdminTab}
              adminForm={adminForm}
              setAdminForm={setAdminForm}
              postForm={postForm}
              setPostForm={setPostForm}
              upiForm={upiForm}
              setUpiForm={setUpiForm}
              busy={busy}
              run={run}
              post={post}
              load={load}
              setNotice={setNotice}
              setError={setError}
              postCategoryTag={postCategoryTag}
            />
          )}

          <footer className="footer">
            <span>© {new Date().getFullYear()} {t.footerText}</span>
            <span className="footer-meta">
              <Link href="/rajasthan-free-mock-test" prefetch={false} className="footer-seo-link">
                Rajasthan Free Mock Tests
              </Link>
              <span>{t.footerTagline}</span>
            </span>
          </footer>
        </main>
        <nav className="mobile-bottom-bar" aria-label="Mobile Navigation">
          <button
            type="button"
            className={`m-nav-item ${page === "Overview" ? "active" : ""}`}
            onClick={() => go("Overview")}
          >
            <LayoutDashboard size={20} />
            <span>{t.nav.Overview}</span>
          </button>
          <button
            type="button"
            className={`m-nav-item ${page === "Explore Exams" ? "active" : ""}`}
            onClick={() => go("Explore Exams")}
          >
            <BookOpen size={20} />
            <span>{t.nav["Explore Exams"]}</span>
          </button>
          <button
            type="button"
            className={`m-nav-item ${page === "Practice Zone" ? "active" : ""}`}
            onClick={() => go("Practice Zone")}
          >
            <Target size={20} />
            <span>{t.nav["Practice Zone"]}</span>
          </button>
          <button
            type="button"
            className={`m-nav-item ${page === "Exam Updates" ? "active" : ""}`}
            onClick={() => go("Exam Updates")}
          >
            <Newspaper size={20} />
            <span>{t.nav["Exam Updates"]}</span>
          </button>
          <button
            type="button"
            className={`m-nav-item ${page === "My Tests" ? "active" : ""}`}
            onClick={() => go("My Tests")}
          >
            <ClipboardList size={20} />
            <span>{t.nav["My Tests"]}</span>
          </button>
        </nav>
      </div>

      {configOpen && (
        <div className="modal-backdrop" onClick={() => setConfigOpen(false)}>
          <div className="modal-card config-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span className="eyebrow">{config.mockTestId ? (lang === "hi" ? "मॉक टेस्ट प्रीसेट" : "MOCK TEST PRESET") : t.buildPractice}</span>
                <h2>{config.customTitle || t.customizeTest}</h2>
                <p>{config.mockTestId ? (lang === "hi" ? "एडमिन डिफ़ॉल्ट पहले से लोड हैं — आप समय, प्रश्न मिश्रण, निगेटिव मार्किंग व विषय बदल सकते हैं।" : "Defaults loaded from admin preset — customize time, question mix, negative marking, subjects or topics below.") : t.customizeSub}</p>
              </div>
              <button className="icon-button" onClick={() => setConfigOpen(false)}><X size={21} /></button>
            </div>
            <div className="config-body">
              {activeMockTests.length > 0 && (
                <div className="field">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
                    <span>{lang === "hi" ? "मॉक टेस्ट प्रीसेट लोड करें (वैकल्पिक)" : "Load Curated Mock Test Preset (Optional)"}</span>
                    {config.mockTestId && (
                      <button
                        type="button"
                        className="text-action"
                        onClick={() => {
                          const found = activeMockTests.find((m) => m.id === config.mockTestId);
                          if (found) applyMockPreset(found);
                        }}
                      >
                        <RotateCcw size={12} /> {lang === "hi" ? "डिफ़ॉल्ट रीसेट करें" : "Reset to Preset Defaults"}
                      </button>
                    )}
                  </div>
                  <select
                    value={config.mockTestId}
                    onChange={(e) => {
                      const id = e.target.value;
                      if (!id) {
                        setConfig((c) => ({ ...c, mockTestId: "", customTitle: "", useQuestionMix: false }));
                        return;
                      }
                      const found = activeMockTests.find((m) => m.id === id);
                      if (found) applyMockPreset(found);
                    }}
                  >
                    <option value="">{lang === "hi" ? "— कस्टम टेस्ट (कोई प्रीसेट नहीं) —" : "— Custom Setup (No Preset) —"}</option>
                    {activeMockTests.map((mt) => (
                      <option key={mt.id} value={mt.id}>
                        {mt.title} ({mt.defaultDuration === 0 ? "Untimed" : `${mt.defaultDuration}m`} · {mt.questionCount} Qs · {formatNegativeMarkTag(normalizeNegativeMarkRatio(mt.negativeMarkRatio ?? (mt.negativeMarking ? 0.25 : 0), 0), lang)})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="field">
                <span>{lang === "hi" ? "टेस्ट प्रकार (Mode)" : "Test Mode"}</span>
                <div className="config-mode-tabs">
                  {[
                    { id: "practice", label: lang === "hi" ? "टॉपिक अभ्यास" : "Topic Practice", defaultCount: 10, defaultDuration: 0, defaultNeg: 0 },
                    { id: "subject", label: lang === "hi" ? "विषयवार टेस्ट" : "Subject Test (25 Qs)", defaultCount: 25, defaultDuration: 20, defaultNeg: 0.25 },
                    { id: "mock", label: lang === "hi" ? "पूर्ण मॉक टेस्ट" : "Full Mock Test", defaultCount: 25, defaultDuration: 45, defaultNeg: 0.25 },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`config-mode-tab ${config.mode === m.id ? "active" : ""}`}
                      onClick={() => {
                        const selectedExam = mergedExams.find((ex) => ex.id === config.examId);
                        const sysNeg = normalizeNegativeMarkRatio(
                          data?.systemSettings?.defaultNegativeMarkRatio ?? (data?.systemSettings?.defaultNegativeMarking === false ? 0 : m.defaultNeg),
                          m.defaultNeg
                        );
                        const modeNegRatio =
                          m.id === "practice"
                            ? (selectedExam?.defaultNegativeMark !== undefined ? resolveExamDefaultNegativeMark(selectedExam, 0) : 0)
                            : resolveExamDefaultNegativeMark(selectedExam, sysNeg);
                        const cappedCount = !data?.user ? Math.min(m.defaultCount, Math.max(1, guestRemaining)) : m.defaultCount;
                        setConfig((c) => ({
                          ...c,
                          mode: m.id,
                          count: c.mockTestId ? c.count : cappedCount,
                          duration: c.mockTestId ? c.duration : m.defaultDuration,
                          negativeMarking: c.mockTestId ? c.negativeMarking : modeNegRatio > 0,
                          negativeMarkRatio: c.mockTestId ? c.negativeMarkRatio : modeNegRatio,
                        }));
                      }}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="field-grid">
                <label className="field">
                  <span>{t.examination}</span>
                  <select
                    value={config.examId}
                    onChange={(e) => {
                      const nextExamId = e.target.value;
                      const nextExam = mergedExams.find((ex) => ex.id === nextExamId);
                      setConfig((c) => {
                        if (c.mockTestId) {
                          return { ...c, examId: nextExamId, subjectIds: [], topicIds: [] };
                        }
                        const sysDefault = normalizeNegativeMarkRatio(
                          data?.systemSettings?.defaultNegativeMarkRatio ?? (data?.systemSettings?.defaultNegativeMarking === false ? 0 : 0.25),
                          0.25
                        );
                        const nextNeg =
                          c.mode === "practice"
                            ? (nextExam?.defaultNegativeMark !== undefined ? resolveExamDefaultNegativeMark(nextExam, 0) : 0)
                            : resolveExamDefaultNegativeMark(nextExam, sysDefault);
                        return {
                          ...c,
                          examId: nextExamId,
                          subjectIds: [],
                          topicIds: [],
                          negativeMarking: nextNeg > 0,
                          negativeMarkRatio: nextNeg,
                        };
                      });
                    }}
                  >
                    <option value="">{lang === "hi" ? "सभी परीक्षाएं (All Exams)" : "All Examinations"}</option>
                    {allExams.map((e) => <option value={e.id} key={e.id}>{examDisplayName(e)}</option>)}
                  </select>
                </label>
                <div className="field">
                  <span>{lang === "hi" ? "प्रश्न मिश्रण मोड" : "Question Selection"}</span>
                  <div className="config-mode-tabs" style={{ marginTop: 0 }}>
                    <button
                      type="button"
                      className={`config-mode-tab ${!config.useQuestionMix ? "active" : ""}`}
                      onClick={() => setConfig((c) => ({ ...c, useQuestionMix: false }))}
                    >
                      {lang === "hi" ? "एक स्तर (Single)" : "Single Difficulty"}
                    </button>
                    <button
                      type="button"
                      className={`config-mode-tab ${config.useQuestionMix ? "active" : ""}`}
                      onClick={() => setConfig((c) => ({ ...c, useQuestionMix: true }))}
                    >
                      {lang === "hi" ? "ईज़ी/मीडियम/हार्ड मिक्स" : "Custom Mix (E/M/H)"}
                    </button>
                  </div>
                </div>
              </div>

              {config.useQuestionMix ? (
                <div className="field">
                  <span>
                    {lang === "hi" ? "प्रश्न मिश्रण (Easy / Medium / Hard) — कुल: " : "Question Mix (Easy / Medium / Hard) — Total: "}
                    <strong className="tabular-nums">{config.mixEasy + config.mixMedium + config.mixHard} {t.questionsUnit}</strong>
                    {!data.user && (
                      <small style={{ color: "var(--muted)", marginLeft: "8px" }}>
                        ({lang === "hi" ? `गेस्ट सीमा: अधिकतम ${guestRemaining}` : `Guest cap: max ${guestRemaining}`})
                      </small>
                    )}
                  </span>
                  <div className="field-grid triple">
                    <label className="field" style={{ marginBottom: 0 }}>
                      <span>Easy</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={config.mixEasy}
                        onChange={(e) => {
                          const mixEasy = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                          setConfig((c) => ({ ...c, mixEasy, count: Math.max(1, mixEasy + c.mixMedium + c.mixHard) }));
                        }}
                      />
                    </label>
                    <label className="field" style={{ marginBottom: 0 }}>
                      <span>Medium</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={config.mixMedium}
                        onChange={(e) => {
                          const mixMedium = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                          setConfig((c) => ({ ...c, mixMedium, count: Math.max(1, c.mixEasy + mixMedium + c.mixHard) }));
                        }}
                      />
                    </label>
                    <label className="field" style={{ marginBottom: 0 }}>
                      <span>Hard</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={config.mixHard}
                        onChange={(e) => {
                          const mixHard = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                          setConfig((c) => ({ ...c, mixHard, count: Math.max(1, c.mixEasy + c.mixMedium + mixHard) }));
                        }}
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <div className="field-grid">
                  <label className="field">
                    <span>{t.difficulty}</span>
                    <select value={config.difficulty} onChange={(e) => setConfig((c) => ({ ...c, difficulty: e.target.value }))}>
                      {["Mixed", "Easy", "Medium", "Hard"].map((x) => <option key={x}>{x}</option>)}
                    </select>
                  </label>
                  <label className="field">
                    <span>
                      {t.questionsLabel}
                      {!data.user && (
                        <small style={{ color: "var(--muted)", marginLeft: "6px" }}>
                          ({guestRemaining}/{GUEST_MAX_QUESTIONS} free left)
                        </small>
                      )}
                    </span>
                    <select
                      value={!data.user ? Math.min(config.count, Math.max(1, guestRemaining)) : config.count}
                      onChange={(e) => setConfig((c) => ({ ...c, count: Number(e.target.value) }))}
                    >
                      {Array.from(
                        new Set(
                          (!data.user
                            ? [1, 3, 5, 10, 15, guestRemaining, Math.min(config.count, Math.max(1, guestRemaining))].filter(
                                (n) => n >= 1 && n <= Math.max(1, guestRemaining)
                              )
                            : [5, 10, 15, 20, 25, 30, 50, 100, config.count]
                          )
                        )
                      )
                        .sort((a, b) => a - b)
                        .map((n) => (
                          <option value={n} key={n}>{n} {t.questionsUnit}</option>
                        ))}
                    </select>
                  </label>
                </div>
              )}

              {selectedExamObj?.subjectWeightages &&
                selectedExamObj.subjectWeightages.some((w) => w.percentage > 0) &&
                config.subjectIds.length === 0 &&
                config.topicIds.length === 0 && (
                  <div className="exam-weightage-preview">
                    <strong>{lang === "hi" ? "परीक्षा विषय अनुपात:" : "Exam Question Ratio:"}</strong>
                    {selectedExamObj.subjectWeightages
                      .filter((w) => w.percentage > 0)
                      .map((w) => {
                        const subName = mergedSubjects.find((s) => s.id === w.subjectId)?.name ?? w.subjectId;
                        return `${subName} ${w.percentage}%`;
                      })
                      .join(" · ")}
                  </div>
                )}

              <div className="field">
                <span>{t.subjects} ({config.subjectIds.length === 0 ? (lang === "hi" ? "सभी" : "All") : config.subjectIds.length})</span>
                <div className="chip-list">
                  {selectedExamSubjects.map((s) => (
                    <button key={s.id} className={`filter-chip ${config.subjectIds.includes(s.id) ? "chosen" : ""}`} onClick={() => setConfig((c) => ({ ...c, subjectIds: c.subjectIds.includes(s.id) ? c.subjectIds.filter((x) => x !== s.id) : [...c.subjectIds, s.id], topicIds: [] }))}>
                      {config.subjectIds.includes(s.id) && <Check size={13} />} {s.name}
                    </button>
                  ))}
                </div>
              </div>
              <div className="field">
                <span>{t.topics} ({config.topicIds.length === 0 ? (lang === "hi" ? "सभी" : "All") : config.topicIds.length})</span>
                <div className="chip-list topics-list">
                  {selectedTopics.slice(0, 60).map((tp) => (
                    <button key={tp.id} className={`filter-chip ${config.topicIds.includes(tp.id) ? "chosen" : ""}`} onClick={() => setConfig((c) => ({ ...c, topicIds: c.topicIds.includes(tp.id) ? c.topicIds.filter((x) => x !== tp.id) : [...c.topicIds, tp.id] }))}>
                      {config.topicIds.includes(tp.id) && <Check size={12} />} {tp.name}
                    </button>
                  ))}
                </div>
              </div>
              <div className="field-grid">
                <label className="field">
                  <span>{t.durationLabel} (min, 0 = Untimed)</span>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                    <input
                      type="number"
                      min={0}
                      max={180}
                      style={{ width: "86px", flex: "none" }}
                      value={config.duration}
                      onChange={(e) => setConfig((c) => ({ ...c, duration: Math.min(180, Math.max(0, Number(e.target.value) || 0)) }))}
                    />
                    <select
                      value={[0, 10, 15, 20, 30, 45, 60, 90, 120].includes(config.duration) ? config.duration : ""}
                      onChange={(e) => {
                        if (e.target.value !== "") setConfig((c) => ({ ...c, duration: Number(e.target.value) }));
                      }}
                    >
                      <option value="">Custom ({config.duration}m)</option>
                      {[0, 10, 15, 20, 30, 45, 60, 90, 120].map((n) => (
                        <option value={n} key={n}>{n === 0 ? (lang === "hi" ? "बिना समय सीमा" : "Untimed") : `${n} min`}</option>
                      ))}
                    </select>
                  </div>
                </label>
                <label className="field"><span>{t.languageLabel}</span><select value={config.language} onChange={(e) => setConfig((c) => ({ ...c, language: e.target.value }))}><option value="Bilingual">Bilingual (EN + हिंदी)</option><option value="English">English</option><option value="Hindi">हिंदी (Hindi)</option></select></label>
              </div>
              <div className="field-grid">
                <label className="field">
                  <span className="field-head-inline">
                    <span>{t.questionPool}</span>
                  </span>
                  <select
                    value={!isPaidMember && (config.source === "bookmarked" || config.source === "incorrect") ? "all" : config.source}
                    onChange={(e) => {
                      const nextSource = e.target.value;
                      if (!isPaidMember && (nextSource === "bookmarked" || nextSource === "incorrect")) {
                        openUpgradeModal(
                          nextSource === "bookmarked"
                            ? (lang === "hi" ? "बुकमार्क प्रश्न पूल (Pro)" : "Bookmarked Question Pool")
                            : (lang === "hi" ? "गलत प्रश्न पूल (Pro)" : "Incorrect Question Pool"),
                          lang === "hi"
                            ? "Bookmarked और Incorrect प्रश्न पूल केवल प्रो सदस्यों के लिए उपलब्ध हैं।"
                            : "Practicing Bookmarked or Incorrect question pools is reserved for Pro Members."
                        );
                        return;
                      }
                      setConfig((c) => ({ ...c, source: nextSource }));
                    }}
                  >
                    <option value="all">{lang === "hi" ? "सभी प्रश्न (All)" : "All questions"}</option>
                    <option value="unattempted">{lang === "hi" ? "केवल नए (Unattempted)" : "Unattempted only"}</option>
                    <option value="attempted">{lang === "hi" ? "पहले हल किए गए (Attempted)" : "Previously attempted"}</option>
                    <option value="bookmarked">{lang === "hi" ? "केवल बुकमार्क (Bookmarked)" : "Bookmarked only"}{!isPaidMember ? " (Pro 🔒)" : ""}</option>
                    <option value="incorrect">{lang === "hi" ? "केवल गलत (Incorrect)" : "Incorrect only"}{!isPaidMember ? " (Pro 🔒)" : ""}</option>
                  </select>
                </label>
                <label className="field"><span>{t.questionOrder}</span><select value={config.order} onChange={(e) => setConfig((c) => ({ ...c, order: e.target.value }))}><option value="random">Random</option><option value="sequential">Sequential</option></select></label>
              </div>
              <div className="config-checks" style={{ display: "grid", gap: "12px" }}>
                <label className="field" style={{ marginBottom: 0 }}>
                  <span>{lang === "hi" ? "निगेटिव मार्किंग (प्रति गलत उत्तर)" : "Negative Marking"}</span>
                  <select
                    value={String(config.negativeMarkRatio)}
                    onChange={(e) => {
                      const ratio = normalizeNegativeMarkRatio(e.target.value, 0);
                      setConfig((c) => ({
                        ...c,
                        negativeMarkRatio: ratio,
                        negativeMarking: ratio > 0,
                      }));
                    }}
                  >
                    {NEGATIVE_MARK_OPTIONS.map((opt) => (
                      <option key={opt.value} value={String(opt.value)}>
                        {lang === "hi" ? opt.labelHi : opt.labelEn}
                      </option>
                    ))}
                  </select>
                </label>
                <label
                  className={`checkbox-row ${!isPaidMember ? "checkbox-locked" : ""}`}
                  onClick={(e) => {
                    if (!isPaidMember) {
                      e.preventDefault();
                      openUpgradeModal(
                        lang === "hi" ? "बुकमार्क प्रश्नों को प्राथमिकता (Pro)" : "Prioritize Bookmarked Questions",
                        lang === "hi"
                          ? "बुकमार्क फ़िल्टर और प्राथमिकता केवल प्रो सदस्यों के लिए है।"
                          : "Prioritizing bookmarked questions in custom tests is a Pro Membership feature."
                      );
                    }
                  }}
                >
                  <input
                    type="checkbox"
                    checked={isPaidMember ? config.includeBookmarked : false}
                    disabled={!isPaidMember}
                    onChange={(e) => isPaidMember && setConfig((c) => ({ ...c, includeBookmarked: e.target.checked }))}
                  />
                  {t.prioritizeBookmarked}
                  {!isPaidMember && <span className="tag warning"><Lock size={10} /> Pro</span>}
                </label>
              </div>
            </div>
            <div className="config-footer">
              <span>
                <Shield size={16} />{" "}
                {!data.user
                  ? lang === "hi"
                    ? `गेस्ट ट्रायल: ${guestRemaining}/${GUEST_MAX_QUESTIONS} फ्री प्रश्न शेष (डेटा सहेजा नहीं जाएगा)`
                    : `Guest Trial: ${guestRemaining}/${GUEST_MAX_QUESTIONS} free questions left (analytics not stored)`
                  : config.mode === "mock" && !isPaidMember
                  ? lang === "hi"
                    ? `फ्री मॉक शेष: ${weeklyMockRemaining}/1 इस सप्ताह`
                    : `${weeklyMockRemaining}/1 free mock left this week`
                  : t.autoSavedNote}
              </span>
              <button
                className="btn btn-primary"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const effectiveCount = config.useQuestionMix
                      ? Math.max(1, config.mixEasy + config.mixMedium + config.mixHard)
                      : config.count;
                    if (config.useQuestionMix && config.mixEasy + config.mixMedium + config.mixHard < 1) {
                      setError(lang === "hi" ? "कृपया प्रश्न मिश्रण में कम से कम 1 प्रश्न चुनें।" : "Please include at least 1 question in your mix.");
                      return;
                    }
                    if (!isPaidMember && (config.source === "bookmarked" || config.source === "incorrect" || config.includeBookmarked)) {
                      openUpgradeModal(
                        lang === "hi" ? "बुकमार्क व गलत प्रश्न पूल (Pro)" : "Bookmarks & Mistake Pool",
                        lang === "hi"
                          ? "Bookmarked या Incorrect प्रश्न पूल से टेस्ट बनाने के लिए प्रो सदस्यता लें।"
                          : "Selecting Bookmarked or Incorrect question pools is reserved for Pro Members."
                      );
                      return;
                    }
                    if (!data?.user) {
                      if (guestRemaining <= 0) {
                        setConfigOpen(false);
                        promptGuestLogin();
                        return;
                      }
                      const guestCappedCount = Math.min(effectiveCount, guestRemaining);
                      let cappedMix = { easy: config.mixEasy, medium: config.mixMedium, hard: config.mixHard };
                      if (config.useQuestionMix) {
                        let rem = guestCappedCount;
                        const e = Math.min(config.mixEasy, rem);
                        rem -= e;
                        const m = Math.min(config.mixMedium, rem);
                        rem -= m;
                        const h = Math.min(config.mixHard, rem);
                        cappedMix = { easy: e, medium: m, hard: h };
                      }
                      await startProgressiveTest({
                        filters: {
                          examId: config.examId || "",
                          subjectIds: config.subjectIds,
                          topicIds: config.topicIds,
                          mode: config.mode,
                          source: "all",
                          difficulty: config.difficulty,
                          language: config.language,
                          order: config.order,
                          includeBookmarked: false,
                          mockTestId: config.mockTestId || undefined,
                          useQuestionMix: config.useQuestionMix,
                          mixEasy: cappedMix.easy,
                          mixMedium: cappedMix.medium,
                          mixHard: cappedMix.hard,
                        },
                        targetCount: guestCappedCount,
                        duration: config.duration,
                        negativeMarkRatio: config.negativeMarkRatio,
                        customTitle: config.customTitle || undefined,
                      });
                      return;
                    }
                    if (config.mode === "mock" && !canAttemptMock) {
                      setConfigOpen(false);
                      openWeeklyMockUpgradeModal();
                      return;
                    }
                    if (config.language !== "English") {
                      void ensureHindiLoaded();
                    }
                    const effectiveSource = !isPaidMember && (config.source === "bookmarked" || config.source === "incorrect") ? "all" : config.source;
                    if (isDemoClient) {
                      if (config.language === "Hindi") switchLang("hi");
                      await startDemoClientTest({
                        title: config.customTitle || (config.mode === "mock" ? "Demo Full Mock Test" : config.mode === "subject" ? "Demo Sectional Test" : "Demo Practice Test"),
                        mode: config.mode,
                        examId: config.examId || undefined,
                        subjectIds: config.subjectIds,
                        topicIds: config.topicIds,
                        difficulty: config.difficulty,
                        count: effectiveCount,
                        duration: config.duration,
                        negativeMarking: config.negativeMarkRatio > 0,
                        negativeMarkRatio: config.negativeMarkRatio,
                        source: effectiveSource,
                      });
                      return;
                    }
                    await startProgressiveTest({
                      filters: {
                        examId: config.examId || "",
                        subjectIds: config.subjectIds,
                        topicIds: config.topicIds,
                        mode: config.mode,
                        source: effectiveSource,
                        difficulty: config.difficulty,
                        language: config.language,
                        order: config.order,
                        includeBookmarked: isPaidMember ? config.includeBookmarked : false,
                        mockTestId: config.mockTestId || undefined,
                        useQuestionMix: config.useQuestionMix,
                        mixEasy: config.mixEasy,
                        mixMedium: config.mixMedium,
                        mixHard: config.mixHard,
                      },
                      targetCount: effectiveCount,
                      duration: config.duration,
                      negativeMarkRatio: config.negativeMarkRatio,
                      customTitle: config.customTitle || undefined,
                    });
                  })
                }
              >
                {busy ? t.creating : t.startTest}<ArrowRight size={17} />
              </button>
            </div>
          </div>
        </div>
      )}

      {aiQuizOpen && (
        <div className="modal-backdrop" onClick={() => setAiQuizOpen(false)}>
          <div className="modal-card config-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span className="eyebrow">AI QUIZ GENERATOR · {aiQuota.remaining}/{aiQuota.limit} LEFT TODAY</span>
                <h2>{t.aiQuizTitle}</h2>
                <p>{lang === "hi" ? "कमजोर विषय चुनें और 10–25 प्रश्नों का कस्टम AI टेस्ट तुरंत बनाएं।" : "Select a weak subject/sub-topic and difficulty to dynamically generate a timed mini-test."}</p>
              </div>
              <button className="icon-button" onClick={() => setAiQuizOpen(false)}><X size={21} /></button>
            </div>
            <div className="config-body">
              <div className="field-grid">
                <label className="field">
                  <span>{t.examination}</span>
                  <select
                    value={aiQuizForm.examId || allExams[0]?.id || ""}
                    onChange={(e) => {
                      const nextExam = allExams.find((ex) => ex.id === e.target.value);
                      setAiQuizForm((f) => {
                        const nextNeg = resolveExamDefaultNegativeMark(nextExam, f.negativeMarkRatio);
                        return {
                          ...f,
                          examId: e.target.value,
                          negativeMarkRatio: nextNeg,
                          negativeMarking: nextNeg > 0,
                        };
                      });
                    }}
                  >
                    {allExams.map((e) => <option value={e.id} key={e.id}>{examDisplayName(e)}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span>{t.difficulty}</span>
                  <select value={aiQuizForm.difficulty} onChange={(e) => setAiQuizForm((f) => ({ ...f, difficulty: e.target.value }))}>
                    {["Easy", "Medium", "Hard", "Mixed"].map((x) => <option key={x}>{x}</option>)}
                  </select>
                </label>
              </div>
              <div className="field-grid">
                <label className="field">
                  <span>Weak Subject</span>
                  <select value={aiQuizForm.subjectName} onChange={(e) => setAiQuizForm((f) => ({ ...f, subjectName: e.target.value }))}>
                    {["Quantitative Aptitude", "Reasoning & Intelligence", "English Language", "General Awareness", "Current Affairs", "Indian Polity & Economy"].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>{t.questionsLabel} (10–25)</span>
                  <select value={aiQuizForm.count} onChange={(e) => setAiQuizForm((f) => ({ ...f, count: Number(e.target.value) }))}>
                    {[10, 15, 20, 25].map((n) => <option value={n} key={n}>{n} {t.questionsUnit}</option>)}
                  </select>
                </label>
              </div>
              <label className="field">
                <span>Specific Sub-Topic</span>
                <input
                  placeholder="e.g. Time & Work, Syllogism, RBI Monetary Policy"
                  value={aiQuizForm.topicName}
                  onChange={(e) => setAiQuizForm((f) => ({ ...f, topicName: e.target.value }))}
                />
              </label>
              <label className="field">
                <span>{lang === "hi" ? "निगेटिव मार्किंग" : "Negative Marking"}</span>
                <select
                  value={String(aiQuizForm.negativeMarkRatio)}
                  onChange={(e) => {
                    const ratio = normalizeNegativeMarkRatio(e.target.value, 0.25);
                    setAiQuizForm((f) => ({
                      ...f,
                      negativeMarkRatio: ratio,
                      negativeMarking: ratio > 0,
                    }));
                  }}
                >
                  {NEGATIVE_MARK_OPTIONS.map((opt) => (
                    <option key={opt.value} value={String(opt.value)}>
                      {lang === "hi" ? opt.labelHi : opt.labelEn}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="config-footer">
              <span><Brain size={16} /> Powered by Gemini AI · Bilingual EN + हिंदी</span>
              <button type="button" className="btn btn-primary" disabled={busy || !aiQuizForm.topicName.trim()} onClick={() => void generateWeakTopicAiQuiz()}>
                <Wand2 size={16} /> {busy ? (lang === "hi" ? "AI प्रश्न बना रहा है..." : "Generating AI Quiz...") : (lang === "hi" ? "AI क्विज़ शुरू करें" : "Generate & Start Quiz")}
              </button>
            </div>
          </div>
        </div>
      )}

      {upgradeModal && (
        <div className="modal-backdrop" onClick={() => setUpgradeModal(null)}>
          <div className="modal-card upgrade-modal" onClick={(e) => e.stopPropagation()}>
            <button className="auth-close icon-button" onClick={() => setUpgradeModal(null)}><X size={20} /></button>
            <div className="modal-icon purple"><Crown size={26} /></div>
            <span className="eyebrow">PRO MEMBERSHIP FEATURE</span>
            <h2>{upgradeModal.feature}</h2>
            <p>{upgradeModal.benefit}</p>
            <div className="upgrade-plan-strip tabular-nums">
              <span>Monthly ₹29</span>
              <span>6 Months ₹179</span>
              <span>Annual ₹299</span>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={() => setUpgradeModal(null)}>
                {lang === "hi" ? "बाद में" : "Maybe Later"}
              </button>
              <Link href="/membership" prefetch={false} className="btn btn-primary" onClick={() => setUpgradeModal(null)}>
                <Crown size={15} /> {t.upgradeCta}
              </Link>
            </div>
          </div>
        </div>
      )}

      {authOpen && (
        <div className="modal-backdrop" onClick={() => { setAuthOpen(false); setError(""); setGuestPromptedLogin(false); }}>
          <div className="modal-card auth-modal" onClick={(e) => e.stopPropagation()}>
            <button className="auth-close icon-button" onClick={() => { setAuthOpen(false); setError(""); setGuestPromptedLogin(false); }}><X size={20} /></button>
            <div className="auth-brand"><span className="brand-icon"><GraduationCap size={24} /></span></div>
            <h2>
              {guestPromptedLogin && authFlow === "login"
                ? (lang === "hi" ? "15 फ्री प्रश्न पूरे — जारी रखने के लिए साइन इन करें" : "15 Free Questions Reached")
                : authFlow === "forgot"
                ? "Reset your password"
                : authFlow === "reset"
                ? "Choose a new password"
                : authTab === "login"
                ? (lang === "hi" ? "वापस स्वागत है" : "Welcome back")
                : (lang === "hi" ? "नया खाता बनाएं" : "Create your account")}
            </h2>
            <p>
              {guestPromptedLogin && authFlow === "login"
                ? (lang === "hi"
                    ? "असीमित अभ्यास, टेस्ट इतिहास और प्रदर्शन एनालिटिक्स अनलॉक करने के लिए साइन इन करें।"
                    : "Sign in with Google or Email to continue practicing unlimited questions and save future analytics.")
                : authFlow === "forgot"
                ? "Enter your registered email or mobile number."
                : authFlow === "reset"
                ? "Your one-time reset link is ready. Choose a strong new password."
                : authTab === "login"
                ? (lang === "hi" ? "अपनी तैयारी जारी रखने के लिए साइन इन करें।" : "Sign in to continue on AllIndiamocktest.")
                : (lang === "hi" ? "हज़ारों अभ्यर्थियों के साथ जुड़ें।" : "Join thousands of students preparing smarter.")}
            </p>
            {authFlow === "login" && (
              <>
                <button
                  className="google-button"
                  type="button"
                  onClick={() => {
                    const targetUrl = "/api/auth/google";
                    try {
                      if (window.self !== window.top && window.top) {
                        window.top.location.assign(targetUrl);
                        return;
                      }
                    } catch {
                      // Cross-origin iframe prevents setting window.top.location; fall through to current window
                    }
                    window.location.assign(targetUrl);
                  }}
                >
                  <span className="google-g">G</span> Continue with Google
                </button>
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
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void run(async () => {
                  if (authFlow === "forgot") {
                    const j = await post({ action: "forgot", email: authForm.email });
                    setResetToken(j.token);
                    setAuthFlow("reset");
                    setError("");
                    setNotice("Reset link created. It expires in 30 minutes.");
                    return;
                  }
                  if (authFlow === "reset") {
                    await post({ action: "reset", token: resetToken, newPassword: authForm.password });
                    setAuthFlow("login");
                    setAuthForm((f) => ({ ...f, password: "" }));
                    setError("");
                    setNotice("Password updated. Please sign in with your new password.");
                    return;
                  }
                  await post({ action: authTab, ...authForm });
                  await load();
                  setAuthOpen(false);
                  setAuthFlow("login");
                  setNotice(authTab === "register" ? "Account created! Welcome to AllIndiamocktest." : "Welcome back!");
                });
              }}
            >
              <div className="auth-fields">
                {authFlow === "login" && authTab === "register" && (
                  <>
                    <label className="field"><span>Full name</span><input required placeholder="Your full name" value={authForm.name} onChange={(e) => setAuthForm((f) => ({ ...f, name: e.target.value }))} /></label>
                    <label className="field"><span>Mobile number <small>(optional)</small></span><input placeholder="Your mobile number" value={authForm.mobile} onChange={(e) => setAuthForm((f) => ({ ...f, mobile: e.target.value }))} /></label>
                  </>
                )}
                {authFlow === "reset" ? (
                  <>
                    <div className="reset-link-box"><Mail size={16} /><div><strong>One-time reset link</strong><code>{resetToken}</code></div><button type="button" onClick={() => { navigator.clipboard?.writeText(resetToken); setNotice("Reset token copied"); }}>Copy</button></div>
                    <label className="field"><span>New password</span><div className="input-with-icon"><LockKeyhole size={18} /><input required minLength={8} type={showPassword ? "text" : "password"} placeholder="At least 8 characters" value={authForm.password} onChange={(e) => setAuthForm((f) => ({ ...f, password: e.target.value }))} /><button type="button" onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
                  </>
                ) : (
                  <>
                    <label className="field"><span>{authTab === "login" ? "Email or mobile number" : "Email address"}</span><div className="input-with-icon"><Mail size={18} /><input required placeholder={authTab === "login" ? "you@example.com or mobile" : "you@example.com"} value={authForm.email} onChange={(e) => setAuthForm((f) => ({ ...f, email: e.target.value }))} /></div></label>
                    {authFlow === "login" && <label className="field"><span>Password</span><div className="input-with-icon"><LockKeyhole size={18} /><input required minLength={authTab === "register" ? 8 : undefined} type={showPassword ? "text" : "password"} placeholder="Enter your password" value={authForm.password} onChange={(e) => setAuthForm((f) => ({ ...f, password: e.target.value }))} /><button type="button" onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>}
                  </>
                )}
                {authFlow === "login" && authTab === "login" && <button className="auth-forgot" type="button" onClick={() => { setAuthFlow("forgot"); setError(""); }}>Forgot password?</button>}
              </div>
              <button className="btn btn-primary auth-submit" disabled={busy} type="submit">{busy ? "Please wait..." : authFlow === "forgot" ? "Get reset link" : authFlow === "reset" ? "Update password" : authTab === "login" ? "Sign in" : "Create account"}<ArrowRight size={17} /></button>
            </form>
            {authFlow !== "login" && (
              <button className="auth-back" onClick={() => { setAuthFlow("login"); setError(""); }}><ChevronLeft size={15} /> Back to sign in</button>
            )}
          </div>
        </div>
      )}

      {page !== "Admin" && (
        <button
          type="button"
          className="support-fab"
          aria-label={lang === "hi" ? "सपोर्ट चैट खोलें" : "Open Support Chat"}
          onClick={() => setSupportChatOpen(true)}
        >
          <MessageSquare size={18} />
          <span>{lang === "hi" ? "सपोर्ट" : "Support"}</span>
          {supportUnread > 0 && <span className="support-fab-badge tabular-nums">{supportUnread}</span>}
        </button>
      )}

      <SupportChatDrawer
        open={supportChatOpen}
        onClose={() => setSupportChatOpen(false)}
        user={data.user}
        lang={lang}
        onOpenAuth={() => setAuthOpen(true)}
        onUnreadChange={setSupportUnread}
      />

      {notice && <div className="toast"><CheckCircle2 size={18} />{notice}<button onClick={() => setNotice("")}><X size={16} /></button></div>}
      {error && !authOpen && <div className="toast error-toast" onClick={() => setError("")}><AlertCircle size={18} />{error}<X size={16} /></div>}
    </div>
  );
}

function Avatar({ user }: { user: User | null | undefined }) {
  return user?.avatar ? <img className="avatar" src={user.avatar} alt={user.name} /> : <span className="avatar">{user?.name?.split(" ").map((x) => x[0]).slice(0, 2).join("").toUpperCase() || "G"}</span>;
}

function ExamIcon({ icon }: { icon: string }) {
  if (icon === "landmark") return <Landmark size={25} strokeWidth={1.9} />;
  if (icon === "building") return <Building2 size={25} strokeWidth={1.9} />;
  if (icon === "train") return <TrainFront size={25} strokeWidth={1.9} />;
  if (icon === "file") return <FileText size={25} strokeWidth={1.9} />;
  if (icon === "shield") return <Shield size={25} strokeWidth={1.9} />;
  return <Layers3 size={25} strokeWidth={1.9} />;
}

function ExamCard({
  exam,
  questions,
  ctaLabel,
  customLabel,
  questionsUnit,
  busy,
  onStartPractice,
  onCustomTest,
}: {
  exam: Exam;
  questions: number;
  ctaLabel: string;
  customLabel: string;
  questionsUnit: string;
  busy?: boolean;
  onStartPractice: () => void;
  onCustomTest: () => void;
}) {
  const patternSummary = computeExamOverallTotals(exam.syllabus);
  return (
    <div className="exam-card">
      <div className="exam-card-top">
        <span className={`exam-icon ${exam.color}`}><ExamIcon icon={exam.icon} /></span>
        <Link href={`/exams/${exam.slug}`} prefetch={false} className="exam-card-arrow" aria-label={`View ${exam.name} pattern & syllabus`}><ArrowUpRight size={18} /></Link>
      </div>
      <div className="exam-card-content">
        <span className="exam-category">{exam.category}</span>
        <h3><Link href={`/exams/${exam.slug}`} prefetch={false} style={{ color: "inherit" }}>{exam.name}</Link></h3>
        <p>{exam.description}</p>
      </div>
      <div className="exam-card-bottom">
        <span className="exam-card-meta tabular-nums">
          <BookOpen size={14} /> {questions} {questionsUnit}
          {patternSummary.totalQuestions > 0 || patternSummary.totalMarks > 0
            ? ` · ${patternSummary.totalQuestions > 0 ? `${patternSummary.totalQuestions} Qs` : ""}${patternSummary.totalQuestions > 0 && patternSummary.totalMarks > 0 ? " / " : ""}${patternSummary.totalMarks > 0 ? `${patternSummary.totalMarks} Marks` : ""}`
            : ""}
        </span>
        <div className="exam-card-actions">
          <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={onStartPractice}>
            <Play size={13} /> {ctaLabel}
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={onCustomTest}>
            <SlidersHorizontal size={13} /> {customLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
