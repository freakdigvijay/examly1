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
  UserRound,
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
import { fmtDate, mergeCategoryLists, mins } from "./types";
import type { AdminFormState, PostFormState } from "./views/AdminView";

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
const AdminView = dynamic(() => import("./views/AdminView"), {
  loading: () => <div className="card view-skeleton">Loading admin...</div>,
});

type RawExamsEn = { exams: Exam[]; subjects: Subject[]; topics: Topic[] };
type RawExamsHi = {
  exams: Record<string, { nameHi: string; categoryHi: string; descriptionHi: string }>;
  subjects: Record<string, string>;
  topics: Record<string, string>;
};
type RawQuestionHiMap = Record<string, { textHi: string; optionsHi: string[]; explanationHi: string }>;
type RawPostEn = {
  id: string;
  slug: string;
  examId: string | null;
  category: string;
  organizationEn: string;
  titleEn: string;
  summaryEn: string;
  bodyEn: string;
  vacancies: string;
  eligibilityEn: string;
  applicationFeeEn?: string | null;
  ageLimitEn?: string | null;
  selectionProcessEn?: string | null;
  officialUrl?: string | null;
  statusBadgeEn?: string | null;
  applyDeadline: string;
  examDateLabel: string;
  importantDates: Array<{ labelEn: string; dateEn: string }>;
  vacancyBreakdown: Array<{ postEn: string; count: string; eligibilityEn: string }>;
  syllabus: Array<{ stageEn: string; subjects: Array<{ nameEn: string; marks: string; topicsEn: string[] }> }>;
  featured: boolean;
  publishedAt: string;
};
type RawUpdatesHi = Record<
  string,
  {
    organizationHi: string;
    titleHi: string;
    summaryHi: string;
    bodyHi: string;
    eligibilityHi: string;
    applicationFeeHi?: string | null;
    ageLimitHi?: string | null;
    selectionProcessHi?: string | null;
    statusBadgeHi?: string | null;
    importantDatesHi?: Array<{ labelHi: string; dateHi: string }>;
    vacancyBreakdownHi?: Array<{ postHi: string; eligibilityHi: string }>;
    syllabusHi?: Array<{ stageHi: string; subjectsHi: Array<{ nameHi: string; topicsHi: string[] }> }>;
  }
>;

const nav = [
  { key: "Overview" as const, href: "/", icon: LayoutDashboard },
  { key: "Explore Exams" as const, href: "/exams", icon: BookOpen },
  { key: "Practice Zone" as const, href: "/practice", icon: Target },
  { key: "Exam Updates" as const, href: "/latest-job-updates", icon: Newspaper },
  { key: "My Tests" as const, href: null, icon: ClipboardList },
  { key: "Analytics" as const, href: null, icon: BarChart3 },
  { key: "Bookmarks" as const, href: null, icon: Bookmark },
  { key: "Mistake Notebook" as const, href: null, icon: BookOpenCheck },
  { key: "Membership" as const, href: "/membership", icon: Crown },
];

const modes = [
  { name: "Topic Practice" as const, icon: Layers3, color: "blue" },
  { name: "Subject-Wise Test" as const, icon: BookOpen, color: "teal" },
  { name: "Full Mock Test" as const, icon: ClipboardList, color: "purple" },
  { name: "Daily Quiz" as const, icon: Zap, color: "orange" },
  { name: "Speed Test" as const, icon: Clock3, color: "indigo" },
  { name: "Bookmarked" as const, icon: Bookmark, color: "rose" },
  { name: "Incorrect Questions" as const, icon: RotateCcw, color: "indigo" },
];

const ACTIVE_TEST_STORAGE_KEY = "aimt_active_test_v1";
const DEMO_WORKSPACE_STORAGE_KEY = "aimt_demo_workspace_v1";
const DEMO_USER_ID = "demo-client-user";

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
  testBilingual: boolean;
  savedAt: number;
};

let hiBundlePromise: Promise<{
  exHi: RawExamsHi | null;
  upHi: RawUpdatesHi | null;
  qMap: RawQuestionHiMap;
}> | null = null;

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
  const [staticCategoriesEn, setStaticCategoriesEn] = useState<CategoryItem[] | null>(null);
  const [staticCatalogEn, setStaticCatalogEn] = useState<RawExamsEn | null>(null);
  const [staticUpdatesEn, setStaticUpdatesEn] = useState<RawPostEn[] | null>(null);
  const [hiExamsDict, setHiExamsDict] = useState<RawExamsHi | null>(null);
  const [hiUpdatesDict, setHiUpdatesDict] = useState<RawUpdatesHi | null>(null);
  const [hiQuestionsDict, setHiQuestionsDict] = useState<RawQuestionHiMap | null>(null);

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
  const [activeNegativeMarking, setActiveNegativeMarking] = useState(true);
  const [activeSectionId, setActiveSectionId] = useState("");
  const [sectionSecondsLeft, setSectionSecondsLeft] = useState<Record<string, number>>({});
  const [questionIndex, setQuestionIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);
  const [result, setResult] = useState<{ attempt: Attempt; questions: Question[]; negativePenalty?: number } | null>(null);

  // Freemium vs Paid Role & Retention States
  const [rolePreview, setRolePreview] = useState<"auto" | "FREE_USER" | "PAID_MEMBER">("auto");
  const [upgradeModal, setUpgradeModal] = useState<{ feature: string; benefit: string } | null>(null);
  const [weeklyWindowOpen, setWeeklyWindowOpen] = useState(true);
  const [localTopicDelta, setLocalTopicDelta] = useState(0);
  const [localMockCats, setLocalMockCats] = useState<string[]>([]);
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
  });
  const [aiStudyPlan, setAiStudyPlan] = useState<AiStudyPlan | null>(null);
  const [aiStudyPlanLoading, setAiStudyPlanLoading] = useState(false);
  const [adminTab, setAdminTab] = useState("Overview");
  const [adminForm, setAdminForm] = useState<AdminFormState>({
    name: "",
    category: "SSC Exams",
    description: "",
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
    examId: "",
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
  const lastSavedTickAtRef = useRef(0);
  const latestActiveTestRef = useRef<PersistedActiveTest | null>(null);
  const secondsLeftRef = useRef(0);
  const sectionSecondsLeftRef = useRef<Record<string, number>>({});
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

  const isDemoClient = data?.user?.id === DEMO_USER_ID;

  const persistActiveTest = useCallback((snapshot: PersistedActiveTest) => {
    writeStorage(ACTIVE_TEST_STORAGE_KEY, JSON.stringify(snapshot));
  }, []);

  const ensureHindiLoaded = useCallback(async () => {
    if (hiExamsDict && hiUpdatesDict && hiQuestionsDict) return;
    try {
      if (!hiBundlePromise) {
        hiBundlePromise = Promise.all([
          fetch("/data/exams-hi.json"),
          fetch("/data/updates-hi.json"),
          fetch("/data/questions-hi.json"),
          fetch("/data/daily-ca-hi.json"),
        ]).then(async ([exRes, upRes, qRes, caRes]) => {
          const [exHi, upHi, qHi, caHi] = await Promise.all([
            exRes.ok ? exRes.json() : null,
            upRes.ok ? upRes.json() : null,
            qRes.ok ? qRes.json() : {},
            caRes.ok ? caRes.json() : {},
          ]);
          return {
            exHi: exHi as RawExamsHi | null,
            upHi: upHi as RawUpdatesHi | null,
            qMap: { ...(qHi as RawQuestionHiMap), ...(caHi as RawQuestionHiMap) },
          };
        });
      }
      const bundle = await hiBundlePromise;
      if (bundle.exHi) setHiExamsDict(bundle.exHi);
      if (bundle.upHi) setHiUpdatesDict(bundle.upHi);
      setHiQuestionsDict(bundle.qMap);
    } catch {
      hiBundlePromise = null;
    }
  }, [hiExamsDict, hiUpdatesDict, hiQuestionsDict]);

  const switchLang = (next: Lang) => {
    setLang(next);
    writeStorage("examly-lang", next);
    if (next === "hi") {
      void ensureHindiLoaded();
    }
  };

  const fetchStaticCatalogPayload = useCallback(async (bypassCache = false) => {
    const opts: RequestInit = bypassCache ? { cache: "no-store" } : {};
    const [catRes, exRes, upRes] = await Promise.all([
      fetch("/data/categories.json", opts),
      fetch("/data/exams-en.json", opts),
      fetch("/data/updates-en.json", opts),
    ]);
    const [catJson, exJson, upJson] = await Promise.all([
      catRes.ok ? catRes.json() : null,
      exRes.ok ? exRes.json() : null,
      upRes.ok ? upRes.json() : null,
    ]);
    return { catJson, exJson, upJson };
  }, []);

  const load = useCallback(async (silent = false) => {
    if (!silent) setDashboardLoading(true);
    try {
      setError("");
      const r = await fetch("/api/app", { cache: "no-store" });
      const j = await r.json();
      if (r.ok) {
        setData(j);
        if (j.user?.role === "admin") {
          try {
            const { catJson, exJson, upJson } = await fetchStaticCatalogPayload(true);
            if (Array.isArray(catJson)) setStaticCategoriesEn(catJson as CategoryItem[]);
            if (exJson) setStaticCatalogEn(exJson as RawExamsEn);
            if (Array.isArray(upJson)) setStaticUpdatesEn(upJson as RawPostEn[]);
          } catch {}
        }
        if (j.upiSettings) {
          setUpiForm({
            upiVpa: j.upiSettings.upiVpa || "allindiamocktest@upi",
            payeeName: j.upiSettings.payeeName || "AllIndiamocktest",
            customQrDataUrl: j.upiSettings.customQrDataUrl || "",
          });
        }
        if (j.user) {
          removeStorage(DEMO_WORKSPACE_STORAGE_KEY);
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
  }, [fetchStaticCatalogPayload]);

  // Load static English JSON datasets on demand via fetch('/data/...')
  useEffect(() => {
    let cancelled = false;
    void fetchStaticCatalogPayload(false)
      .then(({ catJson, exJson, upJson }) => {
        if (cancelled) return;
        if (Array.isArray(catJson)) setStaticCategoriesEn(catJson as CategoryItem[]);
        if (exJson) setStaticCatalogEn(exJson as RawExamsEn);
        if (Array.isArray(upJson)) setStaticUpdatesEn(upJson as RawPostEn[]);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [fetchStaticCatalogPayload]);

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
      const savedCats = readStorage("aimt-mock-cats");
      if (savedCats) {
        try {
          const parsed = JSON.parse(savedCats);
          if (Array.isArray(parsed)) setLocalMockCats(parsed.map(String));
        } catch {}
      }

      // Restore active test session from localStorage (survives page reloads with zero DB reads)
      if (!restoredActiveTestRef.current) {
        restoredActiveTestRef.current = true;
        const savedTestRaw = readStorage(ACTIVE_TEST_STORAGE_KEY);
        if (savedTestRaw) {
          try {
            const parsed = JSON.parse(savedTestRaw) as PersistedActiveTest;
            const ageMs = Date.now() - Number(parsed.savedAt || 0);
            if (parsed?.attempt?.id && Array.isArray(parsed.testQuestions) && parsed.testQuestions.length > 0 && ageMs >= 0 && ageMs < 6 * 3600 * 1000) {
              const elapsedSec = Math.floor(ageMs / 1000);
              const nextSecondsLeft = parsed.attempt.duration > 0 ? Math.max(1, Number(parsed.secondsLeft || 0) - elapsedSec) : 0;
              setActiveAttempt(parsed.attempt);
              setTestQuestions(parsed.testQuestions);
              setResponses(parsed.responses || {});
              setVisitedIds(parsed.visitedIds || {});
              setQuestionIndex(Math.min(Math.max(0, Number(parsed.questionIndex) || 0), parsed.testQuestions.length - 1));
              secondsLeftRef.current = nextSecondsLeft;
              sectionSecondsLeftRef.current = parsed.sectionSecondsLeft || {};
              setSecondsLeft(nextSecondsLeft);
              setSectionSecondsLeft(parsed.sectionSecondsLeft || {});
              setActiveSectionId(parsed.activeSectionId || parsed.testQuestions[0]?.subjectId || "");
              setActiveNegativeMarking(Boolean(parsed.activeNegativeMarking));
              setTestBilingual(Boolean(parsed.testBilingual));
              if (parsed.testBilingual) void ensureHindiLoaded();
              setNotice(savedLang === "hi" ? "आपका अधूरा टेस्ट पुनः लोड किया गया।" : "Resumed your in-progress test.");
            } else {
              removeStorage(ACTIVE_TEST_STORAGE_KEY);
            }
          } catch {
            removeStorage(ACTIVE_TEST_STORAGE_KEY);
          }
        }
      }

      const hasQueryAction = Boolean(window.location.search);
      // Pure anonymous guests stay Zero-DB; restore cached Demo Mode workspace if previously opened
      if (!pendingAuthSync && !hasQueryAction) {
        const cachedDemoRaw = readStorage(DEMO_WORKSPACE_STORAGE_KEY);
        if (cachedDemoRaw) {
          try {
            const demoData = JSON.parse(cachedDemoRaw) as WorkspaceData;
            if (demoData?.user?.id === DEMO_USER_ID) {
              setData((prev) => ({
                ...(prev ?? demoData),
                ...demoData,
              }));
              setProfile((p) => ({ ...p, name: demoData.user?.name || "Riya Sharma (Demo)" }));
            }
          } catch {}
        }
      }

      if (!initialData || pendingAuthSync || hasQueryAction) {
        void load();
      }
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

  // Merge static JSON datasets + custom DB items + on-demand Hindi overlay
  const mergedExams = useMemo(() => {
    const map = new Map<string, Exam>();
    for (const e of staticCatalogEn?.exams ?? []) map.set(e.id, e);
    for (const e of data?.exams ?? []) map.set(e.id, e);
    return Array.from(map.values()).filter((e) => !e.deleted);
  }, [staticCatalogEn, data?.exams]);

  const mergedSubjects = useMemo(() => {
    const validExamIds = new Set(mergedExams.map((e) => e.id));
    const map = new Map<string, Subject>();
    for (const s of staticCatalogEn?.subjects ?? []) map.set(s.id, s);
    for (const s of data?.subjects ?? []) map.set(s.id, s);
    return Array.from(map.values())
      .filter((s) => !s.deleted && (!s.examId || !validExamIds.size || validExamIds.has(s.examId)))
      .map((s) => {
        const hiName = lang === "hi" ? hiExamsDict?.subjects?.[s.id] : undefined;
        return hiName ? { ...s, name: hiName } : s;
      });
  }, [staticCatalogEn, data?.subjects, mergedExams, lang, hiExamsDict]);

  const mergedTopics = useMemo(() => {
    const validSubjectIds = new Set(mergedSubjects.map((s) => s.id));
    const map = new Map<string, Topic>();
    for (const tp of staticCatalogEn?.topics ?? []) map.set(tp.id, tp);
    for (const tp of data?.topics ?? []) map.set(tp.id, tp);
    return Array.from(map.values())
      .filter((tp) => !tp.deleted && (!validSubjectIds.size || validSubjectIds.has(tp.subjectId)))
      .map((tp) => {
        const hiName = lang === "hi" ? hiExamsDict?.topics?.[tp.id] : undefined;
        return hiName ? { ...tp, name: hiName } : tp;
      });
  }, [staticCatalogEn, data?.topics, mergedSubjects, lang, hiExamsDict]);

  const mergedCategories = useMemo(
    () =>
      mergeCategoryLists(
        staticCategoriesEn ?? data?.categories ?? [],
        mergedExams.map((e) => e.category),
        staticCategoriesEn === null && !(data?.categories?.length)
      ),
    [staticCategoriesEn, data?.categories, mergedExams]
  );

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
            subjects: st.subjects.map((sub, subIdx) => {
              const subHi = stHi?.subjectsHi?.[subIdx];
              return {
                nameEn: sub.nameEn,
                marks: sub.marks,
                topicsEn: sub.topicsEn,
                nameHi: subHi?.nameHi ?? sub.nameEn,
                topicsHi: subHi?.topicsHi ?? sub.topicsEn,
              };
            }),
          };
        }),
        featured: p.featured,
        publishedAt: p.publishedAt,
      });
    }
    for (const p of data?.posts ?? []) {
      map.set(p.id, p);
    }
    return Array.from(map.values());
  }, [staticUpdatesEn, hiUpdatesDict, data?.posts]);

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
        ? (lang === "hi" ? "PAID_MEMBER व्यू सक्रिय: सभी प्रो फ़ीचर व विज्ञापन-मुक्त अनुभव अनलॉक।" : "Switched to PAID_MEMBER view: Pro features unlocked & ads hidden.")
        : (lang === "hi" ? "FREE_USER व्यू सक्रिय: फ्री लिमिट और विज्ञापन प्रीव्यू चालू।" : "Switched to FREE_USER view: Free daily limits & ad slots active.")
    );
  };

  const openUpgradeModal = (feature: string, benefit: string) => {
    setUpgradeModal({ feature, benefit });
  };

  const todayTopicUsed = Math.max(data?.todayTopicCount ?? 0, localTopicDelta);
  const FREE_TOPIC_DAILY_LIMIT = 25;
  const remainingTopicQuota = Math.max(0, FREE_TOPIC_DAILY_LIMIT - todayTopicUsed);
  const mockCategoriesUsed = Array.from(new Set([...(data?.mockCategoriesUsed ?? []), ...localMockCats]));
  const aiQuota = aiQuotaOverride ?? data?.aiQuota ?? { used: 0, remaining: 30, limit: 30 };

  const fetchStaticQuestionsClient = useCallback(async (): Promise<Question[]> => {
    if (demoQuestionsPool && demoQuestionsPool.length > 0) return demoQuestionsPool;
    const [qRes, caRes] = await Promise.all([fetch("/data/questions-en.json"), fetch("/data/daily-ca-en.json")]);
    const [qList, caList] = await Promise.all([
      qRes.ok ? (qRes.json() as Promise<Question[]>) : Promise.resolve([]),
      caRes.ok ? (caRes.json() as Promise<Question[]>) : Promise.resolve([]),
    ]);
    const combined = [...qList, ...caList];
    setDemoQuestionsPool(combined);
    return combined;
  }, [demoQuestionsPool]);

  const activateClientDemoMode = useCallback(async () => {
    await run(async () => {
      if (lang === "hi") void ensureHindiLoaded();
      const staticQs = await fetchStaticQuestionsClient();
      const now = Date.now();
      const examCounts: Record<string, number> = {};
      const subjectCounts: Record<string, number> = {};
      for (const q of staticQs) {
        if (q.examId) examCounts[q.examId] = (examCounts[q.examId] ?? 0) + 1;
        if (q.subjectId) subjectCounts[q.subjectId] = (subjectCounts[q.subjectId] ?? 0) + 1;
      }

      const sampleBm = staticQs.slice(0, 3);
      const sampleMistakes = staticQs.slice(3, 7);
      const sampleAttempts: Attempt[] = [0, 1, 2, 3, 4].map((idx) => {
        const subset = staticQs.slice(idx * 5, idx * 5 + 10);
        const corr = 7 + (idx % 3);
        const incorr = Math.max(0, 10 - corr);
        const resMap: Record<string, Response> = {};
        subset.forEach((sq, qi) => {
          const rightIdx = sq.correctAnswers?.[0] ?? 0;
          resMap[sq.id] = {
            selected: qi < corr ? [rightIdx] : [(rightIdx + 1) % Math.max(2, sq.options.length)],
            review: false,
            time: 24 + qi * 3,
          };
        });
        return {
          id: `demo-att-${idx + 1}`,
          examId: subset[0]?.examId ?? null,
          title: idx % 2 === 0 ? "SSC CGL Tier-I Demo Mock" : "Quantitative & Reasoning Drill",
          mode: idx % 2 === 0 ? "mock" : "practice",
          status: "completed",
          questionIds: subset.map((q) => q.id),
          responses: resMap,
          duration: 20,
          negativeMarking: true,
          score: Math.round(corr - incorr * 0.25),
          maxScore: subset.length,
          correct: corr,
          incorrect: incorr,
          timeSpent: 420 + idx * 45,
          startedAt: new Date(now - (idx + 1) * 86400000).toISOString(),
          completedAt: new Date(now - (idx + 1) * 86400000 + 450000).toISOString(),
          isLocalOnly: true,
        };
      });

      const demoUser: User = {
        id: DEMO_USER_ID,
        name: "Riya Sharma (Demo)",
        email: "demo@allindiamocktest.com",
        mobile: null,
        avatar: null,
        role: "student",
        theme: dark ? "dark" : "light",
        membershipTier: "free",
        membershipExpiresAt: null,
        isAdFree: false,
      };

      const base = data ?? ({} as WorkspaceData);
      const demoWorkspace: WorkspaceData = {
        ...base,
        authOptions: base.authOptions ?? { google: false },
        user: demoUser,
        previewUser: null,
        isAdFree: false,
        exams: base.exams ?? [],
        subjects: base.subjects ?? [],
        topics: base.topics ?? [],
        posts: base.posts ?? [],
        examQuestionCounts: examCounts,
        subjectQuestionCounts: subjectCounts,
        attempts: sampleAttempts,
        bookmarks: sampleBm.map((q, idx) => ({
          id: `demo-bm-${idx}`,
          questionId: q.id,
          note: idx === 0 ? "Revise shortcut formula before exam." : null,
          collection: "Saved questions",
        })),
        bookmarkQuestions: sampleBm,
        mistakeQuestions: sampleMistakes.map((q) => ({
          ...q,
          examName: "Demo Practice",
          subjectName: "Core Subject",
          topicName: "High-Yield Topic",
          wrongCount: 1,
          lastWrongAt: new Date(now - 86400000).toISOString(),
        })),
        summary: {
          totalTests: sampleAttempts.length,
          totalQuestions: 50,
          accuracy: 78,
          averageScore: 74,
          studyMinutes: 42,
          streak: 4,
        },
        admin: null,
        counts: { questions: staticQs.length, users: 1 },
      };

      setData(demoWorkspace);
      writeStorage(DEMO_WORKSPACE_STORAGE_KEY, JSON.stringify(demoWorkspace));
      setProfile((p) => ({ ...p, name: demoUser.name }));
      setAuthOpen(false);
      setNotice(lang === "hi" ? "डेमो छात्र खाते में आपका स्वागत है (शून्य DB लोड)!" : "Welcome to the Demo Student workspace (Zero-DB client mode)!");
    });
  }, [data, dark, ensureHindiLoaded, fetchStaticQuestionsClient, lang]);

  const launchAttemptSession = useCallback(
    (attempt: Attempt, qs: Question[], useNeg: boolean) => {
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
      setActiveAttempt(attempt);
      setTestQuestions(qs);
      setResponses({});
      setQuestionIndex(0);
      setActiveNegativeMarking(useNeg);
      setVisitedIds(initialVisited);
      secondsLeftRef.current = totalSec;
      sectionSecondsLeftRef.current = secMap;
      setSecondsLeft(totalSec);
      setSectionSecondsLeft(secMap);
      setActiveSectionId(firstSubId);
      setConfigOpen(false);
      setAiQuizOpen(false);
      persistActiveTest({
        attempt,
        testQuestions: qs,
        responses: {},
        visitedIds: initialVisited,
        questionIndex: 0,
        secondsLeft: totalSec,
        sectionSecondsLeft: secMap,
        activeSectionId: firstSubId,
        activeNegativeMarking: useNeg,
        testBilingual,
        savedAt: Date.now(),
      });
    },
    [persistActiveTest, testBilingual]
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

  const activeMockTests = useMemo(
    () => (data?.mockTests ?? []).filter((m) => m.active),
    [data?.mockTests]
  );

  const applyMockPreset = (preset: MockTestTemplate) => {
    const mixTotal = preset.easyCount + preset.mediumCount + preset.hardCount;
    setConfig((c) => ({
      ...c,
      mockTestId: preset.id,
      customTitle: preset.title,
      examId: preset.examId ?? "",
      subjectIds: [...preset.subjectIds],
      topicIds: [...preset.topicIds],
      mode: "mock",
      duration: preset.defaultDuration,
      count: mixTotal > 0 ? mixTotal : preset.questionCount,
      useQuestionMix: mixTotal > 0,
      mixEasy: preset.easyCount,
      mixMedium: preset.mediumCount,
      mixHard: preset.hardCount,
      difficulty: "Mixed",
      negativeMarking: preset.negativeMarking,
      source: isPaidMember ? c.source : "all",
      language: lang === "hi" ? "Hindi" : "English",
    }));
  };

  const openMockTestConfig = (preset: MockTestTemplate) => {
    if (!requireLogin()) return;
    applyMockPreset(preset);
    setConfigOpen(true);
  };

  const openConfig = (examId = "", mode = "practice", source = "all", subjectId = "") => {
    if (!requireLogin()) return;
    if (!isPaidMember && source && source !== "all") {
      const featureLabel =
        source === "bookmarked"
          ? (lang === "hi" ? "बुकमार्क प्रश्न और संग्रह" : "Bookmarked Questions Pool")
          : source === "incorrect"
          ? (lang === "hi" ? "मिस्टेक नोटबुक और गलत प्रश्न री-अटेम्प्ट" : "Re-attempt Wrong Questions Only")
          : (lang === "hi" ? "कस्टम प्रश्न पूल फ़िल्टर" : "Custom Question Pool Filters");
      openUpgradeModal(
        featureLabel,
        lang === "hi"
          ? "बुकमार्क, अनअटेम्प्टेड, अटेम्प्टेड और गलत प्रश्न पूल केवल प्रो सदस्यों के लिए उपलब्ध हैं।"
          : "Filtering tests by Unattempted, Attempted, Bookmarked, or Incorrect question pools is a Pro Membership feature (from ₹29/month)."
      );
      return;
    }
    const isSubjectMode = mode === "subject";
    const targetExamId = isSubjectMode && subjectId && !examId
      ? ""
      : examId || config.examId || mergedExams[0]?.id || "";
    const targetExam = targetExamId ? mergedExams.find((e) => e.id === targetExamId) : undefined;
    if (!isPaidMember && mode === "mock" && targetExam && mockCategoriesUsed.includes(targetExam.category)) {
      openUpgradeModal(
        lang === "hi" ? `असीमित ${targetExam.category} मॉक टेस्ट` : `Unlimited ${targetExam.category} Full Mock Tests`,
        lang === "hi" ? "फ्री यूज़र्स प्रति परीक्षा श्रेणी केवल 1 डायग्नोस्टिक मॉक दे सकते हैं। सभी मॉक अनलॉक करने के लिए प्रो लें।" : `Free users get 1 diagnostic full-length mock test per category (${targetExam.category} diagnostic already used). Upgrade to unlock unlimited mocks & TCS iON sectional timers.`
      );
      return;
    }
    if (!isPaidMember && mode !== "mock" && remainingTopicQuota <= 0) {
      openUpgradeModal(
        lang === "hi" ? "दैनिक 25 MCQ अभ्यास सीमा पूर्ण" : "Daily 25 Free Topic MCQs Limit Reached",
        lang === "hi" ? "आपने आज के 25 फ्री अभ्यास प्रश्न पूरे कर लिए हैं। असीमित अभ्यास और AI समाधान के लिए प्रो अपग्रेड करें।" : "You've completed today's 25 free practice MCQs. Upgrade to Pro for unlimited daily questions and AI shortcut explanations."
      );
      return;
    }
    const maxCount = !isPaidMember && mode !== "mock"
      ? Math.min(remainingTopicQuota, isSubjectMode ? 25 : 10)
      : mode === "mock" || isSubjectMode
      ? 25
      : 10;
    const safeSource = isPaidMember ? source : "all";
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
      count: safeSource === "bookmarked" || safeSource === "incorrect"
        ? Math.min(10, maxCount || 10)
        : mode === "mock" || isSubjectMode
        ? Math.min(25, maxCount || 25)
        : Math.max(5, maxCount),
      duration: mode === "mock" ? (data?.systemSettings?.defaultTestDuration ?? 45) : isSubjectMode ? 20 : mode === "speed" ? 10 : 20,
      language: lang === "hi" ? "Hindi" : "English",
      negativeMarking: mode === "mock" || isSubjectMode ? (data?.systemSettings?.defaultNegativeMarking ?? true) : false,
    }));
    setConfigOpen(true);
  };

  const startDailyCAQuiz = async () => {
    await run(async () => {
      if (lang === "hi") void ensureHindiLoaded();
      const res = await fetch("/data/daily-ca-en.json");
      if (!res.ok) throw new Error("Daily Current Affairs quiz is currently unavailable.");
      const allCa = (await res.json()) as Question[];
      const picked = allCa.slice(0, 20);
      if (!picked.length) throw new Error("Daily Current Affairs quiz is currently unavailable.");
      const attemptId = createClientAttemptId("ca");
      const attempt: Attempt = {
        id: attemptId,
        examId: picked[0].examId ?? null,
        title: "Daily Current Affairs Quiz (20 MCQs)",
        mode: "daily_ca",
        status: "in_progress",
        questionIds: picked.map((q) => q.id),
        responses: {},
        duration: 15,
        negativeMarking: false,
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
      launchAttemptSession(attempt, picked, false);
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
    questionIds?: string[];
    source?: string;
  }) => {
    const allStatic = await fetchStaticQuestionsClient();
    let pool = allStatic;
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
      } else if (opts.examId) {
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
    const picked = [...pool].sort(() => Math.random() - 0.5).slice(0, want);
    if (!picked.length) throw new Error("No matching demo questions found.");
    const attempt: Attempt = {
      id: createClientAttemptId("demo-live"),
      examId: opts.examId ?? picked[0].examId ?? null,
      title: opts.title,
      mode: opts.mode,
      status: "in_progress",
      questionIds: picked.map((q) => q.id),
      responses: {},
      duration: opts.duration ?? 20,
      negativeMarking: Boolean(opts.negativeMarking),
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
    launchAttemptSession(attempt, picked, Boolean(opts.negativeMarking));
  };

  const startWeeklyLiveMock = async () => {
    if (!weeklyWindowOpen && !isPaidMember) {
      openUpgradeModal(
        lang === "hi" ? "ऑल-इंडिया लाइव वीकली मॉक (आर्काइव)" : "All-India Live Weekly Mock Archive",
        lang === "hi" ? "24-घंटे की फ्री लाइव विंडो समाप्त हो चुकी है। पिछला वीकली मॉक देने के लिए प्रो सदस्यता लें।" : "The 24-hour free live attempt window has closed. Upgrade to Pro to unlock all past Weekly Live Mocks anytime."
      );
      return;
    }
    if (!requireLogin()) return;
    await run(async () => {
      if (lang === "hi") void ensureHindiLoaded();
      if (isDemoClient) {
        await startDemoClientTest({
          title: "All-India Live Weekly Mock",
          mode: "weekly_mock",
          count: 25,
          duration: 30,
          negativeMarking: true,
        });
        return;
      }
      const j = await post({ action: "startWeeklyMock", negativeMarking: true });
      setTestBilingual(lang === "hi");
      launchAttemptSession(j.attempt, j.questions, true);
    });
  };

  const startWrongQuestionsDrill = async (questionIds?: string[]) => {
    if (!isPaidMember) {
      openUpgradeModal(
        lang === "hi" ? "केवल गलत प्रश्न पुनः हल करें" : "Re-attempt Wrong Questions Only",
        lang === "hi" ? "एक क्लिक में अपने गलत प्रश्नों की कस्टम ड्रिल शुरू करने के लिए प्रो में अपग्रेड करें।" : "Turn every mistake into mastery with one-click Wrong Questions Re-attempt & Mistake Notebook (Pro feature)."
      );
      return;
    }
    if (!requireLogin()) return;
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
        });
        return;
      }
      const j = await post({ action: "startWrongQuestions", questionIds, previewPaid: isPaidMember });
      setTestBilingual(lang === "hi");
      launchAttemptSession(j.attempt, j.questions, false);
    });
  };

  const explainQuestionWithAi = async (questionId: string) => {
    if (!isPaidMember) {
      openUpgradeModal(
        lang === "hi" ? "AI स्टेप-बाय-स्टेप समाधान और शॉर्टकट ट्रिक्स" : "AI Step-by-Step Solutions & Shortcut Tricks",
        lang === "hi" ? "हर प्रश्न के लिए शॉर्टकट ट्रिक और मेमोरी न्यूमोनिक पाने के लिए प्रो प्लान अनलॉक करें।" : "Unlock instant AI shortcut tricks, memory mnemonics, and step-by-step explanations on every question (up to 30/day)."
      );
      return;
    }
    if (!requireLogin()) return;
    setAiExplainLoading((prev) => ({ ...prev, [questionId]: true }));
    setError("");
    try {
      const r = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "explain", questionId, lang, previewPaid: isPaidMember }),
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
    if (!isPaidMember) {
      openUpgradeModal(
        lang === "hi" ? "कस्टम AI कमजोर-टॉपिक क्विज़ जनरेटर" : "Custom AI Weak-Topic Quiz Generator",
        lang === "hi" ? "अपने कमजोर विषय और कठिनाई स्तर के अनुसार 10–25 प्रश्नों का लाइव AI टेस्ट जनरेट करें।" : "Dynamically generate 10–25 bilingual exam-grade MCQs tailored to your weak subject & topic with Pro Membership."
      );
      return;
    }
    if (!requireLogin()) return;
    await run(async () => {
      const resolvedExamId = aiQuizForm.examId || mergedExams[0]?.id || "";
      const r = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "generateQuiz", ...aiQuizForm, examId: resolvedExamId, previewPaid: isPaidMember }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Unable to generate custom AI quiz.");
      if (j.quota) setAiQuotaOverride(j.quota);
      setTestBilingual(true);
      launchAttemptSession(j.attempt, j.questions, aiQuizForm.negativeMarking);
      setNotice(lang === "hi" ? "कस्टम AI क्विज़ तैयार है!" : "Custom AI Weak-Topic Quiz started!");
    });
  };

  const generateAiStudyRoadmap = async () => {
    if (!isPaidMember) {
      openUpgradeModal(
        lang === "hi" ? "व्यक्तिगत AI स्टडी प्लान" : "Personalized AI Study Plan",
        lang === "hi" ? "अपने गलत उत्तरों के आधार पर 7-दिवसीय AI रिवीजन प्लान पाने के लिए प्रो अपग्रेड करें।" : "Get an AI-crafted 7-day revision plan targeting your wrong answers and weak subjects with Pro Membership."
      );
      return;
    }
    if (!requireLogin()) return;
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
      useNeg: boolean
    ) => {
      let score = 0;
      let maxScore = 0;
      let correct = 0;
      let incorrect = 0;
      let qTimeSum = 0;
      const cleanResponses: Record<string, Response> = {};

      for (const q of questionsToGrade) {
        const marks = Number(q.marks) || 1;
        const neg = Number(q.negativeMarks) || 0.25;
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
            if (useNeg) score -= neg;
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
        score: Math.round(score),
        maxScore: Math.round(maxScore),
        correct,
        incorrect,
        timeSpent: elapsedSec,
        completedAt: new Date().toISOString(),
      };
      return {
        attempt: completedAttempt,
        negativePenalty: useNeg ? Number((incorrect * 0.25).toFixed(2)) : 0,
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

      if (!data?.user || activeAttempt.isLocalOnly || isDemoClient) {
        // Zero-DB path: grade Guest Daily CA & Client Demo tests locally
        submitPayload = gradeAttemptLocally(activeAttempt, hydratedTestQuestions, responses, activeNegativeMarking);

        if (isDemoClient && data) {
          const completedAtt = submitPayload.attempt;
          const prevTests = data.summary.totalTests || 0;
          const nextTotalTests = prevTests + 1;
          const solved = Object.values(completedAtt.responses).filter((r) => r.selected.length > 0).length;
          const prevCorrectApprox = Math.round((data.summary.accuracy / 100) * (data.summary.totalQuestions || 0));
          const nextTotalQuestions = (data.summary.totalQuestions || 0) + solved;
          const nextAccuracy =
            nextTotalQuestions > 0
              ? Math.round(((prevCorrectApprox + (completedAtt.correct ?? 0)) / nextTotalQuestions) * 100)
              : 0;
          const pct = Math.round(((completedAtt.score ?? 0) / Math.max(1, completedAtt.maxScore ?? 1)) * 100);
          const nextAvgScore = Math.round(((data.summary.averageScore * prevTests) + pct) / nextTotalTests);
          const nextDemoData: WorkspaceData = {
            ...data,
            attempts: [completedAtt, ...data.attempts].slice(0, 20),
            summary: {
              totalTests: nextTotalTests,
              totalQuestions: nextTotalQuestions,
              accuracy: nextAccuracy,
              averageScore: nextAvgScore,
              studyMinutes: (data.summary.studyMinutes || 0) + Math.max(1, Math.round(elapsedSec / 60)),
              streak: Math.max(1, data.summary.streak || 1),
            },
          };
          setData(nextDemoData);
          writeStorage(DEMO_WORKSPACE_STORAGE_KEY, JSON.stringify(nextDemoData));
        }
      } else {
        // Single-write atomic submission to Neon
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
          negativeMarking: activeNegativeMarking,
          timeSpent: elapsedSec,
        });
        submitPayload = j;
        if (j.summary || j.attempt) {
          setData((prev) =>
            prev
              ? {
                  ...prev,
                  attempts: j.attempt ? [j.attempt, ...prev.attempts.filter((a) => a.id !== j.attempt.id)].slice(0, 20) : prev.attempts,
                  summary: j.summary ?? prev.summary,
                }
              : prev
          );
        }
        void load(true);
      }

      if (activeAttempt.mode === "practice" || activeAttempt.mode === "speed" || activeAttempt.mode === "subject") {
        const nextDelta = localTopicDelta + activeAttempt.questionIds.length;
        setLocalTopicDelta(nextDelta);
        writeStorage(`aimt-topic-delta-${new Date().toISOString().slice(0, 10)}`, String(nextDelta));
      }
      if (activeAttempt.mode === "mock" && activeAttempt.examId) {
        const exCat = mergedExams.find((e) => e.id === activeAttempt.examId)?.category;
        if (exCat) {
          const updatedCats = Array.from(new Set([...localMockCats, exCat]));
          setLocalMockCats(updatedCats);
          writeStorage("aimt-mock-cats", JSON.stringify(updatedCats));
        }
      }

      removeStorage(ACTIVE_TEST_STORAGE_KEY);
      latestActiveTestRef.current = null;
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
    hydratedTestQuestions,
    isDemoClient,
    load,
    localMockCats,
    localTopicDelta,
    mergedExams,
    responses,
    activeNegativeMarking,
    secondsLeft,
  ]);

  // Keep latest active test snapshot synchronized with localStorage (immediate on state changes + throttled on timer)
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
      activeNegativeMarking,
      testBilingual,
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
    activeNegativeMarking,
    testBilingual,
    persistActiveTest,
  ]);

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
      if (e.key === "ArrowRight" && questionIndex < hydratedTestQuestions.length - 1) {
        const nextIdx = questionIndex + 1;
        setQuestionIndex(nextIdx);
        const qNext = hydratedTestQuestions[nextIdx];
        if (qNext) {
          setVisitedIds((prev) => ({ ...prev, [qNext.id]: true }));
          setActiveSectionId(qNext.subjectId);
        }
      }
      if (e.key === "ArrowLeft" && questionIndex > 0) {
        const prevIdx = questionIndex - 1;
        setQuestionIndex(prevIdx);
        const qPrev = hydratedTestQuestions[prevIdx];
        if (qPrev) {
          setVisitedIds((prev) => ({ ...prev, [qPrev.id]: true }));
          setActiveSectionId(qPrev.subjectId);
        }
      }
      const option = Number(e.key) - 1;
      const q = hydratedTestQuestions[questionIndex];
      if (q && option >= 0 && option < q.options.length) {
        setResponses((prev) => ({ ...prev, [q.id]: { ...(prev[q.id] || { review: false, time: 0 }), selected: [option] } }));
      }
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [activeAttempt, confirmSubmit, questionIndex, hydratedTestQuestions]);

  const inactiveCategoryNames = useMemo(
    () => new Set(mergedCategories.filter((c) => !c.active).map((c) => c.name.toLowerCase())),
    [mergedCategories]
  );
  const allExams = mergedExams.filter((e) => e.active && !inactiveCategoryNames.has(e.category.toLowerCase()));
  const matchedExamDetail = initialExamSlug ? allExams.find((e) => e.slug === initialExamSlug) : undefined;
  const selectedExamSubjects = useMemo(() => {
    const ensureSelectedIncluded = (base: Array<{ id: string; examId: string | null; name: string }>) => {
      const seen = new Set(base.map((s) => s.id));
      const extras = mergedSubjects.filter((s) => config.subjectIds.includes(s.id) && !seen.has(s.id));
      return [...base, ...extras];
    };
    if (!config.examId) {
      return ensureSelectedIncluded(distinctSubjectCards.map((c) => ({ id: c.id, examId: null, name: c.name })));
    }
    const mappedQuestionIds = new Set(
      (data?.examQuestions ?? []).filter((m) => m.examId === config.examId && !m.deleted).map((m) => m.questionId)
    );
    const mappedSubIds = new Set(
      (data?.admin?.questions ?? [])
        .filter((q) => mappedQuestionIds.has(q.id))
        .map((q) => q.subjectId)
    );
    const directOrMapped = mergedSubjects.filter((s) => s.examId === config.examId || mappedSubIds.has(s.id));
    const baseList = directOrMapped.length ? directOrMapped : distinctSubjectCards.map((c) => ({ id: c.id, examId: null, name: c.name }));
    return ensureSelectedIncluded(baseList);
  }, [mergedSubjects, config.examId, config.subjectIds, data?.examQuestions, data?.admin?.questions, distinctSubjectCards]);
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
            <button
              type="button"
              className="btn btn-sm btn-outline exam-desktop-control"
              onClick={() => setActiveNegativeMarking((n) => !n)}
              title="Toggle -0.25 negative marking"
            >
              <SlidersHorizontal size={13} />
              {activeNegativeMarking ? (lang === "hi" ? "निगेटिव: -0.25" : "Neg: -0.25") : (lang === "hi" ? "निगेटिव: बंद" : "Neg: Off")}
            </button>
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
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={() => setActiveNegativeMarking((n) => !n)}
          >
            <SlidersHorizontal size={13} />
            {activeNegativeMarking ? (lang === "hi" ? "निगेटिव: -0.25" : "Neg: -0.25") : (lang === "hi" ? "निगेटिव: बंद" : "Neg: Off")}
          </button>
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
                  {activeNegativeMarking ? `-${q.negativeMarks || 0.25}` : "No Neg"}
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
            <div className="exam-nav">
              <button className="btn btn-outline" disabled={questionIndex === 0} onClick={() => jumpToQuestion(questionIndex - 1)}>
                <ChevronLeft size={17} /> {t.previous}
              </button>
              <span>{t.autoSaved}</span>
              <button
                className="btn btn-primary"
                onClick={() => (questionIndex === hydratedTestQuestions.length - 1 ? setConfirmSubmit(true) : jumpToQuestion(questionIndex + 1))}
              >
                {questionIndex === hydratedTestQuestions.length - 1 ? t.finishTest : t.saveNext}<ArrowRight size={17} />
              </button>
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
              <Link href="/membership" className="btn btn-outline btn-sm topbar-pro-btn">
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
                  <div><Sparkles size={18} /><span>{t.previewBanner}</span></div>
                  <button type="button" onClick={() => void activateClientDemoMode()}>{t.tryDemo} <ArrowRight size={15} /></button>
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
                          <Link key={p.id} href={`/latest-job-updates/${p.slug}`} className="gazette-pill">
                            <Flame size={12} /> {lang === "hi" ? p.titleHi.slice(0, 34) : p.titleEn.slice(0, 34)}… · {p.vacancies}
                          </Link>
                        ))}
                      </div>
                    </div>
                  </div>
                  <Link href="/latest-job-updates" className="btn btn-outline btn-sm">{t.readNewsletter} <ArrowRight size={14} /></Link>
                </div>
              )}

              {!isAdFree && <AdBanner label={t.adLabel} title={t.adBannerTitle} body={t.adBannerBody} cta={t.removeAdsCta} />}

              <section className={`card weekly-mock-banner ${!weeklyWindowOpen ? "closed" : ""}`}>
                <div className="weekly-mock-left">
                  <span className={`tiny-icon ${weeklyWindowOpen ? "green" : "purple"}`}><Radio size={19} /></span>
                  <div>
                    <div className="weekly-mock-kicker">
                      <span className={`tag ${weeklyWindowOpen ? "success" : "warning"}`}>
                        {weeklyWindowOpen
                          ? (lang === "hi" ? "लाइव · 24 घंटे फ्री विंडो" : "LIVE NOW · 24H FREE WINDOW")
                          : (lang === "hi" ? "विंडो बंद · केवल प्रो" : "24H WINDOW CLOSED · PRO ONLY")}
                      </span>
                      <span className="weekly-countdown tabular-nums">
                        <Clock3 size={13} /> {weeklyWindowOpen ? "18h 42m remaining" : "Ended · Archive Mode"}
                      </span>
                    </div>
                    <h2>{t.weeklyMockTitle} — SSC CGL / Banking / RRB Combined Challenge</h2>
                    <p>
                      {weeklyWindowOpen
                        ? (lang === "hi" ? "अगले 24 घंटों के लिए सभी छात्रों हेतु निःशुल्क। लाइव रैंकिंग के साथ 25 प्रश्नों का TCS iON टेस्ट।" : "Free for all aspirants during this 24-hour window. Attempt 25 curated MCQs with real negative marking & percentile.")
                        : (lang === "hi" ? "निःशुल्क लाइव विंडो समाप्त हो गई है। अब यह टेस्ट केवल PAID_MEMBER के लिए उपलब्ध है।" : "The 24-hour free window has closed. Locked for FREE_USER — Pro members retain unlimited archive access.")}
                    </p>
                  </div>
                </div>
                <div className="weekly-mock-actions">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setWeeklyWindowOpen((w) => !w)}
                    title="Test 24h free window vs expired Pro-only state"
                  >
                    {weeklyWindowOpen ? "Simulate Window Closed" : "Simulate 24h Live"}
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${!weeklyWindowOpen && !isPaidMember ? "btn-outline" : "btn-primary"}`}
                    disabled={busy}
                    onClick={() => void startWeeklyLiveMock()}
                  >
                    {!weeklyWindowOpen && !isPaidMember ? <Lock size={14} /> : <Play size={14} />}
                    {!weeklyWindowOpen && !isPaidMember ? (lang === "hi" ? "Pro केवल" : "Unlock Pro") : (lang === "hi" ? "लाइव मॉक शुरू करें" : "Attempt Live Mock")}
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
                      <span className={`tag ${isPaidMember ? "info" : "warning"}`}>
                        {isPaidMember ? `PRO · ${aiQuota.remaining}/${aiQuota.limit} AI left` : "PRO FEATURE"}
                      </span>
                      <h3>{t.aiQuizTitle}</h3>
                    </div>
                  </div>
                  <p>{lang === "hi" ? "अपना कमजोर विषय चुनें और 10–25 प्रश्नों का कस्टम AI मिनी-टेस्ट तुरंत बनाएं।" : "Select a weak subject/sub-topic and difficulty to dynamically generate a 10–25 MCQ timed mini-test."}</p>
                  <button
                    type="button"
                    className={`btn btn-sm ${isPaidMember ? "btn-primary" : "btn-outline"}`}
                    onClick={() => (isPaidMember ? setAiQuizOpen(true) : openUpgradeModal(t.aiQuizTitle, "Dynamically generate 10–25 exam-level MCQs for any weak topic using Gemini AI."))}
                  >
                    {isPaidMember ? <Sparkles size={14} /> : <Lock size={14} />}
                    {isPaidMember ? (lang === "hi" ? "AI क्विज़ जनरेट करें" : "Build AI Weak-Topic Quiz") : (lang === "hi" ? "Pro से अनलॉक करें" : "Unlock with Pro")}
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
                      <div className="goal-bottom"><div><span className="flame-emoji">🔥</span><strong className="tabular-nums">{stats?.streak ?? 0} {t.dayStreak}</strong></div><p>{!isPaidMember ? `${remainingTopicQuota}/25 free practice Qs left today` : t.streakMessage}</p></div>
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
                                {mt.defaultDuration === 0 ? "Untimed" : `${mt.defaultDuration} min`} · {mt.questionCount} Qs ({mt.easyCount}E/{mt.mediumCount}M/{mt.hardCount}H) · {mt.negativeMarking ? "-0.25 Neg" : "No Neg"}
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
                  <Link href="/exams" className="link-button">{t.viewAllExams} <ArrowRight size={17} /></Link>
                </div>
                <div className="exam-card-grid">
                  {allExams.slice(0, 4).map((e) => (
                    <ExamCard
                      key={e.id}
                      exam={{ ...e, name: examDisplayName(e), category: examDisplayCategory(e), description: examDisplayDesc(e) }}
                      ctaLabel={t.startPractice}
                      questionsUnit={t.questionsUnit}
                      questions={data.examQuestionCounts?.[e.id] ?? (data.admin?.questions.filter((q) => q.examId === e.id).length || Math.round((data.counts.questions || 182) / Math.max(1, allExams.length)))}
                      onClick={() => openConfig(e.id)}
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

              {matchedExamDetail && (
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
                    <Link href="/exams" className="btn btn-outline btn-sm">{t.viewAllExams}</Link>
                    <button className="btn btn-primary" onClick={() => openConfig(matchedExamDetail.id)}><Play size={15} /> {t.startPractice}</button>
                  </div>
                </section>
              )}

              {!isAdFree && <AdBanner label={t.adLabel} title={t.adBannerTitle} body={t.adBannerBody} cta={t.removeAdsCta} />}

              {!isPaidMember && (
                <div className="daily-quota-bar">
                  <div>
                    <strong>{lang === "hi" ? "दैनिक फ्री अभ्यास सीमा" : "Free Topic Practice Counter"}</strong>
                    <span>{lang === "hi" ? `आज के ${remainingTopicQuota}/${FREE_TOPIC_DAILY_LIMIT} फ्री प्रश्न शेष` : `${remainingTopicQuota}/${FREE_TOPIC_DAILY_LIMIT} free questions left today`}</span>
                  </div>
                  <Link href="/membership" className="btn btn-primary btn-sm"><Crown size={14} /> {t.upgradeCta}</Link>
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
                              {mt.defaultDuration === 0 ? "Untimed" : `${mt.defaultDuration} min`} · {mt.questionCount} Qs ({mt.easyCount}E/{mt.mediumCount}M/{mt.hardCount}H) · {mt.negativeMarking ? "-0.25 Neg" : "No Neg"}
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
                const catUsed = mockCategoriesUsed.includes(category);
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
                          questionsUnit={t.questionsUnit}
                          questions={data.examQuestionCounts?.[e.id] ?? (data.admin?.questions.filter((q) => q.examId === e.id).length || Math.round((data.counts.questions || 182) / Math.max(1, allExams.length)))}
                          onClick={() => openConfig(e.id)}
                        />
                      ))}
                    </div>
                    {catExam && (
                      <div className="mock-series-grid">
                        {[
                          { num: 1, title: `${catDisplay} Mock Test #1`, sub: catUsed && !isPaidMember ? "Free Diagnostic Used" : "Free Diagnostic Mock (1/Category)", locked: !isPaidMember && catUsed },
                          { num: 2, title: `${catDisplay} Mock Test #2 (Tier-II Level)`, sub: "TCS iON Sectional Timers + AI Tricks", locked: !isPaidMember },
                          { num: 3, title: `${catDisplay} Mock Test #3 (PYQ Pattern)`, sub: "All-India Percentile + Mistake Capture", locked: !isPaidMember },
                        ].map((m) => (
                          <button
                            key={m.num}
                            type="button"
                            className={`mock-series-card ${m.locked ? "locked" : ""}`}
                            onClick={() =>
                              m.locked
                                ? openUpgradeModal(m.title, `Free users get 1 diagnostic full-length mock test per category. Unlock unlimited ${category} full mocks & sectional timers with Pro.`)
                                : openConfig(catExam.id, "mock")
                            }
                          >
                            <div>
                              <strong>{m.title}</strong>
                              <small>{m.sub}</small>
                            </div>
                            <span className={`tag ${m.locked ? "warning" : "success"}`}>
                              {m.locked ? <><Lock size={11} /> Pro</> : <><Play size={11} /> Start</>}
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
                    <strong>{lang === "hi" ? "फ्री टॉपिक अभ्यास कोटा" : "Free Topic-Wise Practice Quota"}</strong>
                    <span>{lang === "hi" ? `आज के ${remainingTopicQuota}/${FREE_TOPIC_DAILY_LIMIT} फ्री प्रश्न शेष` : `${remainingTopicQuota}/${FREE_TOPIC_DAILY_LIMIT} free questions left today`}</span>
                  </div>
                  <Link href="/membership" className="btn btn-primary btn-sm"><Crown size={14} /> {t.upgradeCta}</Link>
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
                      onClick={() => (isPaidMember ? setAiQuizOpen(true) : openUpgradeModal(t.aiQuizTitle, "Build a custom 10–25 MCQ timed quiz on any weak topic using Gemini AI."))}
                    >
                      {isPaidMember ? <Wand2 size={16} /> : <Lock size={15} />} {t.aiQuizTitle}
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
                        openConfig("", m.name === "Full Mock Test" ? "mock" : m.name === "Speed Test" ? "speed" : "practice", m.name === "Bookmarked" ? "bookmarked" : "all");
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
                                {mt.defaultDuration === 0 ? "Untimed" : `${mt.defaultDuration} min`} · {mt.questionCount} Qs ({mt.easyCount}E/{mt.mediumCount}M/{mt.hardCount}H) · {mt.negativeMarking ? "-0.25 Neg" : "No Neg"}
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
                {distinctSubjectCards.map((sub) => (
                  <div className="subject-test-card card" key={sub.id}>
                    <div className="subject-test-top">
                      <span className="subject-test-icon"><BookOpen size={20} /></span>
                      <div className="subject-test-info">
                        <h4>{sub.name}</h4>
                        <span className="subject-test-meta">
                          {sub.count > 0 ? `${sub.count} ${t.questionsUnit}` : t.allSubjects} · 25 Qs · 20 min · -0.25
                        </span>
                      </div>
                    </div>
                    <p className="subject-test-desc">
                      {lang === "hi"
                        ? `25 समयबद्ध प्रश्नों और -0.25 निगेटिव मार्किंग के साथ ${sub.name} का सेक्शनल टेस्ट दें।`
                        : `Timed 25-MCQ sectional test with -0.25 negative marking for ${sub.name}.`}
                    </p>
                    <div className="subject-test-actions">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => openConfig("", "subject", "all", sub.id)}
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
                ))}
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
                    <Link href="/membership" className="btn btn-outline btn-sm">{isAdFree ? "PRO" : t.removeAdsCta}</Link>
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
              <div className="results-back"><button onClick={() => go("My Tests")}><ChevronLeft size={17} /> {lang === "hi" ? "मेरे टेस्ट पर वापस जाएं" : "Back to my tests"}</button></div>
              {!isAdFree && <AdBanner label={t.adLabel} title={t.adBannerTitle} body={t.adBannerBody} cta={t.removeAdsCta} />}
              <div className="results-hero">
                <div className="result-trophy"><Trophy size={35} /></div>
                <span className="eyebrow">{lang === "hi" ? "टेस्ट पूर्ण" : "TEST COMPLETED"} · {isPaidMember ? "PRO SCORECARD" : "BASIC SCORECARD"}</span>
                <h1>{lang === "hi" ? `शाबाश, ${displayUser?.name?.split(" ")[0]}!` : `Great work, ${displayUser?.name?.split(" ")[0]}!`}</h1>
                <p>{lang === "hi" ? "हर टेस्ट आपको सफलता के एक कदम करीब लाता है।" : "Every test is a step forward. Here's how you did."}</p>
                <div className="result-score tabular-nums"><strong>{hydratedResult.attempt.score}<span> / {hydratedResult.attempt.maxScore}</span></strong><small>{t.score} {hydratedResult.negativePenalty ? `(-${hydratedResult.negativePenalty} neg)` : ""}</small></div>
              </div>

              {!isPaidMember ? (
                <div className="result-metrics basic-metrics">
                  <StatCard icon={Trophy} label="Total Score" value={`${hydratedResult.attempt.score} / ${hydratedResult.attempt.maxScore}`} note={t.score} color="blue" />
                  <StatCard icon={CheckCircle2} label={`${t.correct} / ${t.incorrect}`} value={`${resultStats.corr} / ${resultStats.incorr}`} note={`${resultStats.totalQs - resultStats.corr - resultStats.incorr} Unattempted`} color="green" />
                  <StatCard icon={Target} label="Accuracy %" value={`${resultStats.accuracyPct}%`} note="Basic Free Score Card" color="purple" />
                </div>
              ) : (
                <div className="result-metrics">
                  <StatCard icon={CheckCircle2} label={t.correct} value={resultStats.corr} note={t.keepItUp} color="green" />
                  <StatCard icon={X} label={t.incorrect} value={resultStats.incorr} note={hydratedResult.negativePenalty ? `-${hydratedResult.negativePenalty} penalty` : "No penalty"} color="rose" />
                  <StatCard icon={Trophy} label="All-India Percentile" value={`${Math.min(99.7, Math.max(48, resultStats.accuracyPct + 12))}%ile`} note={`Est. Rank #${Math.max(150, Math.round((100 - resultStats.accuracyPct) * 850))}`} color="purple" />
                  <StatCard icon={Clock3} label="Avg Time / Q" value={`${resultStats.avgTimePerQ}s`} note="Topper Avg: 22s/Q" color="blue" />
                </div>
              )}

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
                    {isPaidMember
                      ? `${lang === "hi" ? "AI स्टेप-बाय-स्टेप समाधान उपलब्ध" : "AI Step-by-Step Solutions & Shortcut Tricks enabled"} (${aiQuota.remaining}/${aiQuota.limit} left today)`
                      : (lang === "hi" ? "फ्री प्लान: केवल सही उत्तर और संक्षिप्त 1-पंक्ति व्याख्या" : "Free Tier: showing correct answer & brief 1-line explanation")}
                  </p>
                </div>
              </div>
              <div className="review-list">
                {hydratedResult.questions.map((q, i) => {
                  const r = hydratedResult.attempt.responses[q.id];
                  const isCorrect = JSON.stringify([...(r?.selected || [])].sort()) === JSON.stringify([...(q.correctAnswers || [])].sort());
                  const fullExp = expPrimary(q);
                  const oneLineExp = fullExp.split(/(?<=[.?!।])\s+/)[0] || fullExp;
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
                          <strong>{isPaidMember ? (lang === "hi" ? "व्याख्या" : "Explanation") : (lang === "hi" ? "संक्षिप्त उत्तर व्याख्या (1-पंक्ति)" : "Brief 1-Line Explanation")}</strong>
                          <p>{isPaidMember ? fullExp : oneLineExp}</p>
                          {isPaidMember && expSecondary(q) && <p className="exp-sub">{expSecondary(q)}</p>}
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
                          {!isPaidMember ? <Lock size={13} /> : <Sparkles size={13} />}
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

          <footer className="footer">© {new Date().getFullYear()} {t.footerText} <span>{t.footerTagline}</span></footer>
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
                        {mt.title} ({mt.defaultDuration === 0 ? "Untimed" : `${mt.defaultDuration}m`} · {mt.questionCount} Qs · {mt.negativeMarking ? "-0.25 Neg" : "No Neg"})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="field">
                <span>{lang === "hi" ? "टेस्ट प्रकार (Mode)" : "Test Mode"}</span>
                <div className="config-mode-tabs">
                  {[
                    { id: "practice", label: lang === "hi" ? "टॉपिक अभ्यास" : "Topic Practice", defaultCount: 10, defaultDuration: 0, defaultNeg: false },
                    { id: "subject", label: lang === "hi" ? "विषयवार टेस्ट" : "Subject Test (25 Qs)", defaultCount: 25, defaultDuration: 20, defaultNeg: true },
                    { id: "mock", label: lang === "hi" ? "पूर्ण मॉक टेस्ट" : "Full Mock Test", defaultCount: 25, defaultDuration: 45, defaultNeg: true },
                    { id: "speed", label: lang === "hi" ? "स्पीड ड्रिल" : "Speed Drill", defaultCount: 15, defaultDuration: 10, defaultNeg: true },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`config-mode-tab ${config.mode === m.id ? "active" : ""}`}
                      onClick={() =>
                        setConfig((c) => ({
                          ...c,
                          mode: m.id,
                          count: c.mockTestId ? c.count : m.defaultCount,
                          duration: c.mockTestId ? c.duration : m.defaultDuration,
                          negativeMarking: c.mockTestId ? c.negativeMarking : m.defaultNeg,
                        }))
                      }
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="field-grid">
                <label className="field">
                  <span>{t.examination}</span>
                  <select value={config.examId} onChange={(e) => setConfig((c) => ({ ...c, examId: e.target.value, subjectIds: [], topicIds: [] }))}>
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
                    <span>{t.questionsLabel}</span>
                    <select value={config.count} onChange={(e) => setConfig((c) => ({ ...c, count: Number(e.target.value) }))}>
                      {Array.from(new Set([5, 10, 15, 20, 25, 30, 50, 100, config.count])).sort((a, b) => a - b).map((n) => {
                        const blocked = !isPaidMember && config.mode !== "mock" && n > remainingTopicQuota;
                        return <option value={n} key={n} disabled={blocked}>{n} {t.questionsUnit}{blocked ? " (Over daily limit)" : ""}</option>;
                      })}
                    </select>
                  </label>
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
                    {!isPaidMember && <span className="tag warning"><Lock size={10} /> Pro</span>}
                  </span>
                  <select
                    value={isPaidMember ? config.source : "all"}
                    onChange={(e) => {
                      const nextSource = e.target.value;
                      if (!isPaidMember && nextSource !== "all") {
                        openUpgradeModal(
                          lang === "hi" ? "कस्टम प्रश्न पूल (Pro)" : "Custom Question Pool Selection",
                          lang === "hi"
                            ? "Unattempted, Attempted, Bookmarked और Incorrect प्रश्न पूल चुनने के लिए प्रो सदस्यता लें।"
                            : "Choosing Unattempted, Previously Attempted, Bookmarked, or Incorrect question pools is reserved for Pro members."
                        );
                        return;
                      }
                      setConfig((c) => ({ ...c, source: nextSource }));
                    }}
                  >
                    <option value="all">{lang === "hi" ? "सभी प्रश्न (All)" : "All questions"}</option>
                    <option value="unattempted">{lang === "hi" ? "केवल नए (Unattempted)" : "Unattempted only"}{!isPaidMember ? " (Pro 🔒)" : ""}</option>
                    <option value="attempted">{lang === "hi" ? "पहले हल किए गए (Attempted)" : "Previously attempted"}{!isPaidMember ? " (Pro 🔒)" : ""}</option>
                    <option value="bookmarked">{lang === "hi" ? "केवल बुकमार्क (Bookmarked)" : "Bookmarked only"}{!isPaidMember ? " (Pro 🔒)" : ""}</option>
                    <option value="incorrect">{lang === "hi" ? "केवल गलत (Incorrect)" : "Incorrect only"}{!isPaidMember ? " (Pro 🔒)" : ""}</option>
                  </select>
                </label>
                <label className="field"><span>{t.questionOrder}</span><select value={config.order} onChange={(e) => setConfig((c) => ({ ...c, order: e.target.value }))}><option value="random">Random</option><option value="sequential">Sequential</option></select></label>
              </div>
              <div className="config-checks">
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
                <label className="checkbox-row"><input type="checkbox" checked={config.negativeMarking} onChange={(e) => setConfig((c) => ({ ...c, negativeMarking: e.target.checked }))} /> {t.negativeMarkingLabel}</label>
              </div>
            </div>
            <div className="config-footer">
              <span><Shield size={16} /> {!isPaidMember && config.mode !== "mock" ? `${remainingTopicQuota}/25 free Qs left today` : t.autoSavedNote}</span>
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
                    if (!isPaidMember && config.mode !== "mock" && effectiveCount > remainingTopicQuota) {
                      setConfigOpen(false);
                      openUpgradeModal("Unlimited Daily Practice Questions", `You have ${remainingTopicQuota} free questions left today. Upgrade to Pro for unlimited daily practice.`);
                      return;
                    }
                    if (!isPaidMember && (config.source !== "all" || config.includeBookmarked)) {
                      openUpgradeModal("Custom Question Pool Selection", "Selecting custom question pools (Unattempted, Attempted, Bookmarked, Incorrect) is for Pro members only.");
                      return;
                    }
                    if (config.language !== "English") {
                      void ensureHindiLoaded();
                    }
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
                        negativeMarking: config.negativeMarking,
                        source: isPaidMember ? config.source : "all",
                      });
                      return;
                    }
                    const j = await post({
                      action: "start",
                      ...config,
                      count: effectiveCount,
                      questionMix: config.useQuestionMix
                        ? { easy: config.mixEasy, medium: config.mixMedium, hard: config.mixHard }
                        : undefined,
                      mockTestId: config.mockTestId || undefined,
                      customTitle: config.customTitle || undefined,
                      source: isPaidMember ? config.source : "all",
                      includeBookmarked: isPaidMember ? config.includeBookmarked : false,
                      previewPaid: isPaidMember,
                    });
                    if (config.language === "Hindi") switchLang("hi");
                    setTestBilingual(config.language === "Bilingual");
                    launchAttemptSession(j.attempt, j.questions, config.negativeMarking);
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
                <span className="eyebrow">PRO AI QUIZ GENERATOR · {aiQuota.remaining}/{aiQuota.limit} LEFT TODAY</span>
                <h2>{t.aiQuizTitle}</h2>
                <p>{lang === "hi" ? "कमजोर विषय चुनें और 10–25 प्रश्नों का कस्टम AI टेस्ट तुरंत बनाएं।" : "Select a weak subject/sub-topic and difficulty to dynamically generate a timed mini-test."}</p>
              </div>
              <button className="icon-button" onClick={() => setAiQuizOpen(false)}><X size={21} /></button>
            </div>
            <div className="config-body">
              <div className="field-grid">
                <label className="field">
                  <span>{t.examination}</span>
                  <select value={aiQuizForm.examId || allExams[0]?.id || ""} onChange={(e) => setAiQuizForm((f) => ({ ...f, examId: e.target.value }))}>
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
              <label className="checkbox-row">
                <input type="checkbox" checked={aiQuizForm.negativeMarking} onChange={(e) => setAiQuizForm((f) => ({ ...f, negativeMarking: e.target.checked }))} />
                {t.negativeMarkingLabel}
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
              <Link href="/membership" className="btn btn-primary" onClick={() => setUpgradeModal(null)}>
                <Crown size={15} /> {t.upgradeCta}
              </Link>
            </div>
          </div>
        </div>
      )}

      {authOpen && (
        <div className="modal-backdrop" onClick={() => { setAuthOpen(false); setError(""); }}>
          <div className="modal-card auth-modal" onClick={(e) => e.stopPropagation()}>
            <button className="auth-close icon-button" onClick={() => { setAuthOpen(false); setError(""); }}><X size={20} /></button>
            <div className="auth-brand"><span className="brand-icon"><GraduationCap size={24} /></span></div>
            <h2>{authFlow === "forgot" ? "Reset your password" : authFlow === "reset" ? "Choose a new password" : authTab === "login" ? (lang === "hi" ? "वापस स्वागत है" : "Welcome back") : (lang === "hi" ? "नया खाता बनाएं" : "Create your account")}</h2>
            <p>{authFlow === "forgot" ? "Enter your registered email or mobile number." : authFlow === "reset" ? "Your one-time reset link is ready. Choose a strong new password." : authTab === "login" ? (lang === "hi" ? "अपनी तैयारी जारी रखने के लिए साइन इन करें।" : "Sign in to continue on AllIndiamocktest.") : (lang === "hi" ? "हज़ारों अभ्यर्थियों के साथ जुड़ें।" : "Join thousands of students preparing smarter.")}</p>
            {authFlow === "login" && (
              <>
                <button
                  className="google-button"
                  type="button"
                  onClick={() => {
                    if (!data?.authOptions?.google) {
                      setError("Google sign-in is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env, or use email sign-in.");
                      return;
                    }
                    window.location.assign("/api/auth/google");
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
            {authFlow !== "login" ? (
              <button className="auth-back" onClick={() => { setAuthFlow("login"); setError(""); }}><ChevronLeft size={15} /> Back to sign in</button>
            ) : (
              <>
                <div className="auth-divider">or try a demo account</div>
                <div className="demo-buttons">
                  <button type="button" onClick={() => void activateClientDemoMode()}><UserRound size={17} /> Student demo</button>
                  <button type="button" onClick={() => void run(async () => { await post({ action: "demoLogin", admin: true }); await load(); setAuthOpen(false); setPage("Admin"); setNotice("Welcome to the admin dashboard!"); })}><Shield size={17} /> Admin demo</button>
                </div>
              </>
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
        user={isDemoClient ? null : data.user}
        lang={lang}
        onOpenAuth={() => setAuthOpen(true)}
        onTryDemo={() => void activateClientDemoMode()}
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

function ExamCard({ exam, questions, ctaLabel, questionsUnit, onClick }: { exam: Exam; questions: number; ctaLabel: string; questionsUnit: string; onClick: () => void }) {
  return (
    <div className="exam-card">
      <div className="exam-card-top">
        <span className={`exam-icon ${exam.color}`}><ExamIcon icon={exam.icon} /></span>
        <Link href={`/exams/${exam.slug}`} className="exam-card-arrow" aria-label={`View ${exam.name} details`}><ArrowUpRight size={18} /></Link>
      </div>
      <div className="exam-card-content">
        <span className="exam-category">{exam.category}</span>
        <h3><Link href={`/exams/${exam.slug}`} style={{ color: "inherit" }}>{exam.name}</Link></h3>
        <p>{exam.description}</p>
      </div>
      <div className="exam-card-bottom">
        <span className="tabular-nums"><BookOpen size={15} />{questions} {questionsUnit}</span>
        <button type="button" className="link-button" onClick={onClick}>{ctaLabel} <ArrowRight size={15} /></button>
      </div>
    </div>
  );
}
