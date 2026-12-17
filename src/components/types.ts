import type { ExamDateItem, VacancyRow, SyllabusSection } from "@/db/schema";
import type { dict, Lang } from "@/lib/i18n";
export {
  GUEST_MAX_QUESTIONS,
  NEGATIVE_MARK_OPTIONS,
  computeQuestionPenalty,
  formatNegativeMarkTag,
  normalizeNegativeMarkRatio,
  resolveExamDefaultNegativeMark,
} from "@/lib/negative-marking";

export type Dict = (typeof dict)[Lang];

export type User = {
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

export type CategoryItem = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  active: boolean;
  deleted?: boolean;
};

export const DEFAULT_EXAM_CATEGORIES: CategoryItem[] = [
  { id: "55555555-5555-4555-8555-000000000001", name: "SSC Exams", slug: "ssc-exams", description: "Staff Selection Commission CGL, CHSL, MTS & GD", active: true },
  { id: "55555555-5555-4555-8555-000000000002", name: "Banking Exams", slug: "banking-exams", description: "IBPS PO, SBI Clerk, RRB Officer & RBI", active: true },
  { id: "55555555-5555-4555-8555-000000000003", name: "Civil Services", slug: "civil-services", description: "UPSC CSE & State Administrative Prelims/Mains", active: true },
  { id: "55555555-5555-4555-8555-000000000004", name: "Railway Exams", slug: "railway-exams", description: "RRB NTPC, Group D, ALP & Technician", active: true },
  { id: "55555555-5555-4555-8555-000000000005", name: "Defence Exams", slug: "defence-exams", description: "NDA, CDS, AFCAT & Agniveer", active: true },
  { id: "55555555-5555-4555-8555-000000000006", name: "Teaching Exams", slug: "teaching-exams", description: "CTET, UPTET, KVS & DSSSB", active: true },
  { id: "55555555-5555-4555-8555-000000000007", name: "Other Exams", slug: "other-exams", description: "Police, State PSC & other competitive exams", active: true },
];

export function mergeCategoryLists(
  dbCategories: CategoryItem[] = [],
  examCategoriesFromExams: string[] = [],
  useDefaultFallback = true
): CategoryItem[] {
  const byId = new Map<string, CategoryItem>();
  if (useDefaultFallback && dbCategories.length === 0) {
    for (const cat of DEFAULT_EXAM_CATEGORIES) {
      byId.set(cat.id, cat);
    }
  }
  for (const dbCat of dbCategories) {
    byId.set(dbCat.id, dbCat);
  }
  for (const rawName of examCategoriesFromExams) {
    const trimmed = rawName.trim();
    if (!trimmed) continue;
    const exists = Array.from(byId.values()).some((c) => c.name.toLowerCase() === trimmed.toLowerCase());
    if (!exists) {
      const slug = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "category";
      byId.set(`dynamic:${slug}`, {
        id: `dynamic:${slug}`,
        name: trimmed,
        slug,
        description: null,
        active: true,
      });
    }
  }
  return Array.from(byId.values()).filter((c) => !c.deleted);
}

export type ExamSubjectWeightage = {
  subjectId: string;
  percentage: number;
  excludedSubtopics?: string[];
};

export type Exam = {
  id: string;
  name: string;
  slug: string;
  category: string;
  description: string | null;
  icon: string;
  color: string;
  defaultNegativeMark?: number;
  subjectWeightages?: ExamSubjectWeightage[];
  syllabus?: SyllabusSection[];
  active: boolean;
  deleted?: boolean;
};

export type Subject = { id: string; examId: string | null; name: string; deleted?: boolean };
export type Topic = { id: string; subjectId: string; name: string; subtopics?: string[]; deleted?: boolean };

export type Question = {
  id: string;
  numericId?: number | null;
  examId: string | null;
  questionCode?: string | null;
  subjectId: string;
  topicId: string | null;
  subtopic?: string | null;
  text: string;
  textHi?: string | null;
  image?: string | null;
  solutionImage?: string | null;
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
  source?: string | null;
  importSheet?: string | null;
  tags?: string[];
  hasImage?: boolean;
  hasTextHi?: boolean;
  isSummary?: boolean;
  createdAt?: string;
  updatedAt?: string;
  active?: boolean;
  deleted?: boolean;
};

export type ExamQuestionMapping = {
  id: string;
  examId: string;
  questionId: string;
  questionOrder: number;
  marksOverride: number | null;
  negativeMarksOverride: number | null;
  deleted?: boolean;
};

export type Response = { selected: number[]; review: boolean; time: number };

export type Attempt = {
  id: string;
  examId: string | null;
  title: string;
  mode: string;
  status: string;
  questionIds: string[];
  responses: Record<string, Response>;
  duration: number;
  negativeMarking?: boolean;
  negativeMarkRatio?: number;
  score: number | null;
  maxScore: number | null;
  correct: number | null;
  incorrect: number | null;
  timeSpent: number;
  startedAt: string;
  completedAt: string | null;
  isLocalOnly?: boolean;
};

export type MistakeQuestion = Question & {
  examName?: string;
  subjectName?: string;
  topicName?: string;
  wrongCount?: number;
  lastWrongAt?: string;
};

export type AiQuota = { used: number; remaining: number; limit: number };

export type AiExplanation = {
  steps: string[];
  shortcutTrick: string;
  memoryMnemonic: string;
  commonTrap: string;
};

export type AiStudyPlan = {
  headline: string;
  summary: string;
  priorityTopics: Array<{ topic: string; reason: string; dailyMinutes: number; targetAccuracy: number }>;
  weeklySchedule: Array<{ day: string; focus: string; task: string }>;
};

export type BookmarkItem = { id: string; questionId: string; note: string | null; collection: string };

export type ExamPostFaq = {
  questionEn: string;
  questionHi: string;
  answerEn: string;
  answerHi: string;
};

export type ExamPost = {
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
  faqs?: ExamPostFaq[];
  seoTitle?: string | null;
  seoDescription?: string | null;
  seoKeywords?: string[];
  focusKeyword?: string | null;
  canonicalUrl?: string | null;
  ogImage?: string | null;
  noIndex?: boolean;
  featured: boolean;
  publishedAt: string;
  updatedAt?: string;
};

export type PaymentOrder = {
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

export type MockTestTemplate = {
  id: string;
  title: string;
  description: string | null;
  examId: string | null;
  subjectIds: string[];
  topicIds: string[];
  defaultDuration: number;
  questionCount: number;
  easyCount: number;
  mediumCount: number;
  hardCount: number;
  negativeMarking: boolean;
  negativeMarkRatio?: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type LeaderboardEntry = {
  id: string;
  name: string;
  correctAnswers: number;
  avatar: string | null;
  isFake: boolean;
};

export type WorkspaceData = {
  authOptions?: { google: boolean };
  youpiConfigured?: boolean;
  upiSettings?: {
    upiVpa: string;
    payeeName: string;
    customQrDataUrl: string | null;
    previewQrDataUrl: string;
  };
  systemSettings?: {
    defaultTestDuration: number;
    defaultQuestionCount: number;
    defaultNegativeMarking: boolean;
    defaultNegativeMarkRatio?: number;
    defaultDifficulty: string;
  };
  mockTests?: MockTestTemplate[];
  aiQuota?: AiQuota;
  dailyCaCount?: number;
  todayTopicCount?: number;
  weeklyMockUsedCount?: number;
  weeklyMockLimit?: number;
  weeklyMockNextAt?: string | null;
  isAdFree?: boolean;
  user: User | null;
  previewUser: User | null;
  catalogAuthoritative?: boolean;
  categories?: CategoryItem[];
  exams: Exam[];
  subjects: Subject[];
  topics: Topic[];
  examQuestions?: ExamQuestionMapping[];
  examQuestionCounts?: Record<string, number>;
  subjectQuestionCounts?: Record<string, number>;
  examSubjectCounts?: Record<string, Record<string, number>>;
  posts: ExamPost[];
  leaderboard?: LeaderboardEntry[];
  newsletter?: { subscribers: number; subscribed: boolean };
  paymentOrders?: PaymentOrder[];
  attempts: Attempt[];
  bookmarks: BookmarkItem[];
  bookmarkQuestions: Question[];
  mistakeQuestions?: MistakeQuestion[];
  summary: { totalTests: number; totalQuestions: number; accuracy: number; averageScore: number; studyMinutes: number; streak: number };
  admin: { users: number; questions: Question[]; totalQuestions?: number; hasMore?: boolean; activeUsers: number } | null;
  counts: { questions: number; users: number };
};

export type YoupiCheckoutSession = {
  order: PaymentOrder;
  qrDataUrl: string;
  upiIntentUrl: string;
  checkoutUrl: string | null;
  vpa: string;
  payerEmail?: string;
  paymentNote?: string;
  gatewayMode: "external" | "standalone";
};

export type SupportMessage = {
  id: string;
  userId: string;
  senderRole: "student" | "admin";
  senderId: string;
  senderName: string;
  message: string;
  readByAdmin: boolean;
  readByStudent: boolean;
  createdAt: string;
};

export type SupportThread = {
  userId: string;
  userName: string;
  userEmail: string;
  userAvatar: string | null;
  membershipTier: string;
  status: "open" | "resolved";
  unreadCount: number;
  lastMessage: string;
  lastMessageAt: string;
  lastSenderRole: "student" | "admin";
  messages: SupportMessage[];
};

export const MEMBERSHIP_PLANS = [
  {
    id: "adfree_monthly",
    tier: "monthly",
    nameEn: "Pro Monthly Pass",
    nameHi: "मासिक प्रो पास",
    amountInr: 29,
    durationEn: "30 Days",
    durationHi: "30 दिन",
    descEn: "30 days ad-free with unlimited mock tests, Analytics, Bookmarks & Mistake Notebook.",
    descHi: "30 दिनों तक विज्ञापन-मुक्त तैयारी, असीमित मॉक टेस्ट, एनालिटिक्स, बुकमार्क और मिस्टेक नोटबुक।",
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
    descEn: "6 months of zero ads, unlimited mocks, Analytics, Bookmarks & Mistake Notebook across all exams.",
    descHi: "6 महीनों के लिए विज्ञापन-मुक्त अनुभव, असीमित मॉक टेस्ट, एनालिटिक्स, बुकमार्क और मिस्टेक नोटबुक।",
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
    descEn: "Best value: 1 full year ad-free with unlimited mocks, Analytics, Bookmarks & Mistake Notebook.",
    descHi: "पूरे 1 वर्ष के लिए विज्ञापन-मुक्त तैयारी, असीमित मॉक टेस्ट, एनालिटिक्स, बुकमार्क और मिस्टेक नोटबुक।",
    popular: true,
  },
] as const;

export const fmtDate = (s: string, lang: Lang) =>
  new Date(s).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

export const mins = (n: number, lang: Lang) => {
  if (lang === "hi") return n >= 60 ? `${Math.floor(n / 60)} घं ${n % 60} मि` : `${n} मि`;
  return n >= 60 ? `${Math.floor(n / 60)}h ${n % 60}m` : `${n}m`;
};
