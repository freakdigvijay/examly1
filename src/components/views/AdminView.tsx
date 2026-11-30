"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  Crown,
  Database,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FolderTree,
  Layers3,
  Newspaper,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Shield,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import { PageHeading, StatCard } from "../SharedUi";
import {
  DEFAULT_EXAM_CATEGORIES,
  type CategoryItem,
  type Dict,
  type Exam,
  type ExamPost,
  type Question,
  type Subject,
  type Topic,
  type WorkspaceData,
} from "../types";

export type AdminFormState = {
  name: string;
  category: string;
  description: string;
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
  examId: string;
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
};

type ParsedCsvQuestionRow = {
  rowNumber: number;
  exam: string;
  subject: string;
  topic: string;
  text: string;
  textHi: string;
  options: string[];
  optionsHi: string[];
  correctAnswers: number[];
  explanation: string;
  explanationHi: string;
  difficulty: "Easy" | "Medium" | "Hard";
  marks: number;
  negativeMarks: number;
  language: string;
  error?: string;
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

function parseCsvQuestions(
  csvText: string,
  defaultExamName: string,
  defaultSubjectName: string,
  defaultTopicName: string
): { rows: ParsedCsvQuestionRow[]; headerError?: string } {
  const records = parseCsvRecords(csvText);
  if (records.length < 2) {
    return {
      rows: [],
      headerError: records.length === 1 ? "CSV has a header row but no question rows." : "Paste or upload CSV rows to preview.",
    };
  }

  const headers = records[0].map(normalizeHeader);
  const findIdx = (aliases: string[]) => headers.findIndex((h) => aliases.includes(h));

  const idxExam = findIdx(["exam", "exam_name", "examination"]);
  const idxSubject = findIdx(["subject", "subject_name"]);
  const idxTopic = findIdx(["topic", "topic_name"]);
  const idxText = findIdx(["question", "question_en", "text", "question_text"]);
  const idxTextHi = findIdx(["question_hi", "text_hi", "hindi_question"]);
  const idxOptA = findIdx(["option_a", "opt_a", "option1", "option_1", "a"]);
  const idxOptB = findIdx(["option_b", "opt_b", "option2", "option_2", "b"]);
  const idxOptC = findIdx(["option_c", "opt_c", "option3", "option_3", "c"]);
  const idxOptD = findIdx(["option_d", "opt_d", "option4", "option_4", "d"]);
  const idxOptE = findIdx(["option_e", "opt_e", "option5", "option_5", "e"]);
  const idxOptAHi = findIdx(["option_a_hi", "opt_a_hi", "option1_hi"]);
  const idxOptBHi = findIdx(["option_b_hi", "opt_b_hi", "option2_hi"]);
  const idxOptCHi = findIdx(["option_c_hi", "opt_c_hi", "option3_hi"]);
  const idxOptDHi = findIdx(["option_d_hi", "opt_d_hi", "option4_hi"]);
  const idxOptEHi = findIdx(["option_e_hi", "opt_e_hi", "option5_hi"]);
  const idxCorrect = findIdx(["correct_answer", "correct", "answer", "ans", "correct_answers"]);
  const idxExp = findIdx(["explanation", "explanation_en", "solution"]);
  const idxExpHi = findIdx(["explanation_hi", "solution_hi"]);
  const idxDiff = findIdx(["difficulty", "level"]);
  const idxMarks = findIdx(["marks", "mark"]);
  const idxNeg = findIdx(["negative_marks", "negative", "neg_marks"]);
  const idxLang = findIdx(["language", "lang"]);

  if (idxText === -1 || idxOptA === -1 || idxOptB === -1 || idxCorrect === -1) {
    return {
      rows: [],
      headerError: "Missing required CSV columns. Required headers: question, option_a, option_b, correct_answer (plus optional option_c, option_d, exam, subject, topic).",
    };
  }

  const parsed: ParsedCsvQuestionRow[] = [];
  for (let r = 1; r < records.length; r++) {
    const rec = records[r];
    const get = (idx: number) => (idx >= 0 && idx < rec.length ? rec[idx].trim() : "");

    const exam = get(idxExam) || defaultExamName;
    const subject = get(idxSubject) || defaultSubjectName;
    const topic = get(idxTopic) || defaultTopicName;
    const text = get(idxText);
    const textHi = get(idxTextHi);
    const options = [get(idxOptA), get(idxOptB), get(idxOptC), get(idxOptD), get(idxOptE)].filter(Boolean);
    const optionsHi = [get(idxOptAHi), get(idxOptBHi), get(idxOptCHi), get(idxOptDHi), get(idxOptEHi)].filter(Boolean);
    const correctRaw = get(idxCorrect);
    const correctAnswers = parseAnswerIndices(correctRaw, options.length);
    const explanation = get(idxExp);
    const explanationHi = get(idxExpHi);
    const diffRaw = get(idxDiff);
    const normalizedDiff = diffRaw.toLowerCase();
    const difficulty: "Easy" | "Medium" | "Hard" =
      normalizedDiff === "easy" ? "Easy" : normalizedDiff === "hard" ? "Hard" : "Medium";
    const marks = Math.max(1, Math.min(20, Math.round(Number(get(idxMarks)) || 1)));
    const negativeMarks = Math.max(0, Math.min(10, Math.round(Number(get(idxNeg)) || 0)));
    const language = get(idxLang) || (textHi ? "Bilingual" : "English");

    let error: string | undefined;
    if (!exam) error = "Missing exam";
    else if (!subject) error = "Missing subject";
    else if (!text) error = "Missing question text";
    else if (options.length < 2) error = "Need at least 2 options";
    else if (!correctAnswers.length) error = `Invalid answer "${correctRaw || "-"}"`;

    parsed.push({
      rowNumber: r,
      exam,
      subject,
      topic,
      text,
      textHi,
      options,
      optionsHi,
      correctAnswers,
      explanation,
      explanationHi,
      difficulty,
      marks,
      negativeMarks,
      language,
      error,
    });
  }

  return { rows: parsed };
}

const SAMPLE_CSV_TEMPLATE = `exam,subject,topic,question,question_hi,option_a,option_b,option_c,option_d,option_a_hi,option_b_hi,option_c_hi,option_d_hi,correct_answer,explanation,explanation_hi,difficulty,marks,negative_marks,language
SSC CGL,Quantitative Aptitude,Percentage,"If 20% of x is 50, what is x?","यदि x का 20% = 50 है, तो x क्या होगा?",200,250,300,150,200,250,300,150,B,"20% of x = 50 implies x = 50 * 100 / 20 = 250.","x का 20% = 50 अर्थात x = 50 × 100 / 20 = 250।",Easy,1,0,Bilingual
IBPS PO,Reasoning Ability,Syllogism,"Which statement follows if All Pens are Books and Some Books are Red?","यदि सभी पेन किताबें हैं और कुछ किताबें लाल हैं, तो कौन सा निष्कर्ष सही है?","All Pens are Red","Some Red are Books","No Pen is Book","Cannot be determined","सभी पेन लाल हैं","कुछ लाल किताबें हैं","कोई पेन किताब नहीं है","निर्धारित नहीं किया जा सकता",B,"Since Some Books are Red, converting it gives Some Red are Books.","चूंकि कुछ किताबें लाल हैं, अतः कुछ लाल किताबें हैं सही निष्कर्ष है।",Medium,1,0,Bilingual`;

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

  // Category CRUD state
  const [categoryForm, setCategoryForm] = useState<{
    id: string;
    previousName: string;
    name: string;
    description: string;
    active: boolean;
  }>({ id: "", previousName: "", name: "", description: "", active: true });

  // Subject & Topic separate edit state so both forms work independently
  const [subjectEditId, setSubjectEditId] = useState("");
  const [topicEditId, setTopicEditId] = useState("");
  const [directoryExamFilter, setDirectoryExamFilter] = useState("");

  // Exam & Question directory search/filter
  const [examSearch, setExamSearch] = useState("");
  const [questionSearch, setQuestionSearch] = useState("");
  const [questionExamFilter, setQuestionExamFilter] = useState("");

  // Inline 2-click delete confirmation key (avoids window.confirm inside iFrames)
  const [confirmDeleteKey, setConfirmDeleteKey] = useState("");

  // Question Bank Mode & Bulk CSV State
  const [questionMode, setQuestionMode] = useState<"single" | "csv">("single");
  const [csvText, setCsvText] = useState("");
  const [csvFileName, setCsvFileName] = useState("");
  const [csvDefaultExamId, setCsvDefaultExamId] = useState("");
  const [csvDefaultSubjectId, setCsvDefaultSubjectId] = useState("");
  const [csvDefaultTopicId, setCsvDefaultTopicId] = useState("");
  const [csvAutoCreate, setCsvAutoCreate] = useState(true);
  const [csvServerFailures, setCsvServerFailures] = useState<Array<{ rowNumber: number; reason: string }>>([]);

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

  const filteredExamsList = useMemo(
    () =>
      data.exams.filter((e) =>
        `${e.name} ${e.category} ${e.description || ""}`.toLowerCase().includes(examSearch.toLowerCase())
      ),
    [data.exams, examSearch]
  );

  const filteredDirectoryExams = useMemo(
    () => (directoryExamFilter ? data.exams.filter((e) => e.id === directoryExamFilter) : data.exams),
    [data.exams, directoryExamFilter]
  );

  const filteredQuestions = useMemo(() => {
    const list = data.admin?.questions ?? [];
    const term = questionSearch.trim().toLowerCase();
    return list.filter((q) => {
      if (questionExamFilter && q.examId !== questionExamFilter) return false;
      if (!term) return true;
      return `${q.text} ${q.textHi || ""} ${q.difficulty}`.toLowerCase().includes(term);
    });
  }, [data.admin?.questions, questionExamFilter, questionSearch]);

  const csvDefaultExamName = data.exams.find((e) => e.id === csvDefaultExamId)?.name ?? "";
  const csvDefaultSubjectName = data.subjects.find((s) => s.id === csvDefaultSubjectId)?.name ?? "";
  const csvDefaultTopicName = data.topics.find((tp) => tp.id === csvDefaultTopicId)?.name ?? "";

  const csvPreview = useMemo(
    () => parseCsvQuestions(csvText, csvDefaultExamName, csvDefaultSubjectName, csvDefaultTopicName),
    [csvText, csvDefaultExamName, csvDefaultSubjectName, csvDefaultTopicName]
  );
  const validCsvRows = useMemo(() => csvPreview.rows.filter((r) => !r.error), [csvPreview.rows]);
  const invalidCsvRows = useMemo(() => csvPreview.rows.filter((r) => Boolean(r.error)), [csvPreview.rows]);

  const downloadSampleCsv = () => {
    const blob = new Blob(["\uFEFF" + SAMPLE_CSV_TEMPLATE], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "allindiamocktest-questions-template.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setNotice("Sample bilingual CSV template downloaded");
  };

  const previewQrSrc = upiForm.customQrDataUrl || data.upiSettings?.previewQrDataUrl || dynamicPreviewQr;

  return (
    <>
      <PageHeading
        eyebrow="PLATFORM CONTROL"
        title={t.nav.Admin}
        desc="Full control over categories, exams, subjects, topics, bulk CSV questions, job updates, and UPI settings."
      />
      <div className="admin-tabs">
        {[
          "Overview",
          "Categories",
          "Examinations",
          "Subjects & Topics",
          "Question Bank",
          "Exam Updates",
          "UPI & QR Settings",
        ].map((tab) => (
          <button
            key={tab}
            className={adminTab === tab ? "selected" : ""}
            onClick={() => {
              setAdminTab(tab);
              setConfirmDeleteKey("");
            }}
          >
            {tab}
          </button>
        ))}
      </div>

      {adminTab === "Overview" && (
        <>
          <div className="stat-grid">
            <StatCard icon={Users} label="Registered users" value={data.admin?.users ?? 0} note="On the platform" color="blue" />
            <StatCard icon={Database} label="Total questions" value={data.admin?.questions.length ?? 0} note="In the question bank" color="purple" />
            <StatCard icon={FolderTree} label="Categories" value={categories.length} note={`${data.exams.length} examinations`} color="green" />
            <StatCard icon={Newspaper} label="Job & Exam Updates" value={allPosts.length} note="Bilingual articles" color="orange" />
          </div>
          <div className="card admin-welcome">
            <span className="tiny-icon blue"><Shield size={25} /></span>
            <div>
              <h2>Full content &amp; catalog control</h2>
              <p>Create categories, organize examinations, edit subjects &amp; topics, or bulk-import bilingual MCQs using CSV templates.</p>
            </div>
            <div className="admin-quick-actions">
              <button className="btn btn-outline" onClick={() => setAdminTab("Categories")}><FolderTree size={15} /> Add Category</button>
              <button
                className="btn btn-outline"
                onClick={() => {
                  setQuestionMode("csv");
                  setAdminTab("Question Bank");
                }}
              >
                <FileSpreadsheet size={15} /> Bulk Upload CSV
              </button>
              <button className="btn btn-primary" onClick={() => setAdminTab("Exam Updates")}>Publish Job Update</button>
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
            <h2>{adminForm.id ? "Edit examination" : "Add an examination"}</h2>
            <label className="field">
              <span>Exam name</span>
              <input
                placeholder="e.g. SSC MTS"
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
                placeholder="Brief description"
                value={adminForm.description}
                onChange={(e) => setAdminForm((f) => ({ ...f, description: e.target.value }))}
              />
            </label>
            <div className="admin-form-actions">
              <button
                className="btn btn-primary"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await post({ action: "adminExam", ...adminForm });
                    setAdminForm((f) => ({ ...f, name: "", description: "", id: "" }));
                    await load();
                    setNotice("Examination saved");
                  })
                }
              >
                <Save size={15} /> {adminForm.id ? "Save changes" : "Add examination"}
              </button>
              {adminForm.id && (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setAdminForm((f) => ({ ...f, id: "", name: "", description: "" }))}
                >
                  Cancel
                </button>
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
              return (
                <div className="admin-list-row" key={e.id}>
                  <span className={`exam-icon ${e.color}`}><BookOpen size={18} /></span>
                  <div>
                    <strong>{e.name}</strong>
                    <small>{e.category}</small>
                  </div>
                  <span className={`tag ${e.active ? "success" : "neutral"}`}>{e.active ? "Active" : "Inactive"}</span>
                  <button
                    className="icon-button"
                    title="Edit"
                    onClick={() => setAdminForm((f) => ({ ...f, id: e.id, name: e.name, category: e.category, description: e.description || "" }))}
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
                      onClick={() =>
                        run(async () => {
                          await post({ action: "adminDeleteExam", id: e.id });
                          setConfirmDeleteKey("");
                          await load();
                          setNotice("Examination removed");
                        })
                      }
                    >
                      Confirm
                    </button>
                  ) : (
                    <button className="icon-button" title="Delete exam" onClick={() => setConfirmDeleteKey(delKey)}>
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
            <h2>{subjectEditId ? "Edit subject" : "Add a subject"}</h2>
            <label className="field">
              <span>Examination</span>
              <select
                value={adminForm.examId}
                onChange={(e) => setAdminForm((f) => ({ ...f, examId: e.target.value, subjectId: "" }))}
              >
                <option value="">Select examination</option>
                {data.exams.map((e: Exam) => (
                  <option value={e.id} key={e.id}>{e.name}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Subject name</span>
              <input
                placeholder="e.g. Mathematics"
                value={adminForm.name}
                onChange={(e) => setAdminForm((f) => ({ ...f, name: e.target.value }))}
              />
            </label>
            <div className="admin-form-actions">
              <button
                className="btn btn-primary"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await post({ action: "adminSubject", id: subjectEditId || undefined, examId: adminForm.examId, name: adminForm.name });
                    setAdminForm((f) => ({ ...f, name: "" }));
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
                    setAdminForm((f) => ({ ...f, name: "" }));
                  }}
                >
                  Cancel
                </button>
              )}
            </div>

            <div className="settings-divider" />

            <h2>{topicEditId ? "Edit topic" : "Add a topic"}</h2>
            <label className="field">
              <span>Subject</span>
              <select
                value={adminForm.subjectId}
                onChange={(e) => setAdminForm((f) => ({ ...f, subjectId: e.target.value }))}
              >
                <option value="">Select subject</option>
                {data.subjects
                  .filter((s: Subject) => !adminForm.examId || s.examId === adminForm.examId)
                  .map((s: Subject) => (
                    <option value={s.id} key={s.id}>
                      {s.name} · {data.exams.find((e) => e.id === s.examId)?.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="field">
              <span>Topic name</span>
              <input
                placeholder="e.g. Percentage"
                value={adminForm.description}
                onChange={(e) => setAdminForm((f) => ({ ...f, description: e.target.value }))}
              />
            </label>
            <div className="admin-form-actions">
              <button
                className="btn btn-outline"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await post({ action: "adminTopic", id: topicEditId || undefined, subjectId: adminForm.subjectId, name: adminForm.description });
                    setAdminForm((f) => ({ ...f, description: "" }));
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
                    setAdminForm((f) => ({ ...f, description: "" }));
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
                value={directoryExamFilter}
                onChange={(e) => setDirectoryExamFilter(e.target.value)}
              >
                <option value="">All Examinations</option>
                {data.exams.map((e) => (
                  <option key={e.id} value={e.id}>{e.name}</option>
                ))}
              </select>
            </div>
            {filteredDirectoryExams.map((e: Exam) => {
              const examSubs = data.subjects.filter((s: Subject) => s.examId === e.id);
              return (
                <div className="directory-group" key={e.id}>
                  <h3>{e.name} <small>({examSubs.length} subjects)</small></h3>
                  {examSubs.length === 0 && <p className="directory-empty">No subjects yet — add one on the left.</p>}
                  {examSubs.map((s: Subject) => {
                    const subTopics = data.topics.filter((tp: Topic) => tp.subjectId === s.id);
                    const subDelKey = `sub:${s.id}`;
                    return (
                      <div key={s.id} className="directory-item-block">
                        <div className="directory-item">
                          <div>
                            <strong><Layers3 size={13} /> {s.name}</strong>
                            <small>{subTopics.length} topics</small>
                          </div>
                          <div className="directory-actions">
                            <button
                              type="button"
                              className="icon-button"
                              title="Edit subject"
                              onClick={() => {
                                setSubjectEditId(s.id);
                                setAdminForm((f) => ({ ...f, examId: s.examId, name: s.name }));
                              }}
                            >
                              <Pencil size={14} />
                            </button>
                            {confirmDeleteKey === subDelKey ? (
                              <button
                                type="button"
                                className="btn btn-sm btn-danger-soft"
                                onClick={() =>
                                  run(async () => {
                                    await post({ action: "adminDeleteSubject", id: s.id });
                                    setConfirmDeleteKey("");
                                    await load();
                                    setNotice("Subject deleted");
                                  })
                                }
                              >
                                Confirm
                              </button>
                            ) : (
                              <button type="button" className="icon-button" title="Delete subject" onClick={() => setConfirmDeleteKey(subDelKey)}>
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </div>
                        {subTopics.length > 0 && (
                          <div className="topic-pill-wrap">
                            {subTopics.map((tp) => {
                              const tpDelKey = `tp:${tp.id}`;
                              return (
                                <span key={tp.id} className="topic-admin-chip">
                                  <span>{tp.name}</span>
                                  <button
                                    type="button"
                                    title="Edit topic"
                                    onClick={() => {
                                      setTopicEditId(tp.id);
                                      setAdminForm((f) => ({ ...f, examId: s.examId, subjectId: tp.subjectId, description: tp.name }));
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
        <div className="admin-two-col question-admin">
          <div className="card admin-form">
            <div className="question-mode-switch">
              <button
                type="button"
                className={questionMode === "single" ? "active" : ""}
                onClick={() => setQuestionMode("single")}
              >
                <Plus size={14} /> {adminForm.id ? "Edit Question" : "Single Question"}
              </button>
              <button
                type="button"
                className={questionMode === "csv" ? "active" : ""}
                onClick={() => setQuestionMode("csv")}
              >
                <FileSpreadsheet size={14} /> Bulk CSV Upload
              </button>
            </div>

            {questionMode === "single" ? (
              <>
                <h2>{adminForm.id ? "Edit question" : "Add a bilingual question"}</h2>
                <label className="field">
                  <span>Examination</span>
                  <select
                    value={adminForm.examId}
                    onChange={(e) => setAdminForm((f) => ({ ...f, examId: e.target.value, subjectId: "", topicId: "" }))}
                  >
                    <option value="">Select examination</option>
                    {data.exams.map((e) => (
                      <option value={e.id} key={e.id}>{e.name}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Subject</span>
                  <select
                    value={adminForm.subjectId}
                    onChange={(e) => setAdminForm((f) => ({ ...f, subjectId: e.target.value, topicId: "" }))}
                  >
                    <option value="">Select subject</option>
                    {data.subjects
                      .filter((s) => s.examId === adminForm.examId)
                      .map((s) => (
                        <option value={s.id} key={s.id}>{s.name}</option>
                      ))}
                  </select>
                </label>
                <label className="field">
                  <span>Topic</span>
                  <select
                    value={adminForm.topicId}
                    onChange={(e) => setAdminForm((f) => ({ ...f, topicId: e.target.value }))}
                  >
                    <option value="">Select topic (optional)</option>
                    {data.topics
                      .filter((tp) => tp.subjectId === adminForm.subjectId)
                      .map((tp) => (
                        <option value={tp.id} key={tp.id}>{tp.name}</option>
                      ))}
                  </select>
                </label>
                <label className="field">
                  <span>Question text (English)</span>
                  <textarea
                    placeholder="Type your question in English..."
                    value={adminForm.text}
                    onChange={(e) => setAdminForm((f) => ({ ...f, text: e.target.value }))}
                  />
                </label>
                <label className="field">
                  <span>Question text (हिंदी - optional)</span>
                  <textarea
                    placeholder="प्रश्न हिंदी में लिखें..."
                    value={adminForm.textHi}
                    onChange={(e) => setAdminForm((f) => ({ ...f, textHi: e.target.value }))}
                  />
                </label>
                <div className="option-inputs">
                  {adminForm.options.map((o, i) => (
                    <label className="field" key={i}>
                      <span>Option {String.fromCharCode(65 + i)}</span>
                      <input
                        value={o}
                        onChange={(e) =>
                          setAdminForm((f) => ({
                            ...f,
                            options: f.options.map((v, j) => (j === i ? e.target.value : v)),
                          }))
                        }
                      />
                    </label>
                  ))}
                </div>
                <div className="field-grid">
                  <label className="field">
                    <span>Correct answer</span>
                    <select
                      value={adminForm.correctAnswer}
                      onChange={(e) => setAdminForm((f) => ({ ...f, correctAnswer: Number(e.target.value) }))}
                    >
                      {[0, 1, 2, 3].map((i) => (
                        <option value={i} key={i}>Option {String.fromCharCode(65 + i)}</option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>Difficulty</span>
                    <select
                      value={adminForm.difficulty}
                      onChange={(e) => setAdminForm((f) => ({ ...f, difficulty: e.target.value }))}
                    >
                      {["Easy", "Medium", "Hard"].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <label className="field">
                  <span>Explanation (English)</span>
                  <textarea
                    placeholder="Explain the correct answer..."
                    value={adminForm.explanation}
                    onChange={(e) => setAdminForm((f) => ({ ...f, explanation: e.target.value }))}
                  />
                </label>
                <label className="field">
                  <span>Explanation (हिंदी - optional)</span>
                  <textarea
                    placeholder="सही उत्तर की व्याख्या हिंदी में लिखें..."
                    value={adminForm.explanationHi}
                    onChange={(e) => setAdminForm((f) => ({ ...f, explanationHi: e.target.value }))}
                  />
                </label>
                <div className="field-grid">
                  <label className="field">
                    <span>Marks</span>
                    <input
                      type="number"
                      min="1"
                      value={adminForm.marks}
                      onChange={(e) => setAdminForm((f) => ({ ...f, marks: Number(e.target.value) }))}
                    />
                  </label>
                  <label className="field">
                    <span>Negative marks</span>
                    <input
                      type="number"
                      min="0"
                      value={adminForm.negativeMarks}
                      onChange={(e) => setAdminForm((f) => ({ ...f, negativeMarks: Number(e.target.value) }))}
                    />
                  </label>
                </div>
                <div className="admin-form-actions">
                  <button
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await post({ action: "adminQuestion", ...adminForm });
                        setAdminForm((f) => ({
                          ...f,
                          id: "",
                          text: "",
                          textHi: "",
                          options: ["", "", "", ""],
                          optionsHi: ["", "", "", ""],
                          explanation: "",
                          explanationHi: "",
                        }));
                        await load();
                        setNotice("Question saved successfully");
                      })
                    }
                  >
                    <Save size={15} /> {adminForm.id ? "Save question" : "Add question"}
                  </button>
                  {adminForm.id && (
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() =>
                        setAdminForm((f) => ({
                          ...f,
                          id: "",
                          text: "",
                          textHi: "",
                          options: ["", "", "", ""],
                          optionsHi: ["", "", "", ""],
                          explanation: "",
                          explanationHi: "",
                        }))
                      }
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="csv-import-panel">
                <div className="csv-panel-head">
                  <div>
                    <h2>Bulk Upload Q&amp;A via CSV</h2>
                    <p>Upload up to 500 bilingual questions per batch with automatic subject &amp; topic matching.</p>
                  </div>
                  <button type="button" className="btn btn-outline btn-sm" onClick={downloadSampleCsv}>
                    <Download size={14} /> Sample CSV
                  </button>
                </div>

                <div className="field-grid">
                  <label className="field">
                    <span>Default Exam (if blank in CSV)</span>
                    <select
                      value={csvDefaultExamId}
                      onChange={(e) => {
                        setCsvDefaultExamId(e.target.value);
                        setCsvDefaultSubjectId("");
                        setCsvDefaultTopicId("");
                      }}
                    >
                      <option value="">Use CSV &quot;exam&quot; column</option>
                      {data.exams.map((e) => (
                        <option value={e.id} key={e.id}>{e.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>Default Subject (optional)</span>
                    <select
                      value={csvDefaultSubjectId}
                      onChange={(e) => {
                        setCsvDefaultSubjectId(e.target.value);
                        setCsvDefaultTopicId("");
                      }}
                    >
                      <option value="">Use CSV &quot;subject&quot; column</option>
                      {data.subjects
                        .filter((s) => !csvDefaultExamId || s.examId === csvDefaultExamId)
                        .map((s) => (
                          <option value={s.id} key={s.id}>{s.name}</option>
                        ))}
                    </select>
                  </label>
                </div>

                <div className="field-grid">
                  <label className="field">
                    <span>Default Topic (optional)</span>
                    <select value={csvDefaultTopicId} onChange={(e) => setCsvDefaultTopicId(e.target.value)}>
                      <option value="">Use CSV &quot;topic&quot; column</option>
                      {data.topics
                        .filter((tp) => !csvDefaultSubjectId || tp.subjectId === csvDefaultSubjectId)
                        .map((tp) => (
                          <option value={tp.id} key={tp.id}>{tp.name}</option>
                        ))}
                    </select>
                  </label>
                  <label className="checkbox-row csv-autocreate-check">
                    <input
                      type="checkbox"
                      checked={csvAutoCreate}
                      onChange={(e) => setCsvAutoCreate(e.target.checked)}
                    />
                    Auto-create missing subjects &amp; topics
                  </label>
                </div>

                <div className="csv-upload-box">
                  <label className="btn btn-outline btn-sm qr-file-label">
                    <Upload size={14} /> {csvFileName ? `File: ${csvFileName}` : "Choose .CSV file (Max 2 MB)"}
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      hidden
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        if (file.size > 2 * 1024 * 1024) {
                          setError("CSV file must be under 2 MB.");
                          return;
                        }
                        setError("");
                        setCsvServerFailures([]);
                        setCsvFileName(file.name);
                        const reader = new FileReader();
                        reader.onload = () => {
                          if (typeof reader.result === "string") setCsvText(reader.result);
                        };
                        reader.readAsText(file, "UTF-8");
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      setCsvFileName("sample-bilingual.csv");
                      setCsvText(SAMPLE_CSV_TEMPLATE);
                      setCsvServerFailures([]);
                    }}
                  >
                    Load Sample Rows
                  </button>
                  {csvText && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => {
                        setCsvText("");
                        setCsvFileName("");
                        setCsvServerFailures([]);
                      }}
                    >
                      Clear
                    </button>
                  )}
                </div>

                <label className="field">
                  <span>Or paste CSV rows directly (UTF-8 supported for हिंदी)</span>
                  <textarea
                    className="csv-textarea"
                    placeholder="exam,subject,topic,question,option_a,option_b,option_c,option_d,correct_answer,explanation,difficulty"
                    value={csvText}
                    onChange={(e) => {
                      setCsvText(e.target.value);
                      setCsvServerFailures([]);
                    }}
                  />
                </label>

                {csvPreview.headerError && csvText.trim() && (
                  <div className="csv-alert error">
                    <AlertCircle size={15} />
                    <span>{csvPreview.headerError}</span>
                  </div>
                )}

                {csvPreview.rows.length > 0 && (
                  <div className="csv-preview-section">
                    <div className="csv-summary-bar">
                      <span className="tag neutral">{csvPreview.rows.length} Total Rows</span>
                      <span className="tag success"><Check size={12} /> {validCsvRows.length} Ready</span>
                      {invalidCsvRows.length > 0 && <span className="tag danger">{invalidCsvRows.length} With Errors</span>}
                    </div>
                    <div className="csv-preview-scroll">
                      <table className="csv-preview-table">
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>Exam / Subject</th>
                            <th>Question</th>
                            <th>Ans</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {csvPreview.rows.slice(0, 40).map((r) => (
                            <tr key={r.rowNumber} className={r.error ? "row-error" : ""}>
                              <td>{r.rowNumber}</td>
                              <td>
                                <strong>{r.exam || "—"}</strong>
                                <small>{r.subject || "—"}{r.topic ? ` · ${r.topic}` : ""}</small>
                              </td>
                              <td className="csv-q-cell">{r.text || "—"}</td>
                              <td>{r.correctAnswers.map((i) => String.fromCharCode(65 + i)).join(",") || "—"}</td>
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

                {csvServerFailures.length > 0 && (
                  <div className="csv-alert error">
                    <AlertCircle size={15} />
                    <span>
                      Skipped {csvServerFailures.length} row(s):{" "}
                      {csvServerFailures.slice(0, 3).map((f) => `Row ${f.rowNumber} (${f.reason})`).join("; ")}
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy || validCsvRows.length === 0 || validCsvRows.length > 500}
                  onClick={() =>
                    run(async () => {
                      const res = (await post({
                        action: "adminBulkQuestions",
                        rows: validCsvRows,
                        defaultExamId: csvDefaultExamId,
                        defaultSubjectId: csvDefaultSubjectId,
                        defaultTopicId: csvDefaultTopicId,
                        autoCreateHierarchy: csvAutoCreate,
                      })) as {
                        importedCount?: number;
                        createdSubjectsCount?: number;
                        createdTopicsCount?: number;
                        failedRows?: Array<{ rowNumber: number; reason: string }>;
                      };
                      setCsvServerFailures(res.failedRows ?? []);
                      await load();
                      setNotice(
                        `Imported ${res.importedCount ?? 0} questions` +
                          (res.createdSubjectsCount ? `, ${res.createdSubjectsCount} new subject(s)` : "") +
                          (res.createdTopicsCount ? `, ${res.createdTopicsCount} new topic(s)` : "")
                      );
                      if (!(res.failedRows?.length)) {
                        setCsvText("");
                        setCsvFileName("");
                      }
                    })
                  }
                >
                  <Upload size={15} />
                  {validCsvRows.length > 500
                    ? "Max 500 rows per batch"
                    : `Import ${validCsvRows.length} Valid Question${validCsvRows.length === 1 ? "" : "s"}`}
                </button>
              </div>
            )}
          </div>

          <div className="card admin-table">
            <div className="admin-table-head">
              <h2>Question bank <span>({filteredQuestions.length})</span></h2>
              <div className="admin-q-filters">
                <div className="admin-inline-search">
                  <Search size={14} />
                  <input
                    placeholder="Search questions..."
                    value={questionSearch}
                    onChange={(e) => setQuestionSearch(e.target.value)}
                  />
                </div>
                <select
                  className="admin-compact-select"
                  value={questionExamFilter}
                  onChange={(e) => setQuestionExamFilter(e.target.value)}
                >
                  <option value="">All Exams</option>
                  {data.exams.map((e) => (
                    <option key={e.id} value={e.id}>{e.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="question-admin-list">
              {filteredQuestions.slice(0, 50).map((q: Question) => {
                const delKey = `q:${q.id}`;
                return (
                  <div className="admin-question-row" key={q.id}>
                    <span className="tag neutral">{q.difficulty}</span>
                    <strong>{q.text}</strong>
                    <small>
                      {data.exams.find((e) => e.id === q.examId)?.name || "Exam"} ·{" "}
                      {data.subjects.find((s) => s.id === q.subjectId)?.name || "Subject"}
                    </small>
                    <div>
                      <button
                        type="button"
                        onClick={() => {
                          setQuestionMode("single");
                          setAdminForm((f) => ({
                            ...f,
                            id: q.id,
                            examId: q.examId,
                            subjectId: q.subjectId,
                            topicId: q.topicId || "",
                            text: q.text,
                            textHi: q.textHi || "",
                            options: q.options.length >= 4 ? q.options.slice(0, 4) : [...q.options, "", "", ""].slice(0, 4),
                            optionsHi: q.optionsHi || ["", "", "", ""],
                            correctAnswer: q.correctAnswers?.[0] ?? 0,
                            explanation: q.explanation || "",
                            explanationHi: q.explanationHi || "",
                            difficulty: q.difficulty,
                            marks: q.marks,
                            negativeMarks: q.negativeMarks,
                          }));
                        }}
                      >
                        <Pencil size={15} /> Edit
                      </button>
                      {confirmDeleteKey === delKey ? (
                        <button
                          type="button"
                          className="confirm-inline-del"
                          onClick={() =>
                            run(async () => {
                              await post({ action: "adminDeleteQuestion", id: q.id });
                              setConfirmDeleteKey("");
                              await load();
                              setNotice("Question deleted");
                            })
                          }
                        >
                          <Check size={14} /> Confirm Delete
                        </button>
                      ) : (
                        <button type="button" onClick={() => setConfirmDeleteKey(delKey)}>
                          <Trash2 size={15} /> Delete
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {adminTab === "Exam Updates" && (
        <div className="admin-two-col">
          <div className="card admin-form">
            <h2>Publish Latest Job / Exam Update</h2>
            <div className="field-grid">
              <label className="field"><span>Related exam</span><select value={postForm.examId} onChange={(e) => setPostForm((f) => ({ ...f, examId: e.target.value }))}><option value="">General</option>{data.exams.map((e) => <option value={e.id} key={e.id}>{e.name}</option>)}</select></label>
              <label className="field"><span>Board Category</span><select value={postForm.category} onChange={(e) => setPostForm((f) => ({ ...f, category: e.target.value }))}><option value="latest_jobs">Latest Jobs</option><option value="admit_card">Admit Card</option><option value="result">Result</option><option value="answer_key">Answer Key</option><option value="syllabus">Syllabus</option></select></label>
            </div>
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
              <label className="field"><span>Application Fee (EN)</span><input placeholder="e.g. Gen: ₹100 · SC/ST: ₹0" value={postForm.applicationFeeEn} onChange={(e) => setPostForm((f) => ({ ...f, applicationFeeEn: e.target.value }))} /></label>
              <label className="field"><span>Age Limit (EN)</span><input placeholder="e.g. 18–32 Years" value={postForm.ageLimitEn} onChange={(e) => setPostForm((f) => ({ ...f, ageLimitEn: e.target.value }))} /></label>
            </div>
            <div className="field-grid">
              <label className="field"><span>Status Label (EN)</span><input placeholder="e.g. Apply Online Open" value={postForm.statusBadgeEn} onChange={(e) => setPostForm((f) => ({ ...f, statusBadgeEn: e.target.value }))} /></label>
              <label className="field"><span>Official URL (https://)</span><input placeholder="https://ssc.gov.in" value={postForm.officialUrl} onChange={(e) => setPostForm((f) => ({ ...f, officialUrl: e.target.value }))} /></label>
            </div>
            <label className="field"><span>Summary &amp; Syllabus Notes (English)</span><textarea placeholder="Key details, eligibility, and syllabus highlights..." value={postForm.summaryEn} onChange={(e) => setPostForm((f) => ({ ...f, summaryEn: e.target.value }))} /></label>
            <label className="field"><span>सारांश एवं सिलेबस (हिंदी)</span><textarea placeholder="मुख्य विवरण, योग्यता और सिलेबस..." value={postForm.summaryHi} onChange={(e) => setPostForm((f) => ({ ...f, summaryHi: e.target.value }))} /></label>
            <button
              className="btn btn-primary"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await post({ action: "adminPost", ...postForm });
                  setPostForm({ examId: "", category: "latest_jobs", organizationEn: "", organizationHi: "", titleEn: "", titleHi: "", summaryEn: "", summaryHi: "", bodyEn: "", bodyHi: "", vacancies: "", eligibilityEn: "", eligibilityHi: "", applicationFeeEn: "", applicationFeeHi: "", ageLimitEn: "", ageLimitHi: "", selectionProcessEn: "", selectionProcessHi: "", officialUrl: "", statusBadgeEn: "", statusBadgeHi: "", applyDeadline: "", examDateLabel: "" });
                  await load();
                  setNotice("Job update published");
                })
              }
            >
              Publish update
            </button>
          </div>
          <div className="card admin-table">
            <h2>Published articles <span>({allPosts.length})</span></h2>
            <div className="question-admin-list">
              {allPosts.map((p) => (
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
                <Link href="/membership" className="btn btn-outline btn-sm">
                  <Crown size={14} /> View Membership Checkout
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
