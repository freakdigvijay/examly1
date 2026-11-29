"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { AreaChart, Area, BarChart, Bar, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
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
  CircleHelp,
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
  Database,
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
  Trash2,
  Pencil,
  Save,
  Lightbulb,
  Maximize2,
  Newspaper,
  Languages,
  CalendarClock,
  Briefcase,
  ListChecks,
  Share2,
  Crown,
  QrCode,
  Copy,
  ExternalLink,
  FileCheck,
  Award,
  KeyRound,
  Smartphone,
  Upload,
  Lock,
  Brain,
  Wand2,
  Radio,
  BookOpenCheck,
} from "lucide-react";
import { dict, type Lang } from "@/lib/i18n";
import type { ExamDateItem, VacancyRow, SyllabusSection } from "@/db/schema";

type User = {
  id: string;
  name: string;
  email: string;
  mobile: string | null;
  avatar: string | null;
  role: string;
  theme?: "light" | "dark";
  membershipTier?: string;
  membershipExpiresAt?: string | null;
  isAdFree?: boolean;
};

type Exam = {
  id: string;
  name: string;
  slug: string;
  category: string;
  description: string | null;
  icon: string;
  color: string;
  active: boolean;
};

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

type Attempt = {
  id: string;
  examId: string | null;
  title: string;
  mode: string;
  status: string;
  questionIds: string[];
  responses: Record<string, Response>;
  duration: number;
  negativeMarking?: boolean;
  score: number | null;
  maxScore: number | null;
  correct: number | null;
  incorrect: number | null;
  timeSpent: number;
  startedAt: string;
  completedAt: string | null;
};

type MistakeQuestion = Question & {
  examName?: string;
  subjectName?: string;
  topicName?: string;
  wrongCount?: number;
  lastWrongAt?: string;
};

type AiQuota = { used: number; remaining: number; limit: number };

type AiExplanation = {
  steps: string[];
  shortcutTrick: string;
  memoryMnemonic: string;
  commonTrap: string;
};

type AiStudyPlan = {
  headline: string;
  summary: string;
  priorityTopics: Array<{ topic: string; reason: string; dailyMinutes: number; targetAccuracy: number }>;
  weeklySchedule: Array<{ day: string; focus: string; task: string }>;
};

type BookmarkItem = { id: string; questionId: string; note: string | null; collection: string };

type ExamPost = {
  id: string;
  slug: string;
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
  applicationFeeEn?: string | null;
  applicationFeeHi?: string | null;
  ageLimitEn?: string | null;
  ageLimitHi?: string | null;
  selectionProcessEn?: string | null;
  selectionProcessHi?: string | null;
  officialUrl?: string | null;
  statusBadgeEn?: string | null;
  statusBadgeHi?: string | null;
  applyDeadline: string;
  examDateLabel: string;
  importantDates: ExamDateItem[];
  vacancyBreakdown: VacancyRow[];
  syllabus: SyllabusSection[];
  featured: boolean;
  publishedAt: string;
};

type PaymentOrder = {
  id: string;
  orderCode: string;
  planId: string;
  amountInr: number;
  currency: string;
  provider: string;
  gatewaySessionId?: string | null;
  checkoutUrl?: string | null;
  upiIntentUrl: string;
  utrNumber?: string | null;
  settlementState: string;
  status: string;
  createdAt: string;
  paidAt?: string | null;
};

type Data = {
  authOptions?: { google: boolean };
  youpiConfigured?: boolean;
  upiSettings?: {
    upiVpa: string;
    payeeName: string;
    customQrDataUrl: string | null;
    previewQrDataUrl: string;
  };
  aiQuota?: AiQuota;
  dailyCaCount?: number;
  todayTopicCount?: number;
  mockCategoriesUsed?: string[];
  isAdFree?: boolean;
  user: User | null;
  previewUser: User | null;
  exams: Exam[];
  subjects: Subject[];
  topics: Topic[];
  posts: ExamPost[];
  newsletter?: { subscribers: number; subscribed: boolean };
  paymentOrders?: PaymentOrder[];
  attempts: Attempt[];
  bookmarks: BookmarkItem[];
  bookmarkQuestions: Question[];
  mistakeQuestions?: MistakeQuestion[];
  summary: { totalTests: number; totalQuestions: number; accuracy: number; averageScore: number; studyMinutes: number; streak: number };
  admin: { users: number; questions: Question[]; activeUsers: number } | null;
  counts: { questions: number; users: number };
};

const MEMBERSHIP_PLANS = [
  {
    id: "adfree_monthly",
    tier: "monthly",
    nameEn: "Pro Monthly Pass",
    nameHi: "मासिक प्रो पास",
    amountInr: 29,
    durationEn: "30 Days",
    durationHi: "30 दिन",
    descEn: "Zero ads, unlimited TCS iON full-length mocks, AI shortcut explanations & Mistake Notebook for 30 days.",
    descHi: "30 दिनों तक विज्ञापन-मुक्त तैयारी, असीमित TCS iON मॉक टेस्ट, AI समाधान व मिस्टेक नोटबुक।",
    popular: false,
  },
  {
    id: "adfree_halfyearly",
    tier: "halfyearly",
    nameEn: "Pro 6-Month Pass",
    nameHi: "6-माह प्रो पास",
    amountInr: 179,
    durationEn: "6 Months",
    durationHi: "6 माह",
    descEn: "6 months of unlimited mocks, Custom AI Weak-Topic Quiz Generator, percentile analytics & AI Study Plan.",
    descHi: "6 महीनों के लिए सभी मॉक टेस्ट, कस्टम AI क्विज़ जनरेटर, पर्सेंटाइल विश्लेषण व AI स्टडी प्लान।",
    popular: false,
  },
  {
    id: "adfree_yearly",
    tier: "yearly",
    nameEn: "Pro Annual Pass",
    nameHi: "वार्षिक प्रो पास",
    amountInr: 299,
    durationEn: "1 Year",
    durationHi: "1 वर्ष",
    descEn: "Best value for 1 full year across SSC, Banking, Railways, UPSC & State PSC with AI mentor & ad-free prep.",
    descHi: "पूरे 1 वर्ष के लिए SSC, बैंकिंग, रेलवे, UPSC व राज्य परीक्षाओं हेतु सर्वश्रेष्ठ प्लान।",
    popular: true,
  },
] as const;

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

export default function ExamlyApp({
  initialData,
  initialPage = "Overview",
  initialExamSlug,
  initialPostSlug,
}: {
  initialData?: Data;
  initialPage?: string;
  initialExamSlug?: string;
  initialPostSlug?: string;
}) {
  const [data, setData] = useState<Data | null>(() => initialData ?? null);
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
  const [config, setConfig] = useState({ examId: "", subjectIds: [] as string[], topicIds: [] as string[], count: 10, difficulty: "Mixed", duration: 20, mode: "practice", source: "all", order: "random", language: "Bilingual", includeBookmarked: false, negativeMarking: true });
  const [testBilingual, setTestBilingual] = useState(true);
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
  const [result, setResult] = useState<{ attempt: Attempt; questions: Question[]; negativePenalty?: number } | null>(null);

  // Freemium vs Paid Role & Retention States
  const [rolePreview, setRolePreview] = useState<"auto" | "FREE_USER" | "PAID_MEMBER">("auto");
  const [upgradeModal, setUpgradeModal] = useState<{ feature: string; benefit: string } | null>(null);
  const [weeklyWindowOpen, setWeeklyWindowOpen] = useState(true);
  const [localTopicDelta, setLocalTopicDelta] = useState(0);
  const [localMockCats, setLocalMockCats] = useState<string[]>([]);

  // AI Mentor states (Explain, Weak-Topic Quiz, Study Plan)
  const [aiQuotaOverride, setAiQuotaOverride] = useState<AiQuota | null>(null);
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
  const [adminForm, setAdminForm] = useState({ name: "", category: "SSC Exams", description: "", examId: "", subjectId: "", text: "", textHi: "", options: ["", "", "", ""], optionsHi: ["", "", "", ""], correctAnswer: 0, explanation: "", explanationHi: "", difficulty: "Medium", topicId: "", marks: 1, negativeMarks: 0, id: "" });
  const [postForm, setPostForm] = useState({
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
  const [selectedPost, setSelectedPost] = useState<ExamPost | null>(() => {
    if (initialPostSlug && initialData?.posts) {
      return initialData.posts.find((p) => p.slug === initialPostSlug || p.id === initialPostSlug) ?? null;
    }
    return null;
  });
  const [bilingualReader, setBilingualReader] = useState(false);
  const [newsletterEmail, setNewsletterEmail] = useState(() => initialData?.user?.email ?? "");
  const [newsletterLang, setNewsletterLang] = useState<"en" | "hi" | "both">("both");
  const [subscribedLocal, setSubscribedLocal] = useState(false);

  // YouPI-PG UPI Checkout state
  const [youpiCheckout, setYoupiCheckout] = useState<{
    order: PaymentOrder;
    qrDataUrl: string;
    upiIntentUrl: string;
    checkoutUrl: string | null;
    vpa: string;
    gatewayMode: "external" | "standalone";
  } | null>(null);
  const [utrInput, setUtrInput] = useState("");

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
        if (j.upiSettings) {
          setUpiForm({
            upiVpa: j.upiSettings.upiVpa || "allindiamocktest@upi",
            payeeName: j.upiSettings.payeeName || "AllIndiamocktest",
            customQrDataUrl: j.upiSettings.customQrDataUrl || "",
          });
        }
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
          const matched = j.posts.find((p: ExamPost) => p.id === sharedPostId || p.slug === sharedPostId);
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
      if (!initialData?.user && savedDark === "true") setDark(true);
      const savedLang = readStorage("examly-lang");
      if (savedLang === "hi" || savedLang === "en") setLang(savedLang);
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
      const hasQueryAction = Boolean(window.location.search);
      if (!initialData || hasQueryAction) {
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
  }, [initialData, load]);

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
    try { await fn(); }
    catch (e) { setError(e instanceof Error ? e.message : "Something went wrong"); }
    finally { setBusy(false); }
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
    if (p !== "Exam Updates") setSelectedPost(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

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

  const launchAttemptSession = (attempt: Attempt, qs: Question[], useNeg: boolean) => {
    setActiveAttempt(attempt);
    setTestQuestions(qs);
    setResponses({});
    setQuestionIndex(0);
    setActiveNegativeMarking(useNeg);
    setVisitedIds(qs[0]?.id ? { [qs[0].id]: true } : {});
    setSecondsLeft(attempt.duration * 60);
    const totalSec = Math.max(0, attempt.duration * 60);
    const countsBySub: Record<string, number> = {};
    for (const q of qs) countsBySub[q.subjectId] = (countsBySub[q.subjectId] || 0) + 1;
    const secMap: Record<string, number> = {};
    if (totalSec > 0 && qs.length > 0) {
      for (const [sid, cnt] of Object.entries(countsBySub)) {
        secMap[sid] = Math.max(60, Math.round((cnt / qs.length) * totalSec));
      }
    }
    setSectionSecondsLeft(secMap);
    setActiveSectionId(qs[0]?.subjectId ?? "");
    setConfigOpen(false);
    setAiQuizOpen(false);
  };

  const jumpToQuestion = (idx: number) => {
    if (idx < 0 || idx >= testQuestions.length) return;
    const target = testQuestions[idx];
    setQuestionIndex(idx);
    if (target) {
      setVisitedIds(prev => (prev[target.id] ? prev : { ...prev, [target.id]: true }));
      setActiveSectionId(target.subjectId);
    }
  };

  const openConfig = (examId = "", mode = "practice", source = "all") => {
    if (!requireLogin()) return;
    if (!isPaidMember && source === "incorrect") {
      openUpgradeModal(
        lang === "hi" ? "मिस्टेक नोटबुक और गलत प्रश्न री-अटेम्प्ट" : "Re-attempt Wrong Questions Only",
        lang === "hi" ? "केवल गलत हुए प्रश्नों का एक-क्लिक पुनः अभ्यास प्रो सदस्यों के लिए है।" : "Instantly re-practice all your wrong questions in one focused drill with Pro Membership (from ₹29/month)."
      );
      return;
    }
    const targetExamId = examId || config.examId || data?.exams[0]?.id || "";
    const targetExam = data?.exams.find(e => e.id === targetExamId);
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
    const maxCount = !isPaidMember && mode !== "mock" ? Math.min(remainingTopicQuota, 10) : mode === "mock" ? 25 : 10;
    setConfig(c => ({
      ...c,
      examId: targetExamId,
      subjectIds: [],
      topicIds: [],
      mode,
      source,
      count: source === "bookmarked" || source === "incorrect" ? Math.min(10, maxCount || 10) : mode === "mock" ? 25 : Math.max(5, maxCount),
      duration: mode === "mock" ? 45 : mode === "speed" ? 10 : 20,
      language: lang === "hi" ? "Hindi" : "Bilingual",
      negativeMarking: mode === "mock",
    }));
    setConfigOpen(true);
  };

  const startDailyCAQuiz = async () => {
    if (!requireLogin()) return;
    await run(async () => {
      const j = await post({ action: "startDailyCA" });
      setTestBilingual(true);
      launchAttemptSession(j.attempt, j.questions, false);
    });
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
      const j = await post({ action: "startWeeklyMock", negativeMarking: true });
      setTestBilingual(true);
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
      const j = await post({ action: "startWrongQuestions", questionIds });
      setTestBilingual(true);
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
    setAiExplainLoading(prev => ({ ...prev, [questionId]: true }));
    setError("");
    try {
      const r = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "explain", questionId, lang, previewPaid: isPaidMember }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Unable to generate AI explanation.");
      setAiExplanations(prev => ({ ...prev, [questionId]: j.insight }));
      if (j.quota) setAiQuotaOverride(j.quota);
    } catch (e) {
      setError(e instanceof Error ? e.message : "AI explanation failed.");
    } finally {
      setAiExplainLoading(prev => ({ ...prev, [questionId]: false }));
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
      const r = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "generateQuiz", ...aiQuizForm, previewPaid: isPaidMember }),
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
      const weakTopicList = Array.from(new Set((data?.mistakeQuestions ?? []).map(m => m.topicName || m.subjectName).filter(Boolean))) as string[];
      const recentMistakes = (data?.mistakeQuestions ?? []).slice(0, 5).map(m => m.text.slice(0, 90));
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
      setYoupiCheckout(j);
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

  const submitTest = useCallback(async () => {
    if (!activeAttempt || busy) return;
    setConfirmSubmit(false);
    setBusy(true);
    try {
      const j = await post({ action: "submit", attemptId: activeAttempt.id, responses, negativeMarking: activeNegativeMarking });
      if (activeAttempt.mode === "practice" || activeAttempt.mode === "speed") {
        const nextDelta = localTopicDelta + activeAttempt.questionIds.length;
        setLocalTopicDelta(nextDelta);
        writeStorage(`aimt-topic-delta-${new Date().toISOString().slice(0, 10)}`, String(nextDelta));
      }
      if (activeAttempt.mode === "mock" && activeAttempt.examId) {
        const exCat = data?.exams.find(e => e.id === activeAttempt.examId)?.category;
        if (exCat) {
          const updatedCats = Array.from(new Set([...localMockCats, exCat]));
          setLocalMockCats(updatedCats);
          writeStorage("aimt-mock-cats", JSON.stringify(updatedCats));
        }
      }
      setResult(j);
      setActiveAttempt(null);
      setPage("Results");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Submission failed");
    } finally {
      setBusy(false);
    }
  }, [activeAttempt, responses, activeNegativeMarking, busy, load, localTopicDelta, localMockCats, data?.exams]);

  useEffect(() => {
    if (!activeAttempt || activeAttempt.duration === 0) return;
    timerRef.current = setInterval(() => {
      setSecondsLeft(s => Math.max(0, s - 1));
      if (activeSectionId) {
        setSectionSecondsLeft(prev => ({
          ...prev,
          [activeSectionId]: Math.max(0, (prev[activeSectionId] ?? 0) - 1),
        }));
      }
    }, 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [activeAttempt, activeSectionId]);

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
      if (e.key === "ArrowRight" && questionIndex < testQuestions.length - 1) {
        const nextIdx = questionIndex + 1;
        setQuestionIndex(nextIdx);
        const qNext = testQuestions[nextIdx];
        if (qNext) {
          setVisitedIds(prev => ({ ...prev, [qNext.id]: true }));
          setActiveSectionId(qNext.subjectId);
        }
      }
      if (e.key === "ArrowLeft" && questionIndex > 0) {
        const prevIdx = questionIndex - 1;
        setQuestionIndex(prevIdx);
        const qPrev = testQuestions[prevIdx];
        if (qPrev) {
          setVisitedIds(prev => ({ ...prev, [qPrev.id]: true }));
          setActiveSectionId(qPrev.subjectId);
        }
      }
      const option = Number(e.key) - 1;
      const q = testQuestions[questionIndex];
      if (q && option >= 0 && option < q.options.length) setResponses(prev => ({ ...prev, [q.id]: { ...(prev[q.id] || { review: false, time: 0 }), selected: [option] } }));
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [activeAttempt, confirmSubmit, questionIndex, testQuestions]);

  const allExams = data?.exams.filter(e => e.active) ?? [];
  const matchedExamDetail = initialExamSlug ? allExams.find(e => e.slug === initialExamSlug) : undefined;
  const selectedExamSubjects = data?.subjects.filter(s => s.examId === config.examId) ?? [];
  const selectedTopics = data?.topics.filter(tp => config.subjectIds.length ? config.subjectIds.includes(tp.subjectId) : selectedExamSubjects.some(s => s.id === tp.subjectId)) ?? [];
  const filteredExams = allExams.filter(e => `${e.name} ${e.category}`.toLowerCase().includes(search.toLowerCase()));
  const completed = data?.attempts.filter(a => a.status === "completed") ?? [];
  const displayUser = data?.user ?? data?.previewUser;
  const chartData = [...completed].slice(0, 7).reverse().map((a, i) => ({ name: new Date(a.startedAt).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-US", { weekday: "short" }), score: Math.round((a.score ?? 0) / Math.max(1, a.maxScore ?? 1) * 100), tests: i + 1 }));
  const chartShown = chartData.length ? chartData : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(name => ({ name, score: 0, tests: 0 }));
  const subjectChart = [
    { en: "Quantitative", hi: "गणित (Quant)", val: 76, topper: 88 },
    { en: "Reasoning", hi: "तर्कशक्ति", val: 85, topper: 92 },
    { en: "English", hi: "अंग्रेजी", val: 68, topper: 84 },
    { en: "General Awareness", hi: "सामान्य ज्ञान", val: 72, topper: 81 },
  ].map(s => ({ name: lang === "hi" ? s.hi : s.en, score: completed.length ? s.val : 0, topper: s.topper }));
  const stats = data?.summary;
  const simulatedPercentile = Math.min(99.8, Math.max(52.4, Number(((stats?.accuracy ?? 65) * 0.58 + (stats?.averageScore ?? 60) * 0.36 + Math.min(8, (stats?.totalTests ?? 0) * 0.8)).toFixed(1))));
  const simulatedAir = Math.max(120, Math.round(((100 - simulatedPercentile) / 100) * 100000));
  const topperSpeedCompare = [
    { metric: lang === "hi" ? "गणित" : "Quant", youSec: completed.length ? 48 : 0, topperSec: 34 },
    { metric: lang === "hi" ? "रीजनिंग" : "Reasoning", youSec: completed.length ? 36 : 0, topperSec: 27 },
    { metric: lang === "hi" ? "अंग्रेजी" : "English", youSec: completed.length ? 29 : 0, topperSec: 21 },
    { metric: lang === "hi" ? "सामान्य ज्ञान" : "GK / CA", youSec: completed.length ? 22 : 0, topperSec: 15 },
  ];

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
    const q = testQuestions[questionIndex];
    const answeredCount = testQuestions.filter(item => (responses[item.id]?.selected.length ?? 0) > 0).length;
    const markedCount = testQuestions.filter(item => responses[item.id]?.review).length;
    const notVisitedCount = testQuestions.filter(item => !visitedIds[item.id] && !(responses[item.id]?.selected.length) && !responses[item.id]?.review).length;
    const notAnsweredCount = Math.max(0, testQuestions.length - answeredCount - notVisitedCount);

    const uniqueSubjectIds = Array.from(new Set(testQuestions.map(item => item.subjectId)));
    const examSections = uniqueSubjectIds.map((sid, idx) => ({
      id: sid,
      name: data.subjects.find(s => s.id === sid)?.name || `Section ${idx + 1}`,
      firstIndex: testQuestions.findIndex(item => item.subjectId === sid),
      total: testQuestions.filter(item => item.subjectId === sid).length,
      answered: testQuestions.filter(item => item.subjectId === sid && (responses[item.id]?.selected.length ?? 0) > 0).length,
    }));

    return (
      <div className={`exam-screen ${dark ? "dark" : ""}`}>
        <header className="exam-header">
          <div className="exam-brand">
            <span className="brand-icon"><GraduationCap size={20} /></span>
            <span>allindiamocktest<span className="brand-dot">.</span></span>
            <span className="exam-header-divider" />
            <span className="exam-title">{activeAttempt.title}</span>
          </div>
          <div className="exam-header-right">
            <button
              type="button"
              className={`btn btn-sm ${activeNegativeMarking ? "btn-outline" : "btn-outline"}`}
              onClick={() => setActiveNegativeMarking(n => !n)}
              title="Toggle -0.25 negative marking"
            >
              <SlidersHorizontal size={13} />
              {activeNegativeMarking ? (lang === "hi" ? "निगेटिव: -0.25" : "Neg: -0.25") : (lang === "hi" ? "निगेटिव: बंद" : "Neg: Off")}
            </button>
            <div className="lang-switch" role="group" aria-label="Language toggle">
              <button type="button" className={lang === "en" ? "active" : ""} onClick={() => switchLang("en")}>EN</button>
              <button type="button" className={lang === "hi" ? "active" : ""} onClick={() => switchLang("hi")}>हिंदी</button>
            </div>
            <button type="button" className={`btn btn-sm ${testBilingual ? "btn-primary" : "btn-outline"}`} onClick={() => setTestBilingual(b => !b)} title="Toggle bilingual view">
              <Languages size={14} /> {lang === "hi" ? "द्विभाषी" : "EN+HI"}
            </button>
            <span className="exam-progress-label tabular-nums">{t.questionOf} {questionIndex + 1} {t.of} {testQuestions.length}</span>
            {activeAttempt.duration > 0 && (
              <div className={`exam-timer tabular-nums ${secondsLeft < 60 ? "urgent" : ""}`}>
                <Clock3 size={17} />
                {String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:{String(secondsLeft % 60).padStart(2, "0")}
              </div>
            )}
            <button className="icon-button fullscreen-button" title="Toggle full screen" onClick={() => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()}><Maximize2 size={19} /></button>
            <button className="btn btn-primary btn-sm" onClick={() => setConfirmSubmit(true)}>{t.submitTest}</button>
          </div>
        </header>

        {examSections.length > 0 && (
          <div className="tcs-sections-bar">
            <div className="tcs-sections-inner">
              <span className="tcs-bar-label">{lang === "hi" ? "सेक्शन:" : "Sections:"}</span>
              <div className="tcs-section-tabs">
                {examSections.map(sec => {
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
                    setVisitedIds(prev => ({ ...prev, [q.id]: true }));
                    setResponses(prev => {
                      const r = prev[q.id] || { selected: [], review: false, time: 0 };
                      const selected = q.type === "multiple" ? (r.selected.includes(i) ? r.selected.filter(x => x !== i) : [...r.selected, i]) : [i];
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
              <button className={`text-action ${responses[q.id]?.review ? "marked" : ""}`} onClick={() => setResponses(prev => ({ ...prev, [q.id]: { ...(prev[q.id] || { selected: [], time: 0 }), review: !prev[q.id]?.review } }))}>
                <Flag size={16} />{responses[q.id]?.review ? t.markedReview : t.markReview}
              </button>
              <button className="text-action" onClick={() => setResponses(prev => ({ ...prev, [q.id]: { ...(prev[q.id] || { review: false, time: 0 }), selected: [] } }))}>
                <RotateCcw size={15} />{t.clearResponse}
              </button>
            </div>
            <div className="exam-nav">
              <button className="btn btn-outline" disabled={questionIndex === 0} onClick={() => jumpToQuestion(questionIndex - 1)}><ChevronLeft size={17} /> {t.previous}</button>
              <span>{t.autoSaved}</span>
              <button className="btn btn-primary" onClick={() => questionIndex === testQuestions.length - 1 ? setConfirmSubmit(true) : jumpToQuestion(questionIndex + 1)}>
                {questionIndex === testQuestions.length - 1 ? t.finishTest : t.saveNext}<ArrowRight size={17} />
              </button>
            </div>
          </main>
          <aside className="palette-panel">
            <div className="palette-heading"><h3>{t.questionPalette}</h3><p>TCS iON Exam Palette</p></div>
            <div className="palette-stats tcs-stats tabular-nums">
              <div><strong>{answeredCount}</strong><span>{t.answered}</span></div>
              <div><strong>{notAnsweredCount}</strong><span>{t.notAnswered}</span></div>
              <div><strong>{markedCount}</strong><span>{t.forReview}</span></div>
              <div><strong>{notVisitedCount}</strong><span>{t.notVisited}</span></div>
            </div>
            <div className="palette-grid">
              {testQuestions.map((item, i) => {
                const resp = responses[item.id];
                const hasAns = (resp?.selected.length ?? 0) > 0;
                const isMarked = Boolean(resp?.review);
                const isVisited = Boolean(visitedIds[item.id]);
                const stateClass = hasAns && isMarked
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
        {confirmSubmit && (
          <div className="modal-backdrop">
            <div className="modal-card confirm-modal">
              <div className="modal-icon orange"><AlertCircle size={25} /></div>
              <h2>{t.submitTitle}</h2>
              <p>{lang === "hi" ? `आपने ${testQuestions.length} में से ${answeredCount} प्रश्नों के उत्तर दिए हैं। ${testQuestions.length - answeredCount} प्रश्न अनुत्तरित हैं।` : `You've answered ${answeredCount} of ${testQuestions.length} questions. ${testQuestions.length - answeredCount} questions are still unanswered.`}</p>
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
          <Link href="/" className="brand"><span className="brand-icon"><GraduationCap size={20} strokeWidth={2.5} /></span><span>allindiamocktest<span className="brand-dot">.</span></span></Link>
          <button className="mobile-close icon-button" onClick={() => setMobileOpen(false)}><X size={20} /></button>
        </div>
        <div className="sidebar-scroll">
          <div className="nav-caption">{t.workspace}</div>
          <nav className="side-nav">
            {nav.map(({ key, href, icon: Icon }) => {
              const isActive = page === key || (page === "Results" && key === "My Tests");
              const content = (
                <>
                  <Icon size={18} strokeWidth={1.9} />
                  <span>{t.nav[key]}</span>
                  {key === "Bookmarks" && data.bookmarks.length > 0 && <span className="nav-count tabular-nums">{data.bookmarks.length}</span>}
                  {key === "Mistake Notebook" && (data.mistakeQuestions?.length ?? 0) > 0 && <span className="nav-count tabular-nums">{data.mistakeQuestions!.length}</span>}
                  {key === "Exam Updates" && allPosts.length > 0 && <span className="nav-count tabular-nums">{allPosts.length}</span>}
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
          <button type="button" role="switch" aria-checked={dark} className="theme-toggle" onClick={toggleDark}>
            {dark ? <Sun size={18} /> : <Moon size={18} />}
            <span>{dark ? t.lightMode : t.darkMode}</span>
            <span className="theme-switch"><i /></span>
          </button>
          <div className="sidebar-user" onClick={() => data.user ? go("Settings") : setAuthOpen(true)}>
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
            <button className="mobile-menu icon-button" onClick={() => setMobileOpen(true)}><Menu size={23} /></button>
            <div className="breadcrumb">{t.breadcrumbWorkspace} <ChevronRight size={14} /> <strong>{currentNavLabel}</strong></div>
          </div>
          <div className="topbar-right">
            <div className="role-toggle" role="group" aria-label="Developer role view switch">
              <span className="role-toggle-label">VIEW:</span>
              <button type="button" className={!isPaidMember ? "active free" : ""} onClick={() => setRoleState("FREE_USER")}>FREE_USER</button>
              <button type="button" className={isPaidMember ? "active paid" : ""} onClick={() => setRoleState("PAID_MEMBER")}>PAID_MEMBER</button>
            </div>
            <div className="top-search">
              <Search size={18} />
              <input placeholder={t.searchPlaceholder} value={search} onChange={e => { setSearch(e.target.value); if (e.target.value && page !== "Explore Exams" && page !== "Exam Updates") setPage("Explore Exams"); }} />
              <kbd>⌘ K</kbd>
            </div>
            <div className="lang-switch" role="group" aria-label="Display language">
              <button type="button" className={lang === "en" ? "active" : ""} onClick={() => switchLang("en")}>EN</button>
              <button type="button" className={lang === "hi" ? "active" : ""} onClick={() => switchLang("hi")}>हिंदी</button>
            </div>
            {!isAdFree && (
              <Link href="/membership" className="btn btn-outline btn-sm">
                <Crown size={14} /> {t.removeAdsCta}
              </Link>
            )}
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

              {/* Live All-India Weekly Mock Banner */}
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
                    onClick={() => setWeeklyWindowOpen(w => !w)}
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

              {/* Daily Current Affairs Quiz + Custom AI Quiz Row */}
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
                    onClick={() => isPaidMember ? setAiQuizOpen(true) : openUpgradeModal(t.aiQuizTitle, "Dynamically generate 10–25 exam-level MCQs for any weak topic using Gemini AI.")}
                  >
                    {isPaidMember ? <Sparkles size={14} /> : <Lock size={14} />}
                    {isPaidMember ? (lang === "hi" ? "AI क्विज़ जनरेट करें" : "Build AI Weak-Topic Quiz") : (lang === "hi" ? "Pro से अनलॉक करें" : "Unlock with Pro")}
                  </button>
                </section>
              </div>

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
                    <div className="goal-ring" style={{ background: `conic-gradient(#4968ef ${Math.min(100, Math.round((todayTopicUsed / 25) * 100))}%, #eef1f7 0)` }}>
                      <div><strong className="tabular-nums">{Math.min(25, todayTopicUsed)}<small>/25</small></strong><span>{t.questionsUnit} today</span></div>
                    </div>
                  </div>
                  <div className="goal-bottom"><div><span className="flame-emoji">🔥</span><strong className="tabular-nums">{stats?.streak ?? 0} {t.dayStreak}</strong></div><p>{!isPaidMember ? `${remainingTopicQuota}/25 free practice Qs left today` : t.streakMessage}</p></div>
                  <button className="goal-link" onClick={() => openConfig()}>{t.continuePracticing} <ArrowRight size={16} /></button>
                </section>
              </div>

              <section className="section-block">
                <div className="section-title">
                  <div><h2>{t.explorePopular}</h2><p>{t.explorePopularSub}</p></div>
                  <Link href="/exams" className="link-button">{t.viewAllExams} <ArrowRight size={17} /></Link>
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
                          <div className="recent-score"><strong className="tabular-nums">{Math.round((a.score ?? 0) / Math.max(1, a.maxScore ?? 1) * 100)}%</strong><span>{t.score}</span></div>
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

              {/* Tayari24-Inspired Quick Summary Boards */}
              <section className="tayari-boards" aria-label="Latest Sarkari job boards">
                {[
                  { key: "latest_jobs", title: t.filterLatestJobs, icon: Briefcase, items: allPosts.filter(p => p.category === "latest_jobs") },
                  { key: "admit_card", title: t.filterAdmitCard, icon: FileCheck, items: allPosts.filter(p => p.category === "admit_card") },
                  { key: "result", title: t.filterResult, icon: Award, items: allPosts.filter(p => p.category === "result") },
                  { key: "answer_key", title: `${t.filterAnswerKey} & ${t.filterSyllabus}`, icon: KeyRound, items: allPosts.filter(p => p.category === "answer_key" || p.category === "syllabus") },
                ].map(board => (
                  <div className="tayari-board" key={board.key}>
                    <div className="tayari-board-head">
                      <h3><board.icon size={14} /> {board.title}</h3>
                      <span className="tabular-nums">{board.items.length}</span>
                    </div>
                    <div className="tayari-board-list">
                      {board.items.slice(0, 4).map(p => (
                        <Link key={p.id} href={`/latest-job-updates/${p.slug}`} className="tayari-board-link">
                          <span>
                            {lang === "hi" ? p.titleHi.slice(0, 54) : p.titleEn.slice(0, 54)}…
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
                  onSubmit={e => {
                    e.preventDefault();
                    run(async () => {
                      await post({ action: "subscribeNewsletter", email: newsletterEmail, language: newsletterLang });
                      setSubscribedLocal(true);
                      await load();
                      setNotice(lang === "hi" ? "न्यूज़लेटर सदस्यता सफल रही!" : "Subscribed to bilingual job alerts!");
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
                  <div className="newsletter-meta tabular-nums">
                    <Users size={13} />
                    <span>{1420 + (data.newsletter?.subscribers ?? 0)} {t.subscribersCountSuffix}</span>
                  </div>
                </form>
              </section>

              <div className="updates-toolbar">
                <div className="updates-tabs">
                  <button className={`updates-tab ${postFilter === "all" ? "active" : ""}`} onClick={() => setPostFilter("all")}>{t.filterAll}</button>
                  <button className={`updates-tab ${postFilter === "latest_jobs" ? "active" : ""}`} onClick={() => setPostFilter("latest_jobs")}>{t.filterLatestJobs}</button>
                  <button className={`updates-tab ${postFilter === "admit_card" ? "active" : ""}`} onClick={() => setPostFilter("admit_card")}>{t.filterAdmitCard}</button>
                  <button className={`updates-tab ${postFilter === "result" ? "active" : ""}`} onClick={() => setPostFilter("result")}>{t.filterResult}</button>
                  <button className={`updates-tab ${postFilter === "answer_key" ? "active" : ""}`} onClick={() => setPostFilter("answer_key")}>{t.filterAnswerKey}</button>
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
                    const statusLabel = lang === "hi" ? p.statusBadgeHi : p.statusBadgeEn;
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
                          <div className="update-meta-item"><small>{t.examDateLabel}</small><strong>{p.examDateLabel}</strong></div>
                        </div>
                        <div className="update-card-footer">
                          <Link href={`/latest-job-updates/${p.slug}`} className="btn btn-primary btn-sm">
                            {t.readFullGuide} <ArrowRight size={14} />
                          </Link>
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
                <Link href="/latest-job-updates" className="btn btn-outline btn-sm" onClick={() => setSelectedPost(null)}>
                  <ChevronLeft size={16} /> {t.backToUpdates}
                </Link>
                <div className="heading-actions">
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => void sharePost(selectedPost)}>
                    <Share2 size={14} /> {t.sharePost}
                  </button>
                  <button type="button" className={`btn btn-sm ${bilingualReader ? "btn-primary" : "btn-outline"}`} onClick={() => setBilingualReader(b => !b)}>
                    <Languages size={15} /> {t.bilingualMode}
                  </button>
                  {selectedPost.officialUrl && selectedPost.officialUrl.startsWith("https://") && (
                    <a href={selectedPost.officialUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">
                      <ExternalLink size={14} /> {t.officialPortalBtn}
                    </a>
                  )}
                  {selectedPost.examId && (
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => openConfig(selectedPost.examId ?? "")}>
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
                  <div className="update-meta-item"><small>{t.eligibilityLabel}</small><strong>{lang === "hi" ? selectedPost.eligibilityHi : selectedPost.eligibilityEn}</strong></div>
                </div>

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
                      <div className="article-fact-box">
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
            </div>
          )}

          {page === "Explore Exams" && (
            <>
              <PageHeading eyebrow={t.exploreEyebrow} title={matchedExamDetail ? `${matchedExamDetail.name} — ${matchedExamDetail.category}` : t.exploreTitle} desc={matchedExamDetail?.description || t.exploreDesc} action={<button className="btn btn-primary" onClick={() => openConfig(matchedExamDetail?.id || "")}><Plus size={17} /> {t.customTest}</button>} />

              {matchedExamDetail && (
                <section className="card exam-detail-banner">
                  <div className="exam-detail-copy">
                    <span className="eyebrow">{matchedExamDetail.category}</span>
                    <h2>{matchedExamDetail.name}</h2>
                    <p>{matchedExamDetail.description}</p>
                    <div className="exam-detail-subjects">
                      {data.subjects.filter(s => s.examId === matchedExamDetail.id).map(s => (
                        <span key={s.id}><BookOpen size={13} /> {s.name}</span>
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
                <div className="explore-search"><Search size={19} /><input placeholder={t.exploreSearch} value={search} onChange={e => setSearch(e.target.value)} /></div>
                <span className="tabular-nums"><Filter size={17} /> {filteredExams.length} {t.examinationsCount}</span>
              </div>
              {[...new Set(filteredExams.map(e => e.category))].map(category => {
                const catUsed = mockCategoriesUsed.includes(category);
                const catExam = filteredExams.find(e => e.category === category);
                return (
                  <section className="section-block" key={category}>
                    <div className="section-title">
                      <div><h2>{category}</h2><p>{t.explorePopularSub}</p></div>
                    </div>
                    <div className="exam-card-grid explore-grid">
                      {filteredExams.filter(e => e.category === category).map(e => (
                        <ExamCard key={e.id} exam={e} ctaLabel={t.startPractice} questionsUnit={t.questionsUnit} questions={data.admin?.questions.filter(q => q.examId === e.id).length ?? Math.round(data.counts.questions / Math.max(1, data.exams.length))} onClick={() => openConfig(e.id)} />
                      ))}
                    </div>
                    {catExam && (
                      <div className="mock-series-grid">
                        {[
                          { num: 1, title: `${category} Mock Test #1`, sub: catUsed && !isPaidMember ? "Free Diagnostic Used" : "Free Diagnostic Mock (1/Category)", locked: !isPaidMember && catUsed },
                          { num: 2, title: `${category} Mock Test #2 (Tier-II Level)`, sub: "TCS iON Sectional Timers + AI Tricks", locked: !isPaidMember },
                          { num: 3, title: `${category} Mock Test #3 (PYQ Pattern)`, sub: "All-India Percentile + Mistake Capture", locked: !isPaidMember },
                        ].map(m => (
                          <button
                            key={m.num}
                            type="button"
                            className={`mock-series-card ${m.locked ? "locked" : ""}`}
                            onClick={() => m.locked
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
                      onClick={() => isPaidMember ? setAiQuizOpen(true) : openUpgradeModal(t.aiQuizTitle, "Build a custom 10–25 MCQ timed quiz on any weak topic using Gemini AI.")}
                    >
                      {isPaidMember ? <Wand2 size={16} /> : <Lock size={15} />} {t.aiQuizTitle}
                    </button>
                  </div>
                </div>
                <div className="hero-decoration"><div className="hero-circle circle-one" /><div className="hero-circle circle-two" /><div className="hero-paper"><div className="paper-dot" /><div className="paper-lines"><i /><i /><i /></div><div className="paper-check"><Check size={26} /></div></div></div>
              </div>
              <div className="section-title"><div><h2>{t.chooseMode}</h2><p>{t.chooseModeSub}</p></div></div>
              <div className="mode-grid">
                {modes.map(m => {
                  const locked = !isPaidMember && m.name === "Incorrect Questions";
                  return (
                    <button
                      className="mode-card"
                      key={m.name}
                      onClick={() => {
                        if (m.name === "Daily Quiz") { void startDailyCAQuiz(); return; }
                        if (m.name === "Incorrect Questions") { void startWrongQuestionsDrill(); return; }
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
            </>
          )}

          {page === "Membership" && (
            <>
              <PageHeading
                eyebrow={t.membershipEyebrow}
                title={t.membershipTitle}
                desc={t.membershipDesc}
                action={
                  <div className="heading-actions">
                    {data.user?.role === "admin" && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => {
                          setPage("Admin");
                          setAdminTab("UPI & QR Settings");
                        }}
                      >
                        <QrCode size={14} /> Edit UPI ID &amp; QR
                      </button>
                    )}
                    <span className="tag info"><QrCode size={13} /> {t.youpiBadge}</span>
                  </div>
                }
              />

              {isAdFree && (
                <section className="card membership-active-card">
                  <div className="membership-active-left">
                    <span className="tiny-icon green"><Crown size={20} /></span>
                    <div>
                      <h2>{t.adFreeActiveTitle}</h2>
                      <p>
                        {t.adFreeActiveDesc}
                        {data.user?.membershipExpiresAt ? ` (${lang === "hi" ? "मान्य तक" : "Valid until"}: ${fmtDate(data.user.membershipExpiresAt, lang)})` : ""}
                      </p>
                    </div>
                  </div>
                  <span className="tag success">{(data.user?.membershipTier || "PRO").toUpperCase()} ACTIVE</span>
                </section>
              )}

              <div className="plan-grid">
                {MEMBERSHIP_PLANS.map(plan => (
                  <div className={`card plan-card ${plan.popular ? "recommended" : ""}`} key={plan.id}>
                    <span className="plan-kicker">{plan.popular ? (lang === "hi" ? "सबसे लोकप्रिय" : "Most Popular") : (lang === "hi" ? plan.durationHi : plan.durationEn)}</span>
                    <h3>{lang === "hi" ? plan.nameHi : plan.nameEn}</h3>
                    <div className="plan-price tabular-nums">
                      ₹{plan.amountInr} <small>/ {lang === "hi" ? plan.durationHi : plan.durationEn}</small>
                    </div>
                    <p className="plan-desc">{lang === "hi" ? plan.descHi : plan.descEn}</p>
                    <button type="button" className={`btn ${plan.popular ? "btn-primary" : "btn-outline"}`} disabled={busy} onClick={() => void startYoupiCheckout(plan.id)}>
                      <QrCode size={16} /> {t.payViaYoupi}
                    </button>
                  </div>
                ))}
              </div>

              {youpiCheckout && (
                <section className="card youpi-panel" aria-label="YouPI-PG UPI Checkout">
                  <div className="youpi-qr-box">
                    <img src={youpiCheckout.qrDataUrl} alt="YouPI-PG UPI QR Code" width={196} height={196} />
                    <span>{t.scanQrHint}</span>
                    <strong className="tabular-nums">₹{youpiCheckout.order.amountInr} INR · 0% Fee</strong>
                  </div>
                  <div className="youpi-details">
                    <h3>{lang === "hi" ? "YouPI-PG शून्य-शुल्क UPI भुगतान" : "YouPI-PG Zero-Fee UPI Checkout"}</h3>
                    <p>
                      Order <strong className="tabular-nums">{youpiCheckout.order.orderCode}</strong> · {lang === "hi" ? "स्कैन करें या नीचे UPI ऐप बटन से भुगतान करें और 12-अंकों का UTR दर्ज करें।" : "Scan the QR or tap Pay with UPI App, then submit your 12-digit UTR to unlock Ad-Free access."}
                    </p>
                    <div className="youpi-vpa-row">
                      <span>{t.upiVpaLabel}:</span>
                      <code>{youpiCheckout.vpa}</code>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => {
                          navigator.clipboard?.writeText(youpiCheckout.vpa);
                          setNotice(lang === "hi" ? "UPI ID कॉपी की गई" : "UPI ID copied");
                        }}
                      >
                        <Copy size={13} /> {t.copyUpiBtn}
                      </button>
                    </div>
                    <div className="youpi-actions-row">
                      <a href={youpiCheckout.upiIntentUrl} className="btn btn-primary btn-sm">
                        <Smartphone size={15} /> {t.openUpiApp}
                      </a>
                      {youpiCheckout.checkoutUrl && (
                        <a href={youpiCheckout.checkoutUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">
                          <ExternalLink size={14} /> Open YouPI-PG Checkout
                        </a>
                      )}
                    </div>
                    <form
                      className="utr-form"
                      onSubmit={e => {
                        e.preventDefault();
                        void verifyYoupiOrder(false);
                      }}
                    >
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]{12}"
                        maxLength={12}
                        placeholder={t.enterUtrPlaceholder}
                        value={utrInput}
                        onChange={e => setUtrInput(e.target.value.replace(/\D/g, ""))}
                        required={youpiCheckout.gatewayMode === "standalone"}
                      />
                      <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                        <CheckCircle2 size={14} /> {t.verifyPaymentBtn}
                      </button>
                    </form>
                    {youpiCheckout.gatewayMode === "standalone" && (
                      <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => void verifyYoupiOrder(true)}>
                        <Sparkles size={14} /> {t.demoVerifyBtn}
                      </button>
                    )}
                  </div>
                </section>
              )}

              {data.user && (data.paymentOrders?.length ?? 0) > 0 && (
                <section className="card orders-card">
                  <h2>{t.orderHistoryTitle}</h2>
                  <div className="table-scroll">
                    <table className="vacancy-table tabular-nums">
                      <thead>
                        <tr>
                          <th>Order ID</th>
                          <th>Plan</th>
                          <th>Amount</th>
                          <th>UTR / Ref</th>
                          <th>Settlement</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.paymentOrders!.map(ord => (
                          <tr key={ord.id}>
                            <td><strong>{ord.orderCode}</strong></td>
                            <td>{ord.planId}</td>
                            <td>₹{ord.amountInr}</td>
                            <td>{ord.utrNumber || "—"}</td>
                            <td>{ord.settlementState}</td>
                            <td><span className={`tag ${ord.status === "paid" ? "success" : "warning"}`}>{ord.status.toUpperCase()}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </>
          )}

          {page === "My Tests" && (
            <>
              <PageHeading eyebrow={t.historyEyebrow} title={t.historyTitle} desc={t.historyDesc} action={<button className="btn btn-primary" onClick={() => openConfig()}><Plus size={17} /> {t.newTest}</button>} />
              <div className="history-stats tabular-nums">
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
                        <div className="history-score tabular-nums"><strong>{Math.round((a.score ?? 0) / Math.max(1, a.maxScore ?? 1) * 100)}%</strong><span>{t.score}</span></div>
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
              {!isAdFree && <AdBanner label={t.adLabel} title={t.adBannerTitle} body={t.adBannerBody} cta={t.removeAdsCta} />}

              <div className="stat-grid">
                <StatCard icon={Trophy} label={t.avgScore} value={`${stats?.averageScore ?? 0}%`} note={t.statAccuracyNote} color="purple" />
                <StatCard icon={CheckCircle2} label={t.accuracyRate} value={`${stats?.accuracy ?? 0}%`} note={t.correctAnswers} color="green" />
                <StatCard icon={Flame} label={t.currentStreak} value={`${stats?.streak ?? 0} ${t.days}`} note={t.keepShowingUp} color="orange" />
                <StatCard icon={Clock3} label={t.studyTime} value={mins(stats?.studyMinutes ?? 0, lang)} note={t.totalInvested} color="blue" />
              </div>

              {!isPaidMember ? (
                <section className="card pro-lock-banner">
                  <div className="pro-lock-left">
                    <span className="tiny-icon purple"><Lock size={20} /></span>
                    <div>
                      <span className="tag warning">PRO ANALYTICS LOCKED</span>
                      <h2>{lang === "hi" ? "ऑल-इंडिया पर्सेंटाइल, टॉपर स्पीड तुलना और AI स्टडी प्लान अनलॉक करें" : "Unlock All-India Percentile Simulator, Topper Speed Benchmark & AI Study Plan"}</h2>
                      <p>{lang === "hi" ? "फ्री प्लान में केवल बुनियादी स्कोर कार्ड दिखता है। मात्र ₹29/माह में प्रो अपग्रेड करें।" : "Free accounts show basic score metrics only. Upgrade to Pro from ₹29/month for deep insights & AI revision plans."}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => openUpgradeModal("Advanced Analytics & AI Study Plan", "Unlock All-India Percentile ranking, Time-per-question vs Topper average, and personalized 7-day AI Study Plans.")}
                  >
                    <Crown size={15} /> {t.upgradeCta}
                  </button>
                </section>
              ) : (
                <>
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
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={topperSpeedCompare} margin={{ top: 16, right: 12, left: -20, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="4 5" vertical={false} stroke="#e9edf4" />
                            <XAxis dataKey="metric" axisLine={false} tickLine={false} tick={{ fill: "#9aa5b5", fontSize: 11 }} />
                            <YAxis axisLine={false} tickLine={false} tick={{ fill: "#9aa5b5", fontSize: 11 }} />
                            <Tooltip />
                            <Bar dataKey="youSec" name={lang === "hi" ? "आपका समय (s)" : "Your Avg (s)"} fill="#4868ed" radius={[5, 5, 0, 0]} />
                            <Bar dataKey="topperSec" name={lang === "hi" ? "टॉपर औसत (s)" : "Topper Avg (s)"} fill="#2ca777" radius={[5, 5, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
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
                              <button type="button" className="link-button" onClick={() => { setAiQuizForm(f => ({ ...f, topicName: pt.topic })); setAiQuizOpen(true); }}>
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
                    <div className="donut-center tabular-nums"><strong>{stats?.accuracy}%</strong><span>{t.accuracy}</span></div>
                  </div>
                  <div className="insight-legend"><span><i className="legend-dot blue" />{t.correct}</span><span><i className="legend-dot" />{t.incorrect}</span></div>
                </div>
              </div>
              <div className="card subject-card">
                <div className="card-heading"><div><h2>{t.subjectPerformance}</h2><p>{t.subjectPerformanceSub}</p></div></div>
                <div className="subject-bars">
                  {subjectChart.map(s => (
                    <div key={s.name} className="subject-bar"><div><strong>{s.name}</strong><span className="tabular-nums">{s.score}%</span></div><div className="bar-track"><i style={{ width: `${s.score}%` }} /></div></div>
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

          {page === "Mistake Notebook" && (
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
                    onClick={() => void startWrongQuestionsDrill((data.mistakeQuestions ?? []).map(m => m.id))}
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
                  <button type="button" className="btn btn-primary" onClick={() => openUpgradeModal(t.mistakesTitle, "Automatically save every wrong question and re-test them in one click with AI shortcut tricks.")}>
                    <Crown size={15} /> {t.upgradeCta}
                  </button>
                </section>
              )}

              {(data.mistakeQuestions?.length ?? 0) > 0 ? (
                <div className="bookmark-list">
                  {data.mistakeQuestions!.map((q, i) => {
                    const aiExp = aiExplanations[q.id];
                    const aiBusy = Boolean(aiExplainLoading[q.id]);
                    return (
                      <div className="card bookmark-card" key={q.id}>
                        <div className="bookmark-top">
                          <span className="eyebrow">MISTAKE {String(i + 1).padStart(2, "0")} · WRONG {q.wrongCount ?? 1}×</span>
                          <div className="mistake-card-actions">
                            <button
                              type="button"
                              className={`btn btn-sm ${isPaidMember ? "btn-outline" : "btn-outline"}`}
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
                          <span>{t.answerLabel} {q.correctAnswers?.map(n => optPrimary(q, n)).join(", ")}</span>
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
                  {data.user && <button className="logout-button" onClick={() => run(async () => { await post({ action: "logout" }); await load(); go("Overview"); setNotice(lang === "hi" ? "आप साइन आउट हो गए हैं" : "You have been signed out"); })}><LogOut size={18} /> {t.signOut}</button>}
                </div>
              </div>
            </>
          )}

          {page === "Results" && result && (() => {
            const totalQs = Math.max(1, result.questions.length);
            const corr = result.attempt.correct ?? 0;
            const incorr = result.attempt.incorrect ?? 0;
            const accuracyPct = Math.round((corr / totalQs) * 100);
            const avgTimePerQ = Math.max(1, Math.round((result.attempt.timeSpent || totalQs * 25) / totalQs));
            const wrongQuestionIds = result.questions
              .filter(q => {
                const r = result.attempt.responses[q.id];
                return (r?.selected.length ?? 0) > 0 && JSON.stringify([...(r?.selected || [])].sort()) !== JSON.stringify([...(q.correctAnswers || [])].sort());
              })
              .map(q => q.id);

            return (
              <>
                <div className="results-back"><button onClick={() => go("My Tests")}><ChevronLeft size={17} /> {lang === "hi" ? "मेरे टेस्ट पर वापस जाएं" : "Back to my tests"}</button></div>
                {!isAdFree && <AdBanner label={t.adLabel} title={t.adBannerTitle} body={t.adBannerBody} cta={t.removeAdsCta} />}
                <div className="results-hero">
                  <div className="result-trophy"><Trophy size={35} /></div>
                  <span className="eyebrow">{lang === "hi" ? "टेस्ट पूर्ण" : "TEST COMPLETED"} · {isPaidMember ? "PRO SCORECARD" : "BASIC SCORECARD"}</span>
                  <h1>{lang === "hi" ? `शाबाश, ${displayUser?.name?.split(" ")[0]}!` : `Great work, ${displayUser?.name?.split(" ")[0]}!`}</h1>
                  <p>{lang === "hi" ? "हर टेस्ट आपको सफलता के एक कदम करीब लाता है।" : "Every test is a step forward. Here's how you did."}</p>
                  <div className="result-score tabular-nums"><strong>{result.attempt.score}<span> / {result.attempt.maxScore}</span></strong><small>{t.score} {result.negativePenalty ? `(-${result.negativePenalty} neg)` : ""}</small></div>
                </div>

                {!isPaidMember ? (
                  <div className="result-metrics basic-metrics">
                    <StatCard icon={Trophy} label="Total Score" value={`${result.attempt.score} / ${result.attempt.maxScore}`} note={t.score} color="blue" />
                    <StatCard icon={CheckCircle2} label={`${t.correct} / ${t.incorrect}`} value={`${corr} / ${incorr}`} note={`${totalQs - corr - incorr} Unattempted`} color="green" />
                    <StatCard icon={Target} label="Accuracy %" value={`${accuracyPct}%`} note="Basic Free Score Card" color="purple" />
                  </div>
                ) : (
                  <div className="result-metrics">
                    <StatCard icon={CheckCircle2} label={t.correct} value={corr} note={t.keepItUp} color="green" />
                    <StatCard icon={X} label={t.incorrect} value={incorr} note={result.negativePenalty ? `-${result.negativePenalty} penalty` : "No penalty"} color="rose" />
                    <StatCard icon={Award} label="All-India Percentile" value={`${Math.min(99.7, Math.max(48, accuracyPct + 12))}%ile`} note={`Est. Rank #${Math.max(150, Math.round((100 - accuracyPct) * 850))}`} color="purple" />
                    <StatCard icon={Clock3} label="Avg Time / Q" value={`${avgTimePerQ}s`} note="Topper Avg: 22s/Q" color="blue" />
                  </div>
                )}

                <div className="result-actions">
                  <button className="btn btn-primary" onClick={() => openConfig(result.attempt.examId ?? "", result.attempt.mode)}><RotateCcw size={17} /> {t.retake}</button>
                  <button
                    type="button"
                    className={`btn ${isPaidMember ? "btn-outline" : "btn-outline"}`}
                    disabled={busy || (isPaidMember && wrongQuestionIds.length === 0)}
                    onClick={() => void startWrongQuestionsDrill(wrongQuestionIds)}
                  >
                    {!isPaidMember ? <Lock size={15} /> : <Target size={16} />}
                    {t.reattemptWrongBtn} {wrongQuestionIds.length > 0 ? `(${wrongQuestionIds.length})` : ""}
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
                  {result.questions.map((q, i) => {
                    const r = result.attempt.responses[q.id];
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
                          <button className="text-action" onClick={() => run(async () => { await post({ action: "bookmark", questionId: q.id }); await load(); setNotice(lang === "hi" ? "बुकमार्क अपडेट किया गया" : "Bookmark updated"); })}>
                            <Bookmark size={16} fill={data.bookmarks.some(b => b.questionId === q.id) ? "currentColor" : "none"} />
                            {data.bookmarks.some(b => b.questionId === q.id) ? (lang === "hi" ? "सहेजा गया" : "Saved") : (lang === "hi" ? "प्रश्न बुकमार्क करें" : "Bookmark question")}
                          </button>
                          <button
                            type="button"
                            className={`btn btn-sm ${isPaidMember ? "btn-outline" : "btn-outline"}`}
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
            );
          })()}

          {page === "Admin" && data.user?.role === "admin" && (
            <>
              <PageHeading eyebrow="PLATFORM CONTROL" title={t.nav.Admin} desc="Manage exams, questions, and Latest Job Updates from one place." />
              <div className="admin-tabs">
                {["Overview", "Examinations", "Subjects & Topics", "Question Bank", "Exam Updates", "UPI & QR Settings"].map(tab => (
                  <button key={tab} className={adminTab === tab ? "selected" : ""} onClick={() => setAdminTab(tab)}>{tab}</button>
                ))}
              </div>
              {adminTab === "Overview" && (
                <>
                  <div className="stat-grid">
                    <StatCard icon={Users} label="Registered users" value={data.admin?.users ?? 0} note="On the platform" color="blue" />
                    <StatCard icon={Database} label="Total questions" value={data.admin?.questions.length ?? 0} note="In the question bank" color="purple" />
                    <StatCard icon={BookOpen} label="Examinations" value={data.exams.length} note="Available categories" color="green" />
                    <StatCard icon={Newspaper} label="Job & Exam Updates" value={allPosts.length} note="Bilingual articles" color="orange" />
                  </div>
                  <div className="card admin-welcome"><span className="tiny-icon blue"><Shield size={25} /></span><div><h2>Content management made simple</h2><p>Add exams, bilingual questions, and Latest Job Updates, Admit Cards & Results.</p></div><button className="btn btn-primary" onClick={() => setAdminTab("Question Bank")}>Manage questions <ArrowRight size={16} /></button></div>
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
                    <h2>Publish Latest Job / Exam Update</h2>
                    <div className="field-grid">
                      <label className="field"><span>Related exam</span><select value={postForm.examId} onChange={e => setPostForm(f => ({ ...f, examId: e.target.value }))}><option value="">General</option>{data.exams.map(e => <option value={e.id} key={e.id}>{e.name}</option>)}</select></label>
                      <label className="field"><span>Board Category</span><select value={postForm.category} onChange={e => setPostForm(f => ({ ...f, category: e.target.value }))}><option value="latest_jobs">Latest Jobs</option><option value="admit_card">Admit Card</option><option value="result">Result</option><option value="answer_key">Answer Key</option><option value="syllabus">Syllabus</option></select></label>
                    </div>
                    <div className="field-grid">
                      <label className="field"><span>Organization (EN)</span><input placeholder="e.g. RSMSSB / SSC" value={postForm.organizationEn} onChange={e => setPostForm(f => ({ ...f, organizationEn: e.target.value }))} /></label>
                      <label className="field"><span>संगठन (हिंदी)</span><input placeholder="जैसे: कर्मचारी चयन आयोग" value={postForm.organizationHi} onChange={e => setPostForm(f => ({ ...f, organizationHi: e.target.value }))} /></label>
                    </div>
                    <label className="field"><span>Title (English)</span><input placeholder="Notification / Admit Card / Result headline" value={postForm.titleEn} onChange={e => setPostForm(f => ({ ...f, titleEn: e.target.value }))} /></label>
                    <label className="field"><span>शीर्षक (हिंदी)</span><input placeholder="अधिसूचना / भर्ती शीर्षक" value={postForm.titleHi} onChange={e => setPostForm(f => ({ ...f, titleHi: e.target.value }))} /></label>
                    <div className="field-grid triple">
                      <label className="field"><span>Vacancies</span><input placeholder="e.g. 5,400 Posts" value={postForm.vacancies} onChange={e => setPostForm(f => ({ ...f, vacancies: e.target.value }))} /></label>
                      <label className="field"><span>Apply / Status</span><input placeholder="e.g. 30 Apr 2027" value={postForm.applyDeadline} onChange={e => setPostForm(f => ({ ...f, applyDeadline: e.target.value }))} /></label>
                      <label className="field"><span>Exam Window</span><input placeholder="e.g. Jul 2027" value={postForm.examDateLabel} onChange={e => setPostForm(f => ({ ...f, examDateLabel: e.target.value }))} /></label>
                    </div>
                    <div className="field-grid">
                      <label className="field"><span>Application Fee (EN)</span><input placeholder="e.g. Gen: ₹100 · SC/ST: ₹0" value={postForm.applicationFeeEn} onChange={e => setPostForm(f => ({ ...f, applicationFeeEn: e.target.value }))} /></label>
                      <label className="field"><span>Age Limit (EN)</span><input placeholder="e.g. 18–32 Years" value={postForm.ageLimitEn} onChange={e => setPostForm(f => ({ ...f, ageLimitEn: e.target.value }))} /></label>
                    </div>
                    <div className="field-grid">
                      <label className="field"><span>Status Label (EN)</span><input placeholder="e.g. Apply Online Open" value={postForm.statusBadgeEn} onChange={e => setPostForm(f => ({ ...f, statusBadgeEn: e.target.value }))} /></label>
                      <label className="field"><span>Official URL (https://)</span><input placeholder="https://ssc.gov.in" value={postForm.officialUrl} onChange={e => setPostForm(f => ({ ...f, officialUrl: e.target.value }))} /></label>
                    </div>
                    <label className="field"><span>Summary & Syllabus Notes (English)</span><textarea placeholder="Key details, eligibility, and syllabus highlights..." value={postForm.summaryEn} onChange={e => setPostForm(f => ({ ...f, summaryEn: e.target.value }))} /></label>
                    <label className="field"><span>सारांश एवं सिलेबस (हिंदी)</span><textarea placeholder="मुख्य विवरण, योग्यता और सिलेबस..." value={postForm.summaryHi} onChange={e => setPostForm(f => ({ ...f, summaryHi: e.target.value }))} /></label>
                    <button className="btn btn-primary" disabled={busy} onClick={() => run(async () => {
                      await post({ action: "adminPost", ...postForm });
                      setPostForm({ examId: "", category: "latest_jobs", organizationEn: "", organizationHi: "", titleEn: "", titleHi: "", summaryEn: "", summaryHi: "", bodyEn: "", bodyHi: "", vacancies: "", eligibilityEn: "", eligibilityHi: "", applicationFeeEn: "", applicationFeeHi: "", ageLimitEn: "", ageLimitHi: "", selectionProcessEn: "", selectionProcessHi: "", officialUrl: "", statusBadgeEn: "", statusBadgeHi: "", applyDeadline: "", examDateLabel: "" });
                      await load();
                      setNotice("Job update published");
                    })}>Publish update</button>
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
                            <Link href={`/latest-job-updates/${p.slug}`} className="text-action"><Eye size={14} /> View</Link>
                            <button onClick={() => run(async () => { await post({ action: "adminDeletePost", id: p.id }); await load(); setNotice("Post deleted"); })}><Trash2 size={14} /> Delete</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              {adminTab === "UPI & QR Settings" && (
                <div className="admin-two-col">
                  <div className="card admin-form">
                    <h2>Configure UPI ID &amp; Checkout QR</h2>
                    <label className="field">
                      <span>Merchant / Personal UPI ID (VPA)</span>
                      <input
                        placeholder="e.g. yourname@okaxis or merchant@paytm"
                        value={upiForm.upiVpa}
                        onChange={e => setUpiForm(f => ({ ...f, upiVpa: e.target.value.trim() }))}
                      />
                    </label>
                    <label className="field">
                      <span>Payee Display Name</span>
                      <input
                        placeholder="e.g. AllIndiamocktest"
                        value={upiForm.payeeName}
                        onChange={e => setUpiForm(f => ({ ...f, payeeName: e.target.value }))}
                      />
                    </label>
                    <div className="field">
                      <span>Custom QR Code Image (Optional — PNG, JPG, WebP)</span>
                      <div className="qr-upload-row">
                        <label className="btn btn-outline btn-sm qr-file-label">
                          <Upload size={14} /> Upload QR Image
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            hidden
                            onChange={e => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              if (file.size > 320 * 1024) {
                                setError("QR image must be under 320 KB.");
                                return;
                              }
                              const reader = new FileReader();
                              reader.onload = () => {
                                if (typeof reader.result === "string") {
                                  setError("");
                                  setUpiForm(f => ({ ...f, customQrDataUrl: reader.result as string }));
                                }
                              };
                              reader.readAsDataURL(file);
                            }}
                          />
                        </label>
                        {upiForm.customQrDataUrl && (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => setUpiForm(f => ({ ...f, customQrDataUrl: "" }))}
                          >
                            <RotateCcw size={13} /> Use Auto-Generated QR
                          </button>
                        )}
                      </div>
                    </div>
                    <label className="field">
                      <span>Or paste Custom QR Image URL (https://) — leave blank for dynamic QR</span>
                      <input
                        placeholder="Leave empty to auto-generate dynamic UPI QR with order amount"
                        value={upiForm.customQrDataUrl.startsWith("data:image/") ? "" : upiForm.customQrDataUrl}
                        onChange={e => setUpiForm(f => ({ ...f, customQrDataUrl: e.target.value }))}
                      />
                    </label>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={busy}
                      onClick={() => run(async () => {
                        await post({ action: "adminPaymentSettings", ...upiForm });
                        await load();
                        setNotice("UPI ID and QR code settings saved");
                      })}
                    >
                      <Save size={15} /> Save UPI &amp; QR Settings
                    </button>
                  </div>
                  <div className="card admin-table upi-preview-card">
                    <div className="card-header">
                      <h2>Active Checkout QR Preview</h2>
                      <span className={`tag ${upiForm.customQrDataUrl ? "info" : "success"}`}>
                        {upiForm.customQrDataUrl ? "Custom QR Image" : "Dynamic NPCI UPI QR"}
                      </span>
                    </div>
                    <div className="upi-preview-body">
                      <div className="youpi-qr-box">
                        {(upiForm.customQrDataUrl || data.upiSettings?.previewQrDataUrl) && (
                          <img
                            src={upiForm.customQrDataUrl || data.upiSettings?.previewQrDataUrl}
                            alt="Active UPI QR Preview"
                            width={196}
                            height={196}
                          />
                        )}
                        <span>{upiForm.customQrDataUrl ? "Static Custom QR" : "Auto-generated from UPI ID"}</span>
                      </div>
                      <div className="upi-preview-meta">
                        <div>
                          <small>Active UPI ID</small>
                          <code>{data.upiSettings?.upiVpa || upiForm.upiVpa}</code>
                        </div>
                        <div>
                          <small>Payee Name</small>
                          <strong>{data.upiSettings?.payeeName || upiForm.payeeName}</strong>
                        </div>
                        <p>
                          Dynamic QR mode encodes your UPI ID and the exact plan amount (₹29 / ₹179 / ₹299) automatically on checkout. Upload a custom image only if you prefer your own fixed PhonePe/GPay/Bank QR sticker.
                        </p>
                        <Link href="/membership" className="btn btn-outline btn-sm">
                          <Crown size={14} /> View Membership Checkout
                        </Link>
                      </div>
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
                <label className="field">
                  <span>{t.questionsLabel}</span>
                  <select value={config.count} onChange={e => setConfig(c => ({ ...c, count: Number(e.target.value) }))}>
                    {[5, 10, 15, 20, 25, 50, 100].map(n => {
                      const blocked = !isPaidMember && config.mode !== "mock" && n > remainingTopicQuota;
                      return <option value={n} key={n} disabled={blocked}>{n} {t.questionsUnit}{blocked ? " (Over daily limit)" : ""}</option>;
                    })}
                  </select>
                </label>
                <label className="field"><span>{t.durationLabel}</span><select value={config.duration} onChange={e => setConfig(c => ({ ...c, duration: Number(e.target.value) }))}>{[0, 10, 15, 20, 30, 45, 60, 90].map(n => <option value={n} key={n}>{n === 0 ? (lang === "hi" ? "बिना समय सीमा" : "Untimed") : `${n} min`}</option>)}</select></label>
                <label className="field"><span>{t.languageLabel}</span><select value={config.language} onChange={e => setConfig(c => ({ ...c, language: e.target.value }))}><option value="Bilingual">Bilingual (EN + हिंदी)</option><option value="English">English</option><option value="Hindi">हिंदी (Hindi)</option></select></label>
              </div>
              <div className="field-grid">
                <label className="field"><span>{t.questionPool}</span><select value={config.source} onChange={e => setConfig(c => ({ ...c, source: e.target.value }))}><option value="all">All questions</option><option value="unattempted">Unattempted only</option><option value="attempted">Previously attempted</option><option value="bookmarked">Bookmarked only</option>{isPaidMember && <option value="incorrect">Incorrect only</option>}</select></label>
                <label className="field"><span>{t.questionOrder}</span><select value={config.order} onChange={e => setConfig(c => ({ ...c, order: e.target.value }))}><option value="random">Random</option><option value="sequential">Sequential</option></select></label>
              </div>
              <div className="config-checks">
                <label className="checkbox-row"><input type="checkbox" checked={config.includeBookmarked} onChange={e => setConfig(c => ({ ...c, includeBookmarked: e.target.checked }))} /> {t.prioritizeBookmarked}</label>
                <label className="checkbox-row"><input type="checkbox" checked={config.negativeMarking} onChange={e => setConfig(c => ({ ...c, negativeMarking: e.target.checked }))} /> {t.negativeMarkingLabel}</label>
              </div>
            </div>
            <div className="config-footer">
              <span><Shield size={16} /> {!isPaidMember && config.mode !== "mock" ? `${remainingTopicQuota}/25 free Qs left today` : t.autoSavedNote}</span>
              <button className="btn btn-primary" disabled={busy} onClick={() => run(async () => {
                if (!isPaidMember && config.mode !== "mock" && config.count > remainingTopicQuota) {
                  setConfigOpen(false);
                  openUpgradeModal("Unlimited Daily Practice Questions", `You have ${remainingTopicQuota} free questions left today. Upgrade to Pro for unlimited daily practice.`);
                  return;
                }
                const j = await post({ action: "start", ...config });
                if (config.language === "Hindi") switchLang("hi");
                setTestBilingual(config.language === "Bilingual");
                launchAttemptSession(j.attempt, j.questions, config.negativeMarking);
              })}>
                {busy ? t.creating : t.startTest}<ArrowRight size={17} />
              </button>
            </div>
          </div>
        </div>
      )}

      {aiQuizOpen && (
        <div className="modal-backdrop" onClick={() => setAiQuizOpen(false)}>
          <div className="modal-card config-modal" onClick={e => e.stopPropagation()}>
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
                  <select value={aiQuizForm.examId} onChange={e => setAiQuizForm(f => ({ ...f, examId: e.target.value }))}>
                    {allExams.map(e => <option value={e.id} key={e.id}>{e.name}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span>{t.difficulty}</span>
                  <select value={aiQuizForm.difficulty} onChange={e => setAiQuizForm(f => ({ ...f, difficulty: e.target.value }))}>
                    {["Easy", "Medium", "Hard", "Mixed"].map(x => <option key={x}>{x}</option>)}
                  </select>
                </label>
              </div>
              <div className="field-grid">
                <label className="field">
                  <span>Weak Subject</span>
                  <select value={aiQuizForm.subjectName} onChange={e => setAiQuizForm(f => ({ ...f, subjectName: e.target.value }))}>
                    {["Quantitative Aptitude", "Reasoning & Intelligence", "English Language", "General Awareness", "Current Affairs", "Indian Polity & Economy"].map(s => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>{t.questionsLabel} (10–25)</span>
                  <select value={aiQuizForm.count} onChange={e => setAiQuizForm(f => ({ ...f, count: Number(e.target.value) }))}>
                    {[10, 15, 20, 25].map(n => <option value={n} key={n}>{n} {t.questionsUnit}</option>)}
                  </select>
                </label>
              </div>
              <label className="field">
                <span>Specific Sub-Topic</span>
                <input
                  placeholder="e.g. Time & Work, Syllogism, RBI Monetary Policy"
                  value={aiQuizForm.topicName}
                  onChange={e => setAiQuizForm(f => ({ ...f, topicName: e.target.value }))}
                />
              </label>
              <label className="checkbox-row">
                <input type="checkbox" checked={aiQuizForm.negativeMarking} onChange={e => setAiQuizForm(f => ({ ...f, negativeMarking: e.target.checked }))} />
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
          <div className="modal-card upgrade-modal" onClick={e => e.stopPropagation()}>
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
          <div className="modal-card auth-modal" onClick={e => e.stopPropagation()}>
            <button className="auth-close icon-button" onClick={() => { setAuthOpen(false); setError(""); }}><X size={20} /></button>
            <div className="auth-brand"><span className="brand-icon"><GraduationCap size={24} /></span></div>
            <h2>{authFlow === "forgot" ? "Reset your password" : authFlow === "reset" ? "Choose a new password" : authTab === "login" ? (lang === "hi" ? "वापस स्वागत है" : "Welcome back") : (lang === "hi" ? "नया खाता बनाएं" : "Create your account")}</h2>
            <p>{authFlow === "forgot" ? "Enter your registered email or mobile number." : authFlow === "reset" ? "Your one-time reset link is ready. Choose a strong new password." : authTab === "login" ? (lang === "hi" ? "अपनी तैयारी जारी रखने के लिए साइन इन करें।" : "Sign in to continue on AllIndiamocktest.") : (lang === "hi" ? "हज़ारों अभ्यर्थियों के साथ जुड़ें।" : "Join thousands of students preparing smarter.")}</p>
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
                await post({ action: authTab, ...authForm }); await load(); setAuthOpen(false); setAuthFlow("login"); setNotice(authTab === "register" ? "Account created! Welcome to AllIndiamocktest." : "Welcome back!");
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

function AdBanner({ label, title, body, cta }: { label: string; title: string; body: string; cta: string }) {
  return (
    <aside className="ad-banner" aria-label={label}>
      <div className="ad-banner-copy">
        <span className="tiny-icon orange"><Crown size={17} /></span>
        <div>
          <span className="ad-banner-label">{label}</span>
          <strong>{title}</strong>
          <p>{body}</p>
        </div>
      </div>
      <Link href="/membership" className="btn btn-primary btn-sm">
        <QrCode size={14} /> {cta}
      </Link>
    </aside>
  );
}

function Avatar({ user }: { user: User | null | undefined }) {
  return user?.avatar ? <img className="avatar" src={user.avatar} alt={user.name} /> : <span className="avatar">{user?.name?.split(" ").map(x => x[0]).slice(0, 2).join("").toUpperCase() || "G"}</span>;
}

function StatCard({ icon: Icon, label, value, note, color }: { icon: typeof Target; label: string; value: string | number; note: string; color: string }) {
  return <div className="card stat-card"><span className={`stat-icon ${color}`}><Icon size={22} strokeWidth={2} /></span><div className="stat-value tabular-nums">{value}</div><div className="stat-label">{label}</div><div className="stat-note"><span className="note-dot" />{note}</div></div>;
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
        <span className="tabular-nums"><CircleHelp size={15} />{questions} {questionsUnit}</span>
        <button type="button" className="link-button" onClick={onClick}>{ctaLabel} <ArrowRight size={15} /></button>
      </div>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <div className="empty-text"><CircleHelp size={25} /><p>{text}</p></div>;
}
