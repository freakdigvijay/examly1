"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Copy,
  Crown,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileJson,
  FileSpreadsheet,
  FolderTree,
  Globe,
  Image as ImageIcon,
  Layers3,
  Link2,
  ListChecks,
  MessageSquare,
  Newspaper,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import { PageHeading, StatCard } from "../SharedUi";
import ExamPatternEditor from "../ExamPatternEditor";
import AdminSupportView from "./AdminSupportView";
import type { SyllabusSection } from "@/db/schema";
import { computeExamOverallTotals } from "@/lib/exam-pattern";
import {
  DEFAULT_EXAM_CATEGORIES,
  NEGATIVE_MARK_OPTIONS,
  formatNegativeMarkTag,
  normalizeNegativeMarkRatio,
  resolveExamDefaultNegativeMark,
  type CategoryItem,
  type Dict,
  type Exam,
  type ExamPost,
  type ExamQuestionMapping,
  type ExamSubjectWeightage,
  type Question,
  type Subject,
  type Topic,
  type WorkspaceData,
} from "../types";

export type AdminFormState = {
  name: string;
  category: string;
  description: string;
  defaultNegativeMark: number;
  subjectWeightages: ExamSubjectWeightage[];
  syllabus: SyllabusSection[];
  examId: string;
  subjectId: string;
  text: string;
  textHi: string;
  options: string[];
  optionsHi: string[];
  correctAnswer: number;
  explanation: string;
  explanationHi: string;
  difficulty: string;
  topicId: string;
  marks: number;
  negativeMarks: number;
  id: string;
};

export type PostFormState = {
  id?: string;
  examId: string;
  slug: string;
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
  applicationFeeEn: string;
  applicationFeeHi: string;
  ageLimitEn: string;
  ageLimitHi: string;
  selectionProcessEn: string;
  selectionProcessHi: string;
  officialUrl: string;
  statusBadgeEn: string;
  statusBadgeHi: string;
  applyDeadline: string;
  examDateLabel: string;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  focusKeyword?: string;
  canonicalUrl?: string;
  ogImage?: string;
  noIndex?: boolean;
  featured: boolean;
  importantDates: Array<{ labelEn: string; labelHi: string; dateEn: string; dateHi: string }>;
  vacancyBreakdown: Array<{ postEn: string; postHi: string; count: string; eligibilityEn: string; eligibilityHi: string }>;
  syllabus: SyllabusSection[];
  faqs?: Array<{ questionEn: string; questionHi: string; answerEn: string; answerHi: string }>;
};

type QuestionBankFormState = {
  id: string;
  questionCode: string;
  examId: string;
  subjectId: string;
  topicId: string;
  subtopic: string;
  text: string;
  textHi: string;
  image: string;
  solutionImage: string;
  options: string[];
  optionsHi: string[];
  type: "single" | "multiple";
  correctAnswers: number[];
  explanation: string;
  explanationHi: string;
  difficulty: "Easy" | "Medium" | "Hard";
  marks: number;
  negativeMarks: number;
  tagsInput: string;
  source: string;
};

type BulkQuestionRow = {
  rowNumber: number;
  exam: string;
  subject: string;
  topic: string;
  subtopic: string;
  text: string;
  textHi: string;
  image: string;
  solutionImage: string;
  options: string[];
  optionsHi: string[];
  type: "single" | "multiple";
  correctAnswers: number[];
  explanation: string;
  explanationHi: string;
  difficulty: "Easy" | "Medium" | "Hard";
  marks: number;
  negativeMarks: number;
  tags: string[];
  source: string;
  language: string;
  error?: string;
};

type CsvTargetField =
  | "text"
  | "textHi"
  | "subject"
  | "topic"
  | "subtopic"
  | "exam"
  | "option_a"
  | "option_b"
  | "option_c"
  | "option_d"
  | "option_a_hi"
  | "option_b_hi"
  | "option_c_hi"
  | "option_d_hi"
  | "correct_answer"
  | "explanation"
  | "explanationHi"
  | "difficulty"
  | "type"
  | "marks"
  | "negativeMarks"
  | "tags"
  | "source"
  | "image"
  | "solutionImage";

const CSV_MAPPING_FIELDS: Array<{
  key: CsvTargetField;
  label: string;
  required?: boolean;
  aliases: string[];
}> = [
  { key: "text", label: "Question Text (EN)", required: true, aliases: ["question", "question_en", "text", "question_text", "q", "title", "question_statement"] },
  { key: "option_a", label: "Option A", required: true, aliases: ["option_a", "opt_a", "option1", "option_1", "opt_1", "a", "opt1"] },
  { key: "option_b", label: "Option B", required: true, aliases: ["option_b", "opt_b", "option2", "option_2", "opt_2", "b", "opt2"] },
  { key: "option_c", label: "Option C", required: true, aliases: ["option_c", "opt_c", "option3", "option_3", "opt_3", "c", "opt3"] },
  { key: "option_d", label: "Option D", required: true, aliases: ["option_d", "opt_d", "option4", "option_4", "opt_4", "d", "opt4"] },
  { key: "correct_answer", label: "Correct Answer", required: true, aliases: ["correct_answer", "correct", "answer", "ans", "correct_answers", "correct_option", "solution_key", "answer_key", "correct_ans", "key"] },
  { key: "subject", label: "Subject", aliases: ["subject", "subject_name", "category", "subject_title"] },
  { key: "topic", label: "Topic", aliases: ["topic", "topic_name", "chapter", "module"] },
  { key: "subtopic", label: "Subtopic", aliases: ["subtopic", "sub_topic"] },
  { key: "difficulty", label: "Difficulty", aliases: ["difficulty", "level"] },
  { key: "type", label: "Question Type", aliases: ["type", "question_type"] },
  { key: "explanation", label: "Explanation (EN)", aliases: ["explanation", "explanation_en", "solution", "desc"] },
  { key: "marks", label: "Marks", aliases: ["marks", "mark"] },
  { key: "negativeMarks", label: "Negative Marks", aliases: ["negative_marks", "negative", "neg_marks"] },
  { key: "tags", label: "Tags", aliases: ["tags", "tag"] },
  { key: "source", label: "Reference / Source", aliases: ["source", "reference"] },
  { key: "exam", label: "Exam (Optional)", aliases: ["exam", "exam_name", "examination"] },
  { key: "textHi", label: "Question Text (HI)", aliases: ["question_hi", "text_hi", "hindi_question"] },
  { key: "explanationHi", label: "Explanation (HI)", aliases: ["explanation_hi", "solution_hi"] },
  { key: "option_a_hi", label: "Option A (HI)", aliases: ["option_a_hi", "opt_a_hi", "option1_hi", "opt_1_hi"] },
  { key: "option_b_hi", label: "Option B (HI)", aliases: ["option_b_hi", "opt_b_hi", "option2_hi", "opt_2_hi"] },
  { key: "option_c_hi", label: "Option C (HI)", aliases: ["option_c_hi", "opt_c_hi", "option3_hi", "opt_3_hi"] },
  { key: "option_d_hi", label: "Option D (HI)", aliases: ["option_d_hi", "opt_d_hi", "option4_hi", "opt_4_hi"] },
  { key: "image", label: "Question Image URL", aliases: ["image", "question_image", "image_url"] },
  { key: "solutionImage", label: "Explanation Image URL", aliases: ["solution_image", "explanation_image"] },
];

const EMPTY_QB_FORM: QuestionBankFormState = {
  id: "",
  questionCode: "",
  examId: "",
  subjectId: "",
  topicId: "",
  subtopic: "",
  text: "",
  textHi: "",
  image: "",
  solutionImage: "",
  options: ["", "", "", ""],
  optionsHi: ["", "", "", ""],
  type: "single",
  correctAnswers: [0],
  explanation: "",
  explanationHi: "",
  difficulty: "Medium",
  marks: 1,
  negativeMarks: 0,
  tagsInput: "",
  source: "",
};

function parseCsvRecords(rawText: string): string[][] {
  const input = rawText.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\r") {
      if (input[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((c) => c.trim().length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      if (row.some((c) => c.trim().length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  row.push(cell);
  if (row.some((c) => c.trim().length > 0)) rows.push(row);
  return rows;
}

function normalizeHeader(h: string): string {
  return h.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

function parseAnswerIndices(raw: string, optionCount: number): number[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const parts = trimmed.split(/[,;|/\s]+/).filter(Boolean);
  const indices: number[] = [];
  for (const part of parts) {
    const upper = part.toUpperCase();
    if (/^[A-F]$/.test(upper)) {
      const idx = upper.charCodeAt(0) - 65;
      if (idx >= 0 && idx < optionCount) indices.push(idx);
    } else if (/^[1-6]$/.test(part)) {
      const idx = Number(part) - 1;
      if (idx >= 0 && idx < optionCount) indices.push(idx);
    } else if (/^OPTION_?[A-F]$/i.test(upper)) {
      const idx = upper.charCodeAt(upper.length - 1) - 65;
      if (idx >= 0 && idx < optionCount) indices.push(idx);
    }
  }
  return Array.from(new Set(indices)).sort((a, b) => a - b);
}

function autoDetectCsvMapping(headers: string[]): Partial<Record<CsvTargetField, number>> {
  const normalized = headers.map(normalizeHeader);
  const mapping: Partial<Record<CsvTargetField, number>> = {};
  for (const field of CSV_MAPPING_FIELDS) {
    const idx = normalized.findIndex((h) => field.aliases.includes(h));
    if (idx >= 0) mapping[field.key] = idx;
  }
  return mapping;
}

function parseMappedCsvRows(
  records: string[][],
  mapping: Partial<Record<CsvTargetField, number>>,
  defaultExamName: string,
  defaultSubjectName: string,
  defaultTopicName: string
): { rows: BulkQuestionRow[]; headerError?: string } {
  if (records.length < 2) {
    return {
      rows: [],
      headerError: records.length === 1 ? "CSV has a header row but no question rows." : "Paste or upload CSV rows to preview.",
    };
  }

  const missingCols: string[] = [];
  if (mapping.text === undefined) missingCols.push("Question Text (question)");
  if (mapping.option_a === undefined) missingCols.push("Option A (option_a)");
  if (mapping.option_b === undefined) missingCols.push("Option B (option_b)");
  if (mapping.correct_answer === undefined) missingCols.push("Correct Answer (correct_answer)");
  if (missingCols.length > 0) {
    return {
      rows: [],
      headerError: `Missing or unmapped required column(s) in your CSV: ${missingCols.join(", ")}. Map them below to preview rows.`,
    };
  }

  const parsed: BulkQuestionRow[] = [];
  for (let r = 1; r < records.length; r++) {
    const rec = records[r];
    const get = (field: CsvTargetField) => {
      const idx = mapping[field];
      return idx !== undefined && idx >= 0 && idx < rec.length ? rec[idx].trim() : "";
    };

    const exam = get("exam") || defaultExamName;
    const subject = get("subject") || defaultSubjectName || "General Studies";
    const topic = get("topic") || defaultTopicName || "General";
    const subtopic = get("subtopic");
    const text = get("text");
    const textHi = get("textHi");
    const optA = get("option_a");
    const optB = get("option_b");
    const optC = get("option_c");
    const optD = get("option_d");
    const options = [optA, optB];
    if (optC || optD) {
      options.push(optC || "Option C");
      if (optD) options.push(optD);
    }

    const optionsHi = [
      get("option_a_hi"),
      get("option_b_hi"),
      get("option_c_hi"),
      get("option_d_hi"),
    ].filter(Boolean);
    const correctRaw = get("correct_answer");
    let correctAnswers = parseAnswerIndices(correctRaw, options.length);
    if (!correctAnswers.length && correctRaw) {
      const trimmedAns = correctRaw.trim().toLowerCase();
      const matchIdx = options.findIndex((opt) => opt && opt.trim().toLowerCase() === trimmedAns);
      if (matchIdx >= 0) correctAnswers = [matchIdx];
    }
    const explanation = get("explanation") || "See solution key.";
    const explanationHi = get("explanationHi");
    const diffRaw = get("difficulty").toLowerCase();
    const difficulty: "Easy" | "Medium" | "Hard" =
      diffRaw === "easy" ? "Easy" : diffRaw === "hard" ? "Hard" : "Medium";
    const typeRaw = get("type").toLowerCase();
    const type: "single" | "multiple" =
      typeRaw === "multiple" || correctAnswers.length > 1 ? "multiple" : "single";
    const marks = Math.max(1, Math.min(20, Math.round(Number(get("marks")) || 1)));
    const negativeMarks = Math.max(0, Math.min(10, Math.round(Number(get("negativeMarks")) || 0)));
    const tags = get("tags")
      .split(/[;|,]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12);
    const source = get("source");
    const image = get("image");
    const solutionImage = get("solutionImage");
    const language = textHi ? "Bilingual" : "English";

    const missingFields: string[] = [];
    if (!text) missingFields.push("Question Text");
    if (!optA) missingFields.push("Option A");
    if (!optB) missingFields.push("Option B");
    if (!correctRaw) missingFields.push("Correct Answer");
    else if (!correctAnswers.length) missingFields.push(`Valid Correct Answer ("${correctRaw}" invalid for ${options.length} options; use A–D)`);

    const error = missingFields.length ? `Missing: ${missingFields.join(", ")}` : undefined;

    parsed.push({
      rowNumber: r,
      exam,
      subject,
      topic,
      subtopic,
      text,
      textHi,
      image,
      solutionImage,
      options,
      optionsHi,
      type,
      correctAnswers,
      explanation,
      explanationHi,
      difficulty,
      marks,
      negativeMarks,
      tags,
      source,
      language,
      error,
    });
  }

  return { rows: parsed };
}

function parseJsonBulkQuestions(
  rawJson: string,
  defaultExamName: string,
  defaultSubjectName: string,
  defaultTopicName: string
): { rows: BulkQuestionRow[]; parseError?: string } {
  if (!rawJson.trim()) return { rows: [] };
  let parsedData: unknown;
  try {
    parsedData = JSON.parse(rawJson);
  } catch {
    return { rows: [], parseError: "Invalid JSON syntax. Provide a JSON array of question objects." };
  }
  const arr = Array.isArray(parsedData)
    ? parsedData
    : parsedData && typeof parsedData === "object" && Array.isArray((parsedData as { questions?: unknown[] }).questions)
      ? (parsedData as { questions: unknown[] }).questions
      : null;

  if (!arr) {
    return { rows: [], parseError: "JSON must be an array of question objects (or { questions: [...] })." };
  }

  const rows: BulkQuestionRow[] = arr.map((item, idx) => {
    const rec = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
    const exam = String(rec.exam ?? rec.examName ?? "").trim() || defaultExamName;
    const subject = String(rec.subject ?? rec.subjectName ?? "").trim() || defaultSubjectName || "General Studies";
    const topic = String(rec.topic ?? rec.topicName ?? "").trim() || defaultTopicName || "General";
    const subtopic = String(rec.subtopic ?? "").trim();
    const text = String(rec.text ?? rec.question ?? "").trim();
    const textHi = String(rec.textHi ?? rec.question_hi ?? "").trim();
    const options = Array.isArray(rec.options)
      ? rec.options.map((x) => String(x ?? "").trim()).filter(Boolean).slice(0, 4)
      : [
          rec.option_a ?? rec.option1 ?? rec.a,
          rec.option_b ?? rec.option2 ?? rec.b,
          rec.option_c ?? rec.option3 ?? rec.c,
          rec.option_d ?? rec.option4 ?? rec.d,
        ]
          .map((x) => String(x ?? "").trim())
          .filter(Boolean);
    while (options.length < 4) {
      options.push(`Option ${String.fromCharCode(65 + options.length)}`);
    }
    const optionsHi = Array.isArray(rec.optionsHi)
      ? rec.optionsHi.map((x) => String(x ?? "").trim()).filter(Boolean).slice(0, 4)
      : [];

    let correctAnswers: number[] = [];
    if (Array.isArray(rec.correctAnswers)) {
      correctAnswers = rec.correctAnswers.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < options.length);
    } else if (rec.correctAnswer !== undefined) {
      const idxNum = Number(rec.correctAnswer);
      if (Number.isInteger(idxNum) && idxNum >= 0 && idxNum < options.length) correctAnswers = [idxNum];
    } else if (rec.correct_answer !== undefined || rec.answer !== undefined) {
      correctAnswers = parseAnswerIndices(String(rec.correct_answer ?? rec.answer ?? ""), options.length);
    }

    const diffRaw = String(rec.difficulty ?? "Medium").toLowerCase();
    const difficulty: "Easy" | "Medium" | "Hard" =
      diffRaw === "easy" ? "Easy" : diffRaw === "hard" ? "Hard" : "Medium";
    const type: "single" | "multiple" =
      rec.type === "multiple" || correctAnswers.length > 1 ? "multiple" : "single";
    const marks = Math.max(1, Math.min(20, Math.round(Number(rec.marks) || 1)));
    const negativeMarks = Math.max(0, Math.min(10, Math.round(Number(rec.negativeMarks ?? rec.negative_marks) || 0.25)));
    const tags = Array.isArray(rec.tags)
      ? rec.tags.map((tItem) => String(tItem ?? "").trim()).filter(Boolean)
      : String(rec.tags ?? "")
          .split(/[;|,]+/)
          .map((tItem) => tItem.trim())
          .filter(Boolean);

    let error: string | undefined;
    if (!text) error = "Missing Question Text";
    else if (!options[0] || !options[1]) error = "Missing Option A or B";
    else if (!correctAnswers.length) error = "Missing or Invalid correctAnswers";

    return {
      rowNumber: idx + 1,
      exam,
      subject,
      topic,
      subtopic,
      text,
      textHi,
      image: String(rec.image ?? "").trim(),
      solutionImage: String(rec.solutionImage ?? rec.explanation_image ?? "").trim(),
      options,
      optionsHi,
      type,
      correctAnswers,
      explanation: String(rec.explanation ?? "").trim() || "See solution key.",
      explanationHi: String(rec.explanationHi ?? rec.explanation_hi ?? "").trim(),
      difficulty,
      marks,
      negativeMarks,
      tags,
      source: String(rec.source ?? rec.reference ?? "").trim(),
      language: textHi ? "Bilingual" : "English",
      error,
    };
  });

  return { rows };
}

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function formatShortDate(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "2-digit" });
}

const SAMPLE_CSV_TEMPLATE = `subject,topic,subtopic,difficulty,type,question,question_hi,option_a,option_b,option_c,option_d,correct_answer,explanation,marks,negative_marks,tags,source
Mathematics,Algebra,Linear Equations,Easy,single,"If 20% of x is 50, what is x?","यदि x का 20% = 50 है, तो x क्या होगा?",200,250,300,150,B,"20% of x = 50 implies x = 50 * 100 / 20 = 250.",1,0,"percentage;basics","SSC CGL PYQ"
Physics,Optics,Refraction,Medium,single,"Which phenomenon explains why a stick immersed in water appears bent?","पानी में डूबी छड़ी मुड़ी हुई क्यों दिखाई देती है?",Reflection,Refraction,Diffraction,Dispersion,B,"Light bends when travelling from water to air due to refraction.",2,0,"optics;light","NCERT Class 10"`;

const SAMPLE_JSON_TEMPLATE = JSON.stringify(
  [
    {
      subject: "Mathematics",
      topic: "Algebra",
      subtopic: "Quadratic Equations",
      difficulty: "Medium",
      type: "single",
      text: "If the roots of x^2 - 5x + k = 0 are equal, find k.",
      options: ["25/4", "4/25", "5", "20"],
      correctAnswers: [0],
      explanation: "Discriminant b^2 - 4ac = 0 => 25 - 4k = 0 => k = 25/4.",
      marks: 2,
      negativeMarks: 0,
      tags: ["algebra", "quadratics"],
      source: "SSC CHSL Mock",
    },
  ],
  null,
  2
);

export default function AdminView({
  t,
  data,
  allPosts,
  adminTab,
  setAdminTab,
  adminForm,
  setAdminForm,
  postForm,
  setPostForm,
  upiForm,
  setUpiForm,
  busy,
  run,
  post,
  load,
  setNotice,
  setError,
  postCategoryTag,
}: {
  t: Dict;
  data: WorkspaceData;
  allPosts: ExamPost[];
  adminTab: string;
  setAdminTab: (tab: string) => void;
  adminForm: AdminFormState;
  setAdminForm: React.Dispatch<React.SetStateAction<AdminFormState>>;
  postForm: PostFormState;
  setPostForm: React.Dispatch<React.SetStateAction<PostFormState>>;
  upiForm: { upiVpa: string; payeeName: string; customQrDataUrl: string };
  setUpiForm: React.Dispatch<React.SetStateAction<{ upiVpa: string; payeeName: string; customQrDataUrl: string }>>;
  busy: boolean;
  run: (fn: () => Promise<void>) => Promise<void>;
  post: (payload: Record<string, unknown>) => Promise<unknown>;
  load: () => Promise<void>;
  setNotice: (msg: string) => void;
  setError: (msg: string) => void;
  postCategoryTag: (cat: string) => { label: string; cls: string };
}) {
  const [dynamicPreviewQr, setDynamicPreviewQr] = useState("");
  const [confirmDeleteKey, setConfirmDeleteKey] = useState("");
  const [lbForm, setLbForm] = useState({ id: "", isFake: false, name: "", correctAnswers: 0, avatar: "" });
  const [editingLbId, setEditingLbId] = useState<string | null>(null);
  const [aiPostPrompt, setAiPostPrompt] = useState("");
  const [aiPostSourceText, setAiPostSourceText] = useState("");
  const [aiPostUseWebSearch, setAiPostUseWebSearch] = useState(true);
  const [aiPostBusy, setAiPostBusy] = useState(false);
  const [aiPostSources, setAiPostSources] = useState<Array<{ title: string; url: string }>>([]);
  const [postListSearch, setPostListSearch] = useState("");
  const [postListCategory, setPostListCategory] = useState("all");
  const [structuredSectionTab, setStructuredSectionTab] = useState<"seo" | "dates" | "vacancies" | "syllabus" | "faqs">("seo");
  const postEditorRef = useRef<HTMLDivElement | null>(null);

  const buildCatalogSyllabusForExam = (targetExamId: string, weightages?: ExamSubjectWeightage[]): SyllabusSection[] => {
    const examObj = data.exams.find((e) => e.id === targetExamId);
    if (examObj?.syllabus && examObj.syllabus.length > 0) {
      return examObj.syllabus.map((st) => ({
        ...st,
        subjects: (st.subjects ?? []).map((sub) => ({
          ...sub,
          topicsEn: [...(sub.topicsEn ?? [])],
          topicsHi: [...(sub.topicsHi ?? [])],
        })),
      }));
    }
    const chosenWeightages = (weightages && weightages.length > 0 ? weightages : examObj?.subjectWeightages) ?? [];
    const subjectIdsFromWeightage = chosenWeightages.map((w) => w.subjectId);
    const matchingSubjects = subjectIdsFromWeightage.length
      ? data.subjects.filter((s) => !s.deleted && subjectIdsFromWeightage.includes(s.id))
      : data.subjects.filter((s) => !s.deleted && s.examId === targetExamId);
    if (!matchingSubjects.length) return [];
    const totalQuestionsDefault = matchingSubjects.length * 25;
    const totalMarksDefault = matchingSubjects.length * 50;
    return [
      {
        stageEn: `${examObj?.name || "Exam"} Pattern & Detailed Syllabus`,
        stageHi: `${examObj?.name || "परीक्षा"} पैटर्न एवं विस्तृत सिलेबस`,
        modeEn: "Online CBT",
        modeHi: "ऑनलाइन CBT",
        durationEn: "60 Minutes",
        durationHi: "60 मिनट",
        negativeMarkingEn: formatNegativeMarkTag(resolveExamDefaultNegativeMark(examObj, 0.25)),
        negativeMarkingHi: formatNegativeMarkTag(resolveExamDefaultNegativeMark(examObj, 0.25), "hi"),
        totalQuestions: totalQuestionsDefault,
        totalMarks: totalMarksDefault,
        subjects: matchingSubjects.map((sub) => {
          const wObj = chosenWeightages.find((w) => w.subjectId === sub.id);
          const excluded = new Set((wObj?.excludedSubtopics ?? []).map((x) => x.trim().toLowerCase()));
          const subTopics = data.topics.filter((tp) => !tp.deleted && tp.subjectId === sub.id);
          const topicLines = subTopics.map((tp) => {
            const activeSubs = (tp.subtopics ?? []).filter((st) => !excluded.has(st.trim().toLowerCase()));
            return activeSubs.length ? `${tp.name}: ${activeSubs.join(", ")}` : tp.name;
          });
          return {
            nameEn: sub.name,
            nameHi: sub.name,
            questionCount: 25,
            totalMarks: 50,
            marks: "50 Marks (25 Qs)",
            topicsEn: topicLines,
            topicsHi: topicLines,
          };
        }),
      },
    ];
  };

  const toPostSlug = (raw: string) =>
    raw
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/\+/g, " plus ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 96);

  const resetPostForm = () => {
    setPostForm({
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
    setAiPostSources([]);
  };

  const startEditPost = (p: ExamPost) => {
    setPostForm({
      id: p.id,
      examId: p.examId ?? "",
      slug: p.slug || toPostSlug(p.titleEn),
      category: p.category || "latest_jobs",
      organizationEn: p.organizationEn || "",
      organizationHi: p.organizationHi || "",
      titleEn: p.titleEn || "",
      titleHi: p.titleHi || "",
      summaryEn: p.summaryEn || "",
      summaryHi: p.summaryHi || "",
      bodyEn: p.bodyEn || "",
      bodyHi: p.bodyHi || "",
      vacancies: p.vacancies || "",
      eligibilityEn: p.eligibilityEn || "",
      eligibilityHi: p.eligibilityHi || "",
      applicationFeeEn: p.applicationFeeEn ?? "",
      applicationFeeHi: p.applicationFeeHi ?? "",
      ageLimitEn: p.ageLimitEn ?? "",
      ageLimitHi: p.ageLimitHi ?? "",
      selectionProcessEn: p.selectionProcessEn ?? "",
      selectionProcessHi: p.selectionProcessHi ?? "",
      officialUrl: p.officialUrl ?? "",
      statusBadgeEn: p.statusBadgeEn ?? "",
      statusBadgeHi: p.statusBadgeHi ?? "",
      applyDeadline: p.applyDeadline || "",
      examDateLabel: p.examDateLabel || "",
      seoTitle: p.seoTitle ?? "",
      seoDescription: p.seoDescription ?? "",
      seoKeywords: Array.isArray(p.seoKeywords) ? p.seoKeywords.join(", ") : "",
      focusKeyword: p.focusKeyword ?? "",
      canonicalUrl: p.canonicalUrl ?? "",
      ogImage: p.ogImage ?? "",
      noIndex: Boolean(p.noIndex),
      featured: Boolean(p.featured),
      importantDates: (p.importantDates ?? []).map((d) => ({ ...d })),
      vacancyBreakdown: (p.vacancyBreakdown ?? []).map((v) => ({ ...v })),
      syllabus: (p.syllabus ?? []).map((st) => ({
        ...st,
        subjects: (st.subjects ?? []).map((sub) => ({
          ...sub,
          topicsEn: [...(sub.topicsEn ?? [])],
          topicsHi: [...(sub.topicsHi ?? [])],
        })),
      })),
      faqs: (p.faqs ?? []).map((fq) => ({ ...fq })),
    });
    setAiPostSources([]);
    setNotice(`Editing "${p.titleEn}". Update details or SEO fields below and click Save Changes.`);
    postEditorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const autoFillSeoFromPost = () => {
    const title = postForm.titleEn.trim();
    if (!title) {
      setError("Enter an English title first so SEO fields can be generated.");
      return;
    }
    const org = postForm.organizationEn.trim();
    const catLabel =
      postForm.category === "admit_card"
        ? "Admit Card"
        : postForm.category === "result"
        ? "Result"
        : postForm.category === "answer_key"
        ? "Answer Key"
        : postForm.category === "syllabus"
        ? "Syllabus"
        : "Notification";
    const linkedExam = data.exams.find((e) => e.id === postForm.examId);
    const shortTitle = title.length <= 58 ? title : `${title.slice(0, 55).trim()}...`;
    const vacPart = postForm.vacancies.trim() ? `${postForm.vacancies.trim()}, ` : "";
    const deadlinePart = postForm.applyDeadline.trim() ? `Apply / Status: ${postForm.applyDeadline.trim()}. ` : "";
    const eligPart = postForm.eligibilityEn.trim() ? `Eligibility: ${postForm.eligibilityEn.trim()}. ` : "";
    const rawDesc = `Check ${title} details — ${vacPart}${eligPart}${deadlinePart}Read full bilingual syllabus & practice free mock tests.`;
    const seoDesc = rawDesc.length <= 158 ? rawDesc : `${rawDesc.slice(0, 155).trim()}...`;
    const focus = (linkedExam?.name ? `${linkedExam.name} ${catLabel}` : title.split(/[:|–-]/)[0]).trim().slice(0, 60);
    const kwList = Array.from(
      new Set(
        [
          focus,
          org,
          `${org} ${catLabel}`.trim(),
          linkedExam?.name || "",
          linkedExam ? `${linkedExam.name} mock test` : "",
          "latest government exam updates",
          "sarkari exam syllabus",
        ]
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
    setPostForm((prev) => ({
      ...prev,
      slug: prev.slug.trim() || toPostSlug(title),
      seoTitle: shortTitle,
      seoDescription: seoDesc,
      focusKeyword: prev.focusKeyword?.trim() || focus,
      seoKeywords: kwList.join(", "),
    }));
    setNotice("SEO title, description, focus keyword, and keywords auto-filled from article.");
  };

  const generateStarterFaqs = () => {
    const title = postForm.titleEn.trim() || "this exam update";
    const titleHi = postForm.titleHi.trim() || title;
    const starter: Array<{ questionEn: string; questionHi: string; answerEn: string; answerHi: string }> = [
      {
        questionEn: `What is the last date or status for ${title}?`,
        questionHi: `${titleHi} की अंतिम तिथि या स्थिति क्या है?`,
        answerEn: `${postForm.applyDeadline.trim() || "Check the official portal for dates."} Exam window: ${postForm.examDateLabel.trim() || "Upcoming"}.`,
        answerHi: `${postForm.applyDeadline.trim() || "आधिकारिक पोर्टल देखें।"} परीक्षा समय: ${postForm.examDateLabel.trim() || "आगामी"}।`,
      },
      {
        questionEn: `What is the eligibility criteria and total vacancies for ${title}?`,
        questionHi: `${titleHi} के लिए पात्रता और कुल पद कितने हैं?`,
        answerEn: `Total vacancies: ${postForm.vacancies.trim() || "As per notification"}. Eligibility: ${postForm.eligibilityEn.trim() || "See official notification"}. Age limit: ${postForm.ageLimitEn.trim() || "As per govt rules"}.`,
        answerHi: `कुल पद: ${postForm.vacancies.trim() || "अधिसूचना के अनुसार"}। योग्यता: ${postForm.eligibilityHi.trim() || postForm.eligibilityEn.trim() || "आधिकारिक अधिसूचना देखें"}।`,
      },
      {
        questionEn: `What is the selection process and how to prepare for ${title}?`,
        questionHi: `${titleHi} की चयन प्रक्रिया क्या है और तैयारी कैसे करें?`,
        answerEn: `Selection involves ${postForm.selectionProcessEn.trim() || "written CBT / merit evaluation"}. Practice bilingual mock tests and review the syllabus above on AllIndiamocktest.`,
        answerHi: `चयन प्रक्रिया में ${postForm.selectionProcessHi.trim() || postForm.selectionProcessEn.trim() || "लिखित परीक्षा / मेरिट"} शामिल है। AllIndiamocktest पर द्विभाषी मॉक टेस्ट का अभ्यास करें।`,
      },
    ];
    setPostForm((prev) => ({
      ...prev,
      faqs: [...(prev.faqs ?? []), ...starter].slice(0, 10),
    }));
    setStructuredSectionTab("faqs");
    setNotice("3 bilingual FAQ Schema items added! Review or customize them below.");
  };

  const handleAiGenerateExamPost = async () => {
    if (!aiPostPrompt.trim() && !aiPostSourceText.trim()) {
      setError("Enter an exam update topic or paste notification text first.");
      return;
    }
    setAiPostBusy(true);
    setError("");
    try {
      const selectedExam = data.exams.find((e) => e.id === postForm.examId);
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "adminGenerateExamPost",
          prompt: aiPostPrompt.trim(),
          sourceText: aiPostSourceText.trim(),
          category: postForm.category,
          examName: selectedExam?.name ?? "",
          useWebSearch: aiPostUseWebSearch,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        draft?: {
          slug?: string;
          category?: string;
          organizationEn?: string;
          organizationHi?: string;
          titleEn?: string;
          titleHi?: string;
          summaryEn?: string;
          summaryHi?: string;
          bodyEn?: string;
          bodyHi?: string;
          vacancies?: string;
          eligibilityEn?: string;
          eligibilityHi?: string;
          applicationFeeEn?: string;
          applicationFeeHi?: string;
          ageLimitEn?: string;
          ageLimitHi?: string;
          selectionProcessEn?: string;
          selectionProcessHi?: string;
          officialUrl?: string;
          statusBadgeEn?: string;
          statusBadgeHi?: string;
          applyDeadline?: string;
          examDateLabel?: string;
          seoTitle?: string;
          seoDescription?: string;
          seoKeywords?: string[];
          suggestedExamName?: string;
          importantDates?: PostFormState["importantDates"];
          vacancyBreakdown?: PostFormState["vacancyBreakdown"];
          syllabus?: PostFormState["syllabus"];
        };
        sources?: Array<{ title: string; url: string }>;
        searchFallbackUsed?: boolean;
      };
      if (!res.ok || !json.draft) {
        throw new Error(json.error || "Failed to generate AI exam post.");
      }
      const d = json.draft;
      let matchedExamId = postForm.examId;
      if (!matchedExamId && d.suggestedExamName) {
        const needle = d.suggestedExamName.toLowerCase();
        const found = data.exams.find((e) => {
          const nm = e.name.toLowerCase();
          return nm === needle || nm.includes(needle) || needle.includes(nm);
        });
        if (found) matchedExamId = found.id;
      }

      setPostForm((prev) => ({
        ...prev,
        examId: matchedExamId,
        slug: d.slug || toPostSlug(d.titleEn || prev.titleEn),
        category: d.category || prev.category,
        organizationEn: d.organizationEn || prev.organizationEn,
        organizationHi: d.organizationHi || prev.organizationHi,
        titleEn: d.titleEn || prev.titleEn,
        titleHi: d.titleHi || prev.titleHi,
        summaryEn: d.summaryEn || prev.summaryEn,
        summaryHi: d.summaryHi || prev.summaryHi,
        bodyEn: d.bodyEn || prev.bodyEn,
        bodyHi: d.bodyHi || prev.bodyHi,
        vacancies: d.vacancies || prev.vacancies,
        eligibilityEn: d.eligibilityEn || prev.eligibilityEn,
        eligibilityHi: d.eligibilityHi || prev.eligibilityHi,
        applicationFeeEn: d.applicationFeeEn || prev.applicationFeeEn,
        applicationFeeHi: d.applicationFeeHi || prev.applicationFeeHi,
        ageLimitEn: d.ageLimitEn || prev.ageLimitEn,
        ageLimitHi: d.ageLimitHi || prev.ageLimitHi,
        selectionProcessEn: d.selectionProcessEn || prev.selectionProcessEn,
        selectionProcessHi: d.selectionProcessHi || prev.selectionProcessHi,
        officialUrl: d.officialUrl || prev.officialUrl,
        statusBadgeEn: d.statusBadgeEn || prev.statusBadgeEn,
        statusBadgeHi: d.statusBadgeHi || prev.statusBadgeHi,
        applyDeadline: d.applyDeadline || prev.applyDeadline,
        examDateLabel: d.examDateLabel || prev.examDateLabel,
        seoTitle: d.seoTitle || "",
        seoDescription: d.seoDescription || "",
        seoKeywords: Array.isArray(d.seoKeywords) ? d.seoKeywords.join(", ") : "",
        importantDates: Array.isArray(d.importantDates) ? d.importantDates : [],
        vacancyBreakdown: Array.isArray(d.vacancyBreakdown) ? d.vacancyBreakdown : [],
        syllabus: Array.isArray(d.syllabus) ? d.syllabus : [],
      }));
      setAiPostSources(Array.isArray(json.sources) ? json.sources : []);
      setNotice(
        json.searchFallbackUsed
          ? "AI bilingual SEO draft generated (without live web search due to Search Grounding quota). Please verify official dates/URL before publishing."
          : "AI bilingual SEO draft generated! Review the fields below and click Publish update."
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "AI generation failed.");
    } finally {
      setAiPostBusy(false);
    }
  };

  // Categories
  const [categoryForm, setCategoryForm] = useState<{
    id: string;
    previousName: string;
    name: string;
    description: string;
    active: boolean;
  }>({ id: "", previousName: "", name: "", description: "", active: true });

  // Examinations + Exam Question Builder
  const [examSearch, setExamSearch] = useState("");
  const [examSubjectPickId, setExamSubjectPickId] = useState("");
  const [customExcludedSubtopicDraft, setCustomExcludedSubtopicDraft] = useState<Record<string, string>>({});
  const [builderExamId, setBuilderExamId] = useState("");
  const [builderTab, setBuilderTab] = useState<"assigned" | "pick">("assigned");
  const [pickerSubjectId, setPickerSubjectId] = useState("");
  const [pickerTopicIds, setPickerTopicIds] = useState<string[]>([]);
  const [pickerTags, setPickerTags] = useState<string[]>([]);
  const [pickerTagText, setPickerTagText] = useState("");
  const [pickerDifficulty, setPickerDifficulty] = useState("");
  const [pickerImportSheet, setPickerImportSheet] = useState("");
  const [pickerSearch, setPickerSearch] = useState("");
  const [pickerPage, setPickerPage] = useState(1);
  const [pickerServerQuestions, setPickerServerQuestions] = useState<Question[] | null>(null);
  const [pickerServerHasMore, setPickerServerHasMore] = useState(false);
  const [pickerHasFetched, setPickerHasFetched] = useState(false);
  const [pickerFiltersDirty, setPickerFiltersDirty] = useState(false);
  const [pickerLoadingPage, setPickerLoadingPage] = useState(false);
  const pickerStaticOffsetMapRef = useRef<Record<number, number>>({ 1: 0 });
  const pickerActiveFiltersRef = useRef<{
    subjectId: string;
    topicIds: string[];
    difficulty: string;
    tags: string[];
    importSheet: string;
    search: string;
  }>({
    subjectId: "",
    topicIds: [],
    difficulty: "",
    tags: [],
    importSheet: "",
    search: "",
  });
  const [extraQuestionsById, setExtraQuestionsById] = useState<Record<string, Question>>({});
  const [pickerAssignedIdsByExam, setPickerAssignedIdsByExam] = useState<Record<string, string[]>>({});
  const [showAllBuilderSubjects, setShowAllBuilderSubjects] = useState(false);
  const [pickerSelectedIds, setPickerSelectedIds] = useState<string[]>([]);
  const [pickerMarksOverride, setPickerMarksOverride] = useState("");
  const [pickerNegOverride, setPickerNegOverride] = useState("");
  const [comboEasy, setComboEasy] = useState("5");
  const [comboMedium, setComboMedium] = useState("5");
  const [comboHard, setComboHard] = useState("2");
  const [supportUnread, setSupportUnread] = useState(0);
  const defaultNegRatio = normalizeNegativeMarkRatio(
    data.systemSettings?.defaultNegativeMarkRatio ?? (data.systemSettings?.defaultNegativeMarking === false ? 0 : 0.25),
    0.25
  );
  const [testSettingsForm, setTestSettingsForm] = useState({
    defaultTestDuration: data.systemSettings?.defaultTestDuration ?? 30,
    defaultQuestionCount: data.systemSettings?.defaultQuestionCount ?? 25,
    defaultNegativeMarking: defaultNegRatio > 0,
    defaultNegativeMarkRatio: defaultNegRatio,
    defaultDifficulty: data.systemSettings?.defaultDifficulty ?? "Medium",
  });
  const [selectedSourceToDelete, setSelectedSourceToDelete] = useState("");
  const [confirmSheetDeleteKey, setConfirmSheetDeleteKey] = useState("");
  const [mockTestForm, setMockTestForm] = useState<{
    id: string;
    title: string;
    description: string;
    examId: string;
    subjectIds: string[];
    topicIds: string[];
    defaultDuration: number;
    easyCount: number;
    mediumCount: number;
    hardCount: number;
    negativeMarking: boolean;
    negativeMarkRatio: number;
    active: boolean;
  }>({
    id: "",
    title: "",
    description: "",
    examId: "",
    subjectIds: [],
    topicIds: [],
    defaultDuration: data.systemSettings?.defaultTestDuration ?? 30,
    easyCount: 8,
    mediumCount: 12,
    hardCount: 5,
    negativeMarking: defaultNegRatio > 0,
    negativeMarkRatio: defaultNegRatio,
    active: true,
  });



  // Subjects & Topics
  const [subjectEditId, setSubjectEditId] = useState("");
  const [subjectExamIdInput, setSubjectExamIdInput] = useState("");
  const [subjectNameInput, setSubjectNameInput] = useState("");
  const [topicEditId, setTopicEditId] = useState("");
  const [topicSubjectIdInput, setTopicSubjectIdInput] = useState("");
  const [topicNameInput, setTopicNameInput] = useState("");
  const [topicSubtopicsInput, setTopicSubtopicsInput] = useState("");
  const [directoryScopeFilter, setDirectoryScopeFilter] = useState<string>("");

  // Question Bank Repository View
  const [qbSubView, setQbSubView] = useState<"table" | "form" | "bulk">("table");
  const [qbForm, setQbForm] = useState<QuestionBankFormState>(EMPTY_QB_FORM);
  const [qbSearch, setQbSearch] = useState("");
  const [qbSubjectFilter, setQbSubjectFilter] = useState("");
  const [qbTopicFilter, setQbTopicFilter] = useState("");
  const [qbDiffFilter, setQbDiffFilter] = useState("");
  const [qbImportSheetFilter, setQbImportSheetFilter] = useState("");
  const [qbPage, setQbPage] = useState(1);
  const [qbSelectedIds, setQbSelectedIds] = useState<string[]>([]);
  const [qbTargetExamId, setQbTargetExamId] = useState("");
  const [viewingQuestion, setViewingQuestion] = useState<Question | null>(null);
  const [serverPagedQuestions, setServerPagedQuestions] = useState<Question[] | null>(null);
  const [serverHasMore, setServerHasMore] = useState(false);
  const [qbHasFetched, setQbHasFetched] = useState(false);
  const [qbFiltersDirty, setQbFiltersDirty] = useState(false);
  const staticOffsetMapRef = useRef<Record<number, number>>({ 1: 0 });
  const qbActiveFiltersRef = useRef<{
    subjectId: string;
    topicId: string;
    difficulty: string;
    importSheetFilter: string;
    search: string;
  }>({
    subjectId: "",
    topicId: "",
    difficulty: "",
    importSheetFilter: "",
    search: "",
  });
  const [qbLoadingPage, setQbLoadingPage] = useState(false);
  const [forceDeletePrompt, setForceDeletePrompt] = useState<{
    mode: "single" | "bulk";
    ids: string[];
    message: string;
    inUseExams: Array<{ id: string; name: string }>;
  } | null>(null);

  // Bulk Upload (CSV + JSON + Column Mapper)
  const [bulkFormat, setBulkFormat] = useState<"csv" | "json">("csv");
  const [bulkRawText, setBulkRawText] = useState("");
  const [bulkFileName, setBulkFileName] = useState("");
  const [csvColumnMap, setCsvColumnMap] = useState<Partial<Record<CsvTargetField, number>>>({});
  const [bulkDefaultExamId, setBulkDefaultExamId] = useState("");
  const [bulkDefaultSubjectId, setBulkDefaultSubjectId] = useState("");
  const [bulkDefaultTopicId, setBulkDefaultTopicId] = useState("");
  const [bulkAutoCreate, setBulkAutoCreate] = useState(true);
  const [bulkServerFailures, setBulkServerFailures] = useState<Array<{ rowNumber: number; reason: string }>>([]);

  useEffect(() => {
    if (adminTab !== "UPI & QR Settings" || upiForm.customQrDataUrl) return;
    let cancelled = false;
    const vpa = upiForm.upiVpa || "allindiamocktest@upi";
    const pn = upiForm.payeeName || "AllIndiamocktest";
    const intentUrl = `upi://pay?pa=${encodeURIComponent(vpa)}&pn=${encodeURIComponent(pn)}&am=29.00&cu=INR&tn=${encodeURIComponent("AllIndiamocktest Preview")}`;

    void import("qrcode").then((QRCode) =>
      QRCode.toDataURL(intentUrl, {
        width: 220,
        margin: 2,
        color: { dark: "#1d2a44", light: "#ffffff" },
      }).then((url) => {
        if (!cancelled) setDynamicPreviewQr(url);
      })
    );

    return () => {
      cancelled = true;
    };
  }, [adminTab, upiForm.upiVpa, upiForm.payeeName, upiForm.customQrDataUrl]);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/support?scope=admin&unreadOnly=1", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { totalUnread?: number } | null) => {
        if (!cancelled && json && typeof json.totalUnread === "number") {
          setSupportUnread(json.totalUnread);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const categories: CategoryItem[] = useMemo(
    () => (data.categories?.length ? data.categories : DEFAULT_EXAM_CATEGORIES),
    [data.categories]
  );

  const activeCategoryOptions = useMemo(() => {
    const names = categories.filter((c) => c.active).map((c) => c.name);
    if (adminForm.category && !names.includes(adminForm.category)) {
      names.push(adminForm.category);
    }
    return names;
  }, [categories, adminForm.category]);

  const examNameMap = useMemo(() => new Map(data.exams.map((e) => [e.id, e.name])), [data.exams]);
  const subjectMap = useMemo(() => new Map(data.subjects.map((s) => [s.id, s])), [data.subjects]);
  const topicMap = useMemo(() => new Map(data.topics.map((tp) => [tp.id, tp])), [data.topics]);

  const subjectDisplayLabel = (s: Subject) =>
    s.examId ? `${s.name} (${examNameMap.get(s.examId) || "Exam"})` : `${s.name} (Reusable)`;

  const allQuestions = useMemo(() => data.admin?.questions ?? [], [data.admin?.questions]);
  const hasMoreQuestions = Boolean(data.admin?.hasMore);
  const totalBankQuestions = data.admin?.totalQuestions ?? allQuestions.length;

  const mergeExtraQuestions = useCallback((rows: Question[]) => {
    if (!rows.length) return;
    setExtraQuestionsById((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const q of rows) {
        const existing = prev[q.id];
        if (!existing || (!q.isSummary && existing.isSummary) || existing.updatedAt !== q.updatedAt) {
          next[q.id] = q;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, []);

  const questionById = useMemo(() => {
    const map = new Map<string, Question>(Object.entries(extraQuestionsById));
    for (const q of allQuestions) {
      const existing = map.get(q.id);
      if (!existing || !q.isSummary || existing.isSummary) {
        map.set(q.id, q);
      }
    }
    return map;
  }, [allQuestions, extraQuestionsById]);

  const discoveredQuestions = useMemo(() => {
    const map = new Map<string, Question>();
    for (const q of Object.values(extraQuestionsById)) map.set(q.id, q);
    for (const q of allQuestions) map.set(q.id, q);
    return Array.from(map.values());
  }, [allQuestions, extraQuestionsById]);

  const { importSheetGroups, sourceGroups, sheetFilterOptions } = useMemo(() => {
    const sheetCounts = new Map<string, number>();
    const sourceCounts = new Map<string, number>();
    for (const q of discoveredQuestions) {
      const sheet = q.importSheet ? q.importSheet.trim() : "";
      const src = q.source ? q.source.trim() : "";
      if (sheet) sheetCounts.set(sheet, (sheetCounts.get(sheet) ?? 0) + 1);
      if (src) sourceCounts.set(src, (sourceCounts.get(src) ?? 0) + 1);
    }
    const sheets = Array.from(sheetCounts.entries())
      .map(([name, count]) => ({ key: `sheet:${name}`, matchType: "importSheet" as const, name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    const sources = Array.from(sourceCounts.entries())
      .map(([name, count]) => ({ key: `source:${name}`, matchType: "source" as const, name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    return {
      importSheetGroups: sheets,
      sourceGroups: sources,
      sheetFilterOptions: [...sheets, ...sources],
    };
  }, [discoveredQuestions]);

  // Map questionId -> active exams using it
  const examsUsingQuestionMap = useMemo(() => {
    const map = new Map<string, Array<{ id: string; name: string; mapping: ExamQuestionMapping }>>();
    for (const m of data.examQuestions ?? []) {
      if (m.deleted) continue;
      const exName = examNameMap.get(m.examId);
      if (!exName) continue;
      const arr = map.get(m.questionId) ?? [];
      arr.push({ id: m.examId, name: exName, mapping: m });
      map.set(m.questionId, arr);
    }
    return map;
  }, [data.examQuestions, examNameMap]);

  // Examinations list
  const filteredExamsList = useMemo(
    () =>
      data.exams.filter((e) =>
        `${e.name} ${e.category} ${e.description || ""}`.toLowerCase().includes(examSearch.toLowerCase())
      ),
    [data.exams, examSearch]
  );

  const subtopicsBySubjectId = useMemo(() => {
    const map = new Map<string, string[]>();
    const seenBySub = new Map<string, Set<string>>();
    const addSubtopic = (subId: string, raw: string | null | undefined) => {
      const trimmed = String(raw ?? "").trim();
      if (!trimmed) return;
      const lower = trimmed.toLowerCase();
      const seen = seenBySub.get(subId) ?? new Set<string>();
      if (seen.has(lower)) return;
      seen.add(lower);
      seenBySub.set(subId, seen);
      const list = map.get(subId) ?? [];
      list.push(trimmed);
      map.set(subId, list);
    };
    for (const tp of data.topics) {
      for (const st of tp.subtopics ?? []) addSubtopic(tp.subjectId, st);
    }
    for (const q of discoveredQuestions) {
      if (q.subtopic) addSubtopic(q.subjectId, q.subtopic);
    }
    return map;
  }, [data.topics, discoveredQuestions]);

  const examWeightageEligibleSubjects = useMemo(() => {
    const selectedIds = new Set((adminForm.subjectWeightages ?? []).map((w) => w.subjectId));
    return data.subjects.filter(
      (s) => !s.deleted && (!s.examId || s.examId === adminForm.id || selectedIds.has(s.id))
    );
  }, [data.subjects, adminForm.id, adminForm.subjectWeightages]);

  const examWeightageTotalPct = useMemo(
    () =>
      Math.round(
        (adminForm.subjectWeightages ?? []).reduce((sum, w) => sum + (Number(w.percentage) || 0), 0) * 100
      ) / 100,
    [adminForm.subjectWeightages]
  );

  // Subject & Topic Directory groups
  const globalSubjects = useMemo(() => data.subjects.filter((s) => !s.examId), [data.subjects]);
  const filteredDirectoryExams = useMemo(() => {
    if (directoryScopeFilter === "__global__") return [];
    if (directoryScopeFilter) return data.exams.filter((e) => e.id === directoryScopeFilter);
    return data.exams;
  }, [data.exams, directoryScopeFilter]);

  // Question Bank Table filtering & pagination
  const qbFilteredTopics = useMemo(
    () => (qbSubjectFilter ? data.topics.filter((tp) => tp.subjectId === qbSubjectFilter) : data.topics),
    [data.topics, qbSubjectFilter]
  );

  const filteredQuestions = useMemo(() => {
    const term = qbSearch.trim().toLowerCase();
    return allQuestions.filter((q) => {
      if (qbSubjectFilter && q.subjectId !== qbSubjectFilter) return false;
      if (qbTopicFilter && q.topicId !== qbTopicFilter) return false;
      if (qbDiffFilter && q.difficulty !== qbDiffFilter) return false;
      if (qbImportSheetFilter) {
        if (qbImportSheetFilter.startsWith("sheet:")) {
          const target = qbImportSheetFilter.slice(6);
          if ((q.importSheet ?? "").trim() !== target) return false;
        } else if (qbImportSheetFilter.startsWith("source:")) {
          const target = qbImportSheetFilter.slice(7);
          if ((q.source ?? "").trim() !== target) return false;
        }
      }
      if (!term) return true;
      const subName = subjectMap.get(q.subjectId)?.name ?? "";
      const tpName = (q.topicId && topicMap.get(q.topicId)?.name) ?? "";
      return `${q.questionCode || ""} ${q.id} ${q.text} ${q.textHi || ""} ${subName} ${tpName} ${q.subtopic || ""} ${(q.tags || []).join(" ")} ${q.source || ""} ${q.importSheet || ""}`
        .toLowerCase()
        .includes(term);
    });
  }, [allQuestions, qbSubjectFilter, qbTopicFilter, qbDiffFilter, qbImportSheetFilter, qbSearch, subjectMap, topicMap]);

  const QB_PAGE_SIZE = 15;

  const hasAnyQbFilter = Boolean(
    qbSearch.trim() || qbSubjectFilter || qbTopicFilter || qbDiffFilter || qbImportSheetFilter
  );

  const fetchQbPage = useCallback(
    async (
      targetPage: number,
      overrideFilters?: {
        subjectId: string;
        topicId: string;
        difficulty: string;
        importSheetFilter: string;
        search: string;
      }
    ) => {
      const filters = overrideFilters ?? {
        subjectId: qbSubjectFilter,
        topicId: qbTopicFilter,
        difficulty: qbDiffFilter,
        importSheetFilter: qbImportSheetFilter,
        search: qbSearch.trim(),
      };
      if (overrideFilters || targetPage === 1) {
        qbActiveFiltersRef.current = filters;
        if (targetPage === 1) {
          staticOffsetMapRef.current = { 1: 0 };
        }
      }
      setQbLoadingPage(true);
      try {
        const importSheetVal = filters.importSheetFilter.startsWith("sheet:")
          ? filters.importSheetFilter.slice(6)
          : !filters.importSheetFilter.startsWith("source:") && filters.importSheetFilter
            ? filters.importSheetFilter
            : undefined;
        const sourceVal = filters.importSheetFilter.startsWith("source:")
          ? filters.importSheetFilter.slice(7)
          : undefined;
        const r = await fetch("/api/app", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "adminListQuestions",
            page: targetPage,
            pageSize: QB_PAGE_SIZE,
            staticOffset: staticOffsetMapRef.current[targetPage],
            subjectId: filters.subjectId || undefined,
            topicId: filters.topicId || undefined,
            difficulty: filters.difficulty || undefined,
            importSheet: importSheetVal,
            source: sourceVal,
            search: filters.search || undefined,
          }),
        });
        const res = r.ok
          ? ((await r.json()) as { questions?: Question[]; hasMore?: boolean; nextStaticOffset?: number })
          : null;
        if (res && Array.isArray(res.questions)) {
          mergeExtraQuestions(res.questions);
          setServerPagedQuestions(res.questions);
          setServerHasMore(Boolean(res.hasMore));
          setQbPage(targetPage);
          setQbHasFetched(true);
          setQbFiltersDirty(false);
          if (typeof res.nextStaticOffset === "number") {
            staticOffsetMapRef.current[targetPage + 1] = res.nextStaticOffset;
          }
        }
      } catch {
        // Keep existing state on network error
      } finally {
        setQbLoadingPage(false);
      }
    },
    [qbSubjectFilter, qbTopicFilter, qbDiffFilter, qbImportSheetFilter, qbSearch, mergeExtraQuestions]
  );

  const isServerPaged = Boolean(hasMoreQuestions && serverPagedQuestions !== null);
  const qbTotalPages = Math.max(1, Math.ceil(filteredQuestions.length / QB_PAGE_SIZE));
  const safeQbPage = isServerPaged ? qbPage : Math.min(qbPage, qbTotalPages);
  const pagedQuestions = useMemo(
    () =>
      isServerPaged && serverPagedQuestions
        ? serverPagedQuestions
        : hasMoreQuestions
          ? []
          : filteredQuestions.slice((safeQbPage - 1) * QB_PAGE_SIZE, safeQbPage * QB_PAGE_SIZE),
    [isServerPaged, serverPagedQuestions, hasMoreQuestions, filteredQuestions, safeQbPage]
  );

  // Form cascading topic & subtopics
  const formSubjectTopics = useMemo(
    () => data.topics.filter((tp) => tp.subjectId === qbForm.subjectId),
    [data.topics, qbForm.subjectId]
  );
  const selectedFormTopic = useMemo(
    () => data.topics.find((tp) => tp.id === qbForm.topicId),
    [data.topics, qbForm.topicId]
  );

  // Exam Question Builder data (subject totals from cached stats — 0 extra DB row reads)
  const builderExam = useMemo(() => data.exams.find((e) => e.id === builderExamId) || null, [data.exams, builderExamId]);

  const builderSubjectStats = useMemo(() => {
    if (!builderExamId) {
      return {
        totalAssigned: 0,
        activeSubjectCount: 0,
        subjectRows: [] as Array<{ subjectId: string; name: string; scopeLabel: string; count: number; pct: number }>,
        allSubjectRows: [] as Array<{ subjectId: string; name: string; scopeLabel: string; count: number; pct: number }>,
      };
    }
    const rawMap = data.examSubjectCounts?.[builderExamId] ?? {};
    const totalFromMap = Object.values(rawMap).reduce((sum, n) => sum + (Number(n) || 0), 0);
    const totalAssigned = data.examQuestionCounts?.[builderExamId] ?? totalFromMap;
    const examObj = data.exams.find((e) => e.id === builderExamId);
    const weightedIds = new Set((examObj?.subjectWeightages ?? []).map((w) => w.subjectId));
    const seenIds = new Set<string>();
    const nonZeroAndRelevant: Array<{ subjectId: string; name: string; scopeLabel: string; count: number; pct: number }> = [];
    const allRows: Array<{ subjectId: string; name: string; scopeLabel: string; count: number; pct: number }> = [];

    for (const [subId, rawCnt] of Object.entries(rawMap)) {
      const count = Number(rawCnt) || 0;
      if (count <= 0) continue;
      seenIds.add(subId);
      const sub = subjectMap.get(subId);
      const item = {
        subjectId: subId,
        name: sub?.name ?? subId,
        scopeLabel: sub?.examId ? examNameMap.get(sub.examId) || "Exam-scoped" : "Reusable",
        count,
        pct: totalAssigned > 0 ? Math.round((count / totalAssigned) * 1000) / 10 : 0,
      };
      nonZeroAndRelevant.push(item);
      allRows.push(item);
    }

    for (const sub of data.subjects) {
      if (seenIds.has(sub.id)) continue;
      seenIds.add(sub.id);
      const item = {
        subjectId: sub.id,
        name: sub.name,
        scopeLabel: sub.examId ? examNameMap.get(sub.examId) || "Exam-scoped" : "Reusable",
        count: 0,
        pct: 0,
      };
      allRows.push(item);
      if (sub.examId === builderExamId || weightedIds.has(sub.id)) {
        nonZeroAndRelevant.push(item);
      }
    }

    const sortRows = (list: typeof allRows) =>
      list.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    sortRows(nonZeroAndRelevant);
    sortRows(allRows);

    const activeSubjectCount = nonZeroAndRelevant.filter((r) => r.count > 0).length;
    return {
      totalAssigned,
      activeSubjectCount,
      subjectRows: nonZeroAndRelevant,
      allSubjectRows: allRows,
    };
  }, [builderExamId, data.examSubjectCounts, data.examQuestionCounts, data.exams, data.subjects, subjectMap, examNameMap]);

  const assignedQuestionIdSet = useMemo(() => {
    if (!builderExamId) return new Set<string>();
    const ids = new Set<string>(pickerAssignedIdsByExam[builderExamId] ?? []);
    for (const m of data.examQuestions ?? []) {
      if (m.examId === builderExamId && !m.deleted) ids.add(m.questionId);
    }
    return ids;
  }, [builderExamId, pickerAssignedIdsByExam, data.examQuestions]);

  const pickerTopicsForSubject = useMemo(
    () => (pickerSubjectId ? data.topics.filter((tp) => tp.subjectId === pickerSubjectId) : data.topics),
    [data.topics, pickerSubjectId]
  );

  const availablePickerTags = useMemo(() => {
    const counts = new Map<string, { label: string; count: number }>();
    for (const q of discoveredQuestions) {
      if (pickerSubjectId && q.subjectId !== pickerSubjectId) continue;
      for (const rawTag of q.tags ?? []) {
        const clean = String(rawTag ?? "").trim();
        if (!clean) continue;
        const key = clean.toLowerCase();
        const existing = counts.get(key);
        if (existing) existing.count += 1;
        else counts.set(key, { label: clean, count: 1 });
      }
    }
    return Array.from(counts.values()).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }, [discoveredQuestions, pickerSubjectId]);

  const effectivePickerTags = useMemo(
    () =>
      Array.from(
        new Set(
          [
            ...pickerTags,
            ...pickerTagText
              .split(",")
              .map((tg) => tg.trim())
              .filter(Boolean),
          ].filter(Boolean)
        )
      ),
    [pickerTags, pickerTagText]
  );

  const pickerMatchingQuestions = useMemo(() => {
    const term = pickerSearch.trim().toLowerCase();
    return allQuestions.filter((q) => {
      if (pickerSubjectId && q.subjectId !== pickerSubjectId) return false;
      if (pickerTopicIds.length > 0 && (!q.topicId || !pickerTopicIds.includes(q.topicId))) return false;
      if (pickerDifficulty && q.difficulty !== pickerDifficulty) return false;
      if (pickerImportSheet.trim()) {
        const val = pickerImportSheet.trim();
        if (val.startsWith("sheet:")) {
          if ((q.importSheet ?? "").trim() !== val.slice(6)) return false;
        } else if (val.startsWith("source:")) {
          if ((q.source ?? "").trim() !== val.slice(7)) return false;
        } else if ((q.importSheet ?? "").trim().toLowerCase() !== val.toLowerCase()) {
          return false;
        }
      }
      if (effectivePickerTags.length > 0) {
        const qTagKeys = (q.tags ?? []).map((tg) => tg.trim().toLowerCase());
        const hasMatch = effectivePickerTags.some((pt) => qTagKeys.includes(pt.trim().toLowerCase()));
        if (!hasMatch) return false;
      }
      if (!term) return true;
      const subName = subjectMap.get(q.subjectId)?.name ?? "";
      const tpName = (q.topicId && topicMap.get(q.topicId)?.name) ?? "";
      return `${q.questionCode || ""} ${q.id} ${q.text} ${q.textHi || ""} ${q.subtopic || ""} ${(q.tags ?? []).join(" ")} ${q.source || ""} ${q.importSheet || ""} ${subName} ${tpName}`
        .toLowerCase()
        .includes(term);
    });
  }, [allQuestions, pickerSubjectId, pickerTopicIds, pickerDifficulty, pickerImportSheet, effectivePickerTags, pickerSearch, subjectMap, topicMap]);

  const PICKER_PAGE_SIZE = 25;

  const hasAnyPickerFilter = Boolean(
    pickerSearch.trim() ||
      pickerSubjectId ||
      pickerTopicIds.length > 0 ||
      pickerDifficulty ||
      pickerImportSheet.trim() ||
      effectivePickerTags.length > 0
  );

  const fetchPickerPage = useCallback(
    async (
      targetPage: number,
      overrideFilters?: {
        subjectId: string;
        topicIds: string[];
        difficulty: string;
        tags: string[];
        importSheet: string;
        search: string;
      }
    ) => {
      const filters = overrideFilters ?? {
        subjectId: pickerSubjectId,
        topicIds: pickerTopicIds,
        difficulty: pickerDifficulty,
        tags: effectivePickerTags,
        importSheet: pickerImportSheet.trim(),
        search: pickerSearch.trim(),
      };
      if (overrideFilters || targetPage === 1) {
        pickerActiveFiltersRef.current = filters;
        if (targetPage === 1) {
          pickerStaticOffsetMapRef.current = { 1: 0 };
        }
      }

      if (!hasMoreQuestions) {
        setPickerPage(targetPage);
        setPickerHasFetched(true);
        setPickerFiltersDirty(false);
        return;
      }

      setPickerLoadingPage(true);
      try {
        const sheetInput = filters.importSheet;
        const importSheetVal = sheetInput.startsWith("sheet:")
          ? sheetInput.slice(6)
          : !sheetInput.startsWith("source:") && sheetInput
            ? sheetInput
            : undefined;
        const sourceVal = sheetInput.startsWith("source:") ? sheetInput.slice(7) : undefined;
        const r = await fetch("/api/app", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "adminListQuestions",
            examId: builderExamId || undefined,
            page: targetPage,
            pageSize: PICKER_PAGE_SIZE,
            staticOffset: pickerStaticOffsetMapRef.current[targetPage],
            subjectId: filters.subjectId || undefined,
            topicIds: filters.topicIds.length > 0 ? filters.topicIds : undefined,
            difficulty: filters.difficulty || undefined,
            tags: filters.tags.length > 0 ? filters.tags : undefined,
            importSheet: importSheetVal,
            source: sourceVal,
            search: filters.search || undefined,
          }),
        });
        const res = r.ok
          ? ((await r.json()) as {
              questions?: Question[];
              assignedQuestionIds?: string[];
              hasMore?: boolean;
              nextStaticOffset?: number;
            })
          : null;
        if (res && Array.isArray(res.questions)) {
          mergeExtraQuestions(res.questions);
          if (builderExamId && Array.isArray(res.assignedQuestionIds)) {
            setPickerAssignedIdsByExam((prev) => ({
              ...prev,
              [builderExamId]: Array.from(new Set([...(prev[builderExamId] ?? []), ...res.assignedQuestionIds!])),
            }));
          }
          setPickerServerQuestions(res.questions);
          setPickerServerHasMore(Boolean(res.hasMore));
          setPickerPage(targetPage);
          setPickerHasFetched(true);
          setPickerFiltersDirty(false);
          if (typeof res.nextStaticOffset === "number") {
            pickerStaticOffsetMapRef.current[targetPage + 1] = res.nextStaticOffset;
          }
        }
      } catch {
        // Keep current results if request failed
      } finally {
        setPickerLoadingPage(false);
      }
    },
    [
      builderExamId,
      hasMoreQuestions,
      pickerSubjectId,
      pickerTopicIds,
      pickerDifficulty,
      effectivePickerTags,
      pickerImportSheet,
      pickerSearch,
      mergeExtraQuestions,
    ]
  );

  const isPickerServerPaged = Boolean(hasMoreQuestions && pickerServerQuestions !== null);
  const pickerTotalPages = Math.max(1, Math.ceil(pickerMatchingQuestions.length / PICKER_PAGE_SIZE));
  const safePickerPage = isPickerServerPaged ? pickerPage : Math.min(pickerPage, pickerTotalPages);
  const pickerDisplayedQuestions = useMemo(
    () =>
      isPickerServerPaged && pickerServerQuestions
        ? pickerServerQuestions
        : hasMoreQuestions
          ? []
          : pickerMatchingQuestions.slice((safePickerPage - 1) * PICKER_PAGE_SIZE, safePickerPage * PICKER_PAGE_SIZE),
    [isPickerServerPaged, pickerServerQuestions, hasMoreQuestions, pickerMatchingQuestions, safePickerPage]
  );

  const pickerSelectedTotalMarks = useMemo(
    () =>
      pickerSelectedIds.reduce((sum, id) => {
        const q = questionById.get(id);
        const m = pickerMarksOverride ? Number(pickerMarksOverride) : q?.marks ?? 1;
        return sum + (Number.isFinite(m) && m > 0 ? m : 1);
      }, 0),
    [pickerSelectedIds, questionById, pickerMarksOverride]
  );

  const mockFormTopics = useMemo(() => {
    if (mockTestForm.subjectIds.length > 0) {
      return data.topics.filter((tp) => mockTestForm.subjectIds.includes(tp.subjectId));
    }
    return data.topics;
  }, [data.topics, mockTestForm.subjectIds]);

  const mockFormPoolStats = useMemo(() => {
    if (allQuestions.length > 0) {
      const mappedExamQIds = mockTestForm.examId
        ? new Set(
            (data.examQuestions ?? [])
              .filter((m) => m.examId === mockTestForm.examId && !m.deleted)
              .map((m) => m.questionId)
          )
        : null;
      const pool = allQuestions.filter((q) => {
        if (mappedExamQIds && !mappedExamQIds.has(q.id) && q.examId !== mockTestForm.examId) return false;
        if (mockTestForm.subjectIds.length > 0 && !mockTestForm.subjectIds.includes(q.subjectId)) return false;
        if (mockTestForm.topicIds.length > 0 && (!q.topicId || !mockTestForm.topicIds.includes(q.topicId))) return false;
        return true;
      });
      return {
        total: pool.length,
        easy: pool.filter((q) => q.difficulty === "Easy").length,
        medium: pool.filter((q) => q.difficulty === "Medium").length,
        hard: pool.filter((q) => q.difficulty === "Hard").length,
      };
    }

    let estimatedTotal = totalBankQuestions;
    if (mockTestForm.subjectIds.length > 0) {
      estimatedTotal = mockTestForm.subjectIds.reduce(
        (sum, sid) => sum + (data.subjectQuestionCounts?.[sid] ?? 0),
        0
      );
    } else if (mockTestForm.examId) {
      estimatedTotal = data.examQuestionCounts?.[mockTestForm.examId] ?? 0;
    }
    return {
      total: estimatedTotal,
      easy: null as number | null,
      medium: null as number | null,
      hard: null as number | null,
    };
  }, [
    allQuestions,
    data.examQuestions,
    data.subjectQuestionCounts,
    data.examQuestionCounts,
    totalBankQuestions,
    mockTestForm.examId,
    mockTestForm.subjectIds,
    mockTestForm.topicIds,
  ]);

  // Bulk Import CSV & JSON preview
  const csvRecords = useMemo(
    () => (bulkFormat === "csv" && bulkRawText.trim() ? parseCsvRecords(bulkRawText) : []),
    [bulkFormat, bulkRawText]
  );
  const csvHeaders = useMemo(() => (csvRecords.length > 0 ? csvRecords[0] : []), [csvRecords]);

  const bulkDefaultExamName = data.exams.find((e) => e.id === bulkDefaultExamId)?.name ?? "";
  const bulkDefaultSubjectName = data.subjects.find((s) => s.id === bulkDefaultSubjectId)?.name ?? "";
  const bulkDefaultTopicName = data.topics.find((tp) => tp.id === bulkDefaultTopicId)?.name ?? "";

  const bulkPreview = useMemo(() => {
    if (bulkFormat === "csv") {
      return parseMappedCsvRows(csvRecords, csvColumnMap, bulkDefaultExamName, bulkDefaultSubjectName, bulkDefaultTopicName);
    }
    const res = parseJsonBulkQuestions(bulkRawText, bulkDefaultExamName, bulkDefaultSubjectName, bulkDefaultTopicName);
    return { rows: res.rows, headerError: res.parseError };
  }, [bulkFormat, csvRecords, csvColumnMap, bulkRawText, bulkDefaultExamName, bulkDefaultSubjectName, bulkDefaultTopicName]);

  const validBulkRows = useMemo(() => bulkPreview.rows.filter((r) => !r.error), [bulkPreview.rows]);
  const invalidBulkRows = useMemo(() => bulkPreview.rows.filter((r) => Boolean(r.error)), [bulkPreview.rows]);

  const handleLoadCsvText = (raw: string, filename = "") => {
    setBulkRawText(raw);
    if (filename) setBulkFileName(filename);
    setBulkServerFailures([]);
    const recs = parseCsvRecords(raw);
    if (recs.length > 0) {
      setCsvColumnMap(autoDetectCsvMapping(recs[0]));
    } else {
      setCsvColumnMap({});
    }
  };

  const hydrateQuestion = async (q: Question): Promise<Question> => {
    if (!q.isSummary) return q;
    const res = (await post({ action: "adminGetQuestion", id: q.id })) as { question?: Question };
    return res.question ?? q;
  };

  const openEditQuestion = (q: Question) => {
    if (q.isSummary) {
      void run(async () => {
        const full = await hydrateQuestion(q);
        openEditQuestion({ ...full, isSummary: false });
      });
      return;
    }
    const opts = q.options.length >= 2 ? [...q.options] : ["", "", "", ""];
    const optsHi = Array.from({ length: opts.length }, (_, idx) => q.optionsHi?.[idx] || "");
    setQbForm({
      id: q.id,
      questionCode: q.questionCode || "",
      examId: "",
      subjectId: q.subjectId,
      topicId: q.topicId || "",
      subtopic: q.subtopic || "",
      text: q.text,
      textHi: q.textHi || "",
      image: q.image || "",
      solutionImage: q.solutionImage || "",
      options: opts,
      optionsHi: optsHi,
      type: q.type === "multiple" || (q.correctAnswers?.length ?? 0) > 1 ? "multiple" : "single",
      correctAnswers: q.correctAnswers?.length ? q.correctAnswers : [0],
      explanation: q.explanation || "",
      explanationHi: q.explanationHi || "",
      difficulty: (["Easy", "Medium", "Hard"].includes(q.difficulty) ? q.difficulty : "Medium") as "Easy" | "Medium" | "Hard",
      marks: q.marks || 1,
      negativeMarks: q.negativeMarks || 0,
      tagsInput: (q.tags || []).join(", "),
      source: q.source || "",
    });
    setQbSubView("form");
  };

  const openExamBuilder = (examId: string, initialTab: "assigned" | "pick" = "assigned") => {
    setBuilderExamId(examId);
    setBuilderTab(initialTab);
    setPickerSubjectId("");
    setPickerTopicIds([]);
    setPickerTags([]);
    setPickerTagText("");
    setPickerDifficulty("");
    setPickerImportSheet("");
    setPickerSearch("");
    setPickerPage(1);
    pickerStaticOffsetMapRef.current = { 1: 0 };
    setPickerServerQuestions(null);
    setPickerServerHasMore(false);
    setPickerHasFetched(false);
    setPickerFiltersDirty(false);
    setPickerSelectedIds([]);
    setPickerMarksOverride("");
    setPickerNegOverride("");
    setShowAllBuilderSubjects(false);
  };

  const selectAllMatchingForPicker = () => {
    if (hasMoreQuestions && !hasAnyPickerFilter && !pickerHasFetched) {
      setNotice("Please select at least one filter (or fetch questions) first to minimize D1 database reads.");
      return;
    }
    if (!hasMoreQuestions) {
      const availableIds = pickerMatchingQuestions
        .filter((q) => !assignedQuestionIdSet.has(q.id))
        .map((q) => q.id);
      if (availableIds.length > 500) {
        setPickerSelectedIds(availableIds.slice(0, 500));
        setNotice(`Selected first 500 of ${availableIds.length} available questions (max 500 per batch).`);
      } else {
        setPickerSelectedIds(availableIds);
      }
      return;
    }
    void run(async () => {
      const sheetInput = pickerImportSheet.trim();
      const importSheetVal = sheetInput.startsWith("sheet:")
        ? sheetInput.slice(6)
        : !sheetInput.startsWith("source:") && sheetInput
          ? sheetInput
          : undefined;
      const sourceVal = sheetInput.startsWith("source:") ? sheetInput.slice(7) : undefined;
      const res = (await post({
        action: "adminExamMatchIds",
        examId: builderExamId,
        mode: "all",
        limit: 500,
        subjectId: pickerSubjectId || undefined,
        topicIds: pickerTopicIds.length > 0 ? pickerTopicIds : undefined,
        difficulty: pickerDifficulty || undefined,
        tags: effectivePickerTags.length > 0 ? effectivePickerTags : undefined,
        importSheet: importSheetVal,
        source: sourceVal,
        search: pickerSearch.trim() || undefined,
      })) as { questionIds?: string[]; questions?: Question[]; totalMatchingCount?: number; hasMoreMatching?: boolean };
      if (Array.isArray(res.questions)) mergeExtraQuestions(res.questions);
      const ids = res.questionIds ?? [];
      setPickerSelectedIds(ids);
      if (!ids.length) {
        setNotice("No unadded questions match these filters.");
      } else if (res.hasMoreMatching) {
        setNotice(`Selected ${ids.length} matching questions (max 500 per batch).`);
      } else {
        setNotice(`Selected all ${ids.length} available matching question(s).`);
      }
    });
  };

  const autoPickCombination = () => {
    if (hasMoreQuestions && !hasAnyPickerFilter && !pickerHasFetched) {
      setNotice("Please select at least one filter (Subject, Topic, Difficulty, Sheet, or Search) before auto-picking.");
      return;
    }
    const wantEasy = Math.max(0, Math.round(Number(comboEasy) || 0));
    const wantMed = Math.max(0, Math.round(Number(comboMedium) || 0));
    const wantHard = Math.max(0, Math.round(Number(comboHard) || 0));
    if (!hasMoreQuestions) {
      const available = pickerMatchingQuestions.filter((q) => !assignedQuestionIdSet.has(q.id));
      const picked: string[] = [];

      const take = (diff: string, count: number) => {
        let taken = 0;
        for (const q of available) {
          if (taken >= count) break;
          if (q.difficulty === diff && !picked.includes(q.id)) {
            picked.push(q.id);
            taken++;
          }
        }
      };
      take("Easy", wantEasy);
      take("Medium", wantMed);
      take("Hard", wantHard);

      setPickerSelectedIds(picked);
      if (!picked.length) {
        setNotice("No unadded questions matched your difficulty combination filters.");
      } else {
        setNotice(`Auto-selected ${picked.length} matching questions.`);
      }
      return;
    }

    void run(async () => {
      const sheetInput = pickerImportSheet.trim();
      const importSheetVal = sheetInput.startsWith("sheet:")
        ? sheetInput.slice(6)
        : !sheetInput.startsWith("source:") && sheetInput
          ? sheetInput
          : undefined;
      const sourceVal = sheetInput.startsWith("source:") ? sheetInput.slice(7) : undefined;
      const res = (await post({
        action: "adminExamMatchIds",
        examId: builderExamId,
        mode: "combo",
        comboEasy: wantEasy,
        comboMedium: wantMed,
        comboHard: wantHard,
        limit: 500,
        subjectId: pickerSubjectId || undefined,
        topicIds: pickerTopicIds.length > 0 ? pickerTopicIds : undefined,
        difficulty: pickerDifficulty || undefined,
        tags: effectivePickerTags.length > 0 ? effectivePickerTags : undefined,
        importSheet: importSheetVal,
        source: sourceVal,
        search: pickerSearch.trim() || undefined,
      })) as { questionIds?: string[]; questions?: Question[] };
      if (Array.isArray(res.questions)) mergeExtraQuestions(res.questions);
      const picked = res.questionIds ?? [];
      setPickerSelectedIds(picked);
      if (!picked.length) {
        setNotice("No unadded questions matched your difficulty combination filters.");
      } else {
        setNotice(`Auto-selected ${picked.length} matching questions.`);
      }
    });
  };

  const handleImageFileSelect = (file: File, field: "image" | "solutionImage") => {
    if (file.size > 320 * 1024) {
      setError("Image file must be smaller than 320 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setError("");
        setQbForm((f) => ({ ...f, [field]: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const previewQrSrc = upiForm.customQrDataUrl || data.upiSettings?.previewQrDataUrl || dynamicPreviewQr;

  return (
    <>
      <PageHeading
        eyebrow="PLATFORM CONTROL"
        title={t.nav.Admin}
        desc="Manage the centralized Question Bank, reusable Subjects & Topics, Examinations, Bulk CSV/JSON imports, Job Updates, and UPI settings."
      />
      <div className="admin-tabs">
        {[
          "Overview",
          "Mock Tests",
          "Question Bank",
          "Subjects & Topics",
          "Examinations",
          "Categories",
          "Exam Updates",
          "Leaderboard",
          "Support Chat",
          "UPI & QR Settings",
          "Test Defaults",
        ].map((tab) => (
          <button
            key={tab}
            className={adminTab === tab ? "selected" : ""}
            onClick={() => {
              setAdminTab(tab);
              setConfirmDeleteKey("");
            }}
          >
            {tab === "Support Chat" ? (
              <span className="admin-tab-with-badge">
                <MessageSquare size={14} />
                <span>Support Chat</span>
                {supportUnread > 0 && <span className="support-unread-count tabular-nums">{supportUnread}</span>}
              </span>
            ) : (
              tab
            )}
          </button>
        ))}
      </div>

      {adminTab === "Overview" && (
        <>
          <div className="stat-grid">
            <StatCard icon={Users} label="Registered users" value={data.admin?.users ?? 0} note="On the platform" color="blue" />
            <StatCard icon={Database} label="Central Question Bank" value={totalBankQuestions} note={`${data.subjects.length} subjects · ${data.topics.length} topics`} color="purple" />
            <StatCard icon={FolderTree} label="Categories & Exams" value={data.exams.length} note={`${categories.length} categories`} color="green" />
            <StatCard icon={ClipboardList} label="Curated Mock Tests" value={(data.mockTests ?? []).length} note={`${(data.mockTests ?? []).filter((m) => m.active).length} active presets`} color="orange" />
          </div>
          <div className="card admin-welcome">
            <span className="tiny-icon blue"><Shield size={25} /></span>
            <div>
              <h2>Centralized Question Bank &amp; Exam Builder</h2>
              <p>Create reusable subjects &amp; topics, store questions once in the Question Bank, and publish customizable Mock Tests with default time, question mix, and negative marking.</p>
            </div>
            <div className="admin-quick-actions">
              <button
                className="btn btn-outline"
                onClick={() => setAdminTab("Mock Tests")}
              >
                <ClipboardList size={15} /> Create Mock Test
              </button>
              <button
                className="btn btn-outline"
                onClick={() => {
                  setQbForm(EMPTY_QB_FORM);
                  setQbSubView("form");
                  setAdminTab("Question Bank");
                }}
              >
                <Plus size={15} /> Add Question
              </button>
              <button
                className="btn btn-outline"
                onClick={() => {
                  setQbSubView("bulk");
                  setAdminTab("Question Bank");
                }}
              >
                <FileSpreadsheet size={15} /> Bulk Upload CSV/JSON
              </button>
              <button className="btn btn-primary" onClick={() => setAdminTab("Examinations")}>
                <ListChecks size={15} /> Build Exam from Bank
              </button>
            </div>
          </div>
        </>
      )}

      {adminTab === "Categories" && (
        <div className="admin-two-col">
          <div className="card admin-form">
            <h2>{categoryForm.id ? "Edit category" : "Add a category"}</h2>
            <label className="field">
              <span>Category name</span>
              <input
                placeholder="e.g. State PSC, Police Recruitment, Judiciary"
                value={categoryForm.name}
                onChange={(e) => setCategoryForm((f) => ({ ...f, name: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Description (optional)</span>
              <input
                placeholder="Brief overview of exams in this category"
                value={categoryForm.description}
                onChange={(e) => setCategoryForm((f) => ({ ...f, description: e.target.value }))}
              />
            </label>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={categoryForm.active}
                onChange={(e) => setCategoryForm((f) => ({ ...f, active: e.target.checked }))}
              />
              Visible to students in Explore Exams
            </label>
            <div className="admin-form-actions">
              <button
                className="btn btn-primary"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await post({ action: "adminCategory", ...categoryForm });
                    setCategoryForm({ id: "", previousName: "", name: "", description: "", active: true });
                    await load();
                    setNotice("Category saved");
                  })
                }
              >
                <Save size={15} /> {categoryForm.id ? "Save category" : "Add category"}
              </button>
              {categoryForm.id && (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setCategoryForm({ id: "", previousName: "", name: "", description: "", active: true })}
                >
                  Cancel
                </button>
              )}
            </div>
          </div>

          <div className="card admin-table">
            <h2>Exam Categories <span>({categories.length})</span></h2>
            {categories.map((cat) => {
              const examCount = data.exams.filter((e) => e.category.toLowerCase() === cat.name.toLowerCase()).length;
              const delKey = `cat:${cat.id}`;
              return (
                <div className="admin-list-row" key={cat.id}>
                  <span className="exam-icon blue"><FolderTree size={17} /></span>
                  <div>
                    <strong>{cat.name}</strong>
                    <small>{examCount} exam{examCount === 1 ? "" : "s"}{cat.description ? ` · ${cat.description}` : ""}</small>
                  </div>
                  <span className={`tag ${cat.active ? "success" : "neutral"}`}>{cat.active ? "Active" : "Hidden"}</span>
                  <button
                    className="icon-button"
                    title="Edit category"
                    onClick={() =>
                      setCategoryForm({
                        id: cat.id,
                        previousName: cat.name,
                        name: cat.name,
                        description: cat.description || "",
                        active: cat.active,
                      })
                    }
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    className="icon-button"
                    title={cat.active ? "Hide category" : "Activate category"}
                    onClick={() =>
                      run(async () => {
                        await post({ action: "adminToggleCategory", id: cat.id, name: cat.name, active: !cat.active });
                        await load();
                        setNotice(cat.active ? "Category hidden" : "Category activated");
                      })
                    }
                  >
                    {cat.active ? <Eye size={15} /> : <EyeOff size={15} />}
                  </button>
                  {confirmDeleteKey === delKey ? (
                    <button
                      className="btn btn-sm btn-danger-soft"
                      onClick={() =>
                        run(async () => {
                          await post({ action: "adminDeleteCategory", id: cat.id, name: cat.name });
                          setConfirmDeleteKey("");
                          await load();
                          setNotice("Category removed");
                        })
                      }
                    >
                      Confirm
                    </button>
                  ) : (
                    <button className="icon-button" title="Delete category" onClick={() => setConfirmDeleteKey(delKey)}>
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {adminTab === "Examinations" && (
        <div className="admin-two-col">
          <div className="card admin-form">
            <h2>{adminForm.id ? "Edit examination" : "Create new examination"}</h2>
            <label className="field">
              <span>Exam name</span>
              <input
                placeholder="e.g. SSC MTS Full Mock 2026"
                value={adminForm.name}
                onChange={(e) => setAdminForm((f) => ({ ...f, name: e.target.value }))}
              />
            </label>
            <label className="field">
              <div className="field-head-inline">
                <span>Category</span>
                <button type="button" className="text-link-btn" onClick={() => setAdminTab("Categories")}>
                  + Manage categories
                </button>
              </div>
              <select
                value={adminForm.category}
                onChange={(e) => setAdminForm((f) => ({ ...f, category: e.target.value }))}
              >
                {activeCategoryOptions.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Description</span>
              <input
                placeholder="Exam pattern, syllabus focus, or target tier"
                value={adminForm.description}
                onChange={(e) => setAdminForm((f) => ({ ...f, description: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Default Negative Marking</span>
              <select
                value={String(adminForm.defaultNegativeMark)}
                onChange={(e) =>
                  setAdminForm((f) => ({
                    ...f,
                    defaultNegativeMark: normalizeNegativeMarkRatio(e.target.value, 0.25),
                  }))
                }
              >
                {NEGATIVE_MARK_OPTIONS.map((opt) => (
                  <option key={opt.value} value={String(opt.value)}>
                    {opt.labelEn}
                  </option>
                ))}
              </select>
            </label>
            <div className="exam-weightage-box">
              <div className="exam-weightage-head">
                <strong>Subject-Wise Weightage &amp; Subtopic Filter (Optional)</strong>
                <div className="exam-weightage-actions">
                  {adminForm.subjectWeightages.length > 0 && (
                    <>
                      <span
                        className={`tag ${
                          Math.abs(examWeightageTotalPct - 100) < 0.01
                            ? "success"
                            : examWeightageTotalPct > 0
                              ? "warning"
                              : "danger"
                        }`}
                      >
                        Total: {examWeightageTotalPct}%
                      </span>
                      <button
                        type="button"
                        className="text-link-btn"
                        onClick={() => {
                          setAdminForm((f) => {
                            const count = f.subjectWeightages.length;
                            if (!count) return f;
                            const base = Math.floor((10000 / count)) / 100;
                            const remainder = Math.round((100 - base * count) * 100) / 100;
                            return {
                              ...f,
                              subjectWeightages: f.subjectWeightages.map((w, idx) => ({
                                ...w,
                                percentage: idx === 0 ? Math.round((base + remainder) * 100) / 100 : base,
                              })),
                            };
                          });
                        }}
                      >
                        Split Evenly (100%)
                      </button>
                    </>
                  )}
                </div>
              </div>
              <div className="exam-weightage-add">
                <select
                  value={examSubjectPickId}
                  onChange={(e) => setExamSubjectPickId(e.target.value)}
                >
                  <option value="">Select subject to add weightage / exclude subtopics...</option>
                  {examWeightageEligibleSubjects
                    .filter((s) => !adminForm.subjectWeightages.some((w) => w.subjectId === s.id))
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {subjectDisplayLabel(s)}
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={!examSubjectPickId}
                  onClick={() => {
                    if (!examSubjectPickId) return;
                    setAdminForm((f) => {
                      if (f.subjectWeightages.some((w) => w.subjectId === examSubjectPickId)) return f;
                      const currentSum = f.subjectWeightages.reduce((n, w) => n + (Number(w.percentage) || 0), 0);
                      const remainingPct = Math.max(0, Math.round((100 - currentSum) * 100) / 100);
                      return {
                        ...f,
                        subjectWeightages: [
                          ...f.subjectWeightages,
                          {
                            subjectId: examSubjectPickId,
                            percentage: f.subjectWeightages.length === 0 ? 100 : remainingPct,
                            excludedSubtopics: [],
                          },
                        ],
                      };
                    });
                    setExamSubjectPickId("");
                  }}
                >
                  <Plus size={14} /> Add Subject
                </button>
              </div>

              {adminForm.subjectWeightages.length > 0 ? (
                <div className="exam-weightage-list">
                  {adminForm.subjectWeightages.map((w) => {
                    const subObj = subjectMap.get(w.subjectId);
                    const knownSubtopics = subtopicsBySubjectId.get(w.subjectId) ?? [];
                    const excludedList = w.excludedSubtopics ?? [];
                    const excludedLower = new Set(excludedList.map((st) => st.trim().toLowerCase()));
                    const allChipsMap = new Map<string, string>();
                    for (const st of knownSubtopics) allChipsMap.set(st.trim().toLowerCase(), st);
                    for (const st of excludedList) {
                      const k = st.trim().toLowerCase();
                      if (k && !allChipsMap.has(k)) allChipsMap.set(k, st);
                    }
                    const allSubtopicChips = Array.from(allChipsMap.values());
                    const customDraft = customExcludedSubtopicDraft[w.subjectId] ?? "";

                    const toggleSubtopic = (subtopicLabel: string) => {
                      const targetLower = subtopicLabel.trim().toLowerCase();
                      setAdminForm((f) => ({
                        ...f,
                        subjectWeightages: f.subjectWeightages.map((item) => {
                          if (item.subjectId !== w.subjectId) return item;
                          const prev = item.excludedSubtopics ?? [];
                          const exists = prev.some((st) => st.trim().toLowerCase() === targetLower);
                          return {
                            ...item,
                            excludedSubtopics: exists
                              ? prev.filter((st) => st.trim().toLowerCase() !== targetLower)
                              : [...prev, subtopicLabel.trim()],
                          };
                        }),
                      }));
                    };

                    const addCustomExcluded = () => {
                      const items = customDraft
                        .split(",")
                        .map((x) => x.trim())
                        .filter(Boolean);
                      if (!items.length) return;
                      setAdminForm((f) => ({
                        ...f,
                        subjectWeightages: f.subjectWeightages.map((item) => {
                          if (item.subjectId !== w.subjectId) return item;
                          const prev = item.excludedSubtopics ?? [];
                          const seen = new Set(prev.map((st) => st.trim().toLowerCase()));
                          const next = [...prev];
                          for (const st of items) {
                            if (!seen.has(st.toLowerCase())) {
                              seen.add(st.toLowerCase());
                              next.push(st);
                            }
                          }
                          return { ...item, excludedSubtopics: next };
                        }),
                      }));
                      setCustomExcludedSubtopicDraft((d) => ({ ...d, [w.subjectId]: "" }));
                    };

                    return (
                      <div className="exam-weightage-card" key={w.subjectId}>
                        <div className="exam-weightage-row">
                          <strong>{subObj ? subjectDisplayLabel(subObj) : w.subjectId}</strong>
                          <label className="exam-weightage-pct">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step="any"
                              value={w.percentage}
                              onChange={(e) => {
                                const val = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                                setAdminForm((f) => ({
                                  ...f,
                                  subjectWeightages: f.subjectWeightages.map((item) =>
                                    item.subjectId === w.subjectId ? { ...item, percentage: val } : item
                                  ),
                                }));
                              }}
                            />
                            <span>%</span>
                          </label>
                          <button
                            type="button"
                            className="icon-button"
                            title="Remove subject from weightage"
                            onClick={() =>
                              setAdminForm((f) => ({
                                ...f,
                                subjectWeightages: f.subjectWeightages.filter((item) => item.subjectId !== w.subjectId),
                              }))
                            }
                          >
                            <X size={14} />
                          </button>
                        </div>

                        <div className="exam-subtopic-section">
                          <div className="exam-subtopic-label">
                            <span>
                              Subtopics ({Math.max(0, allSubtopicChips.length - excludedList.length)} active
                              {excludedList.length > 0 ? ` · ${excludedList.length} removed for this exam` : ""})
                            </span>
                            {excludedList.length > 0 && (
                              <button
                                type="button"
                                className="text-link-btn"
                                onClick={() =>
                                  setAdminForm((f) => ({
                                    ...f,
                                    subjectWeightages: f.subjectWeightages.map((item) =>
                                      item.subjectId === w.subjectId ? { ...item, excludedSubtopics: [] } : item
                                    ),
                                  }))
                                }
                              >
                                Restore all
                              </button>
                            )}
                          </div>
                          {allSubtopicChips.length > 0 && (
                            <div className="chip-list">
                              {allSubtopicChips.map((st) => {
                                const isRemoved = excludedLower.has(st.trim().toLowerCase());
                                return (
                                  <button
                                    type="button"
                                    key={st}
                                    className={`filter-chip ${isRemoved ? "excluded" : "chosen"}`}
                                    title={isRemoved ? "Click to restore subtopic for this exam" : "Click to remove subtopic from this exam"}
                                    onClick={() => toggleSubtopic(st)}
                                  >
                                    {isRemoved ? <X size={12} /> : <Check size={12} />} {st}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                          <div className="exam-subtopic-custom">
                            <input
                              placeholder="Type subtopic to remove for this exam (optional)"
                              value={customDraft}
                              onChange={(e) =>
                                setCustomExcludedSubtopicDraft((d) => ({ ...d, [w.subjectId]: e.target.value }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  addCustomExcluded();
                                }
                              }}
                            />
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              disabled={!customDraft.trim()}
                              onClick={addCustomExcluded}
                            >
                              Remove Subtopic
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="exam-weightage-hint">
                  Leave empty to use default exam question distribution. Add subjects to control question % ratio and remove specific subtopics for this exam only.
                </p>
              )}

              {adminForm.subjectWeightages.length > 0 && (
                <p className="exam-weightage-hint">
                  {Math.abs(examWeightageTotalPct - 100) < 0.01
                    ? "Exact 100% ratio configured — applies only when students take a test for this exam."
                    : examWeightageTotalPct > 0
                      ? `Current sum is ${examWeightageTotalPct}% — weights will scale proportionally to 100% when starting a test for this exam.`
                      : "Assign at least one subject percentage above 0% before saving."}
                </p>
              )}
            </div>

            <ExamPatternEditor
              value={adminForm.syllabus}
              onChange={(nextSyllabus) => setAdminForm((f) => ({ ...f, syllabus: nextSyllabus }))}
              title="Detailed Exam Pattern & Syllabus (Optional)"
              helperText="Set exam stages/tiers, no. of questions, total marks, duration, negative marking & topic-wise syllabus shown on the exam page."
              onImportFromExam={() => {
                const imported = buildCatalogSyllabusForExam(adminForm.id, adminForm.subjectWeightages);
                if (!imported.length) {
                  setError("Select or save subjects for this exam first to import their topics.");
                  return;
                }
                setAdminForm((f) => ({ ...f, syllabus: imported }));
                setNotice("Imported exam subjects and topics into Exam Pattern & Syllabus. Review question counts & marks below.");
              }}
              importButtonLabel="Populate from Exam Subjects"
            />

            <div className="admin-form-actions">
              <button
                className="btn btn-primary"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await post({ action: "adminExam", ...adminForm });
                    setAdminForm((f) => ({
                      ...f,
                      name: "",
                      description: "",
                      defaultNegativeMark: 0.25,
                      subjectWeightages: [],
                      syllabus: [],
                      id: "",
                    }));
                    setCustomExcludedSubtopicDraft({});
                    setExamSubjectPickId("");
                    await load();
                    setNotice("Examination & pattern saved. Click \"Add from Question Bank\" on any exam to assign questions.");
                  })
                }
              >
                <Save size={15} /> {adminForm.id ? "Save changes" : "Add examination"}
              </button>
              {adminForm.id && (
                <>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => openExamBuilder(adminForm.id, "pick")}
                  >
                    <Database size={15} /> Add Questions from Question Bank
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => {
                      setAdminForm((f) => ({
                        ...f,
                        id: "",
                        name: "",
                        description: "",
                        defaultNegativeMark: 0.25,
                        subjectWeightages: [],
                        syllabus: [],
                      }));
                      setCustomExcludedSubtopicDraft({});
                      setExamSubjectPickId("");
                    }}
                  >
                    Cancel
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="card admin-table">
            <div className="admin-table-head">
              <h2>Examinations <span>({filteredExamsList.length})</span></h2>
              <div className="admin-inline-search">
                <Search size={14} />
                <input
                  placeholder="Filter exams..."
                  value={examSearch}
                  onChange={(e) => setExamSearch(e.target.value)}
                />
              </div>
            </div>
            {filteredExamsList.map((e: Exam) => {
              const delKey = `exam:${e.id}`;
              const mappedCount = data.examQuestionCounts?.[e.id] ?? 0;
              const examNegRatio = resolveExamDefaultNegativeMark(e, 0.25);
              const weightageCount = e.subjectWeightages?.filter((w) => w.percentage > 0).length ?? 0;
              const excludedSubtopicCount = (e.subjectWeightages ?? []).reduce(
                (n, w) => n + (w.excludedSubtopics?.length ?? 0),
                0
              );
              const patternStats = computeExamOverallTotals(e.syllabus);
              return (
                <div className="admin-list-row exam-row-enhanced" key={e.id}>
                  <span className={`exam-icon ${e.color}`}><BookOpen size={18} /></span>
                  <div>
                    <strong>{e.name}</strong>
                    <small>
                      {e.category} · {mappedCount} question{mappedCount === 1 ? "" : "s"} · {formatNegativeMarkTag(examNegRatio)}
                      {patternStats.stagesCount > 0
                        ? ` · ${patternStats.stagesCount} stage${patternStats.stagesCount === 1 ? "" : "s"} (${patternStats.totalQuestions} Qs / ${patternStats.totalMarks} Marks)`
                        : ""}
                      {weightageCount > 0 ? ` · ${weightageCount} weighted subject${weightageCount === 1 ? "" : "s"}` : ""}
                      {excludedSubtopicCount > 0 ? ` · ${excludedSubtopicCount} subtopic${excludedSubtopicCount === 1 ? "" : "s"} removed` : ""}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => openExamBuilder(e.id, mappedCount > 0 ? "assigned" : "pick")}
                  >
                    <Database size={13} /> Add Questions from Question Bank ({mappedCount})
                  </button>
                  <span className={`tag ${e.active ? "success" : "neutral"}`}>{e.active ? "Active" : "Inactive"}</span>
                  <button
                    className="icon-button"
                    title="Edit exam, pattern & syllabus"
                    onClick={() => {
                      setAdminForm((f) => ({
                        ...f,
                        id: e.id,
                        name: e.name,
                        category: e.category,
                        description: e.description || "",
                        defaultNegativeMark: examNegRatio,
                        subjectWeightages: (e.subjectWeightages ?? []).map((w) => ({
                          subjectId: w.subjectId,
                          percentage: w.percentage,
                          excludedSubtopics: [...(w.excludedSubtopics ?? [])],
                        })),
                        syllabus: (e.syllabus ?? []).map((st) => ({
                          ...st,
                          subjects: (st.subjects ?? []).map((sub) => ({
                            ...sub,
                            topicsEn: [...(sub.topicsEn ?? [])],
                            topicsHi: [...(sub.topicsHi ?? [])],
                          })),
                        })),
                      }));
                      setCustomExcludedSubtopicDraft({});
                      setExamSubjectPickId("");
                    }}
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    className="icon-button"
                    title={e.active ? "Deactivate" : "Activate"}
                    onClick={() =>
                      run(async () => {
                        await post({ action: "adminToggleExam", id: e.id, active: !e.active });
                        await load();
                      })
                    }
                  >
                    {e.active ? <Eye size={16} /> : <EyeOff size={16} />}
                  </button>
                  {confirmDeleteKey === delKey ? (
                    <button
                      className="btn btn-sm btn-danger-soft"
                      title="Questions stay safely in the Question Bank"
                      onClick={() =>
                        run(async () => {
                          await post({ action: "adminDeleteExam", id: e.id });
                          setConfirmDeleteKey("");
                          await load();
                          setNotice("Examination removed (all questions remain preserved in Question Bank)");
                        })
                      }
                    >
                      Confirm
                    </button>
                  ) : (
                    <button className="icon-button" title="Delete exam (questions kept safe in Question Bank)" onClick={() => setConfirmDeleteKey(delKey)}>
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {adminTab === "Subjects & Topics" && (
        <div className="admin-two-col">
          <div className="card admin-form">
            <h2>{subjectEditId ? "Edit Subject" : "Create Reusable Subject"}</h2>
            <label className="field">
              <span>Subject Scope</span>
              <select
                value={subjectExamIdInput}
                onChange={(e) => setSubjectExamIdInput(e.target.value)}
              >
                <option value="">Global / Reusable across all exams (Recommended)</option>
                {data.exams.map((e: Exam) => (
                  <option value={e.id} key={e.id}>Scoped to: {e.name}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Subject name</span>
              <input
                placeholder="e.g. Mathematics, Physics, Reasoning"
                value={subjectNameInput}
                onChange={(e) => setSubjectNameInput(e.target.value)}
              />
            </label>
            <div className="admin-form-actions">
              <button
                className="btn btn-primary"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await post({
                      action: "adminSubject",
                      id: subjectEditId || undefined,
                      examId: subjectExamIdInput || null,
                      name: subjectNameInput,
                    });
                    setSubjectNameInput("");
                    setSubjectEditId("");
                    await load();
                    setNotice(subjectEditId ? "Subject updated" : "Subject added");
                  })
                }
              >
                <Save size={15} /> {subjectEditId ? "Save subject" : "Add subject"}
              </button>
              {subjectEditId && (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => {
                    setSubjectEditId("");
                    setSubjectNameInput("");
                    setSubjectExamIdInput("");
                  }}
                >
                  Cancel
                </button>
              )}
            </div>

            <div className="settings-divider" />

            <h2>{topicEditId ? "Edit Topic & Subtopics" : "Add Topic under Subject"}</h2>
            <label className="field">
              <span>Parent Subject</span>
              <select
                value={topicSubjectIdInput}
                onChange={(e) => setTopicSubjectIdInput(e.target.value)}
              >
                <option value="">Select subject</option>
                {data.subjects.map((s: Subject) => (
                  <option value={s.id} key={s.id}>{subjectDisplayLabel(s)}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Topic name</span>
              <input
                placeholder="e.g. Algebra, Thermodynamics, Optics"
                value={topicNameInput}
                onChange={(e) => setTopicNameInput(e.target.value)}
              />
            </label>
            <label className="field">
              <span>Subtopics (comma-separated, optional)</span>
              <input
                placeholder="e.g. Linear Equations, Quadratics, Polynomials"
                value={topicSubtopicsInput}
                onChange={(e) => setTopicSubtopicsInput(e.target.value)}
              />
            </label>
            <div className="admin-form-actions">
              <button
                className="btn btn-outline"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const subtopics = topicSubtopicsInput
                      .split(",")
                      .map((x) => x.trim())
                      .filter(Boolean);
                    await post({
                      action: "adminTopic",
                      id: topicEditId || undefined,
                      subjectId: topicSubjectIdInput,
                      name: topicNameInput,
                      subtopics,
                    });
                    setTopicNameInput("");
                    setTopicSubtopicsInput("");
                    setTopicEditId("");
                    await load();
                    setNotice(topicEditId ? "Topic updated" : "Topic added");
                  })
                }
              >
                <Save size={15} /> {topicEditId ? "Save topic" : "Add topic"}
              </button>
              {topicEditId && (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => {
                    setTopicEditId("");
                    setTopicNameInput("");
                    setTopicSubtopicsInput("");
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
          </div>

          <div className="card admin-table">
            <div className="admin-table-head">
              <h2>Subject &amp; Topic Directory <span>({data.subjects.length} / {data.topics.length})</span></h2>
              <select
                className="admin-compact-select"
                value={directoryScopeFilter}
                onChange={(e) => setDirectoryScopeFilter(e.target.value)}
              >
                <option value="">All (Global + Exams)</option>
                <option value="__global__">Global Reusable Only</option>
                {data.exams.map((e) => (
                  <option key={e.id} value={e.id}>{e.name}</option>
                ))}
              </select>
            </div>

            {(!directoryScopeFilter || directoryScopeFilter === "__global__") && (
              <div className="directory-group">
                <h3>
                  Global Reusable Subjects <small>({globalSubjects.length} subjects)</small>
                </h3>
                {globalSubjects.length === 0 && (
                  <p className="directory-empty">No global subjects yet — create one with &quot;Global / Reusable&quot; scope.</p>
                )}
                {globalSubjects.map((s) => {
                  const subTopics = data.topics.filter((tp) => tp.subjectId === s.id);
                  const qCount = data.subjectQuestionCounts?.[s.id] ?? allQuestions.filter((q) => q.subjectId === s.id).length;
                  return (
                    <div key={s.id} className="directory-item-block">
                      <div className="directory-item">
                        <div>
                          <strong><Layers3 size={13} /> {s.name}</strong>
                          <small>{subTopics.length} topics · {qCount} questions</small>
                        </div>
                        <div className="directory-actions">
                          <button
                            type="button"
                            className="icon-button"
                            title="Add topic to this subject"
                            onClick={() => {
                              setTopicEditId("");
                              setTopicSubjectIdInput(s.id);
                              setTopicNameInput("");
                              setTopicSubtopicsInput("");
                            }}
                          >
                            <Plus size={14} />
                          </button>
                          <button
                            type="button"
                            className="icon-button"
                            title="Edit subject"
                            onClick={() => {
                              setSubjectEditId(s.id);
                              setSubjectExamIdInput(s.examId || "");
                              setSubjectNameInput(s.name);
                            }}
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            className="icon-button"
                            disabled={busy}
                            title="Delete subject in one click (keeps questions & topics)"
                            aria-label={`Delete ${s.name}`}
                            onClick={() =>
                              run(async () => {
                                const res = (await post({ action: "adminDeleteSubject", id: s.id })) as {
                                  reassignedTo?: { id: string; name: string } | null;
                                  keptTopicsCount?: number;
                                  keptQuestionsCount?: number;
                                };
                                setConfirmDeleteKey("");
                                if (subjectEditId === s.id) {
                                  setSubjectEditId("");
                                  setSubjectNameInput("");
                                  setSubjectExamIdInput("");
                                }
                                if (topicSubjectIdInput === s.id) {
                                  setTopicSubjectIdInput("");
                                }
                                await load();
                                if (res.reassignedTo) {
                                  setNotice(`Subject deleted (topics & questions kept under ${res.reassignedTo.name})`);
                                } else if ((res.keptQuestionsCount ?? 0) > 0 || (res.keptTopicsCount ?? 0) > 0) {
                                  setNotice("Subject deleted (questions & topics kept intact)");
                                } else {
                                  setNotice("Subject deleted");
                                }
                              })
                            }
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                      {subTopics.length > 0 && (
                        <div className="topic-pill-wrap">
                          {subTopics.map((tp) => {
                            const tpDelKey = `tp:${tp.id}`;
                            return (
                              <span key={tp.id} className="topic-admin-chip">
                                <span>
                                  {tp.name}
                                  {tp.subtopics && tp.subtopics.length > 0 ? ` (${tp.subtopics.join(", ")})` : ""}
                                </span>
                                <button
                                  type="button"
                                  title="Edit topic"
                                  onClick={() => {
                                    setTopicEditId(tp.id);
                                    setTopicSubjectIdInput(tp.subjectId);
                                    setTopicNameInput(tp.name);
                                    setTopicSubtopicsInput((tp.subtopics ?? []).join(", "));
                                  }}
                                >
                                  <Pencil size={11} />
                                </button>
                                {confirmDeleteKey === tpDelKey ? (
                                  <button
                                    type="button"
                                    className="confirm-chip-del"
                                    onClick={() =>
                                      run(async () => {
                                        await post({ action: "adminDeleteTopic", id: tp.id });
                                        setConfirmDeleteKey("");
                                        await load();
                                        setNotice("Topic deleted");
                                      })
                                    }
                                  >
                                    Del?
                                  </button>
                                ) : (
                                  <button type="button" title="Delete topic" onClick={() => setConfirmDeleteKey(tpDelKey)}>
                                    <X size={11} />
                                  </button>
                                )}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {filteredDirectoryExams.map((e: Exam) => {
              const examSubs = data.subjects.filter((s: Subject) => s.examId === e.id);
              return (
                <div className="directory-group" key={e.id}>
                  <h3>{e.name} <small>({examSubs.length} subjects)</small></h3>
                  {examSubs.length === 0 && <p className="directory-empty">Uses global Question Bank subjects or add exam-specific subjects on the left.</p>}
                  {examSubs.map((s: Subject) => {
                    const subTopics = data.topics.filter((tp: Topic) => tp.subjectId === s.id);
                    const qCount = data.subjectQuestionCounts?.[s.id] ?? allQuestions.filter((q) => q.subjectId === s.id).length;
                    return (
                      <div key={s.id} className="directory-item-block">
                        <div className="directory-item">
                          <div>
                            <strong><Layers3 size={13} /> {s.name}</strong>
                            <small>{subTopics.length} topics · {qCount} questions</small>
                          </div>
                          <div className="directory-actions">
                            <button
                              type="button"
                              className="icon-button"
                              title="Add topic to this subject"
                              onClick={() => {
                                setTopicEditId("");
                                setTopicSubjectIdInput(s.id);
                                setTopicNameInput("");
                                setTopicSubtopicsInput("");
                              }}
                            >
                              <Plus size={14} />
                            </button>
                            <button
                              type="button"
                              className="icon-button"
                              title="Edit subject"
                              onClick={() => {
                                setSubjectEditId(s.id);
                                setSubjectExamIdInput(s.examId || "");
                                setSubjectNameInput(s.name);
                              }}
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              type="button"
                              className="icon-button"
                              disabled={busy}
                              title="Delete subject in one click (keeps questions & topics)"
                              aria-label={`Delete ${s.name}`}
                              onClick={() =>
                                run(async () => {
                                  const res = (await post({ action: "adminDeleteSubject", id: s.id })) as {
                                    reassignedTo?: { id: string; name: string } | null;
                                    keptTopicsCount?: number;
                                    keptQuestionsCount?: number;
                                  };
                                  setConfirmDeleteKey("");
                                  if (subjectEditId === s.id) {
                                    setSubjectEditId("");
                                    setSubjectNameInput("");
                                    setSubjectExamIdInput("");
                                  }
                                  if (topicSubjectIdInput === s.id) {
                                    setTopicSubjectIdInput("");
                                  }
                                  await load();
                                  if (res.reassignedTo) {
                                    setNotice(`Subject deleted (topics & questions kept under ${res.reassignedTo.name})`);
                                  } else if ((res.keptQuestionsCount ?? 0) > 0 || (res.keptTopicsCount ?? 0) > 0) {
                                    setNotice("Subject deleted (questions & topics kept intact)");
                                  } else {
                                    setNotice("Subject deleted");
                                  }
                                })
                              }
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                        {subTopics.length > 0 && (
                          <div className="topic-pill-wrap">
                            {subTopics.map((tp) => {
                              const tpDelKey = `tp:${tp.id}`;
                              return (
                                <span key={tp.id} className="topic-admin-chip">
                                  <span>
                                    {tp.name}
                                    {tp.subtopics && tp.subtopics.length > 0 ? ` (${tp.subtopics.join(", ")})` : ""}
                                  </span>
                                  <button
                                    type="button"
                                    title="Edit topic"
                                    onClick={() => {
                                      setTopicEditId(tp.id);
                                      setTopicSubjectIdInput(tp.subjectId);
                                      setTopicNameInput(tp.name);
                                      setTopicSubtopicsInput((tp.subtopics ?? []).join(", "));
                                    }}
                                  >
                                    <Pencil size={11} />
                                  </button>
                                  {confirmDeleteKey === tpDelKey ? (
                                    <button
                                      type="button"
                                      className="confirm-chip-del"
                                      onClick={() =>
                                        run(async () => {
                                          await post({ action: "adminDeleteTopic", id: tp.id });
                                          setConfirmDeleteKey("");
                                          await load();
                                          setNotice("Topic deleted");
                                        })
                                      }
                                    >
                                      Del?
                                    </button>
                                  ) : (
                                    <button type="button" title="Delete topic" onClick={() => setConfirmDeleteKey(tpDelKey)}>
                                      <X size={11} />
                                    </button>
                                  )}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {adminTab === "Question Bank" && (
        <div className="qb-workspace">
          <div className="card qb-top-bar">
            <div>
              <h2>Centralized Question Bank <span>({totalBankQuestions} Questions)</span></h2>
              <p>Questions live independently here and can be reused across any number of exams.</p>
            </div>
            <div className="qb-subview-tabs">
              <button
                type="button"
                className={qbSubView === "table" ? "active" : ""}
                onClick={() => setQbSubView("table")}
              >
                <Database size={14} /> Question Bank ({totalBankQuestions})
              </button>
              <button
                type="button"
                className={qbSubView === "form" ? "active" : ""}
                onClick={() => setQbSubView("form")}
              >
                <Plus size={14} /> {qbForm.id ? "Edit Question" : "Add Question"}
              </button>
              <button
                type="button"
                className={qbSubView === "bulk" ? "active" : ""}
                onClick={() => setQbSubView("bulk")}
              >
                <FileSpreadsheet size={14} /> Bulk Upload (CSV / JSON)
              </button>
            </div>
          </div>

          {qbSubView === "table" && (
            <div className="card qb-table-card">
              <div className="qb-filters-row">
                <div className="admin-inline-search qb-search-wide">
                  <Search size={14} />
                  <input
                    placeholder="Search question text, Question ID (e.g. Q-001, QB-...), tags, or source..."
                    value={qbSearch}
                    onChange={(e) => {
                      setQbSearch(e.target.value);
                      setQbPage(1);
                      if (qbHasFetched) setQbFiltersDirty(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && hasAnyQbFilter && !qbLoadingPage) {
                        void fetchQbPage(1);
                      }
                    }}
                  />
                </div>
                <select
                  className="admin-compact-select"
                  value={qbSubjectFilter}
                  onChange={(e) => {
                    setQbSubjectFilter(e.target.value);
                    setQbTopicFilter("");
                    setQbPage(1);
                    if (qbHasFetched) setQbFiltersDirty(true);
                  }}
                >
                  <option value="">All Subjects</option>
                  {data.subjects.map((s) => (
                    <option key={s.id} value={s.id}>{subjectDisplayLabel(s)}</option>
                  ))}
                </select>
                <select
                  className="admin-compact-select"
                  value={qbTopicFilter}
                  onChange={(e) => {
                    setQbTopicFilter(e.target.value);
                    setQbPage(1);
                    if (qbHasFetched) setQbFiltersDirty(true);
                  }}
                >
                  <option value="">All Topics</option>
                  {qbFilteredTopics.map((tp) => (
                    <option key={tp.id} value={tp.id}>{tp.name}</option>
                  ))}
                </select>
                <select
                  className="admin-compact-select"
                  value={qbDiffFilter}
                  onChange={(e) => {
                    setQbDiffFilter(e.target.value);
                    setQbPage(1);
                    if (qbHasFetched) setQbFiltersDirty(true);
                  }}
                >
                  <option value="">All Difficulty</option>
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
                {sheetFilterOptions.length > 0 && (
                  <select
                    className="admin-compact-select"
                    value={qbImportSheetFilter}
                    onChange={(e) => {
                      setQbImportSheetFilter(e.target.value);
                      setConfirmSheetDeleteKey("");
                      setQbPage(1);
                      if (qbHasFetched) setQbFiltersDirty(true);
                    }}
                  >
                    <option value="">All Import Sheets / Sources</option>
                    {importSheetGroups.length > 0 && (
                      <optgroup label="Import Sheets">
                        {importSheetGroups.map((item) => (
                          <option key={item.key} value={item.key}>
                            {item.name} ({item.count})
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {sourceGroups.length > 0 && (
                      <optgroup label="Reference Sources">
                        {sourceGroups.map((item) => (
                          <option key={item.key} value={item.key}>
                            {item.name} ({item.count})
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                )}
                {hasMoreQuestions && (
                  <>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={qbLoadingPage || !hasAnyQbFilter}
                      title={!hasAnyQbFilter ? "Select a Subject, Topic, Difficulty, Sheet, or Search filter first" : "Fetch matching questions"}
                      onClick={() => void fetchQbPage(1)}
                    >
                      <Search size={13} /> {qbLoadingPage ? "Fetching..." : qbFiltersDirty ? "Re-Fetch" : "Fetch Questions"}
                    </button>
                    {!hasAnyQbFilter && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={qbLoadingPage}
                        onClick={() => void fetchQbPage(1)}
                      >
                        Load Latest {QB_PAGE_SIZE}
                      </button>
                    )}
                  </>
                )}
                {(qbSearch || qbSubjectFilter || qbTopicFilter || qbDiffFilter || qbImportSheetFilter || qbHasFetched) && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      setQbSearch("");
                      setQbSubjectFilter("");
                      setQbTopicFilter("");
                      setQbDiffFilter("");
                      setQbImportSheetFilter("");
                      setConfirmSheetDeleteKey("");
                      setQbPage(1);
                      setQbHasFetched(false);
                      setQbFiltersDirty(false);
                      setServerPagedQuestions(null);
                      setServerHasMore(false);
                      staticOffsetMapRef.current = { 1: 0 };
                    }}
                  >
                    <RotateCcw size={13} /> Reset
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={busy}
                  onClick={() => {
                    const exportSource = hasMoreQuestions && serverPagedQuestions ? serverPagedQuestions : filteredQuestions;
                    if (!exportSource.length) {
                      setError("No questions available to export.");
                      return;
                    }
                    if (exportSource.some((q) => q.isSummary)) {
                      void run(async () => {
                        const res = (await post({
                          action: "adminExportQuestions",
                          ids: exportSource.slice(0, 200).map((q) => q.id),
                        })) as { questions?: Question[] };
                        const items = res.questions ?? exportSource;
                        downloadTextFile(
                          "question-bank-export.json",
                          JSON.stringify(items, null, 2),
                          "application/json;charset=utf-8;"
                        );
                        setNotice(`Exported ${items.length} question(s) as JSON`);
                      });
                    } else {
                      downloadTextFile(
                        "question-bank-export.json",
                        JSON.stringify(exportSource, null, 2),
                        "application/json;charset=utf-8;"
                      );
                      setNotice(`Exported ${exportSource.length} filtered question(s) as JSON`);
                    }
                  }}
                >
                  <Download size={13} /> Export JSON
                </button>
              </div>

              {sheetFilterOptions.length > 0 && (
                <div className="qb-bulk-bar" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: "10px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", flex: 1 }}>
                    <FileSpreadsheet size={15} />
                    <strong>Delete by Import Sheet:</strong>
                    <select
                      className="admin-compact-select"
                      style={{ minWidth: "220px" }}
                      value={qbImportSheetFilter || selectedSourceToDelete}
                      onChange={(e) => {
                        setSelectedSourceToDelete(e.target.value);
                        setQbImportSheetFilter(e.target.value);
                        setConfirmSheetDeleteKey("");
                        setQbPage(1);
                      }}
                    >
                      <option value="">Select import sheet used during upload...</option>
                      {importSheetGroups.length > 0 && (
                        <optgroup label="Uploaded Import Sheets">
                          {importSheetGroups.map((item) => (
                            <option key={item.key} value={item.key}>
                              {item.name} ({item.count} Qs)
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {sourceGroups.length > 0 && (
                        <optgroup label="Reference Sources">
                          {sourceGroups.map((item) => (
                            <option key={item.key} value={item.key}>
                              {item.name} ({item.count} Qs)
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>
                  {(() => {
                    const activeKey = qbImportSheetFilter || selectedSourceToDelete;
                    const chosen = sheetFilterOptions.find((o) => o.key === activeKey);
                    if (!chosen) return null;
                    const confirmKey = `table-sheet:${chosen.key}`;
                    if (confirmSheetDeleteKey === confirmKey) {
                      return (
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <button
                            type="button"
                            className="btn btn-sm btn-danger-soft"
                            disabled={busy}
                            onClick={() =>
                              run(async () => {
                                const res = (await post({
                                  action: "adminDeleteQuestionsBySource",
                                  importSheet: chosen.matchType === "importSheet" ? chosen.name : undefined,
                                  source: chosen.matchType === "source" ? chosen.name : undefined,
                                  matchType: chosen.matchType,
                                })) as { deletedCount?: number };
                                setConfirmSheetDeleteKey("");
                                setSelectedSourceToDelete("");
                                setQbImportSheetFilter("");
                                setQbSelectedIds([]);
                                await load();
                                setNotice(`Deleted ${res.deletedCount ?? chosen.count} question(s) from "${chosen.name}".`);
                              })
                            }
                          >
                            <Trash2 size={13} /> Confirm Delete ({chosen.count} Qs)
                          </button>
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => setConfirmSheetDeleteKey("")}>
                            Cancel
                          </button>
                        </div>
                      );
                    }
                    return (
                      <button
                        type="button"
                        className="btn btn-sm btn-danger-soft"
                        disabled={busy}
                        onClick={() => setConfirmSheetDeleteKey(confirmKey)}
                      >
                        <Trash2 size={13} /> Delete All {chosen.count} Questions from &ldquo;{chosen.name}&rdquo;
                      </button>
                    );
                  })()}
                </div>
              )}

              {qbSelectedIds.length > 0 && (
                <div className="qb-bulk-bar">
                  <strong>{qbSelectedIds.length} selected</strong>
                  <select
                    className="admin-compact-select"
                    value={qbTargetExamId}
                    onChange={(e) => setQbTargetExamId(e.target.value)}
                  >
                    <option value="">Select exam to assign...</option>
                    {data.exams.map((e) => (
                      <option key={e.id} value={e.id}>{e.name}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={busy || !qbTargetExamId}
                    onClick={() =>
                      run(async () => {
                        const res = (await post({
                          action: "adminExamAddQuestions",
                          examId: qbTargetExamId,
                          questionIds: qbSelectedIds,
                        })) as { addedCount?: number; skippedDuplicates?: number; addedMappings?: ExamQuestionMapping[] };
                        setQbSelectedIds([]);
                        const newMappings = Array.isArray(res.addedMappings) ? res.addedMappings : null;
                        if (newMappings && newMappings.length > 0) {
                          setPickerAssignedIdsByExam((prev) => ({
                            ...prev,
                            [qbTargetExamId]: Array.from(
                              new Set([...(prev[qbTargetExamId] ?? []), ...newMappings.map((m) => m.questionId)])
                            ),
                          }));
                        }
                        setNotice(
                          `Added ${res.addedCount ?? 0} question(s) to exam` +
                            (res.skippedDuplicates ? ` (${res.skippedDuplicates} already assigned)` : "")
                        );
                      })
                    }
                  >
                    <Plus size={13} /> Assign to Exam
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={busy}
                    onClick={() => {
                      const selectedSet = new Set(qbSelectedIds);
                      const visiblePool =
                        hasMoreQuestions && serverPagedQuestions
                          ? [...serverPagedQuestions, ...allQuestions]
                          : allQuestions;
                      const seen = new Set<string>();
                      const items = visiblePool.filter((q) => {
                        if (!selectedSet.has(q.id) || seen.has(q.id)) return false;
                        seen.add(q.id);
                        return true;
                      });
                      if (items.some((q) => q.isSummary) || items.length < qbSelectedIds.length) {
                        void run(async () => {
                          const res = (await post({
                            action: "adminExportQuestions",
                            ids: qbSelectedIds.slice(0, 200),
                          })) as { questions?: Question[] };
                          const fullItems = res.questions ?? items;
                          downloadTextFile("selected-questions.json", JSON.stringify(fullItems, null, 2), "application/json;charset=utf-8;");
                          setNotice(`Exported ${fullItems.length} selected question(s)`);
                        });
                      } else {
                        downloadTextFile("selected-questions.json", JSON.stringify(items, null, 2), "application/json;charset=utf-8;");
                        setNotice(`Exported ${items.length} selected question(s)`);
                      }
                    }}
                  >
                    <FileJson size={13} /> Export Selected
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger-soft"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        const res = (await post({
                          action: "adminBulkDeleteQuestions",
                          ids: qbSelectedIds,
                        })) as {
                          deletedCount?: number;
                          blockedCount?: number;
                          blocked?: Array<{ id: string; exams: string[] }>;
                        };
                        if (res.blockedCount && res.blocked?.length) {
                          const blockedIds = res.blocked.map((b) => b.id);
                          const examSet = Array.from(new Set(res.blocked.flatMap((b) => b.exams)));
                          setForceDeletePrompt({
                            mode: "bulk",
                            ids: blockedIds,
                            message: `${res.deletedCount ?? 0} deleted. ${res.blockedCount} selected question(s) are currently assigned to active exams (${examSet.slice(0, 3).join(", ")}).`,
                            inUseExams: examSet.map((name, idx) => ({ id: String(idx), name })),
                          });
                        } else {
                          setQbSelectedIds([]);
                          setNotice(`Deleted ${res.deletedCount ?? 0} question(s)`);
                        }
                        await load();
                      })
                    }
                  >
                    <Trash2 size={13} /> Delete Selected
                  </button>
                  <button type="button" className="text-link-btn" onClick={() => setQbSelectedIds([])}>
                    Clear
                  </button>
                </div>
              )}

              {forceDeletePrompt && (
                <div className="csv-alert error qb-force-banner">
                  <AlertCircle size={16} />
                  <div>
                    <strong>Safe Delete Guard:</strong> {forceDeletePrompt.message}
                  </div>
                  <div className="qb-force-actions">
                    <button
                      type="button"
                      className="btn btn-sm btn-danger-soft"
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          if (forceDeletePrompt.mode === "single") {
                            await post({ action: "adminDeleteQuestion", id: forceDeletePrompt.ids[0], force: true });
                            setNotice("Question unlinked from exams and deleted");
                          } else {
                            await post({ action: "adminBulkDeleteQuestions", ids: forceDeletePrompt.ids, force: true });
                            setQbSelectedIds([]);
                            setNotice("Selected questions unlinked from exams and deleted");
                          }
                          setForceDeletePrompt(null);
                          await load();
                        })
                      }
                    >
                      Force Unlink &amp; Delete
                    </button>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => setForceDeletePrompt(null)}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              <div className="qb-table-scroll">
                <table className="qb-table">
                  <thead>
                    <tr>
                      <th className="qb-col-check">
                        <input
                          type="checkbox"
                          aria-label="Select all on page"
                          checked={pagedQuestions.length > 0 && pagedQuestions.every((q) => qbSelectedIds.includes(q.id))}
                          onChange={(e) => {
                            const pageIds = pagedQuestions.map((q) => q.id);
                            if (e.target.checked) {
                              setQbSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
                            } else {
                              setQbSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
                            }
                          }}
                        />
                      </th>
                      <th>Question ID</th>
                      <th>Question Preview</th>
                      <th>Subject</th>
                      <th>Topic</th>
                      <th>Difficulty</th>
                      <th>Question Type</th>
                      <th>Created Date</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedQuestions.map((q) => {
                      const sub = subjectMap.get(q.subjectId);
                      const tp = q.topicId ? topicMap.get(q.topicId) : undefined;
                      const usedIn = examsUsingQuestionMap.get(q.id) ?? [];
                      const delKey = `q:${q.id}`;
                      const checked = qbSelectedIds.includes(q.id);
                      return (
                        <tr key={q.id} className={checked ? "qb-row-selected" : ""}>
                          <td className="qb-col-check">
                            <input
                              type="checkbox"
                              aria-label={`Select ${q.questionCode || q.id}`}
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) setQbSelectedIds((prev) => [...prev, q.id]);
                                else setQbSelectedIds((prev) => prev.filter((id) => id !== q.id));
                              }}
                            />
                          </td>
                          <td>
                            <code className="qb-id-pill">{q.questionCode || q.id.slice(0, 8)}</code>
                            {usedIn.length > 0 && (
                              <span className="qb-usage-mini" title={`Used in: ${usedIn.map((u) => u.name).join(", ")}`}>
                                {usedIn.length} exam{usedIn.length === 1 ? "" : "s"}
                              </span>
                            )}
                          </td>
                          <td>
                            <div className="qb-preview-cell">
                              <strong>{q.text}</strong>
                              <div className="qb-meta-badges">
                                {q.importSheet && <span className="tag info"><FileSpreadsheet size={10} /> {q.importSheet}</span>}
                                {q.subtopic && <span className="tag neutral">{q.subtopic}</span>}
                                {(q.image || q.hasImage) && <span className="tag info"><ImageIcon size={10} /> Image</span>}
                                {(q.textHi || q.hasTextHi) && <span className="tag neutral">हिंदी</span>}
                                {(q.tags ?? []).slice(0, 2).map((tg) => (
                                  <span key={tg} className="tag neutral"><Tag size={10} /> {tg}</span>
                                ))}
                              </div>
                            </div>
                          </td>
                          <td>{sub?.name || "—"}</td>
                          <td>{tp?.name || "—"}</td>
                          <td>
                            <span className={`tag ${q.difficulty === "Easy" ? "success" : q.difficulty === "Hard" ? "danger" : "warning"}`}>
                              {q.difficulty}
                            </span>
                          </td>
                          <td>{q.type === "multiple" ? "Multi-MCQ" : "MCQ"}</td>
                          <td className="tabular-nums">{formatShortDate(q.createdAt)}</td>
                          <td>
                            <div className="qb-row-actions">
                              <button
                                type="button"
                                className="icon-button"
                                title="View"
                                disabled={busy}
                                onClick={() => {
                                  if (q.isSummary) {
                                    void run(async () => {
                                      const full = await hydrateQuestion(q);
                                      setViewingQuestion(full);
                                    });
                                  } else {
                                    setViewingQuestion(q);
                                  }
                                }}
                              >
                                <Eye size={14} />
                              </button>
                              <button type="button" className="icon-button" title="Edit" disabled={busy} onClick={() => openEditQuestion(q)}>
                                <Pencil size={14} />
                              </button>
                              <button
                                type="button"
                                className="icon-button"
                                title="Duplicate"
                                disabled={busy}
                                onClick={() =>
                                  run(async () => {
                                    await post({ action: "adminDuplicateQuestion", id: q.id });
                                    await load();
                                    setNotice("Question duplicated into Question Bank");
                                  })
                                }
                              >
                                <Copy size={14} />
                              </button>
                              {confirmDeleteKey === delKey ? (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-danger-soft"
                                  disabled={busy}
                                  onClick={async () => {
                                    setConfirmDeleteKey("");
                                    setError("");
                                    try {
                                      await post({ action: "adminDeleteQuestion", id: q.id });
                                      await load();
                                      setNotice("Question deleted");
                                    } catch (err) {
                                      const eObj = err as Error & { requiresForce?: boolean; inUseExams?: Array<{ id: string; name: string }> };
                                      if (eObj.requiresForce) {
                                        setForceDeletePrompt({
                                          mode: "single",
                                          ids: [q.id],
                                          message: eObj.message,
                                          inUseExams: eObj.inUseExams ?? [],
                                        });
                                      } else {
                                        setError(eObj.message || "Could not delete question.");
                                      }
                                    }
                                  }}
                                >
                                  Confirm
                                </button>
                              ) : (
                                <button type="button" className="icon-button" title="Delete" disabled={busy} onClick={() => setConfirmDeleteKey(delKey)}>
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {!pagedQuestions.length && (
                      <tr>
                        <td colSpan={9} className="qb-empty-cell">
                          {hasMoreQuestions && !qbHasFetched
                            ? "Select Subject, Topic, Difficulty, or Search above and click Fetch Questions to load rows from the database (0 rows read until you fetch)."
                            : "No questions match the current filters."}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="qb-pagination">
                <span>
                  {qbLoadingPage
                    ? "Loading page..."
                    : hasMoreQuestions && !qbHasFetched
                      ? `Total in Bank: ${totalBankQuestions} · Select filters & click Fetch Questions`
                      : isServerPaged
                        ? `Showing ${pagedQuestions.length ? (safeQbPage - 1) * QB_PAGE_SIZE + 1 : 0}–${(safeQbPage - 1) * QB_PAGE_SIZE + pagedQuestions.length}${!hasAnyQbFilter && totalBankQuestions > 0 ? ` of ${totalBankQuestions}` : ""} question(s)${serverHasMore ? " · More available" : ""}`
                        : `Showing ${filteredQuestions.length ? (safeQbPage - 1) * QB_PAGE_SIZE + 1 : 0}–${Math.min(safeQbPage * QB_PAGE_SIZE, filteredQuestions.length)} of ${filteredQuestions.length} question(s)`}
                </span>
                <div className="qb-page-btns">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={safeQbPage <= 1 || qbLoadingPage || (hasMoreQuestions && !qbHasFetched)}
                    onClick={() => {
                      const prevPage = Math.max(1, safeQbPage - 1);
                      if (isServerPaged) void fetchQbPage(prevPage, qbActiveFiltersRef.current);
                      else setQbPage(prevPage);
                    }}
                  >
                    Previous
                  </button>
                  <span className="tabular-nums">
                    {isServerPaged ? `Page ${safeQbPage}` : `Page ${safeQbPage} of ${qbTotalPages}`}
                  </span>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={(isServerPaged ? !serverHasMore : hasMoreQuestions || safeQbPage >= qbTotalPages) || qbLoadingPage}
                    onClick={() => {
                      if (isServerPaged) void fetchQbPage(safeQbPage + 1, qbActiveFiltersRef.current);
                      else setQbPage((p) => Math.min(qbTotalPages, p + 1));
                    }}
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          )}

          {qbSubView === "form" && (
            <div className="card admin-form qb-editor-card">
              <div className="qb-editor-head">
                <div>
                  <h2>{qbForm.id ? "Edit Question Bank Item" : "Create New Question in Central Bank"}</h2>
                  <p>Saved centrally and reusable across any exam. Updating an existing question updates every exam using it.</p>
                </div>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setQbSubView("table")}>
                  Back to Table
                </button>
              </div>

              <div className="field-grid triple">
                <label className="field">
                  <span>Subject *</span>
                  <select
                    value={qbForm.subjectId}
                    onChange={(e) => setQbForm((f) => ({ ...f, subjectId: e.target.value, topicId: "", subtopic: "" }))}
                  >
                    <option value="">Select subject</option>
                    {data.subjects.map((s) => (
                      <option value={s.id} key={s.id}>{subjectDisplayLabel(s)}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Topic (filtered by Subject)</span>
                  <select
                    value={qbForm.topicId}
                    onChange={(e) => setQbForm((f) => ({ ...f, topicId: e.target.value }))}
                  >
                    <option value="">Select topic (optional)</option>
                    {formSubjectTopics.map((tp) => (
                      <option value={tp.id} key={tp.id}>{tp.name}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Subtopic (optional)</span>
                  <input
                    list="qb-subtopic-suggestions"
                    placeholder="e.g. Linear Equations"
                    value={qbForm.subtopic}
                    onChange={(e) => setQbForm((f) => ({ ...f, subtopic: e.target.value }))}
                  />
                  <datalist id="qb-subtopic-suggestions">
                    {(selectedFormTopic?.subtopics ?? []).map((st) => (
                      <option key={st} value={st} />
                    ))}
                  </datalist>
                </label>
              </div>

              <div className="field-grid triple">
                <label className="field">
                  <span>Difficulty Level</span>
                  <select
                    value={qbForm.difficulty}
                    onChange={(e) => setQbForm((f) => ({ ...f, difficulty: e.target.value as "Easy" | "Medium" | "Hard" }))}
                  >
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </label>
                <label className="field">
                  <span>Question Type</span>
                  <select
                    value={qbForm.type}
                    onChange={(e) => {
                      const nextType = e.target.value === "multiple" ? "multiple" : "single";
                      setQbForm((f) => ({
                        ...f,
                        type: nextType,
                        correctAnswers: nextType === "single" ? [f.correctAnswers[0] ?? 0] : f.correctAnswers,
                      }));
                    }}
                  >
                    <option value="single">MCQ — Single Correct Answer</option>
                    <option value="multiple">MCQ — Multiple Correct Answers</option>
                  </select>
                </label>
                <label className="field">
                  <span>Question ID / Code (optional)</span>
                  <input
                    placeholder="Auto-generated e.g. QB-..."
                    value={qbForm.questionCode}
                    onChange={(e) => setQbForm((f) => ({ ...f, questionCode: e.target.value }))}
                  />
                </label>
              </div>

              <div className="field-grid">
                <label className="field">
                  <span>Question Text (English) *</span>
                  <textarea
                    placeholder="Enter the full question text..."
                    value={qbForm.text}
                    onChange={(e) => setQbForm((f) => ({ ...f, text: e.target.value }))}
                  />
                </label>
                <label className="field">
                  <span>Question Text (हिंदी — Optional)</span>
                  <textarea
                    placeholder="प्रश्न हिंदी में लिखें..."
                    value={qbForm.textHi}
                    onChange={(e) => setQbForm((f) => ({ ...f, textHi: e.target.value }))}
                  />
                </label>
              </div>

              <div className="qb-options-section">
                <div className="qb-options-head">
                  <div>
                    <strong>Answer Options ({qbForm.options.length})</strong>
                    <small>Mark the {qbForm.type === "multiple" ? "correct answers (1 or more)" : "single correct answer"} using the selector on the left.</small>
                  </div>
                  {qbForm.options.length < 6 && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() =>
                        setQbForm((f) => ({
                          ...f,
                          options: [...f.options, ""],
                          optionsHi: [...f.optionsHi, ""],
                        }))
                      }
                    >
                      <Plus size={13} /> Add Option
                    </button>
                  )}
                </div>
                <div className="qb-options-list">
                  {qbForm.options.map((opt, idx) => {
                    const isRight = qbForm.correctAnswers.includes(idx);
                    return (
                      <div key={idx} className={`qb-option-row ${isRight ? "is-correct" : ""}`}>
                        <label className="qb-correct-toggle" title="Mark as correct">
                          <input
                            type={qbForm.type === "multiple" ? "checkbox" : "radio"}
                            name="qb-correct-radio"
                            checked={isRight}
                            onChange={() => {
                              setQbForm((f) => {
                                if (f.type === "single") return { ...f, correctAnswers: [idx] };
                                const exists = f.correctAnswers.includes(idx);
                                const next = exists ? f.correctAnswers.filter((x) => x !== idx) : [...f.correctAnswers, idx].sort((a, b) => a - b);
                                return { ...f, correctAnswers: next.length ? next : [idx] };
                              });
                            }}
                          />
                          <span>{String.fromCharCode(65 + idx)}</span>
                        </label>
                        <input
                          placeholder={`Option ${String.fromCharCode(65 + idx)} (English)`}
                          value={opt}
                          onChange={(e) =>
                            setQbForm((f) => ({
                              ...f,
                              options: f.options.map((v, j) => (j === idx ? e.target.value : v)),
                            }))
                          }
                        />
                        <input
                          placeholder={`विकल्प ${String.fromCharCode(65 + idx)} (हिंदी optional)`}
                          value={qbForm.optionsHi[idx] ?? ""}
                          onChange={(e) =>
                            setQbForm((f) => ({
                              ...f,
                              optionsHi: f.optionsHi.map((v, j) => (j === idx ? e.target.value : v)),
                            }))
                          }
                        />
                        {qbForm.options.length > 2 && (
                          <button
                            type="button"
                            className="icon-button"
                            title="Remove option"
                            onClick={() =>
                              setQbForm((f) => {
                                const nextOpts = f.options.filter((_, j) => j !== idx);
                                const nextHi = f.optionsHi.filter((_, j) => j !== idx);
                                const nextCorr = f.correctAnswers
                                  .filter((c) => c !== idx)
                                  .map((c) => (c > idx ? c - 1 : c));
                                return {
                                  ...f,
                                  options: nextOpts,
                                  optionsHi: nextHi,
                                  correctAnswers: nextCorr.length ? nextCorr : [0],
                                };
                              })
                            }
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="field-grid">
                <label className="field">
                  <span>Detailed Explanation / Solution (English)</span>
                  <textarea
                    placeholder="Step-by-step explanation..."
                    value={qbForm.explanation}
                    onChange={(e) => setQbForm((f) => ({ ...f, explanation: e.target.value }))}
                  />
                </label>
                <label className="field">
                  <span>Detailed Explanation (हिंदी — Optional)</span>
                  <textarea
                    placeholder="सही उत्तर की विस्तृत व्याख्या..."
                    value={qbForm.explanationHi}
                    onChange={(e) => setQbForm((f) => ({ ...f, explanationHi: e.target.value }))}
                  />
                </label>
              </div>

              <div className="field-grid">
                <div className="field">
                  <span>Question Image (Optional — URL or Upload)</span>
                  <div className="qb-image-input-row">
                    <input
                      placeholder="https://... or upload image"
                      value={qbForm.image.startsWith("data:image/") ? "(Uploaded image attached)" : qbForm.image}
                      onChange={(e) => setQbForm((f) => ({ ...f, image: e.target.value }))}
                    />
                    <label className="btn btn-outline btn-sm">
                      <Upload size={13} /> Upload
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        hidden
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleImageFileSelect(file, "image");
                        }}
                      />
                    </label>
                    {qbForm.image && (
                      <button type="button" className="icon-button" onClick={() => setQbForm((f) => ({ ...f, image: "" }))}>
                        <X size={14} />
                      </button>
                    )}
                  </div>
                </div>
                <div className="field">
                  <span>Explanation Image (Optional — URL or Upload)</span>
                  <div className="qb-image-input-row">
                    <input
                      placeholder="https://... or upload diagram"
                      value={qbForm.solutionImage.startsWith("data:image/") ? "(Uploaded diagram attached)" : qbForm.solutionImage}
                      onChange={(e) => setQbForm((f) => ({ ...f, solutionImage: e.target.value }))}
                    />
                    <label className="btn btn-outline btn-sm">
                      <Upload size={13} /> Upload
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        hidden
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleImageFileSelect(file, "solutionImage");
                        }}
                      />
                    </label>
                    {qbForm.solutionImage && (
                      <button type="button" className="icon-button" onClick={() => setQbForm((f) => ({ ...f, solutionImage: "" }))}>
                        <X size={14} />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="field-grid">
                <label className="field">
                  <span>Marks</span>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={qbForm.marks}
                    onChange={(e) => setQbForm((f) => ({ ...f, marks: Number(e.target.value) || 1 }))}
                  />
                </label>
                <label className="field">
                  <span>Negative Marks</span>
                  <input
                    type="number"
                    min="0"
                    max="10"
                    value={qbForm.negativeMarks}
                    onChange={(e) => setQbForm((f) => ({ ...f, negativeMarks: Number(e.target.value) || 0 }))}
                  />
                </label>
              </div>

              <div className="field-grid">
                <label className="field">
                  <span>Tags (comma-separated, optional)</span>
                  <input
                    placeholder="e.g. pyq, high-yield, formula"
                    value={qbForm.tagsInput}
                    onChange={(e) => setQbForm((f) => ({ ...f, tagsInput: e.target.value }))}
                  />
                </label>
                <label className="field">
                  <span>Reference or Source (optional)</span>
                  <input
                    placeholder="e.g. SSC CGL 2024 Tier-1 / NCERT Class 11"
                    value={qbForm.source}
                    onChange={(e) => setQbForm((f) => ({ ...f, source: e.target.value }))}
                  />
                </label>
              </div>

              {!qbForm.id && (
                <label className="field">
                  <span>Also assign to Exam immediately? (Optional — leave blank to store only in Question Bank)</span>
                  <select
                    value={qbForm.examId}
                    onChange={(e) => setQbForm((f) => ({ ...f, examId: e.target.value }))}
                  >
                    <option value="">Question Bank only (Assign to exams later)</option>
                    {data.exams.map((e) => (
                      <option key={e.id} value={e.id}>{e.name}</option>
                    ))}
                  </select>
                </label>
              )}

              <div className="admin-form-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      const savedRes = (await post({
                        action: "adminQuestion",
                        id: qbForm.id || undefined,
                        questionCode: qbForm.questionCode || undefined,
                        examId: qbForm.id ? undefined : null,
                        subjectId: qbForm.subjectId,
                        topicId: qbForm.topicId || null,
                        subtopic: qbForm.subtopic || null,
                        text: qbForm.text,
                        textHi: qbForm.textHi || null,
                        image: qbForm.image || null,
                        solutionImage: qbForm.solutionImage || null,
                        options: qbForm.options,
                        optionsHi: qbForm.optionsHi,
                        type: qbForm.type,
                        correctAnswers: qbForm.correctAnswers,
                        explanation: qbForm.explanation,
                        explanationHi: qbForm.explanationHi || null,
                        difficulty: qbForm.difficulty,
                        marks: qbForm.marks,
                        negativeMarks: qbForm.negativeMarks,
                        tags: qbForm.tagsInput,
                        source: qbForm.source || null,
                      })) as { id?: string };
                      if (!qbForm.id && qbForm.examId && savedRes?.id) {
                        await post({
                          action: "adminExamAddQuestions",
                          examId: qbForm.examId,
                          questionIds: [savedRes.id],
                        });
                      }
                      const wasEditing = Boolean(qbForm.id);
                      setQbForm(EMPTY_QB_FORM);
                      await load();
                      setQbSubView("table");
                      setNotice(wasEditing ? "Question updated (all exams using it now reflect changes)" : "Question saved to Centralized Question Bank");
                    })
                  }
                >
                  <Save size={15} /> {qbForm.id ? "Save Changes" : "Save to Question Bank"}
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => {
                    setQbForm(EMPTY_QB_FORM);
                    setQbSubView("table");
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {qbSubView === "bulk" && (
            <div className="card admin-form qb-editor-card">
              <div className="csv-panel-head">
                <div>
                  <h2>Bulk Upload into Centralized Question Bank</h2>
                  <p>Upload CSV or JSON (up to 500 questions per batch). Map CSV columns interactively and preview errors before importing.</p>
                </div>
                <div className="qb-bulk-template-btns">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      downloadTextFile("question-bank-template.csv", "\uFEFF" + SAMPLE_CSV_TEMPLATE, "text/csv;charset=utf-8;");
                      setNotice("Sample CSV template downloaded");
                    }}
                  >
                    <Download size={14} /> Sample CSV
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      downloadTextFile("question-bank-template.json", SAMPLE_JSON_TEMPLATE, "application/json;charset=utf-8;");
                      setNotice("Sample JSON template downloaded");
                    }}
                  >
                    <Download size={14} /> Sample JSON
                  </button>
                </div>
              </div>

              <div className="question-mode-switch">
                <button
                  type="button"
                  className={bulkFormat === "csv" ? "active" : ""}
                  onClick={() => {
                    setBulkFormat("csv");
                    setBulkRawText("");
                    setBulkFileName("");
                    setCsvColumnMap({});
                    setBulkServerFailures([]);
                  }}
                >
                  <FileSpreadsheet size={14} /> CSV Upload + Column Mapping
                </button>
                <button
                  type="button"
                  className={bulkFormat === "json" ? "active" : ""}
                  onClick={() => {
                    setBulkFormat("json");
                    setBulkRawText("");
                    setBulkFileName("");
                    setBulkServerFailures([]);
                  }}
                >
                  <FileJson size={14} /> JSON Array Upload
                </button>
              </div>

              <div className="field-grid triple">
                <label className="field">
                  <span>Default Subject (if blank)</span>
                  <select
                    value={bulkDefaultSubjectId}
                    onChange={(e) => {
                      setBulkDefaultSubjectId(e.target.value);
                      setBulkDefaultTopicId("");
                    }}
                  >
                    <option value="">Use file &quot;subject&quot; column</option>
                    {data.subjects.map((s) => (
                      <option value={s.id} key={s.id}>{subjectDisplayLabel(s)}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Default Topic (if blank)</span>
                  <select value={bulkDefaultTopicId} onChange={(e) => setBulkDefaultTopicId(e.target.value)}>
                    <option value="">Use file &quot;topic&quot; column</option>
                    {data.topics
                      .filter((tp) => !bulkDefaultSubjectId || tp.subjectId === bulkDefaultSubjectId)
                      .map((tp) => (
                        <option value={tp.id} key={tp.id}>{tp.name}</option>
                      ))}
                  </select>
                </label>
                <label className="field">
                  <span>Also assign to Exam? (Optional)</span>
                  <select value={bulkDefaultExamId} onChange={(e) => setBulkDefaultExamId(e.target.value)}>
                    <option value="">Question Bank only (Recommended)</option>
                    {data.exams.map((e) => (
                      <option value={e.id} key={e.id}>{e.name}</option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={bulkAutoCreate}
                  onChange={(e) => setBulkAutoCreate(e.target.checked)}
                />
                Auto-create missing global Subjects &amp; Topics referenced in file
              </label>

              <div className="csv-upload-box">
                <label className="btn btn-outline btn-sm qr-file-label">
                  <Upload size={14} /> {bulkFileName ? `File: ${bulkFileName}` : `Choose .${bulkFormat.toUpperCase()} file (Max 2 MB)`}
                  <input
                    type="file"
                    accept={bulkFormat === "csv" ? ".csv,text/csv" : ".json,application/json"}
                    hidden
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (file.size > 2 * 1024 * 1024) {
                        setError("File must be under 2 MB.");
                        return;
                      }
                      setError("");
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === "string") {
                          if (bulkFormat === "csv") handleLoadCsvText(reader.result, file.name);
                          else {
                            setBulkRawText(reader.result);
                            setBulkFileName(file.name);
                            setBulkServerFailures([]);
                          }
                        }
                      };
                      reader.readAsText(file, "UTF-8");
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    if (bulkFormat === "csv") {
                      handleLoadCsvText(SAMPLE_CSV_TEMPLATE, "sample-question-bank.csv");
                    } else {
                      setBulkRawText(SAMPLE_JSON_TEMPLATE);
                      setBulkFileName("sample-question-bank.json");
                      setBulkServerFailures([]);
                    }
                  }}
                >
                  Load Sample Data
                </button>
                {bulkRawText && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      setBulkRawText("");
                      setBulkFileName("");
                      setCsvColumnMap({});
                      setBulkServerFailures([]);
                    }}
                  >
                    Clear
                  </button>
                )}
              </div>

              <label className="field">
                <span>Import Sheet Name (saved on all questions in this batch so you can filter or delete this sheet later)</span>
                <input
                  placeholder={`e.g. ssc-cgl-quant-set1.${bulkFormat}`}
                  value={bulkFileName}
                  onChange={(e) => setBulkFileName(e.target.value)}
                />
              </label>

              <label className="field">
                <span>Paste {bulkFormat.toUpperCase()} content directly (UTF-8 supported)</span>
                <textarea
                  className="csv-textarea"
                  placeholder={bulkFormat === "csv" ? "subject,topic,question,option_a,option_b,option_c,option_d,correct_answer,difficulty..." : SAMPLE_JSON_TEMPLATE}
                  value={bulkRawText}
                  onChange={(e) => {
                    if (bulkFormat === "csv") handleLoadCsvText(e.target.value);
                    else {
                      setBulkRawText(e.target.value);
                      setBulkServerFailures([]);
                    }
                  }}
                />
              </label>

              {bulkFormat === "csv" && csvHeaders.length > 0 && (
                <div className="csv-mapper-box">
                  <div className="csv-mapper-head">
                    <strong><SlidersHorizontal size={14} /> Map CSV Columns to Question Bank Fields</strong>
                    <span>{csvHeaders.length} column(s) detected in CSV header</span>
                  </div>
                  <div className="csv-mapper-grid">
                    {CSV_MAPPING_FIELDS.map((field) => (
                      <label className="csv-map-item" key={field.key}>
                        <span>{field.label}{field.required ? " *" : ""}</span>
                        <select
                          value={csvColumnMap[field.key] ?? ""}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCsvColumnMap((prev) => {
                              const next = { ...prev };
                              if (val === "") delete next[field.key];
                              else next[field.key] = Number(val);
                              return next;
                            });
                          }}
                        >
                          <option value="">(Not mapped)</option>
                          {csvHeaders.map((h, idx) => (
                            <option key={`${idx}-${h}`} value={idx}>
                              {h || `Column ${idx + 1}`}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {bulkPreview.headerError && bulkRawText.trim() && (
                <div className="csv-alert error">
                  <AlertCircle size={15} />
                  <span>{bulkPreview.headerError}</span>
                </div>
              )}

              {bulkPreview.rows.length > 0 && (
                <div className="csv-preview-section">
                  <div className="csv-summary-bar">
                    <span className="tag neutral">{bulkPreview.rows.length} Total Rows</span>
                    <span className="tag success"><Check size={12} /> {validBulkRows.length} Ready</span>
                    {invalidBulkRows.length > 0 && <span className="tag danger">{invalidBulkRows.length} With Errors</span>}
                  </div>
                  <div className="csv-preview-scroll">
                    <table className="csv-preview-table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Subject / Topic</th>
                          <th>Question</th>
                          <th>Opts / Ans</th>
                          <th>Diff</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bulkPreview.rows.slice(0, 50).map((r) => (
                          <tr key={r.rowNumber} className={r.error ? "row-error" : ""}>
                            <td>{r.rowNumber}</td>
                            <td>
                              <strong>{r.subject || "—"}</strong>
                              <small>{r.topic || "—"}{r.subtopic ? ` · ${r.subtopic}` : ""}</small>
                            </td>
                            <td className="csv-q-cell">{r.text || "—"}</td>
                            <td>{r.options.length} opts · {r.correctAnswers.map((i) => String.fromCharCode(65 + i)).join(",") || "—"}</td>
                            <td>{r.difficulty}</td>
                            <td>
                              {r.error ? (
                                <span className="tag danger">{r.error}</span>
                              ) : (
                                <span className="tag success"><CheckCircle2 size={12} /> Ready</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {bulkServerFailures.length > 0 && (
                <div className="csv-alert error">
                  <AlertCircle size={15} />
                  <span>
                    Skipped {bulkServerFailures.length} row(s):{" "}
                    {bulkServerFailures.slice(0, 4).map((f) => `Row ${f.rowNumber} (${f.reason})`).join("; ")}
                  </span>
                </div>
              )}

              <div className="admin-form-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy || validBulkRows.length === 0}
                  onClick={() =>
                    run(async () => {
                      const batchSize = 250;
                      let totalImported = 0;
                      let totalCreatedSubjects = 0;
                      let totalCreatedTopics = 0;
                      const allFailures: Array<{ rowNumber: number; reason: string }> = [];

                      const resolvedSheetName =
                        bulkFileName.trim() ||
                        `import-${new Date().toISOString().slice(0, 16).replace("T", "-")}.${bulkFormat}`;

                      for (let start = 0; start < validBulkRows.length; start += batchSize) {
                        const batch = validBulkRows.slice(start, start + batchSize);
                        const res = (await post({
                          action: "adminBulkQuestions",
                          rows: batch,
                          importSheet: resolvedSheetName,
                          defaultExamId: bulkDefaultExamId,
                          defaultSubjectId: bulkDefaultSubjectId,
                          defaultTopicId: bulkDefaultTopicId,
                          autoCreateHierarchy: bulkAutoCreate,
                        })) as {
                          importedCount?: number;
                          createdSubjectsCount?: number;
                          createdTopicsCount?: number;
                          failedRows?: Array<{ rowNumber: number; reason: string }>;
                        };
                        totalImported += res.importedCount ?? 0;
                        totalCreatedSubjects += res.createdSubjectsCount ?? 0;
                        totalCreatedTopics += res.createdTopicsCount ?? 0;
                        if (res.failedRows?.length) allFailures.push(...res.failedRows);
                      }

                      setBulkServerFailures(allFailures);
                      setQbHasFetched(false);
                      setServerPagedQuestions(null);
                      setQbFiltersDirty(true);
                      setNotice(
                        `Imported ${totalImported} question(s) from "${resolvedSheetName}" into Question Bank` +
                          (totalCreatedSubjects ? `, ${totalCreatedSubjects} new subject(s)` : "") +
                          (totalCreatedTopics ? `, ${totalCreatedTopics} new topic(s)` : "")
                      );
                      if (!allFailures.length) {
                        setBulkRawText("");
                        setBulkFileName("");
                        setCsvColumnMap({});
                      }
                    })
                  }
                >
                  <Upload size={15} />
                  {`Import ${validBulkRows.length} Valid Question${validBulkRows.length === 1 ? "" : "s"}`}
                </button>
                <button type="button" className="btn btn-outline" onClick={() => setQbSubView("table")}>
                  Back to Table
                </button>
              </div>
            </div>
          )}
          {qbSubView === "bulk" && (
            <div className="card admin-form" style={{ marginTop: "24px" }}>
              <h2>Delete Questions by Import Sheet / Source</h2>
              <p className="form-help">Select the import sheet file name used at the time of import to delete all questions belonging to that batch in one click.</p>
              <div style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap", marginTop: "12px" }}>
                <select
                  className="admin-compact-select"
                  style={{ flex: 1, minWidth: "240px", height: "42px" }}
                  value={selectedSourceToDelete}
                  onChange={(e) => {
                    setSelectedSourceToDelete(e.target.value);
                    setConfirmSheetDeleteKey("");
                  }}
                >
                  <option value="">Select import sheet / source...</option>
                  {importSheetGroups.length > 0 && (
                    <optgroup label="Uploaded Import Sheets">
                      {importSheetGroups.map((item) => (
                        <option key={item.key} value={item.key}>
                          {item.name} ({item.count} questions)
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {sourceGroups.length > 0 && (
                    <optgroup label="Reference Sources">
                      {sourceGroups.map((item) => (
                        <option key={item.key} value={item.key}>
                          {item.name} ({item.count} questions)
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                {(() => {
                  const chosen = sheetFilterOptions.find((o) => o.key === selectedSourceToDelete);
                  const confirmKey = chosen ? `bulk-sheet:${chosen.key}` : "";
                  if (chosen && confirmSheetDeleteKey === confirmKey) {
                    return (
                      <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                        <button
                          type="button"
                          className="btn btn-danger-soft"
                          disabled={busy}
                          onClick={() =>
                            run(async () => {
                              const res = (await post({
                                action: "adminDeleteQuestionsBySource",
                                importSheet: chosen.matchType === "importSheet" ? chosen.name : undefined,
                                source: chosen.matchType === "source" ? chosen.name : undefined,
                                matchType: chosen.matchType,
                              })) as { deletedCount?: number };
                              setConfirmSheetDeleteKey("");
                              setSelectedSourceToDelete("");
                              setQbImportSheetFilter("");
                              await load();
                              setNotice(`Successfully deleted ${res.deletedCount ?? chosen.count} questions from "${chosen.name}".`);
                            })
                          }
                        >
                          <Trash2 size={15} /> Confirm Delete ({chosen.count} Qs)
                        </button>
                        <button type="button" className="btn btn-outline" onClick={() => setConfirmSheetDeleteKey("")}>
                          Cancel
                        </button>
                      </div>
                    );
                  }
                  return (
                    <button
                      type="button"
                      className="btn btn-danger-soft"
                      disabled={busy || !chosen}
                      onClick={() => {
                        if (chosen) setConfirmSheetDeleteKey(confirmKey);
                      }}
                    >
                      <Trash2 size={15} /> Delete Import Sheet
                    </button>
                  );
                })()}
              </div>
            </div>
          )}
        </div>
      )}

      {adminTab === "Exam Updates" && (
        <div className="admin-two-col">
          <div className="card admin-form" ref={postEditorRef}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap", marginBottom: "14px" }}>
              <h2 style={{ margin: 0 }}>
                {postForm.id ? "Edit Exam Update & SEO Settings" : "Publish Latest Job / Exam Update"}
              </h2>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                {postForm.id && (
                  <button type="button" className="btn btn-outline btn-sm" onClick={resetPostForm}>
                    <X size={13} /> Cancel Edit
                  </button>
                )}
                <span className={`tag ${postForm.id ? "warning" : "info"}`}>
                  {postForm.id ? "Editing Existing Article" : "SEO + Direct Exam Link Ready"}
                </span>
              </div>
            </div>

            {postForm.id && (
              <div className="admin-editing-banner">
                <div>
                  <strong>Editing: {postForm.titleEn || "Untitled Article"}</strong>
                  <small>Changes update the live SEO article, Google JSON-LD schema, and sitemap.</small>
                </div>
                <Link href={`/latest-job-updates/${toPostSlug(postForm.slug || postForm.titleEn)}`} prefetch={false} className="btn btn-outline btn-sm">
                  <Eye size={13} /> View Live
                </Link>
              </div>
            )}

            {/* Dedicated AI Latest Exam Post Generator (isolated EXAM_POST_GEMINI_API_KEY) */}
            <div
              style={{
                padding: "16px",
                borderRadius: "14px",
                border: "1px solid rgba(72, 104, 237, 0.24)",
                background: "rgba(72, 104, 237, 0.05)",
                marginBottom: "18px",
                display: "flex",
                flexDirection: "column",
                gap: "12px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", flexWrap: "wrap" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <Sparkles size={17} color="#4868ed" />
                  <strong style={{ fontSize: "14px" }}>AI SEO Exam Post Generator</strong>
                </div>
                <span className="tag neutral" style={{ fontSize: "11px" }}>Dedicated Exam-Post Gemini Key</span>
              </div>
              <p style={{ margin: 0, fontSize: "12px", color: "var(--muted)", lineHeight: 1.5 }}>
                Generate a complete bilingual (EN + हिंदी) SEO article, clean URL slug, metadata, dates, vacancy table &amp; syllabus from a topic or pasted notification. Uses only the admin exam-post Gemini key.
              </p>
              <label className="field" style={{ marginBottom: 0 }}>
                <span>Exam Update Topic or Notification Prompt</span>
                <input
                  placeholder="e.g. SSC CGL 2026 Notification, 17,727 vacancies, eligibility, apply dates & Tier syllabus"
                  value={aiPostPrompt}
                  onChange={(e) => setAiPostPrompt(e.target.value)}
                />
              </label>
              <label className="field" style={{ marginBottom: 0 }}>
                <span>Paste Official Notification Text / Key Notes (Optional)</span>
                <textarea
                  rows={3}
                  placeholder="Paste any raw press release, eligibility criteria, or official schedule notes for even higher factual precision..."
                  value={aiPostSourceText}
                  onChange={(e) => setAiPostSourceText(e.target.value)}
                />
              </label>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" }}>
                <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12px", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={aiPostUseWebSearch}
                    onChange={(e) => setAiPostUseWebSearch(e.target.checked)}
                  />
                  <Globe size={14} /> Search official sources live (Google Grounding)
                </label>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={aiPostBusy || busy}
                  onClick={() => void handleAiGenerateExamPost()}
                >
                  <Sparkles size={14} /> {aiPostBusy ? "Generating SEO Draft..." : "Generate Post with AI"}
                </button>
              </div>
              {aiPostSources.length > 0 && (
                <div style={{ paddingTop: "8px", borderTop: "1px solid var(--line)" }}>
                  <small style={{ display: "block", fontWeight: 700, marginBottom: "6px", color: "var(--muted)" }}>
                    Grounded Sources ({aiPostSources.length}):
                  </small>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                    {aiPostSources.slice(0, 6).map((src, idx) => (
                      <a
                        key={idx}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="tag neutral"
                        style={{ display: "inline-flex", alignItems: "center", gap: "4px", textDecoration: "none", fontSize: "11px" }}
                      >
                        <ExternalLink size={11} /> {src.title.slice(0, 42)}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="field-grid">
              <label className="field">
                <span>Related exam (enables &quot;Go to Exam&quot; button)</span>
                <select value={postForm.examId} onChange={(e) => setPostForm((f) => ({ ...f, examId: e.target.value }))}>
                  <option value="">General (No linked exam)</option>
                  {data.exams.map((e) => <option value={e.id} key={e.id}>{e.name}</option>)}
                </select>
              </label>
              <label className="field">
                <span>Board Category</span>
                <select value={postForm.category} onChange={(e) => setPostForm((f) => ({ ...f, category: e.target.value }))}>
                  <option value="latest_jobs">Latest Jobs</option>
                  <option value="admit_card">Admit Card</option>
                  <option value="result">Result</option>
                  <option value="answer_key">Answer Key</option>
                  <option value="syllabus">Syllabus</option>
                </select>
              </label>
            </div>

            {(() => {
              const linkedExam = data.exams.find((e) => e.id === postForm.examId);
              const previewSlug = toPostSlug(postForm.slug || postForm.titleEn || "your-exam-post-slug");
              return (
                <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginBottom: "12px" }}>
                  <label className="field" style={{ marginBottom: 0 }}>
                    <span>SEO Friendly URL Slug (auto-generated from title or customize)</span>
                    <input
                      placeholder="e.g. ssc-cgl-2026-notification-apply-online"
                      value={postForm.slug}
                      onChange={(e) => setPostForm((f) => ({ ...f, slug: e.target.value }))}
                    />
                  </label>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap", fontSize: "12px", color: "var(--muted)" }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", minWidth: 0, maxWidth: "100%", overflowWrap: "anywhere" }}>
                      <Link2 size={13} style={{ flex: "none" }} /> URL: <code style={{ wordBreak: "break-all" }}>/latest-job-updates/{previewSlug}</code>
                    </span>
                    {linkedExam && (
                      <Link href={`/exams/${linkedExam.slug || toPostSlug(linkedExam.name)}`} prefetch={false} className="text-action" style={{ fontSize: "12px", overflowWrap: "anywhere" }}>
                        Linked exam: <strong>{linkedExam.name}</strong> (/exams/{linkedExam.slug || toPostSlug(linkedExam.name)})
                      </Link>
                    )}
                  </div>
                </div>
              );
            })()}

            <div className="field-grid">
              <label className="field"><span>Organization (EN)</span><input placeholder="e.g. RSMSSB / SSC" value={postForm.organizationEn} onChange={(e) => setPostForm((f) => ({ ...f, organizationEn: e.target.value }))} /></label>
              <label className="field"><span>संगठन (हिंदी)</span><input placeholder="जैसे: कर्मचारी चयन आयोग" value={postForm.organizationHi} onChange={(e) => setPostForm((f) => ({ ...f, organizationHi: e.target.value }))} /></label>
            </div>
            <label className="field"><span>Title (English)</span><input placeholder="Notification / Admit Card / Result headline" value={postForm.titleEn} onChange={(e) => setPostForm((f) => ({ ...f, titleEn: e.target.value }))} /></label>
            <label className="field"><span>शीर्षक (हिंदी)</span><input placeholder="अधिसूचना / भर्ती शीर्षक" value={postForm.titleHi} onChange={(e) => setPostForm((f) => ({ ...f, titleHi: e.target.value }))} /></label>
            <div className="field-grid triple">
              <label className="field"><span>Vacancies</span><input placeholder="e.g. 5,400 Posts" value={postForm.vacancies} onChange={(e) => setPostForm((f) => ({ ...f, vacancies: e.target.value }))} /></label>
              <label className="field"><span>Apply / Status</span><input placeholder="e.g. 30 Apr 2027" value={postForm.applyDeadline} onChange={(e) => setPostForm((f) => ({ ...f, applyDeadline: e.target.value }))} /></label>
              <label className="field"><span>Exam Window</span><input placeholder="e.g. Jul 2027" value={postForm.examDateLabel} onChange={(e) => setPostForm((f) => ({ ...f, examDateLabel: e.target.value }))} /></label>
            </div>
            <div className="field-grid">
              <label className="field"><span>Eligibility (EN)</span><input placeholder="e.g. Bachelor's Degree in any discipline" value={postForm.eligibilityEn} onChange={(e) => setPostForm((f) => ({ ...f, eligibilityEn: e.target.value }))} /></label>
              <label className="field"><span>योग्यता (हिंदी)</span><input placeholder="जैसे: किसी भी विषय में स्नातक" value={postForm.eligibilityHi} onChange={(e) => setPostForm((f) => ({ ...f, eligibilityHi: e.target.value }))} /></label>
            </div>
            <div className="field-grid">
              <label className="field"><span>Application Fee (EN)</span><input placeholder="e.g. Gen: ₹100 · SC/ST: ₹0" value={postForm.applicationFeeEn} onChange={(e) => setPostForm((f) => ({ ...f, applicationFeeEn: e.target.value }))} /></label>
              <label className="field"><span>आवेदन शुल्क (हिंदी)</span><input placeholder="जैसे: सामान्य ₹100 · SC/ST ₹0" value={postForm.applicationFeeHi} onChange={(e) => setPostForm((f) => ({ ...f, applicationFeeHi: e.target.value }))} /></label>
            </div>
            <div className="field-grid">
              <label className="field"><span>Age Limit (EN)</span><input placeholder="e.g. 18–32 Years" value={postForm.ageLimitEn} onChange={(e) => setPostForm((f) => ({ ...f, ageLimitEn: e.target.value }))} /></label>
              <label className="field"><span>आयु सीमा (हिंदी)</span><input placeholder="जैसे: 18–32 वर्ष" value={postForm.ageLimitHi} onChange={(e) => setPostForm((f) => ({ ...f, ageLimitHi: e.target.value }))} /></label>
            </div>
            <div className="field-grid">
              <label className="field"><span>Selection Process (EN)</span><input placeholder="e.g. Tier-I CBT → Tier-II CBT → DV" value={postForm.selectionProcessEn} onChange={(e) => setPostForm((f) => ({ ...f, selectionProcessEn: e.target.value }))} /></label>
              <label className="field"><span>चयन प्रक्रिया (हिंदी)</span><input placeholder="जैसे: टियर-1 परीक्षा → टियर-2 → दस्तावेज़ सत्यापन" value={postForm.selectionProcessHi} onChange={(e) => setPostForm((f) => ({ ...f, selectionProcessHi: e.target.value }))} /></label>
            </div>
            <div className="field-grid">
              <label className="field"><span>Official URL (https://)</span><input placeholder="https://ssc.gov.in" value={postForm.officialUrl} onChange={(e) => setPostForm((f) => ({ ...f, officialUrl: e.target.value }))} /></label>
              <label className="field"><span>Status Label (EN)</span><input placeholder="e.g. Apply Online Open" value={postForm.statusBadgeEn} onChange={(e) => setPostForm((f) => ({ ...f, statusBadgeEn: e.target.value }))} /></label>
            </div>
            <label className="field"><span>स्थिति लेबल (हिंदी)</span><input placeholder="जैसे: आवेदन शुरू" value={postForm.statusBadgeHi} onChange={(e) => setPostForm((f) => ({ ...f, statusBadgeHi: e.target.value }))} /></label>
            <label className="field"><span>Summary (English · 120–160 chars ideal for SEO)</span><textarea rows={2} placeholder="Key details, eligibility, and highlights..." value={postForm.summaryEn} onChange={(e) => setPostForm((f) => ({ ...f, summaryEn: e.target.value }))} /></label>
            <label className="field"><span>सारांश (हिंदी)</span><textarea rows={2} placeholder="मुख्य विवरण, योग्यता और सारांश..." value={postForm.summaryHi} onChange={(e) => setPostForm((f) => ({ ...f, summaryHi: e.target.value }))} /></label>
            <label className="field"><span>Full Article Overview (English)</span><textarea rows={4} placeholder="Complete post details, how to apply, dates & pattern..." value={postForm.bodyEn} onChange={(e) => setPostForm((f) => ({ ...f, bodyEn: e.target.value }))} /></label>
            <label className="field"><span>पूरा विवरण लेख (हिंदी)</span><textarea rows={4} placeholder="संपूर्ण विवरण, आवेदन प्रक्रिया और परीक्षा पैटर्न..." value={postForm.bodyHi} onChange={(e) => setPostForm((f) => ({ ...f, bodyHi: e.target.value }))} /></label>

            {/* SEO & Structured Tables Toolkit */}
            <div className="admin-seo-toolkit">
              <div className="admin-seo-tabs" role="tablist" aria-label="SEO and structured editors">
                <button type="button" className={structuredSectionTab === "seo" ? "active" : ""} onClick={() => setStructuredSectionTab("seo")}>
                  SEO &amp; SERP Preview
                </button>
                <button type="button" className={structuredSectionTab === "syllabus" ? "active" : ""} onClick={() => setStructuredSectionTab("syllabus")}>
                  Pattern &amp; Syllabus ({postForm.syllabus.length})
                </button>
                <button type="button" className={structuredSectionTab === "dates" ? "active" : ""} onClick={() => setStructuredSectionTab("dates")}>
                  Dates ({postForm.importantDates.length})
                </button>
                <button type="button" className={structuredSectionTab === "vacancies" ? "active" : ""} onClick={() => setStructuredSectionTab("vacancies")}>
                  Vacancies ({postForm.vacancyBreakdown.length})
                </button>
                <button type="button" className={structuredSectionTab === "faqs" ? "active" : ""} onClick={() => setStructuredSectionTab("faqs")}>
                  FAQ Schema ({(postForm.faqs ?? []).length})
                </button>
              </div>

              {structuredSectionTab === "seo" && (() => {
                const effectiveSlug = toPostSlug(postForm.slug || postForm.titleEn || "exam-update-slug");
                const effectiveTitle = (postForm.seoTitle || postForm.titleEn || "Exam Notification Title").trim();
                const effectiveDesc = (postForm.seoDescription || postForm.summaryEn || "Enter a concise summary or SEO meta description to preview how this article appears on Google.").trim();
                const focus = (postForm.focusKeyword || "").trim().toLowerCase();
                const hasFocusInTitle = !focus || effectiveTitle.toLowerCase().includes(focus);
                const hasFocusInDesc = !focus || effectiveDesc.toLowerCase().includes(focus);
                const titleLen = (postForm.seoTitle || postForm.titleEn).trim().length;
                const descLen = (postForm.seoDescription || postForm.summaryEn).trim().length;
                const kwCount = postForm.seoKeywords.split(",").map((k) => k.trim()).filter(Boolean).length;
                return (
                  <div className="admin-seo-pane">
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
                      <strong style={{ fontSize: "12.5px" }}>Search Engine Optimization &amp; Social Cards</strong>
                      <button type="button" className="btn btn-outline btn-sm" onClick={autoFillSeoFromPost}>
                        <Sparkles size={13} /> Auto-fill SEO from Article
                      </button>
                    </div>

                    <div className="serp-preview" aria-label="Google Search result preview">
                      <div className="serp-url">allindiamocktest.com › latest-job-updates › {effectiveSlug}</div>
                      <div className="serp-title">{effectiveTitle} | AllIndiamocktest</div>
                      <div className="serp-desc">{effectiveDesc}</div>
                    </div>

                    <div className="seo-checklist tabular-nums">
                      <span className={titleLen >= 30 && titleLen <= 65 ? "ok" : "warn"}>
                        Title {titleLen}/60 chars
                      </span>
                      <span className={descLen >= 110 && descLen <= 165 ? "ok" : "warn"}>
                        Meta {descLen}/160 chars
                      </span>
                      <span className={kwCount >= 3 ? "ok" : "warn"}>
                        Keywords: {kwCount}
                      </span>
                      {focus && (
                        <span className={hasFocusInTitle && hasFocusInDesc ? "ok" : "warn"}>
                          Focus keyword {hasFocusInTitle && hasFocusInDesc ? "matched" : "missing in title/meta"}
                        </span>
                      )}
                      <span className={postForm.examId ? "ok" : "warn"}>
                        {postForm.examId ? "Exam linked" : "No linked exam"}
                      </span>
                      <span className={(postForm.faqs?.length ?? 0) > 0 ? "ok" : "warn"}>
                        {(postForm.faqs?.length ?? 0) > 0 ? `FAQ Schema (${postForm.faqs?.length})` : "No FAQs yet"}
                      </span>
                    </div>

                    <div className="field-grid">
                      <label className="field">
                        <span>Focus Keyword</span>
                        <input
                          placeholder="e.g. SSC CGL 2026 Notification"
                          value={postForm.focusKeyword ?? ""}
                          onChange={(e) => setPostForm((f) => ({ ...f, focusKeyword: e.target.value }))}
                        />
                      </label>
                      <label className="field">
                        <span>SEO Meta Title ({postForm.seoTitle.length}/60)</span>
                        <input
                          placeholder="Optional concise search title (30–60 chars)"
                          value={postForm.seoTitle}
                          onChange={(e) => setPostForm((f) => ({ ...f, seoTitle: e.target.value }))}
                        />
                      </label>
                    </div>
                    <label className="field">
                      <span>SEO Meta Description ({postForm.seoDescription.length}/160)</span>
                      <textarea
                        rows={2}
                        placeholder="120–160 char meta description shown in Google search snippets..."
                        value={postForm.seoDescription}
                        onChange={(e) => setPostForm((f) => ({ ...f, seoDescription: e.target.value }))}
                      />
                    </label>
                    <label className="field">
                      <span>SEO Keywords (comma-separated)</span>
                      <input
                        placeholder="ssc cgl 2026, ssc notification, sarkari exam"
                        value={postForm.seoKeywords}
                        onChange={(e) => setPostForm((f) => ({ ...f, seoKeywords: e.target.value }))}
                      />
                    </label>
                    <div className="field-grid">
                      <label className="field">
                        <span>Canonical URL Override (Optional)</span>
                        <input
                          placeholder={`/latest-job-updates/${effectiveSlug}`}
                          value={postForm.canonicalUrl ?? ""}
                          onChange={(e) => setPostForm((f) => ({ ...f, canonicalUrl: e.target.value }))}
                        />
                      </label>
                      <label className="field">
                        <span>Custom OpenGraph Image URL (Optional)</span>
                        <input
                          placeholder="/og-image.png or https://..."
                          value={postForm.ogImage ?? ""}
                          onChange={(e) => setPostForm((f) => ({ ...f, ogImage: e.target.value }))}
                        />
                      </label>
                    </div>
                    <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12px", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={Boolean(postForm.noIndex)}
                        onChange={(e) => setPostForm((f) => ({ ...f, noIndex: e.target.checked }))}
                      />
                      NoIndex Draft (Exclude from Google search indexing &amp; sitemap.xml)
                    </label>
                  </div>
                );
              })()}

              {structuredSectionTab === "dates" && (
                <div className="admin-seo-pane">
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
                    <strong style={{ fontSize: "12.5px" }}>Important Dates Table</strong>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() =>
                        setPostForm((f) => ({
                          ...f,
                          importantDates: [...f.importantDates, { labelEn: "", labelHi: "", dateEn: "", dateHi: "" }],
                        }))
                      }
                    >
                      <Plus size={13} /> Add Date Row
                    </button>
                  </div>
                  {postForm.importantDates.length === 0 ? (
                    <p style={{ margin: 0, fontSize: "12px", color: "var(--muted)" }}>
                      No important date rows yet. Add rows for Notification Release, Last Date, Exam Date, or Result Date.
                    </p>
                  ) : (
                    postForm.importantDates.map((d, idx) => (
                      <div className="admin-structured-row" key={idx}>
                        <div className="field-grid">
                          <label className="field">
                            <span>Label (EN)</span>
                            <input
                              placeholder="Application Last Date"
                              value={d.labelEn}
                              onChange={(e) =>
                                setPostForm((f) => ({
                                  ...f,
                                  importantDates: f.importantDates.map((row, i) => (i === idx ? { ...row, labelEn: e.target.value } : row)),
                                }))
                              }
                            />
                          </label>
                          <label className="field">
                            <span>लेबल (हिंदी)</span>
                            <input
                              placeholder="आवेदन की अंतिम तिथि"
                              value={d.labelHi}
                              onChange={(e) =>
                                setPostForm((f) => ({
                                  ...f,
                                  importantDates: f.importantDates.map((row, i) => (i === idx ? { ...row, labelHi: e.target.value } : row)),
                                }))
                              }
                            />
                          </label>
                        </div>
                        <div className="field-grid">
                          <label className="field">
                            <span>Date (EN)</span>
                            <input
                              placeholder="24 Jul 2026"
                              value={d.dateEn}
                              onChange={(e) =>
                                setPostForm((f) => ({
                                  ...f,
                                  importantDates: f.importantDates.map((row, i) => (i === idx ? { ...row, dateEn: e.target.value } : row)),
                                }))
                              }
                            />
                          </label>
                          <label className="field">
                            <span>तिथि (हिंदी)</span>
                            <input
                              placeholder="24 जुलाई 2026"
                              value={d.dateHi}
                              onChange={(e) =>
                                setPostForm((f) => ({
                                  ...f,
                                  importantDates: f.importantDates.map((row, i) => (i === idx ? { ...row, dateHi: e.target.value } : row)),
                                }))
                              }
                            />
                          </label>
                        </div>
                        <button
                          type="button"
                          className="text-action"
                          style={{ color: "#e0787c" }}
                          onClick={() =>
                            setPostForm((f) => ({
                              ...f,
                              importantDates: f.importantDates.filter((_, i) => i !== idx),
                            }))
                          }
                        >
                          <Trash2 size={13} /> Remove Date Row
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}

              {structuredSectionTab === "vacancies" && (
                <div className="admin-seo-pane">
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
                    <strong style={{ fontSize: "12.5px" }}>Vacancy Breakdown Table</strong>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() =>
                        setPostForm((f) => ({
                          ...f,
                          vacancyBreakdown: [
                            ...f.vacancyBreakdown,
                            { postEn: "", postHi: "", count: "", eligibilityEn: "", eligibilityHi: "" },
                          ],
                        }))
                      }
                    >
                      <Plus size={13} /> Add Vacancy Row
                    </button>
                  </div>
                  {postForm.vacancyBreakdown.length === 0 ? (
                    <p style={{ margin: 0, fontSize: "12px", color: "var(--muted)" }}>
                      No post-wise vacancy rows added yet.
                    </p>
                  ) : (
                    postForm.vacancyBreakdown.map((v, idx) => (
                      <div className="admin-structured-row" key={idx}>
                        <div className="field-grid triple">
                          <label className="field">
                            <span>Post Name (EN)</span>
                            <input
                              placeholder="Assistant Audit Officer"
                              value={v.postEn}
                              onChange={(e) =>
                                setPostForm((f) => ({
                                  ...f,
                                  vacancyBreakdown: f.vacancyBreakdown.map((row, i) => (i === idx ? { ...row, postEn: e.target.value } : row)),
                                }))
                              }
                            />
                          </label>
                          <label className="field">
                            <span>पद नाम (हिंदी)</span>
                            <input
                              placeholder="सहायक लेखा परीक्षा अधिकारी"
                              value={v.postHi}
                              onChange={(e) =>
                                setPostForm((f) => ({
                                  ...f,
                                  vacancyBreakdown: f.vacancyBreakdown.map((row, i) => (i === idx ? { ...row, postHi: e.target.value } : row)),
                                }))
                              }
                            />
                          </label>
                          <label className="field">
                            <span>Vacancy Count</span>
                            <input
                              placeholder="1,250"
                              value={v.count}
                              onChange={(e) =>
                                setPostForm((f) => ({
                                  ...f,
                                  vacancyBreakdown: f.vacancyBreakdown.map((row, i) => (i === idx ? { ...row, count: e.target.value } : row)),
                                }))
                              }
                            />
                          </label>
                        </div>
                        <div className="field-grid">
                          <label className="field">
                            <span>Eligibility (EN)</span>
                            <input
                              placeholder="Bachelor's Degree"
                              value={v.eligibilityEn}
                              onChange={(e) =>
                                setPostForm((f) => ({
                                  ...f,
                                  vacancyBreakdown: f.vacancyBreakdown.map((row, i) => (i === idx ? { ...row, eligibilityEn: e.target.value } : row)),
                                }))
                              }
                            />
                          </label>
                          <label className="field">
                            <span>योग्यता (हिंदी)</span>
                            <input
                              placeholder="स्नातक डिग्री"
                              value={v.eligibilityHi}
                              onChange={(e) =>
                                setPostForm((f) => ({
                                  ...f,
                                  vacancyBreakdown: f.vacancyBreakdown.map((row, i) => (i === idx ? { ...row, eligibilityHi: e.target.value } : row)),
                                }))
                              }
                            />
                          </label>
                        </div>
                        <button
                          type="button"
                          className="text-action"
                          style={{ color: "#e0787c" }}
                          onClick={() =>
                            setPostForm((f) => ({
                              ...f,
                              vacancyBreakdown: f.vacancyBreakdown.filter((_, i) => i !== idx),
                            }))
                          }
                        >
                          <Trash2 size={13} /> Remove Vacancy Row
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}

              {structuredSectionTab === "syllabus" && (
                <div className="admin-seo-pane">
                  <ExamPatternEditor
                    value={postForm.syllabus}
                    onChange={(nextSyllabus) => setPostForm((f) => ({ ...f, syllabus: nextSyllabus }))}
                    title="Exam Pattern & Detailed Syllabus"
                    helperText="Edit tiers/papers, total questions, total marks, duration, negative marking & topic-by-topic syllabus for this article."
                    onImportFromExam={
                      postForm.examId
                        ? () => {
                            const imported = buildCatalogSyllabusForExam(postForm.examId);
                            if (!imported.length) {
                              setError("The linked exam has no configured pattern or subjects yet.");
                              return;
                            }
                            setPostForm((f) => ({ ...f, syllabus: imported }));
                            setNotice("Loaded Exam Pattern & Detailed Syllabus from the linked exam.");
                          }
                        : undefined
                    }
                    importButtonLabel="Load from Linked Exam"
                  />
                </div>
              )}

              {structuredSectionTab === "faqs" && (
                <div className="admin-seo-pane">
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
                    <strong style={{ fontSize: "12.5px" }}>SEO FAQ Schema (Google Rich Snippets)</strong>
                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                      <button type="button" className="btn btn-outline btn-sm" onClick={generateStarterFaqs}>
                        <Sparkles size={13} /> Generate Starter FAQs
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() =>
                          setPostForm((f) => ({
                            ...f,
                            faqs: [...(f.faqs ?? []), { questionEn: "", questionHi: "", answerEn: "", answerHi: "" }],
                          }))
                        }
                      >
                        <Plus size={13} /> Add FAQ
                      </button>
                    </div>
                  </div>
                  {(postForm.faqs ?? []).length === 0 ? (
                    <p style={{ margin: 0, fontSize: "12px", color: "var(--muted)" }}>
                      Add bilingual FAQs to automatically inject Schema.org FAQPage JSON-LD and render expandable Q&amp;As on the article page.
                    </p>
                  ) : (
                    (postForm.faqs ?? []).map((fq, idx) => (
                      <div className="admin-structured-row" key={idx}>
                        <div className="field-grid">
                          <label className="field">
                            <span>Question (EN)</span>
                            <input
                              placeholder="What is the age limit for this exam?"
                              value={fq.questionEn}
                              onChange={(e) =>
                                setPostForm((f) => ({
                                  ...f,
                                  faqs: (f.faqs ?? []).map((row, i) => (i === idx ? { ...row, questionEn: e.target.value } : row)),
                                }))
                              }
                            />
                          </label>
                          <label className="field">
                            <span>प्रश्न (हिंदी)</span>
                            <input
                              placeholder="इस परीक्षा के लिए आयु सीमा क्या है?"
                              value={fq.questionHi}
                              onChange={(e) =>
                                setPostForm((f) => ({
                                  ...f,
                                  faqs: (f.faqs ?? []).map((row, i) => (i === idx ? { ...row, questionHi: e.target.value } : row)),
                                }))
                              }
                            />
                          </label>
                        </div>
                        <div className="field-grid">
                          <label className="field">
                            <span>Answer (EN)</span>
                            <textarea
                              rows={2}
                              placeholder="Concise answer shown to students and Google..."
                              value={fq.answerEn}
                              onChange={(e) =>
                                setPostForm((f) => ({
                                  ...f,
                                  faqs: (f.faqs ?? []).map((row, i) => (i === idx ? { ...row, answerEn: e.target.value } : row)),
                                }))
                              }
                            />
                          </label>
                          <label className="field">
                            <span>उत्तर (हिंदी)</span>
                            <textarea
                              rows={2}
                              placeholder="संक्षिप्त हिंदी उत्तर..."
                              value={fq.answerHi}
                              onChange={(e) =>
                                setPostForm((f) => ({
                                  ...f,
                                  faqs: (f.faqs ?? []).map((row, i) => (i === idx ? { ...row, answerHi: e.target.value } : row)),
                                }))
                              }
                            />
                          </label>
                        </div>
                        <button
                          type="button"
                          className="text-action"
                          style={{ color: "#e0787c" }}
                          onClick={() =>
                            setPostForm((f) => ({
                              ...f,
                              faqs: (f.faqs ?? []).filter((_, i) => i !== idx),
                            }))
                          }
                        >
                          <Trash2 size={13} /> Remove FAQ
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" }}>
              <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={postForm.featured}
                  onChange={(e) => setPostForm((f) => ({ ...f, featured: e.target.checked }))}
                />
                Pin as Featured Update
              </label>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <button type="button" className="btn btn-outline btn-sm" onClick={resetPostForm}>
                  {postForm.id ? "Cancel Edit" : "Reset"}
                </button>
                <button
                  className="btn btn-primary"
                  disabled={busy || !postForm.titleEn.trim()}
                  onClick={() =>
                    run(async () => {
                      const isEditing = Boolean(postForm.id);
                      await post({
                        action: "adminPost",
                        ...postForm,
                        slug: toPostSlug(postForm.slug || postForm.titleEn),
                      });
                      resetPostForm();
                      await load();
                      setNotice(isEditing ? "Exam update article & SEO changes saved!" : "SEO job update published!");
                    })
                  }
                >
                  <Save size={14} /> {postForm.id ? "Save Changes" : "Publish update"}
                </button>
              </div>
            </div>
          </div>
          <div className="card admin-table">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", flexWrap: "wrap", marginBottom: "12px" }}>
              <h2 style={{ margin: 0 }}>Published articles <span>({allPosts.length})</span></h2>
            </div>
            <div className="field-grid" style={{ marginBottom: "12px" }}>
              <label className="field" style={{ marginBottom: 0 }}>
                <input
                  placeholder="Search title, org, slug..."
                  value={postListSearch}
                  onChange={(e) => setPostListSearch(e.target.value)}
                />
              </label>
              <label className="field" style={{ marginBottom: 0 }}>
                <select value={postListCategory} onChange={(e) => setPostListCategory(e.target.value)}>
                  <option value="all">All Categories</option>
                  <option value="latest_jobs">Latest Jobs</option>
                  <option value="admit_card">Admit Card</option>
                  <option value="result">Result</option>
                  <option value="answer_key">Answer Key</option>
                  <option value="syllabus">Syllabus</option>
                </select>
              </label>
            </div>
            <div className="question-admin-list">
              {allPosts
                .filter((p) => {
                  if (postListCategory !== "all" && p.category !== postListCategory) return false;
                  const q = postListSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    p.titleEn.toLowerCase().includes(q) ||
                    p.titleHi.toLowerCase().includes(q) ||
                    p.organizationEn.toLowerCase().includes(q) ||
                    p.slug.toLowerCase().includes(q)
                  );
                })
                .map((p) => {
                  const linkedExam = p.examId ? data.exams.find((e) => e.id === p.examId) : null;
                  const isEditingThis = postForm.id === p.id;
                  const hasSeo = Boolean(p.seoTitle?.trim() && p.seoDescription?.trim());
                  return (
                    <div className={`admin-question-row ${isEditingThis ? "is-editing-post" : ""}`} key={p.id}>
                      <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", marginTop: 0 }}>
                        <span className={`tag ${postCategoryTag(p.category).cls}`}>{postCategoryTag(p.category).label}</span>
                        {p.featured && <span className="tag warning">Featured</span>}
                        {p.noIndex ? (
                          <span className="tag danger">NoIndex</span>
                        ) : (
                          <span className={`tag ${hasSeo ? "success" : "neutral"}`}>{hasSeo ? "SEO Meta Ready" : "Default Meta"}</span>
                        )}
                        {(p.faqs?.length ?? 0) > 0 && <span className="tag info">FAQ ({p.faqs?.length})</span>}
                      </div>
                      <strong>{p.titleEn}</strong>
                      <small>{p.titleHi}</small>
                      <small style={{ color: "var(--muted)", wordBreak: "break-all" }}>/latest-job-updates/{p.slug}</small>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                        <button type="button" className="text-action" onClick={() => startEditPost(p)}>
                          <Pencil size={13} /> {isEditingThis ? "Editing" : "Edit"}
                        </button>
                        <button
                          type="button"
                          className="text-action"
                          onClick={() =>
                            run(async () => {
                              await post({ action: "adminTogglePostFeatured", id: p.id });
                              await load();
                              setNotice(p.featured ? "Removed from featured" : "Pinned as featured");
                            })
                          }
                        >
                          <Star size={13} /> {p.featured ? "Unpin" : "Feature"}
                        </button>
                        <Link href={`/latest-job-updates/${p.slug}`} prefetch={false} className="text-action"><Eye size={14} /> View</Link>
                        {linkedExam && (
                          <Link href={`/exams/${linkedExam.slug || toPostSlug(linkedExam.name)}`} prefetch={false} className="text-action">
                            <BookOpen size={14} /> {linkedExam.name}
                          </Link>
                        )}
                        <button type="button" onClick={() => run(async () => { await post({ action: "adminDeletePost", id: p.id }); if (postForm.id === p.id) resetPostForm(); await load(); setNotice("Post deleted"); })}><Trash2 size={14} /> Delete</button>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {adminTab === "Leaderboard" && (
        <div className="admin-two-col">
          <div className="card admin-form">
            <h2>{editingLbId ? "Edit Leaderboard Aspirant" : "Add Fake Leaderboard Aspirant"}</h2>
            <p className="form-help" style={{ marginBottom: "16px", fontSize: "12px", color: "var(--muted)" }}>
              {editingLbId ? "Update name, correct answers, or avatar." : "Add a high-performing community aspirant or topper to the daily leaderboard."}
            </p>
            <label className="field">
              <span>Aspirant Name</span>
              <input
                type="text"
                value={lbForm.name}
                onChange={(e) => setLbForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Rahul Sharma (AIR 1)"
              />
            </label>
            <label className="field">
              <span>Total Correct Answers</span>
              <input
                type="number"
                min="0"
                value={lbForm.correctAnswers}
                onChange={(e) => setLbForm((f) => ({ ...f, correctAnswers: Math.max(0, Number(e.target.value) || 0) }))}
                placeholder="145"
              />
            </label>
            <label className="field">
              <span>Avatar URL (Optional)</span>
              <input
                type="text"
                value={lbForm.avatar}
                onChange={(e) => setLbForm((f) => ({ ...f, avatar: e.target.value }))}
                placeholder="https://images.unsplash.com/..."
              />
            </label>
            <div style={{ display: "flex", gap: "10px", marginTop: "16px" }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy || !lbForm.name.trim()}
                onClick={() =>
                  run(async () => {
                    if (editingLbId) {
                      await post({
                        action: "adminUpdateLeaderboardUser",
                        id: editingLbId,
                        isFake: lbForm.isFake,
                        name: lbForm.name.trim(),
                        correctAnswers: lbForm.correctAnswers,
                        avatar: lbForm.avatar.trim() || null,
                      });
                      setNotice("Leaderboard aspirant updated successfully.");
                    } else {
                      await post({
                        action: "adminAddLeaderboardFakeUser",
                        name: lbForm.name.trim(),
                        correctAnswers: lbForm.correctAnswers,
                        avatar: lbForm.avatar.trim() || null,
                      });
                      setNotice("Fake leaderboard aspirant added successfully.");
                    }
                    setLbForm({ id: "", isFake: false, name: "", correctAnswers: 0, avatar: "" });
                    setEditingLbId(null);
                    await load();
                  })
                }
              >
                {editingLbId ? "Update Aspirant" : "Add to Leaderboard"}
              </button>
              {editingLbId && (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => {
                    setEditingLbId(null);
                    setLbForm({ id: "", isFake: false, name: "", correctAnswers: 0, avatar: "" });
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
          </div>

          <div className="card" style={{ padding: "20px" }}>
            <h2>Leaderboard Entries ({data.leaderboard?.length ?? 0})</h2>
            <p style={{ fontSize: "12px", color: "var(--muted)", marginBottom: "16px" }}>
              Only logged-in user accounts and admin-added fake community participants are displayed.
            </p>
            <div className="table-scroll">
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "12.5px" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid var(--line)", color: "var(--muted)", fontSize: "11px", textTransform: "uppercase" }}>
                    <th style={{ padding: "10px" }}>Name & Type</th>
                    <th style={{ padding: "10px", textAlign: "right" }}>Correct Answers</th>
                    <th style={{ padding: "10px", textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.leaderboard ?? []).map((entry) => (
                    <tr key={entry.id} style={{ borderBottom: "1px solid var(--line)" }}>
                      <td style={{ padding: "12px 10px", fontWeight: "700" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          {entry.avatar ? (
                            <img src={entry.avatar} alt={entry.name} style={{ width: "28px", height: "28px", borderRadius: "50%", objectFit: "cover" }} />
                          ) : (
                            <div style={{ width: "28px", height: "28px", borderRadius: "50%", background: "var(--soft)", color: "var(--blue)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "11px", fontWeight: "800" }}>
                              {entry.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <div>{entry.name}</div>
                            <span style={{ fontSize: "10px", color: entry.isFake ? "#8b5cf6" : "#10b981", fontWeight: "600" }}>
                              {entry.isFake ? "Fake / Bot User" : "Real Logged-in User"}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: "12px 10px", textAlign: "right", fontWeight: "800", color: "var(--blue)" }}>
                        {entry.correctAnswers}
                      </td>
                      <td style={{ padding: "12px 10px", textAlign: "right" }}>
                        <div style={{ display: "inline-flex", gap: "6px" }}>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => {
                              setEditingLbId(entry.id);
                              setLbForm({
                                id: entry.id,
                                isFake: entry.isFake,
                                name: entry.name,
                                correctAnswers: entry.correctAnswers,
                                avatar: entry.avatar ?? "",
                              });
                            }}
                          >
                            <Pencil size={13} /> Edit
                          </button>
                          {entry.isFake && (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              style={{ color: "#ef4444", borderColor: "#ef4444" }}
                              onClick={() =>
                                run(async () => {
                                  await post({ action: "adminDeleteLeaderboardFakeUser", id: entry.id });
                                  setNotice("Fake leaderboard entry deleted.");
                                  await load();
                                })
                              }
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!(data.leaderboard ?? []).length && (
                    <tr>
                      <td colSpan={3} style={{ padding: "20px", textAlign: "center", color: "var(--muted)" }}>
                        No leaderboard entries found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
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
                onChange={(e) => setUpiForm((f) => ({ ...f, upiVpa: e.target.value.trim() }))}
              />
            </label>
            <label className="field">
              <span>Payee Display Name</span>
              <input
                placeholder="e.g. AllIndiamocktest"
                value={upiForm.payeeName}
                onChange={(e) => setUpiForm((f) => ({ ...f, payeeName: e.target.value }))}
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
                    onChange={(e) => {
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
                          setUpiForm((f) => ({ ...f, customQrDataUrl: reader.result as string }));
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
                    onClick={() => setUpiForm((f) => ({ ...f, customQrDataUrl: "" }))}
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
                onChange={(e) => setUpiForm((f) => ({ ...f, customQrDataUrl: e.target.value }))}
              />
            </label>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await post({ action: "adminPaymentSettings", ...upiForm });
                  await load();
                  setNotice("UPI ID and QR code settings saved");
                })
              }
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
                {previewQrSrc && (
                  <img
                    src={previewQrSrc}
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
                <Link href="/membership" prefetch={false} className="btn btn-outline btn-sm">
                  <Crown size={14} /> View Membership Checkout
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {adminTab === "Mock Tests" && (
        <div className="admin-two-col">
          <div className="card admin-form">
            <h2>{mockTestForm.id ? "Edit Mock Test Preset" : "Create Curated Mock Test"}</h2>
            <p className="form-help" style={{ marginBottom: "16px", fontSize: "12px", color: "var(--muted)" }}>
              Set default time, Easy/Medium/Hard question mix, negative marking, subjects, and topics. Students can launch with your defaults or customize any parameter for their own attempt.
            </p>
            <label className="field">
              <span>Mock Test Title</span>
              <input
                placeholder="e.g. SSC CGL Tier-1 Balanced Mock #1"
                value={mockTestForm.title}
                onChange={(e) => setMockTestForm((f) => ({ ...f, title: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Description (Optional)</span>
              <input
                placeholder="e.g. Quant + Reasoning mixed speed & accuracy drill"
                value={mockTestForm.description}
                onChange={(e) => setMockTestForm((f) => ({ ...f, description: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Target Examination (Optional)</span>
              <select
                value={mockTestForm.examId}
                onChange={(e) => {
                  const nextExamId = e.target.value;
                  const targetExam = data.exams.find((ex) => ex.id === nextExamId);
                  setMockTestForm((f) => {
                    const nextRatio = targetExam
                      ? resolveExamDefaultNegativeMark(targetExam, defaultNegRatio)
                      : defaultNegRatio;
                    return {
                      ...f,
                      examId: nextExamId,
                      negativeMarkRatio: nextRatio,
                      negativeMarking: nextRatio > 0,
                    };
                  });
                }}
              >
                <option value="">All Examinations / Cross-Exam Bank</option>
                {data.exams.map((e) => (
                  <option key={e.id} value={e.id}>{e.name} ({e.category})</option>
                ))}
              </select>
            </label>

            <div className="field">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
                <span>Default Subjects ({mockTestForm.subjectIds.length === 0 ? "All" : mockTestForm.subjectIds.length} selected)</span>
                <div style={{ display: "flex", gap: "10px" }}>
                  <button
                    type="button"
                    className="text-action"
                    onClick={() => setMockTestForm((f) => ({ ...f, subjectIds: data.subjects.map((s) => s.id) }))}
                  >
                    Select All
                  </button>
                  {mockTestForm.subjectIds.length > 0 && (
                    <button
                      type="button"
                      className="text-action"
                      onClick={() => setMockTestForm((f) => ({ ...f, subjectIds: [], topicIds: [] }))}
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <div className="chip-list topics-list" style={{ maxHeight: "140px" }}>
                {data.subjects.map((s) => {
                  const chosen = mockTestForm.subjectIds.includes(s.id);
                  return (
                    <button
                      type="button"
                      key={s.id}
                      className={`filter-chip ${chosen ? "chosen" : ""}`}
                      onClick={() =>
                        setMockTestForm((f) => {
                          const nextSubs = chosen
                            ? f.subjectIds.filter((id) => id !== s.id)
                            : [...f.subjectIds, s.id];
                          const validTopicIds = new Set(
                            data.topics
                              .filter((tp) => nextSubs.length === 0 || nextSubs.includes(tp.subjectId))
                              .map((tp) => tp.id)
                          );
                          return {
                            ...f,
                            subjectIds: nextSubs,
                            topicIds: f.topicIds.filter((tid) => validTopicIds.has(tid)),
                          };
                        })
                      }
                    >
                      {chosen && <Check size={12} />} {subjectDisplayLabel(s)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="field">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
                <span>Default Topics ({mockTestForm.topicIds.length === 0 ? "All matching" : mockTestForm.topicIds.length} selected)</span>
                {mockTestForm.topicIds.length > 0 && (
                  <button
                    type="button"
                    className="text-action"
                    onClick={() => setMockTestForm((f) => ({ ...f, topicIds: [] }))}
                  >
                    Clear Topics
                  </button>
                )}
              </div>
              <div className="chip-list topics-list" style={{ maxHeight: "150px" }}>
                {mockFormTopics.map((tp) => {
                  const chosen = mockTestForm.topicIds.includes(tp.id);
                  const parentSub = subjectMap.get(tp.subjectId);
                  return (
                    <button
                      type="button"
                      key={tp.id}
                      className={`filter-chip ${chosen ? "chosen" : ""}`}
                      onClick={() =>
                        setMockTestForm((f) => ({
                          ...f,
                          topicIds: chosen
                            ? f.topicIds.filter((id) => id !== tp.id)
                            : [...f.topicIds, tp.id],
                        }))
                      }
                    >
                      {chosen && <Check size={12} />} {tp.name}
                      {parentSub && mockTestForm.subjectIds.length !== 1 ? ` · ${parentSub.name}` : ""}
                    </button>
                  );
                })}
                {mockFormTopics.length === 0 && (
                  <small style={{ color: "var(--muted)" }}>No topics available for selected subjects.</small>
                )}
              </div>
            </div>

            <div className="field">
              <span>Default Time Limit (Minutes — set 0 for Untimed)</span>
              <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                <input
                  type="number"
                  min={0}
                  max={180}
                  style={{ width: "110px" }}
                  value={mockTestForm.defaultDuration}
                  onChange={(e) =>
                    setMockTestForm((f) => ({
                      ...f,
                      defaultDuration: Math.min(180, Math.max(0, Number(e.target.value) || 0)),
                    }))
                  }
                />
                {[0, 15, 20, 30, 45, 60, 90].map((minsVal) => (
                  <button
                    type="button"
                    key={minsVal}
                    className={`filter-chip ${mockTestForm.defaultDuration === minsVal ? "chosen" : ""}`}
                    onClick={() => setMockTestForm((f) => ({ ...f, defaultDuration: minsVal }))}
                  >
                    {minsVal === 0 ? "Untimed" : `${minsVal}m`}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <span>
                Default Question Mix — Total:{" "}
                <strong className="tabular-nums">
                  {mockTestForm.easyCount + mockTestForm.mediumCount + mockTestForm.hardCount} Questions
                </strong>
              </span>
              <div className="field-grid triple">
                <label className="field" style={{ marginBottom: 0 }}>
                  <span>Easy</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={mockTestForm.easyCount}
                    onChange={(e) =>
                      setMockTestForm((f) => ({ ...f, easyCount: Math.min(100, Math.max(0, Number(e.target.value) || 0)) }))
                    }
                  />
                </label>
                <label className="field" style={{ marginBottom: 0 }}>
                  <span>Medium</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={mockTestForm.mediumCount}
                    onChange={(e) =>
                      setMockTestForm((f) => ({ ...f, mediumCount: Math.min(100, Math.max(0, Number(e.target.value) || 0)) }))
                    }
                  />
                </label>
                <label className="field" style={{ marginBottom: 0 }}>
                  <span>Hard</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={mockTestForm.hardCount}
                    onChange={(e) =>
                      setMockTestForm((f) => ({ ...f, hardCount: Math.min(100, Math.max(0, Number(e.target.value) || 0)) }))
                    }
                  />
                </label>
              </div>
              <small style={{ color: "var(--muted)", marginTop: "6px", display: "block" }}>
                {mockFormPoolStats.easy !== null
                  ? `Available in Bank for selected scope: ${mockFormPoolStats.total} Qs (Easy: ${mockFormPoolStats.easy} · Medium: ${mockFormPoolStats.medium} · Hard: ${mockFormPoolStats.hard})`
                  : `Available in Bank for selected scope: ~${mockFormPoolStats.total} Qs`}
              </small>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "16px" }}>
              <label className="field" style={{ marginBottom: 0 }}>
                <span>Default Negative Marking</span>
                <select
                  value={String(mockTestForm.negativeMarkRatio)}
                  onChange={(e) => {
                    const ratio = normalizeNegativeMarkRatio(e.target.value, 0.25);
                    setMockTestForm((f) => ({
                      ...f,
                      negativeMarkRatio: ratio,
                      negativeMarking: ratio > 0,
                    }));
                  }}
                >
                  {NEGATIVE_MARK_OPTIONS.map((opt) => (
                    <option key={opt.value} value={String(opt.value)}>
                      {opt.labelEn}
                    </option>
                  ))}
                </select>
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={mockTestForm.active}
                  onChange={(e) => setMockTestForm((f) => ({ ...f, active: e.target.checked }))}
                />
                Publish &amp; make visible to students
              </label>
            </div>

            <div className="admin-form-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const total = mockTestForm.easyCount + mockTestForm.mediumCount + mockTestForm.hardCount;
                    await post({
                      action: "adminSaveMockTest",
                      ...mockTestForm,
                      examId: mockTestForm.examId || null,
                      questionCount: total,
                    });
                    setMockTestForm({
                      id: "",
                      title: "",
                      description: "",
                      examId: "",
                      subjectIds: [],
                      topicIds: [],
                      defaultDuration: data.systemSettings?.defaultTestDuration ?? 30,
                      easyCount: 8,
                      mediumCount: 12,
                      hardCount: 5,
                      negativeMarking: defaultNegRatio > 0,
                      negativeMarkRatio: defaultNegRatio,
                      active: true,
                    });
                    await load();
                    setNotice(mockTestForm.id ? "Mock test updated" : "Mock test created");
                  })
                }
              >
                <Save size={15} /> {mockTestForm.id ? "Save Mock Test" : "Create Mock Test"}
              </button>
              {mockTestForm.id && (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() =>
                    setMockTestForm({
                      id: "",
                      title: "",
                      description: "",
                      examId: "",
                      subjectIds: [],
                      topicIds: [],
                      defaultDuration: data.systemSettings?.defaultTestDuration ?? 30,
                      easyCount: 8,
                      mediumCount: 12,
                      hardCount: 5,
                      negativeMarking: defaultNegRatio > 0,
                      negativeMarkRatio: defaultNegRatio,
                      active: true,
                    })
                  }
                >
                  Cancel
                </button>
              )}
            </div>
          </div>

          <div className="card admin-table">
            <h2>Configured Mock Tests <span>({(data.mockTests ?? []).length})</span></h2>
            {(data.mockTests ?? []).length === 0 ? (
              <div className="qb-empty-builder" style={{ padding: "32px 16px" }}>
                <p>No mock tests created yet. Use the form on the left to publish your first Mock Test preset with default time, question mix, negative marking, subjects, and topics.</p>
              </div>
            ) : (
              (data.mockTests ?? []).map((mt) => {
                const delKey = `mt:${mt.id}`;
                const subNames = mt.subjectIds
                  .map((sid) => subjectMap.get(sid)?.name)
                  .filter((n): n is string => Boolean(n));
                const topicNames = mt.topicIds
                  .map((tid) => topicMap.get(tid)?.name)
                  .filter((n): n is string => Boolean(n));
                const exName = mt.examId ? examNameMap.get(mt.examId) : null;
                return (
                  <div className="admin-list-row" key={mt.id} style={{ alignItems: "flex-start", gap: "12px" }}>
                    <span className="exam-icon blue" style={{ marginTop: "2px" }}>
                      <ClipboardList size={16} />
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <strong>{mt.title}</strong>
                        <span className={`tag ${mt.active ? "success" : "neutral"}`}>
                          {mt.active ? "Active" : "Hidden"}
                        </span>
                      </div>
                      {mt.description && <small style={{ display: "block", marginTop: "3px" }}>{mt.description}</small>}
                      <small style={{ display: "block", marginTop: "4px", color: "var(--text)" }}>
                        <Clock3 size={11} style={{ display: "inline", verticalAlign: "-1px", marginRight: "4px" }} />
                        {mt.defaultDuration === 0 ? "Untimed" : `${mt.defaultDuration} min`} ·{" "}
                        {mt.questionCount} Qs ({mt.easyCount}E / {mt.mediumCount}M / {mt.hardCount}H) ·{" "}
                        {formatNegativeMarkTag(
                          normalizeNegativeMarkRatio(mt.negativeMarkRatio ?? (mt.negativeMarking ? 0.25 : 0), 0)
                        )}
                      </small>
                      <small style={{ display: "block", marginTop: "3px" }}>
                        {exName ? `Exam: ${exName} · ` : "All Exams · "}
                        Subjects: {subNames.length ? subNames.join(", ") : "All"} ·{" "}
                        Topics: {topicNames.length ? topicNames.join(", ") : "All"}
                      </small>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "4px", flex: "none" }}>
                      <button
                        type="button"
                        className="icon-button"
                        title={mt.active ? "Hide from students" : "Publish to students"}
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            await post({ action: "adminToggleMockTest", id: mt.id, active: !mt.active });
                            await load();
                            setNotice(mt.active ? "Mock test hidden" : "Mock test published");
                          })
                        }
                      >
                        {mt.active ? <Eye size={15} /> : <EyeOff size={15} />}
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        title="Edit mock test"
                        onClick={() => {
                          const mtRatio = normalizeNegativeMarkRatio(
                            mt.negativeMarkRatio ?? (mt.negativeMarking ? 0.25 : 0),
                            0
                          );
                          setMockTestForm({
                            id: mt.id,
                            title: mt.title,
                            description: mt.description || "",
                            examId: mt.examId || "",
                            subjectIds: mt.subjectIds,
                            topicIds: mt.topicIds,
                            defaultDuration: mt.defaultDuration,
                            easyCount: mt.easyCount,
                            mediumCount: mt.mediumCount,
                            hardCount: mt.hardCount,
                            negativeMarking: mtRatio > 0,
                            negativeMarkRatio: mtRatio,
                            active: mt.active,
                          });
                        }}
                      >
                        <Pencil size={15} />
                      </button>
                      {confirmDeleteKey === delKey ? (
                        <div style={{ display: "flex", gap: "4px" }}>
                          <button
                            type="button"
                            className="btn btn-sm btn-danger-soft"
                            disabled={busy}
                            onClick={() =>
                              run(async () => {
                                await post({ action: "adminDeleteMockTest", id: mt.id });
                                setConfirmDeleteKey("");
                                if (mockTestForm.id === mt.id) {
                                  setMockTestForm((f) => ({ ...f, id: "", title: "" }));
                                }
                                await load();
                                setNotice("Mock test deleted");
                              })
                            }
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => setConfirmDeleteKey("")}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="icon-button"
                          title="Delete mock test"
                          onClick={() => setConfirmDeleteKey(delKey)}
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {adminTab === "Test Defaults" && (
        <div className="card admin-form" style={{ maxWidth: "640px", margin: "0 auto" }}>
          <h2>Default Mock Test &amp; Sectional Test Parameters</h2>
          <p className="form-help">Configure default test duration, question count, negative marking, and difficulty for mock tests and practice sessions. Students can customize these when starting a test.</p>
          <label className="field">
            <span>Default Test Duration (minutes)</span>
            <input
              type="number"
              min="5"
              max="180"
              value={testSettingsForm.defaultTestDuration}
              onChange={(e) => setTestSettingsForm((f) => ({ ...f, defaultTestDuration: Number(e.target.value) || 30 }))}
            />
          </label>
          <label className="field">
            <span>Default Question Count</span>
            <input
              type="number"
              min="5"
              max="100"
              value={testSettingsForm.defaultQuestionCount}
              onChange={(e) => setTestSettingsForm((f) => ({ ...f, defaultQuestionCount: Number(e.target.value) || 25 }))}
            />
          </label>
          <label className="field">
            <span>Default Negative Marking</span>
            <select
              value={String(testSettingsForm.defaultNegativeMarkRatio)}
              onChange={(e) => {
                const ratio = normalizeNegativeMarkRatio(e.target.value, 0.25);
                setTestSettingsForm((f) => ({
                  ...f,
                  defaultNegativeMarkRatio: ratio,
                  defaultNegativeMarking: ratio > 0,
                }));
              }}
            >
              {NEGATIVE_MARK_OPTIONS.map((opt) => (
                <option key={opt.value} value={String(opt.value)}>
                  {opt.labelEn}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Default Difficulty Mix</span>
            <select
              value={testSettingsForm.defaultDifficulty}
              onChange={(e) => setTestSettingsForm((f) => ({ ...f, defaultDifficulty: e.target.value }))}
            >
              <option value="Medium">Medium</option>
              <option value="Easy">Easy</option>
              <option value="Hard">Hard</option>
              <option value="Mixed">Mixed (Balanced)</option>
            </select>
          </label>
          <div className="admin-form-actions">
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await post({ action: "adminSystemSettings", ...testSettingsForm });
                  await load();
                  setNotice("Default test parameters updated successfully.");
                })
              }
            >
              <Save size={15} /> Save Default Test Settings
            </button>
          </div>
        </div>
      )}

      {adminTab === "Support Chat" && (
        <AdminSupportView
          onUnreadChange={setSupportUnread}
          setNotice={setNotice}
          setError={setError}
        />
      )}

      {forceDeletePrompt && (
        <div className="modal-backdrop" onClick={() => setForceDeletePrompt(null)}>
          <div className="modal-card qb-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span className="eyebrow">SAFE DELETE GUARD</span>
                <h2>Question Assigned to Active Exam(s)</h2>
              </div>
              <button type="button" className="icon-button" onClick={() => setForceDeletePrompt(null)}>
                <X size={20} />
              </button>
            </div>
            <div className="qb-modal-body">
              <div className="csv-alert error">
                <AlertCircle size={16} />
                <span>{forceDeletePrompt.message}</span>
              </div>
              {forceDeletePrompt.inUseExams.length > 0 && (
                <div className="qb-used-exams-box">
                  <strong>Linked Exams</strong>
                  <div className="qb-meta-badges">
                    {forceDeletePrompt.inUseExams.map((u) => (
                      <span key={u.id} className="tag info">{u.name}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="modal-footer-actions">
              <button type="button" className="btn btn-outline" onClick={() => setForceDeletePrompt(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger-soft"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    if (forceDeletePrompt.mode === "single") {
                      await post({ action: "adminDeleteQuestion", id: forceDeletePrompt.ids[0], force: true });
                      setNotice("Question unlinked from exams and deleted");
                    } else {
                      await post({ action: "adminBulkDeleteQuestions", ids: forceDeletePrompt.ids, force: true });
                      setQbSelectedIds([]);
                      setNotice("Selected questions unlinked from exams and deleted");
                    }
                    setForceDeletePrompt(null);
                    await load();
                  })
                }
              >
                <Trash2 size={14} /> Force Unlink &amp; Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {viewingQuestion && (
        <div className="modal-backdrop" onClick={() => setViewingQuestion(null)}>
          <div className="modal-card qb-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span className="eyebrow">
                  {viewingQuestion.questionCode || viewingQuestion.id} · {viewingQuestion.difficulty} · {viewingQuestion.type === "multiple" ? "Multi-MCQ" : "MCQ"}
                </span>
                <h2>Question Bank Preview</h2>
              </div>
              <button type="button" className="icon-button" onClick={() => setViewingQuestion(null)}><X size={20} /></button>
            </div>
            <div className="qb-modal-body">
              <div className="qb-detail-meta">
                <span className="tag info">{subjectMap.get(viewingQuestion.subjectId)?.name || "Subject"}</span>
                {viewingQuestion.topicId && <span className="tag neutral">{topicMap.get(viewingQuestion.topicId)?.name}</span>}
                {viewingQuestion.subtopic && <span className="tag neutral">{viewingQuestion.subtopic}</span>}
                <span className="tag success">+{viewingQuestion.marks} / -{viewingQuestion.negativeMarks}</span>
                {viewingQuestion.source && <span className="tag neutral">Source: {viewingQuestion.source}</span>}
              </div>

              <div className="qb-detail-question">
                <strong>{viewingQuestion.text}</strong>
                {viewingQuestion.textHi && <p className="bilingual-sub">{viewingQuestion.textHi}</p>}
                {viewingQuestion.image && (
                  <img src={viewingQuestion.image} alt="Question diagram" className="qb-detail-img" />
                )}
              </div>

              <div className="review-options">
                {viewingQuestion.options.map((opt, idx) => {
                  const isCorrect = (viewingQuestion.correctAnswers ?? []).includes(idx);
                  return (
                    <div key={idx} className={`review-option ${isCorrect ? "right" : ""}`}>
                      <span>{String.fromCharCode(65 + idx)}</span>
                      <span>
                        {opt}
                        {viewingQuestion.optionsHi?.[idx] ? ` · ${viewingQuestion.optionsHi[idx]}` : ""}
                      </span>
                      {isCorrect && <CheckCircle2 size={16} />}
                    </div>
                  );
                })}
              </div>

              <div className="explanation">
                <div>
                  <strong>Detailed Explanation</strong>
                  <p>{viewingQuestion.explanation || "No explanation added."}</p>
                  {viewingQuestion.explanationHi && <p className="exp-sub">{viewingQuestion.explanationHi}</p>}
                  {viewingQuestion.solutionImage && (
                    <img src={viewingQuestion.solutionImage} alt="Solution diagram" className="qb-detail-img" />
                  )}
                </div>
              </div>

              <div className="qb-used-exams-box">
                <strong>Used in Exams ({(examsUsingQuestionMap.get(viewingQuestion.id) ?? []).length})</strong>
                <div className="qb-meta-badges">
                  {(examsUsingQuestionMap.get(viewingQuestion.id) ?? []).length > 0 ? (
                    (examsUsingQuestionMap.get(viewingQuestion.id) ?? []).map((u) => (
                      <span key={u.id} className="tag info">{u.name}</span>
                    ))
                  ) : (
                    <span className="tag neutral">Not assigned to any exam yet</span>
                  )}
                </div>
              </div>
            </div>
            <div className="modal-footer-actions">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  const target = viewingQuestion;
                  setViewingQuestion(null);
                  openEditQuestion(target);
                }}
              >
                <Pencil size={14} /> Edit Question
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setViewingQuestion(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {builderExam && (
        <div className="modal-backdrop" onClick={() => setBuilderExamId("")}>
          <div className="modal-card qb-builder-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span className="eyebrow">EXAM QUESTION BUILDER · {builderExam.category}</span>
                <h2>{builderExam.name}</h2>
                <p>
                  Total Assigned: <strong>{builderSubjectStats.totalAssigned}</strong> question(s) across{" "}
                  <strong>{builderSubjectStats.activeSubjectCount}</strong> subject(s)
                </p>
              </div>
              <button type="button" className="icon-button" onClick={() => setBuilderExamId("")}><X size={20} /></button>
            </div>

            <div className="question-mode-switch qb-builder-switch">
              <button
                type="button"
                className={builderTab === "assigned" ? "active" : ""}
                onClick={() => setBuilderTab("assigned")}
              >
                <ListChecks size={14} /> Subject Totals ({builderSubjectStats.totalAssigned})
              </button>
              <button
                type="button"
                className={builderTab === "pick" ? "active" : ""}
                onClick={() => setBuilderTab("pick")}
              >
                <Plus size={14} /> Add Questions from Question Bank
              </button>
            </div>

            {builderTab === "assigned" && (
              <div className="qb-builder-body">
                <p className="qb-builder-note">
                  Showing subject-wise question totals for <strong>{builderExam.name}</strong> from cached stats (0 database row reads).
                </p>
                {builderSubjectStats.totalAssigned === 0 && builderSubjectStats.subjectRows.length === 0 ? (
                  <div className="qb-empty-builder">
                    <Database size={28} />
                    <p>No questions assigned to this exam yet.</p>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => setBuilderTab("pick")}>
                      <Plus size={14} /> Add Questions from Question Bank
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="qb-selection-summary">
                      <div>
                        <strong>Total Assigned: {builderSubjectStats.totalAssigned}</strong> question(s) ·{" "}
                        <span>{builderSubjectStats.activeSubjectCount} active subject(s)</span>
                      </div>
                      {builderSubjectStats.allSubjectRows.length > builderSubjectStats.subjectRows.length && (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => setShowAllBuilderSubjects((prev) => !prev)}
                        >
                          {showAllBuilderSubjects
                            ? "Hide 0-Question Subjects"
                            : `Show All Subjects (${builderSubjectStats.allSubjectRows.length})`}
                        </button>
                      )}
                    </div>
                    <div className="qb-assigned-list">
                      {(showAllBuilderSubjects
                        ? builderSubjectStats.allSubjectRows
                        : builderSubjectStats.subjectRows
                      ).map((row) => (
                        <div className="qb-assigned-row" key={row.subjectId}>
                          <div className="qb-order-col">
                            <strong>{row.count}</strong>
                            <small>Q</small>
                          </div>
                          <div className="qb-assigned-info">
                            <div className="qb-meta-badges">
                              <span className="tag neutral">{row.scopeLabel}</span>
                              {row.count > 0 && (
                                <span className="tag info">{row.pct}% of exam</span>
                              )}
                            </div>
                            <strong>{row.name}</strong>
                          </div>
                          <div className="qb-override-controls">
                            <span className={`tag ${row.count > 0 ? "success" : "neutral"}`}>
                              {row.count} question{row.count === 1 ? "" : "s"}
                            </span>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => {
                                setPickerSubjectId(row.subjectId);
                                setPickerTopicIds([]);
                                setPickerPage(1);
                                pickerStaticOffsetMapRef.current = { 1: 0 };
                                setPickerServerQuestions(null);
                                setPickerServerHasMore(false);
                                setPickerHasFetched(false);
                                setPickerFiltersDirty(false);
                                setBuilderTab("pick");
                              }}
                            >
                              <Plus size={12} /> Add Questions
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

              {builderTab === "pick" && (
                <div className="qb-builder-body">
                  <div className="qb-picker-filters">
                    <div className="field-grid qb-picker-filter-grid">
                      <label className="field">
                        <span>1. Subject</span>
                        <select
                          value={pickerSubjectId}
                          onChange={(e) => {
                            setPickerSubjectId(e.target.value);
                            setPickerTopicIds([]);
                            setPickerPage(1);
                            if (pickerHasFetched) setPickerFiltersDirty(true);
                          }}
                        >
                          <option value="">All Subjects</option>
                          {data.subjects.map((s) => (
                            <option key={s.id} value={s.id}>{subjectDisplayLabel(s)}</option>
                          ))}
                        </select>
                      </label>
                      <label className="field">
                        <span>2. Difficulty Filter</span>
                        <select
                          value={pickerDifficulty}
                          onChange={(e) => {
                            setPickerDifficulty(e.target.value);
                            setPickerPage(1);
                            if (pickerHasFetched) setPickerFiltersDirty(true);
                          }}
                        >
                          <option value="">All Difficulty Levels</option>
                          <option value="Easy">Easy</option>
                          <option value="Medium">Medium</option>
                          <option value="Hard">Hard</option>
                        </select>
                      </label>
                      <label className="field">
                        <span>3. Filter by Tag</span>
                        <input
                          list="qb-picker-tag-options"
                          placeholder="e.g. SSC CGL, 2024 (comma-separated)"
                          value={pickerTagText}
                          onChange={(e) => {
                            setPickerTagText(e.target.value);
                            setPickerPage(1);
                            if (pickerHasFetched) setPickerFiltersDirty(true);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && hasAnyPickerFilter && !pickerLoadingPage) {
                              void fetchPickerPage(1);
                            }
                          }}
                        />
                        {availablePickerTags.length > 0 && (
                          <datalist id="qb-picker-tag-options">
                            {availablePickerTags.map((tg) => (
                              <option key={tg.label} value={tg.label} />
                            ))}
                          </datalist>
                        )}
                      </label>
                      <label className="field">
                        <span>4. Import Sheet / Source</span>
                        <input
                          list="qb-picker-sheet-options"
                          placeholder="Exact sheet or source name..."
                          value={pickerImportSheet}
                          onChange={(e) => {
                            setPickerImportSheet(e.target.value);
                            setPickerPage(1);
                            if (pickerHasFetched) setPickerFiltersDirty(true);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && hasAnyPickerFilter && !pickerLoadingPage) {
                              void fetchPickerPage(1);
                            }
                          }}
                        />
                        {sheetFilterOptions.length > 0 && (
                          <datalist id="qb-picker-sheet-options">
                            {sheetFilterOptions.map((opt) => (
                              <option key={opt.key} value={opt.key}>
                                {opt.matchType === "importSheet" ? `Sheet: ${opt.name}` : `Source: ${opt.name}`} ({opt.count})
                              </option>
                            ))}
                          </datalist>
                        )}
                      </label>
                      <label className="field">
                        <span>5. Search Question Bank</span>
                        <input
                          placeholder="Search text, ID, or subtopic..."
                          value={pickerSearch}
                          onChange={(e) => {
                            setPickerSearch(e.target.value);
                            setPickerPage(1);
                            if (pickerHasFetched) setPickerFiltersDirty(true);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && hasAnyPickerFilter && !pickerLoadingPage) {
                              void fetchPickerPage(1);
                            }
                          }}
                        />
                      </label>
                    </div>

                    {pickerTopicsForSubject.length > 0 && (
                      <div className="field">
                        <span>Topics (Select one or multiple — dynamically filtered by Subject)</span>
                        <div className="chip-list qb-topic-chips">
                          {pickerTopicsForSubject.map((tp) => {
                            const chosen = pickerTopicIds.includes(tp.id);
                            return (
                              <button
                                type="button"
                                key={tp.id}
                                className={`filter-chip ${chosen ? "chosen" : ""}`}
                                onClick={() => {
                                  setPickerTopicIds((prev) =>
                                    prev.includes(tp.id) ? prev.filter((id) => id !== tp.id) : [...prev, tp.id]
                                  );
                                  setPickerPage(1);
                                  if (pickerHasFetched) setPickerFiltersDirty(true);
                                }}
                              >
                                {chosen && <Check size={12} />} {tp.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {availablePickerTags.length > 0 && (
                      <div className="field">
                        <div className="qb-tag-filter-head">
                          <span>Discovered Tags (Select one or multiple tags)</span>
                          {pickerTags.length > 0 && (
                            <button
                              type="button"
                              className="text-action"
                              onClick={() => {
                                setPickerTags([]);
                                setPickerPage(1);
                                if (pickerHasFetched) setPickerFiltersDirty(true);
                              }}
                            >
                              Clear tags ({pickerTags.length})
                            </button>
                          )}
                        </div>
                        <div className="chip-list qb-topic-chips">
                          {availablePickerTags.slice(0, 35).map((tg) => {
                            const chosen = pickerTags.some(
                              (pt) => pt.toLowerCase() === tg.label.toLowerCase()
                            );
                            return (
                              <button
                                type="button"
                                key={tg.label}
                                className={`filter-chip ${chosen ? "chosen" : ""}`}
                                onClick={() => {
                                  setPickerTags((prev) => {
                                    const exists = prev.some(
                                      (pt) => pt.toLowerCase() === tg.label.toLowerCase()
                                    );
                                    return exists
                                      ? prev.filter((pt) => pt.toLowerCase() !== tg.label.toLowerCase())
                                      : [...prev, tg.label];
                                  });
                                  setPickerPage(1);
                                  if (pickerHasFetched) setPickerFiltersDirty(true);
                                }}
                              >
                                {chosen ? <Check size={12} /> : <Tag size={11} />} {tg.label} ({tg.count})
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="qb-selection-actions" style={{ marginTop: "8px", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={pickerLoadingPage || !hasAnyPickerFilter}
                          title={!hasAnyPickerFilter ? "Select Subject, Topic, Difficulty, Tag, Sheet, or Search first" : "Fetch matching questions"}
                          onClick={() => void fetchPickerPage(1)}
                        >
                          <Search size={14} /> {pickerLoadingPage ? "Fetching..." : pickerFiltersDirty ? "Re-Fetch Questions" : "Fetch Matching Questions"}
                        </button>
                        {!hasAnyPickerFilter && hasMoreQuestions && (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            disabled={pickerLoadingPage}
                            onClick={() => void fetchPickerPage(1)}
                          >
                            Browse Latest {PICKER_PAGE_SIZE} (Unfiltered)
                          </button>
                        )}
                        {(hasAnyPickerFilter || pickerHasFetched) && (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            disabled={pickerLoadingPage}
                            onClick={() => {
                              setPickerSubjectId("");
                              setPickerTopicIds([]);
                              setPickerTags([]);
                              setPickerTagText("");
                              setPickerDifficulty("");
                              setPickerImportSheet("");
                              setPickerSearch("");
                              setPickerPage(1);
                              pickerStaticOffsetMapRef.current = { 1: 0 };
                              setPickerServerQuestions(null);
                              setPickerServerHasMore(false);
                              setPickerHasFetched(false);
                              setPickerFiltersDirty(false);
                            }}
                          >
                            <RotateCcw size={13} /> Reset Filters
                          </button>
                        )}
                      </div>
                      <small style={{ color: pickerFiltersDirty ? "#b45309" : "var(--muted)" }}>
                        {pickerFiltersDirty
                          ? "Filters changed — click Re-Fetch Questions to load updated results."
                          : !pickerHasFetched && hasMoreQuestions
                            ? "Select filters above first, then click Fetch Matching Questions (0 DB rows read until clicked)."
                            : `Showing ${PICKER_PAGE_SIZE} per page`}
                      </small>
                    </div>

                    <div className="qb-combo-bar">
                      <span><Sparkles size={14} /> Difficulty Combination Auto-Pick:</span>
                      <label>
                        Easy
                        <input type="number" min="0" max="100" value={comboEasy} onChange={(e) => setComboEasy(e.target.value)} />
                      </label>
                      <label>
                        Medium
                        <input type="number" min="0" max="100" value={comboMedium} onChange={(e) => setComboMedium(e.target.value)} />
                      </label>
                      <label>
                        Hard
                        <input type="number" min="0" max="100" value={comboHard} onChange={(e) => setComboHard(e.target.value)} />
                      </label>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={busy || (hasMoreQuestions && !hasAnyPickerFilter && !pickerHasFetched)}
                        onClick={autoPickCombination}
                      >
                        Auto-Pick from Matching Pool
                      </button>
                    </div>
                  </div>

                  <div className="qb-selection-summary">
                    <div>
                      <strong>{pickerSelectedIds.length} Selected</strong> · Total{" "}
                      <strong>{pickerSelectedTotalMarks}</strong> Marks (
                      {!pickerHasFetched && hasMoreQuestions
                        ? `Total Bank: ${totalBankQuestions} · Select filters & fetch`
                        : isPickerServerPaged
                          ? `Total Bank: ${totalBankQuestions} · Page ${safePickerPage}${pickerServerHasMore ? "+" : ""}`
                          : `Matching pool: ${pickerMatchingQuestions.length}`}
                      )
                    </div>
                    <div className="qb-selection-actions">
                      <input
                        type="number"
                        min="1"
                        max="20"
                        placeholder="Override Marks"
                        className="qb-mini-num"
                        value={pickerMarksOverride}
                        onChange={(e) => setPickerMarksOverride(e.target.value)}
                      />
                      <input
                        type="number"
                        min="0"
                        max="10"
                        placeholder="Override Neg"
                        className="qb-mini-num"
                        value={pickerNegOverride}
                        onChange={(e) => setPickerNegOverride(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={busy || pickerDisplayedQuestions.length === 0}
                        onClick={() => {
                          const pageAvailable = pickerDisplayedQuestions
                            .filter((q) => !assignedQuestionIdSet.has(q.id))
                            .map((q) => q.id);
                          setPickerSelectedIds((prev) => Array.from(new Set([...prev, ...pageAvailable])));
                        }}
                      >
                        Select Page
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={busy || (hasMoreQuestions && !hasAnyPickerFilter && !pickerHasFetched)}
                        onClick={selectAllMatchingForPicker}
                      >
                        Select All Available
                      </button>
                      {pickerSelectedIds.length > 0 && (
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => setPickerSelectedIds([])}>
                          Clear
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={busy || pickerSelectedIds.length === 0}
                        onClick={() =>
                          run(async () => {
                            const res = (await post({
                              action: "adminExamAddQuestions",
                              examId: builderExam.id,
                              questionIds: pickerSelectedIds,
                              marksOverride: pickerMarksOverride || undefined,
                              negativeMarksOverride: pickerNegOverride || undefined,
                            })) as { addedCount?: number; skippedDuplicates?: number; addedMappings?: ExamQuestionMapping[] };
                            setPickerSelectedIds([]);
                            if (Array.isArray(res.addedMappings) && res.addedMappings.length > 0) {
                              setPickerAssignedIdsByExam((prev) => ({
                                ...prev,
                                [builderExam.id]: Array.from(
                                  new Set([
                                    ...(prev[builderExam.id] ?? []),
                                    ...res.addedMappings!.map((m) => m.questionId),
                                  ])
                                ),
                              }));
                            }
                            setBuilderTab("assigned");
                            setNotice(
                              `Added ${res.addedCount ?? 0} question(s) to ${builderExam.name}` +
                                (res.skippedDuplicates ? ` (${res.skippedDuplicates} duplicates skipped)` : "")
                            );
                          })
                        }
                      >
                        <Plus size={14} /> Add Selected ({pickerSelectedIds.length})
                      </button>
                    </div>
                  </div>

                  <div className="qb-picker-list">
                    {hasMoreQuestions && !pickerHasFetched && !pickerLoadingPage ? (
                      <div className="qb-empty-builder">
                        <Database size={28} />
                        <p>
                          Choose your <strong>Subject, Topics, Difficulty, Tag, Sheet, or Search</strong> filters above,
                          then click <strong>Fetch Matching Questions</strong> to load results from the database.
                        </p>
                      </div>
                    ) : pickerLoadingPage && pickerDisplayedQuestions.length === 0 ? (
                      <div className="qb-empty-builder">
                        <p>Fetching Question Bank page {safePickerPage}...</p>
                      </div>
                    ) : (
                      pickerDisplayedQuestions.map((q) => {
                        const alreadyInExam = assignedQuestionIdSet.has(q.id);
                        const checked = pickerSelectedIds.includes(q.id);
                        const sub = subjectMap.get(q.subjectId);
                        const tp = q.topicId ? topicMap.get(q.topicId) : undefined;
                        return (
                          <label
                            key={q.id}
                            className={`qb-picker-card ${alreadyInExam ? "already-added" : checked ? "is-picked" : ""}`}
                          >
                            <input
                              type="checkbox"
                              disabled={alreadyInExam}
                              checked={alreadyInExam || checked}
                              onChange={(e) => {
                                if (alreadyInExam) return;
                                if (e.target.checked) setPickerSelectedIds((prev) => [...prev, q.id]);
                                else setPickerSelectedIds((prev) => prev.filter((id) => id !== q.id));
                              }}
                            />
                            <div className="qb-picker-content">
                              <div className="qb-meta-badges">
                                <code className="qb-id-pill">{q.questionCode || q.id.slice(0, 8)}</code>
                                <span className={`tag ${q.difficulty === "Easy" ? "success" : q.difficulty === "Hard" ? "danger" : "warning"}`}>
                                  {q.difficulty}
                                </span>
                                <span className="tag neutral">{sub?.name}{tp ? ` · ${tp.name}` : ""}</span>
                                <span className="tag neutral">+{q.marks}m</span>
                                {(q.tags ?? []).slice(0, 3).map((tg) => (
                                  <span key={tg} className="tag info"><Tag size={10} /> {tg}</span>
                                ))}
                                {alreadyInExam && <span className="tag success"><CheckCircle2 size={11} /> Already in Exam</span>}
                              </div>
                              <strong>{q.text}</strong>
                              {q.options?.length > 0 && (
                                <div className="qb-picker-opts-preview">
                                  {q.options.map((opt, idx) => (
                                    <span key={idx} className={(q.correctAnswers ?? []).includes(idx) ? "is-right" : ""}>
                                      {String.fromCharCode(65 + idx)}) {opt}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </label>
                        );
                      })
                    )}
                    {!pickerLoadingPage && (pickerHasFetched || !hasMoreQuestions) && pickerDisplayedQuestions.length === 0 && (
                      <div className="qb-empty-builder">
                        <p>No questions found in the Question Bank for these filters.</p>
                      </div>
                    )}
                  </div>

                  <div className="qb-pagination">
                    <span>
                      {pickerLoadingPage
                        ? "Fetching page..."
                        : hasMoreQuestions && !pickerHasFetched
                          ? `0 DB rows fetched · Total Bank: ${totalBankQuestions}`
                          : isPickerServerPaged
                            ? `Showing ${pickerDisplayedQuestions.length ? (safePickerPage - 1) * PICKER_PAGE_SIZE + 1 : 0}–${(safePickerPage - 1) * PICKER_PAGE_SIZE + pickerDisplayedQuestions.length}${!hasAnyPickerFilter && totalBankQuestions > 0 ? ` of ${totalBankQuestions}` : ""} question(s)${pickerServerHasMore ? " · More available" : ""}`
                            : `Showing ${pickerMatchingQuestions.length ? (safePickerPage - 1) * PICKER_PAGE_SIZE + 1 : 0}–${Math.min(safePickerPage * PICKER_PAGE_SIZE, pickerMatchingQuestions.length)} of ${pickerMatchingQuestions.length} question(s)`}
                    </span>
                    <div className="qb-page-btns">
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={safePickerPage <= 1 || pickerLoadingPage || (hasMoreQuestions && !pickerHasFetched)}
                        onClick={() => {
                          const prevPage = Math.max(1, safePickerPage - 1);
                          if (isPickerServerPaged) void fetchPickerPage(prevPage, pickerActiveFiltersRef.current);
                          else setPickerPage(prevPage);
                        }}
                      >
                        Previous
                      </button>
                      <span className="tabular-nums">
                        {isPickerServerPaged ? `Page ${safePickerPage}` : `Page ${safePickerPage} of ${pickerTotalPages}`}
                      </span>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={(isPickerServerPaged ? !pickerServerHasMore : hasMoreQuestions || safePickerPage >= pickerTotalPages) || pickerLoadingPage}
                        onClick={() => {
                          if (isPickerServerPaged) void fetchPickerPage(safePickerPage + 1, pickerActiveFiltersRef.current);
                          else setPickerPage((p) => Math.min(pickerTotalPages, p + 1));
                        }}
                      >
                        Next
                      </button>
                    </div>
                  </div>
                </div>
              )}
          </div>
        </div>
      )}
    </>
  );
}
