"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Crown,
  Database,
  Eye,
  Newspaper,
  Pencil,
  RotateCcw,
  Save,
  Shield,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import { PageHeading, StatCard } from "../SharedUi";
import type { Dict, Exam, ExamPost, Question, Subject, Topic, WorkspaceData } from "../types";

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

  const previewQrSrc = upiForm.customQrDataUrl || data.upiSettings?.previewQrDataUrl || dynamicPreviewQr;

  return (
    <>
      <PageHeading eyebrow="PLATFORM CONTROL" title={t.nav.Admin} desc="Manage exams, questions, and Latest Job Updates from one place." />
      <div className="admin-tabs">
        {["Overview", "Examinations", "Subjects & Topics", "Question Bank", "Exam Updates", "UPI & QR Settings"].map((tab) => (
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
          <div className="card admin-welcome">
            <span className="tiny-icon blue"><Shield size={25} /></span>
            <div>
              <h2>Content management made simple</h2>
              <p>Add exams, bilingual questions, and Latest Job Updates, Admit Cards &amp; Syllabus directly from the tabs above.</p>
            </div>
            <button className="btn btn-primary" onClick={() => setAdminTab("Exam Updates")}>Publish Job Update</button>
          </div>
        </>
      )}
      {adminTab === "Examinations" && (
        <div className="admin-two-col">
          <div className="card admin-form">
            <h2>{adminForm.id ? "Edit examination" : "Add an examination"}</h2>
            <label className="field"><span>Exam name</span><input placeholder="e.g. SSC MTS" value={adminForm.name} onChange={(e) => setAdminForm((f) => ({ ...f, name: e.target.value }))} /></label>
            <label className="field"><span>Category</span><select value={adminForm.category} onChange={(e) => setAdminForm((f) => ({ ...f, category: e.target.value }))}>{["SSC Exams", "Banking Exams", "Civil Services", "Railway Exams", "Defence Exams", "Teaching Exams", "Other Exams"].map((c) => <option key={c}>{c}</option>)}</select></label>
            <label className="field"><span>Description</span><input placeholder="Brief description" value={adminForm.description} onChange={(e) => setAdminForm((f) => ({ ...f, description: e.target.value }))} /></label>
            <button className="btn btn-primary" disabled={busy} onClick={() => run(async () => { await post({ action: "adminExam", ...adminForm }); setAdminForm((f) => ({ ...f, name: "", description: "", id: "" })); await load(); setNotice("Examination saved"); })}>{adminForm.id ? "Save changes" : "Add examination"}</button>
          </div>
          <div className="card admin-table">
            <h2>Examinations <span>({data.exams.length})</span></h2>
            {data.exams.map((e: Exam) => (
              <div className="admin-list-row" key={e.id}>
                <span className={`exam-icon ${e.color}`}><BookOpen size={18} /></span>
                <div><strong>{e.name}</strong><small>{e.category}</small></div>
                <span className={`tag ${e.active ? "success" : "neutral"}`}>{e.active ? "Active" : "Inactive"}</span>
                <button className="icon-button" title="Edit" onClick={() => setAdminForm((f) => ({ ...f, id: e.id, name: e.name, category: e.category, description: e.description || "" }))}><Pencil size={16} /></button>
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
            <label className="field"><span>Examination</span><select value={adminForm.examId} onChange={(e) => setAdminForm((f) => ({ ...f, examId: e.target.value }))}><option value="">Select examination</option>{data.exams.map((e: Exam) => <option value={e.id} key={e.id}>{e.name}</option>)}</select></label>
            <label className="field"><span>Subject name</span><input placeholder="e.g. Mathematics" value={adminForm.name} onChange={(e) => setAdminForm((f) => ({ ...f, name: e.target.value }))} /></label>
            <button className="btn btn-primary" onClick={() => run(async () => { await post({ action: "adminSubject", examId: adminForm.examId, name: adminForm.name }); setAdminForm((f) => ({ ...f, name: "" })); await load(); setNotice("Subject added"); })}>Add subject</button>
            <div className="settings-divider" />
            <h2>Add a topic</h2>
            <label className="field"><span>Subject</span><select value={adminForm.subjectId} onChange={(e) => setAdminForm((f) => ({ ...f, subjectId: e.target.value }))}><option value="">Select subject</option>{data.subjects.filter((s: Subject) => !adminForm.examId || s.examId === adminForm.examId).map((s: Subject) => <option value={s.id} key={s.id}>{s.name} · {data.exams.find((e) => e.id === s.examId)?.name}</option>)}</select></label>
            <label className="field"><span>Topic name</span><input placeholder="e.g. Percentage" value={adminForm.description} onChange={(e) => setAdminForm((f) => ({ ...f, description: e.target.value }))} /></label>
            <button className="btn btn-outline" onClick={() => run(async () => { await post({ action: "adminTopic", subjectId: adminForm.subjectId, name: adminForm.description }); setAdminForm((f) => ({ ...f, description: "" })); await load(); setNotice("Topic added"); })}>Add topic</button>
          </div>
          <div className="card admin-table">
            <h2>Subject directory <span>({data.subjects.length})</span></h2>
            {data.exams.map((e: Exam) => <div className="directory-group" key={e.id}><h3>{e.name}</h3>{data.subjects.filter((s: Subject) => s.examId === e.id).map((s: Subject) => <div key={s.id} className="directory-item"><strong>{s.name}</strong><small>{data.topics.filter((tp: Topic) => tp.subjectId === s.id).length} topics</small></div>)}</div>)}
          </div>
        </div>
      )}
      {adminTab === "Question Bank" && (
        <div className="admin-two-col question-admin">
          <div className="card admin-form">
            <h2>{adminForm.id ? "Edit question" : "Add a bilingual question"}</h2>
            <label className="field"><span>Examination</span><select value={adminForm.examId} onChange={(e) => setAdminForm((f) => ({ ...f, examId: e.target.value, subjectId: "", topicId: "" }))}><option value="">Select examination</option>{data.exams.map((e) => <option value={e.id} key={e.id}>{e.name}</option>)}</select></label>
            <label className="field"><span>Subject</span><select value={adminForm.subjectId} onChange={(e) => setAdminForm((f) => ({ ...f, subjectId: e.target.value, topicId: "" }))}><option value="">Select subject</option>{data.subjects.filter((s) => s.examId === adminForm.examId).map((s) => <option value={s.id} key={s.id}>{s.name}</option>)}</select></label>
            <label className="field"><span>Topic</span><select value={adminForm.topicId} onChange={(e) => setAdminForm((f) => ({ ...f, topicId: e.target.value }))}><option value="">Select topic</option>{data.topics.filter((tp) => tp.subjectId === adminForm.subjectId).map((tp) => <option value={tp.id} key={tp.id}>{tp.name}</option>)}</select></label>
            <label className="field"><span>Question text (English)</span><textarea placeholder="Type your question in English..." value={adminForm.text} onChange={(e) => setAdminForm((f) => ({ ...f, text: e.target.value }))} /></label>
            <label className="field"><span>Question text (हिंदी - optional)</span><textarea placeholder="प्रश्न हिंदी में लिखें..." value={adminForm.textHi} onChange={(e) => setAdminForm((f) => ({ ...f, textHi: e.target.value }))} /></label>
            <div className="option-inputs">{adminForm.options.map((o, i) => <label className="field" key={i}><span>Option {String.fromCharCode(65 + i)}</span><input value={o} onChange={(e) => setAdminForm((f) => ({ ...f, options: f.options.map((v, j) => (j === i ? e.target.value : v)) }))} /></label>)}</div>
            <div className="field-grid"><label className="field"><span>Correct answer</span><select value={adminForm.correctAnswer} onChange={(e) => setAdminForm((f) => ({ ...f, correctAnswer: Number(e.target.value) }))}>{[0, 1, 2, 3].map((i) => <option value={i} key={i}>Option {String.fromCharCode(65 + i)}</option>)}</select></label><label className="field"><span>Difficulty</span><select value={adminForm.difficulty} onChange={(e) => setAdminForm((f) => ({ ...f, difficulty: e.target.value }))}>{["Easy", "Medium", "Hard"].map((x) => <option key={x}>{x}</option>)}</select></label></div>
            <label className="field"><span>Explanation (English)</span><textarea placeholder="Explain the correct answer..." value={adminForm.explanation} onChange={(e) => setAdminForm((f) => ({ ...f, explanation: e.target.value }))} /></label>
            <label className="field"><span>Explanation (हिंदी - optional)</span><textarea placeholder="सही उत्तर की व्याख्या हिंदी में लिखें..." value={adminForm.explanationHi} onChange={(e) => setAdminForm((f) => ({ ...f, explanationHi: e.target.value }))} /></label>
            <div className="field-grid"><label className="field"><span>Marks</span><input type="number" min="1" value={adminForm.marks} onChange={(e) => setAdminForm((f) => ({ ...f, marks: Number(e.target.value) }))} /></label><label className="field"><span>Negative marks</span><input type="number" min="0" value={adminForm.negativeMarks} onChange={(e) => setAdminForm((f) => ({ ...f, negativeMarks: Number(e.target.value) }))} /></label></div>
            <button className="btn btn-primary" disabled={busy} onClick={() => run(async () => { await post({ action: "adminQuestion", ...adminForm }); setAdminForm((f) => ({ ...f, id: "", text: "", textHi: "", options: ["", "", "", ""], optionsHi: ["", "", "", ""], explanation: "", explanationHi: "" })); await load(); setNotice("Question saved successfully"); })}>{adminForm.id ? "Save question" : "Add question"}</button>
          </div>
          <div className="card admin-table">
            <h2>Question bank <span>({data.admin?.questions.length})</span></h2>
            <div className="question-admin-list">
              {data.admin?.questions.slice(0, 40).map((q: Question) => (
                <div className="admin-question-row" key={q.id}>
                  <span className="tag neutral">{q.difficulty}</span>
                  <strong>{q.text}</strong>
                  <small>{data.exams.find((e) => e.id === q.examId)?.name} · {data.subjects.find((s) => s.id === q.subjectId)?.name}</small>
                  <div>
                    <button onClick={() => setAdminForm((f) => ({ ...f, id: q.id, examId: q.examId, subjectId: q.subjectId, topicId: q.topicId || "", text: q.text, textHi: q.textHi || "", options: q.options, optionsHi: q.optionsHi || ["", "", "", ""], correctAnswer: q.correctAnswers?.[0] ?? 0, explanation: q.explanation || "", explanationHi: q.explanationHi || "", difficulty: q.difficulty, marks: q.marks, negativeMarks: q.negativeMarks }))}><Pencil size={15} /> Edit</button>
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
