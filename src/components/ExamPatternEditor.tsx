"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, BookOpen, ChevronDown, ChevronRight, Plus, Trash2 } from "lucide-react";
import type { SyllabusSection } from "@/db/schema";
import {
  computeExamOverallTotals,
  computeStageTotals,
  formatSubjectMarksLabel,
  getSubjectCounts,
  parsePositiveNumber,
} from "@/lib/exam-pattern";

type Props = {
  value: SyllabusSection[];
  onChange: (next: SyllabusSection[]) => void;
  title?: string;
  helperText?: string;
  onImportFromExam?: () => void;
  importButtonLabel?: string;
};

export default function ExamPatternEditor({
  value,
  onChange,
  title = "Detailed Exam Pattern & Syllabus",
  helperText = "Define each stage/tier with total questions, total marks, duration, negative marking, and topic-by-topic syllabus.",
  onImportFromExam,
  importButtonLabel,
}: Props) {
  const [openStages, setOpenStages] = useState<Record<number, boolean>>({ 0: true });
  const stages = Array.isArray(value) ? value : [];
  const overall = computeExamOverallTotals(stages);

  const toggleStage = (idx: number) => {
    setOpenStages((prev) => ({ ...prev, [idx]: !(prev[idx] ?? idx === 0) }));
  };

  const addStage = () => {
    const nextIdx = stages.length;
    const next: SyllabusSection[] = [
      ...stages,
      {
        stageEn: `Tier-${nextIdx + 1} / Stage ${nextIdx + 1} Examination`,
        stageHi: `टियर-${nextIdx + 1} / चरण ${nextIdx + 1} परीक्षा`,
        modeEn: "Online CBT",
        modeHi: "ऑनलाइन CBT",
        durationEn: "60 Minutes",
        durationHi: "60 मिनट",
        negativeMarkingEn: "0.25 mark per wrong answer",
        negativeMarkingHi: "प्रत्येक गलत उत्तर पर 0.25 अंक की कटौती",
        totalQuestions: null,
        totalMarks: null,
        subjects: [
          {
            nameEn: "General Intelligence & Reasoning",
            nameHi: "सामान्य बुद्धिमत्ता एवं तर्कशक्ति",
            questionCount: 25,
            totalMarks: 50,
            marks: "50 Marks (25 Qs)",
            topicsEn: [],
            topicsHi: [],
          },
        ],
      },
    ];
    onChange(next);
    setOpenStages((prev) => ({ ...prev, [nextIdx]: true }));
  };

  const updateStage = (sIdx: number, patch: Partial<SyllabusSection>) => {
    onChange(stages.map((st, i) => (i === sIdx ? { ...st, ...patch } : st)));
  };

  const removeStage = (sIdx: number) => {
    onChange(stages.filter((_, i) => i !== sIdx));
  };

  const moveStage = (sIdx: number, dir: -1 | 1) => {
    const target = sIdx + dir;
    if (target < 0 || target >= stages.length) return;
    const next = [...stages];
    const [picked] = next.splice(sIdx, 1);
    next.splice(target, 0, picked);
    onChange(next);
    setOpenStages((prev) => ({ ...prev, [target]: true }));
  };

  const addSubject = (sIdx: number) => {
    const st = stages[sIdx];
    if (!st) return;
    updateStage(sIdx, {
      subjects: [
        ...(st.subjects ?? []),
        {
          nameEn: "",
          nameHi: "",
          questionCount: null,
          totalMarks: null,
          durationEn: "",
          marks: "",
          topicsEn: [],
          topicsHi: [],
        },
      ],
    });
  };

  const updateSubject = (
    sIdx: number,
    subIdx: number,
    patch: Partial<SyllabusSection["subjects"][number]>
  ) => {
    const st = stages[sIdx];
    if (!st) return;
    const nextSubjects = (st.subjects ?? []).map((sub, j) => {
      if (j !== subIdx) return sub;
      const merged = { ...sub, ...patch };
      const counts = getSubjectCounts(merged);
      const q = patch.questionCount !== undefined ? parsePositiveNumber(patch.questionCount) : counts.questionCount;
      const m = patch.totalMarks !== undefined ? parsePositiveNumber(patch.totalMarks) : counts.totalMarks;
      return {
        ...merged,
        questionCount: q,
        totalMarks: m,
        marks: formatSubjectMarksLabel(q, m, merged.marks),
      };
    });
    updateStage(sIdx, { subjects: nextSubjects });
  };

  const removeSubject = (sIdx: number, subIdx: number) => {
    const st = stages[sIdx];
    if (!st) return;
    updateStage(sIdx, {
      subjects: (st.subjects ?? []).filter((_, j) => j !== subIdx),
    });
  };

  return (
    <div className="pattern-editor">
      <div className="pattern-editor-head">
        <div>
          <strong>{title}</strong>
          <small>{helperText}</small>
        </div>
        <div className="pattern-editor-actions">
          {onImportFromExam && (
            <button type="button" className="btn btn-outline btn-sm" onClick={onImportFromExam}>
              <BookOpen size={13} /> {importButtonLabel || "Import Subjects & Topics"}
            </button>
          )}
          <button type="button" className="btn btn-outline btn-sm" onClick={addStage}>
            <Plus size={13} /> Add Stage / Paper
          </button>
        </div>
      </div>

      {stages.length > 0 && (
        <div className="pattern-summary-strip tabular-nums">
          <span>{stages.length} Stage{stages.length === 1 ? "" : "s"}</span>
          <span aria-hidden="true">·</span>
          <span>{overall.totalQuestions} Total Questions</span>
          <span aria-hidden="true">·</span>
          <span>{overall.totalMarks} Total Marks</span>
        </div>
      )}

      {stages.length === 0 ? (
        <div className="pattern-empty">
          <p>No exam stages or syllabus sections configured yet.</p>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={addStage}>
              <Plus size={13} /> Add First Exam Stage / Tier
            </button>
            {onImportFromExam && (
              <button type="button" className="btn btn-outline btn-sm" onClick={onImportFromExam}>
                <BookOpen size={13} /> {importButtonLabel || "Import Subjects & Topics"}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="pattern-stage-list">
          {stages.map((st, sIdx) => {
            const isOpen = openStages[sIdx] ?? (sIdx === 0);
            const totals = computeStageTotals(st);
            return (
              <div className="pattern-stage-card" key={sIdx}>
                <div className="pattern-stage-bar">
                  <button
                    type="button"
                    className="pattern-stage-toggle"
                    onClick={() => toggleStage(sIdx)}
                    aria-expanded={isOpen}
                  >
                    {isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                    <span className="pattern-stage-title">{st.stageEn || `Stage ${sIdx + 1}`}</span>
                    <span className="pattern-stage-meta tabular-nums">
                      {(st.subjects ?? []).length} sections
                      {totals.totalQuestions !== null ? ` · ${totals.totalQuestions} Qs` : ""}
                      {totals.totalMarks !== null ? ` · ${totals.totalMarks} Marks` : ""}
                    </span>
                  </button>
                  <div className="pattern-stage-controls">
                    <button
                      type="button"
                      className="icon-button"
                      title="Move stage up"
                      disabled={sIdx === 0}
                      onClick={() => moveStage(sIdx, -1)}
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      title="Move stage down"
                      disabled={sIdx === stages.length - 1}
                      onClick={() => moveStage(sIdx, 1)}
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      title="Remove stage"
                      style={{ color: "#e0787c" }}
                      onClick={() => removeStage(sIdx)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="pattern-stage-body">
                    <div className="field-grid">
                      <label className="field">
                        <span>Stage / Paper Title (EN)</span>
                        <input
                          placeholder="e.g. Tier-I Examination (Prelims)"
                          value={st.stageEn}
                          onChange={(e) => updateStage(sIdx, { stageEn: e.target.value })}
                        />
                      </label>
                      <label className="field">
                        <span>चरण / पेपर शीर्षक (हिंदी)</span>
                        <input
                          placeholder="जैसे: टियर-1 परीक्षा (प्रारंभिक)"
                          value={st.stageHi}
                          onChange={(e) => updateStage(sIdx, { stageHi: e.target.value })}
                        />
                      </label>
                    </div>

                    <div className="field-grid triple">
                      <label className="field">
                        <span>Exam Mode</span>
                        <input
                          placeholder="Online CBT / OMR"
                          value={st.modeEn ?? ""}
                          onChange={(e) => updateStage(sIdx, { modeEn: e.target.value, modeHi: e.target.value })}
                        />
                      </label>
                      <label className="field">
                        <span>Total Duration (EN)</span>
                        <input
                          placeholder="e.g. 60 Minutes"
                          value={st.durationEn ?? ""}
                          onChange={(e) => updateStage(sIdx, { durationEn: e.target.value })}
                        />
                      </label>
                      <label className="field">
                        <span>अवधि (हिंदी)</span>
                        <input
                          placeholder="जैसे: 60 मिनट"
                          value={st.durationHi ?? ""}
                          onChange={(e) => updateStage(sIdx, { durationHi: e.target.value })}
                        />
                      </label>
                    </div>

                    <div className="field-grid triple">
                      <label className="field">
                        <span>Negative Marking Rule</span>
                        <input
                          placeholder="e.g. 0.50 per wrong answer"
                          value={st.negativeMarkingEn ?? ""}
                          onChange={(e) =>
                            updateStage(sIdx, {
                              negativeMarkingEn: e.target.value,
                              negativeMarkingHi: st.negativeMarkingHi || e.target.value,
                            })
                          }
                        />
                      </label>
                      <label className="field">
                        <span>Total Questions (Auto if blank)</span>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          placeholder={totals.totalQuestions !== null ? `Auto: ${totals.totalQuestions}` : "e.g. 100"}
                          value={st.totalQuestions ?? ""}
                          onChange={(e) =>
                            updateStage(sIdx, {
                              totalQuestions: e.target.value === "" ? null : parsePositiveNumber(e.target.value),
                            })
                          }
                        />
                      </label>
                      <label className="field">
                        <span>Total Marks (Auto if blank)</span>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          placeholder={totals.totalMarks !== null ? `Auto: ${totals.totalMarks}` : "e.g. 200"}
                          value={st.totalMarks ?? ""}
                          onChange={(e) =>
                            updateStage(sIdx, {
                              totalMarks: e.target.value === "" ? null : parsePositiveNumber(e.target.value),
                            })
                          }
                        />
                      </label>
                    </div>

                    <div className="pattern-subjects-head">
                      <strong>Sections / Subjects ({(st.subjects ?? []).length})</strong>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => addSubject(sIdx)}>
                        <Plus size={13} /> Add Subject Section
                      </button>
                    </div>

                    {(st.subjects ?? []).length === 0 ? (
                      <p className="pattern-empty-inline">Add at least one subject section with question count, marks, and topics.</p>
                    ) : (
                      <div className="pattern-subjects-list">
                        {(st.subjects ?? []).map((sub, subIdx) => {
                          const counts = getSubjectCounts(sub);
                          return (
                            <div className="pattern-subject-row" key={subIdx}>
                              <div className="pattern-subject-bar">
                                <span className="tabular-nums">
                                  Section #{subIdx + 1} · {formatSubjectMarksLabel(counts.questionCount, counts.totalMarks, sub.marks) || "Enter Questions & Marks"}
                                </span>
                                <button
                                  type="button"
                                  className="text-action"
                                  style={{ color: "#e0787c" }}
                                  onClick={() => removeSubject(sIdx, subIdx)}
                                >
                                  <Trash2 size={12} /> Remove Section
                                </button>
                              </div>

                              <div className="field-grid">
                                <label className="field">
                                  <span>Subject / Section Name (EN)</span>
                                  <input
                                    placeholder="e.g. Quantitative Aptitude"
                                    value={sub.nameEn}
                                    onChange={(e) => updateSubject(sIdx, subIdx, { nameEn: e.target.value })}
                                  />
                                </label>
                                <label className="field">
                                  <span>विषय / खंड नाम (हिंदी)</span>
                                  <input
                                    placeholder="जैसे: संख्यात्मक योग्यता"
                                    value={sub.nameHi}
                                    onChange={(e) => updateSubject(sIdx, subIdx, { nameHi: e.target.value })}
                                  />
                                </label>
                              </div>

                              <div className="field-grid triple">
                                <label className="field">
                                  <span>No. of Questions</span>
                                  <input
                                    type="number"
                                    min={0}
                                    step="any"
                                    placeholder="e.g. 25"
                                    value={counts.questionCount ?? ""}
                                    onChange={(e) =>
                                      updateSubject(sIdx, subIdx, {
                                        questionCount: e.target.value === "" ? null : parsePositiveNumber(e.target.value),
                                      })
                                    }
                                  />
                                </label>
                                <label className="field">
                                  <span>Total Marks</span>
                                  <input
                                    type="number"
                                    min={0}
                                    step="any"
                                    placeholder="e.g. 50"
                                    value={counts.totalMarks ?? ""}
                                    onChange={(e) =>
                                      updateSubject(sIdx, subIdx, {
                                        totalMarks: e.target.value === "" ? null : parsePositiveNumber(e.target.value),
                                      })
                                    }
                                  />
                                </label>
                                <label className="field">
                                  <span>Section Time (Optional)</span>
                                  <input
                                    placeholder="e.g. 20 Min / Composite"
                                    value={sub.durationEn ?? ""}
                                    onChange={(e) => updateSubject(sIdx, subIdx, { durationEn: e.target.value })}
                                  />
                                </label>
                              </div>

                              <div className="field-grid">
                                <label className="field">
                                  <span>Detailed Syllabus Topics (EN · one topic/subtopic group per line)</span>
                                  <textarea
                                    rows={4}
                                    placeholder={"Number System: Divisibility, HCF & LCM, Remainder Theorem\nPercentage & Profit-Loss: Successive discount, Ratio applications\nGeometry & Mensuration: Triangles, Circles, 2D/3D volumes"}
                                    value={(sub.topicsEn ?? []).join("\n")}
                                    onChange={(e) =>
                                      updateSubject(sIdx, subIdx, {
                                        topicsEn: e.target.value.split("\n"),
                                      })
                                    }
                                  />
                                </label>
                                <label className="field">
                                  <span>विस्तृत सिलेबस विषय (हिंदी · प्रति पंक्ति एक विषय)</span>
                                  <textarea
                                    rows={4}
                                    placeholder={"संख्या पद्धति: विभाज्यता नियम, म.स. व ल.स.\nप्रतिशत एवं लाभ-हानि: क्रय-विक्रय अनुपात, बट्टा"}
                                    value={(sub.topicsHi ?? []).join("\n")}
                                    onChange={(e) =>
                                      updateSubject(sIdx, subIdx, {
                                        topicsHi: e.target.value.split("\n"),
                                      })
                                    }
                                  />
                                </label>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
