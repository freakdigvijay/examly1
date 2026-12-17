"use client";

import type { SyllabusSection } from "@/db/schema";
import type { Lang } from "@/lib/i18n";
import { computeStageTotals, formatSubjectMarksLabel, getSubjectCounts } from "@/lib/exam-pattern";

export default function ExamPatternDisplay({
  sections,
  lang,
  bilingual = false,
}: {
  sections: SyllabusSection[];
  lang: Lang;
  bilingual?: boolean;
}) {
  if (!Array.isArray(sections) || sections.length === 0) return null;

  return (
    <div className="exam-pattern-stages">
      {sections.map((stage, i) => {
        const totals = computeStageTotals(stage);
        const hasSectionDuration = (stage.subjects ?? []).some((s) => Boolean(s.durationEn?.trim()));
        const metaParts: string[] = [];
        if (stage.modeEn) metaParts.push(lang === "hi" ? stage.modeHi || stage.modeEn : stage.modeEn);
        if (stage.durationEn) metaParts.push(lang === "hi" ? stage.durationHi || stage.durationEn : stage.durationEn);
        if (stage.negativeMarkingEn) {
          metaParts.push(
            lang === "hi"
              ? `नेगेटिव मार्किंग: ${stage.negativeMarkingHi || stage.negativeMarkingEn}`
              : `Negative Marking: ${stage.negativeMarkingEn}`
          );
        }

        const totalSummaryParts: string[] = [];
        if (totals.totalQuestions !== null) {
          totalSummaryParts.push(`${totals.totalQuestions} ${lang === "hi" ? "प्रश्न" : "Questions"}`);
        }
        if (totals.totalMarks !== null) {
          totalSummaryParts.push(`${totals.totalMarks} ${lang === "hi" ? "कुल अंक" : "Total Marks"}`);
        }

        return (
          <div className="syllabus-stage" key={i}>
            <div className="syllabus-stage-head">
              <div className="syllabus-stage-title-wrap">
                <strong>
                  {bilingual
                    ? `${stage.stageEn} · ${stage.stageHi}`
                    : lang === "hi"
                      ? stage.stageHi || stage.stageEn
                      : stage.stageEn}
                </strong>
                {metaParts.length > 0 && (
                  <small className="syllabus-stage-meta">{metaParts.join(" · ")}</small>
                )}
              </div>
              {totalSummaryParts.length > 0 && (
                <span className="syllabus-stage-totals tabular-nums">{totalSummaryParts.join(" · ")}</span>
              )}
            </div>

            {(stage.subjects ?? []).length > 0 && (
              <>
                <div className="table-scroll">
                  <table className="vacancy-table pattern-table tabular-nums">
                    <thead>
                      <tr>
                        <th>{lang === "hi" ? "विषय / खंड" : "Subject / Section"}</th>
                        <th className="num-col">{lang === "hi" ? "प्रश्नों की संख्या" : "No. of Questions"}</th>
                        <th className="num-col">{lang === "hi" ? "कुल अंक" : "Total Marks"}</th>
                        {hasSectionDuration && (
                          <th className="num-col">{lang === "hi" ? "अवधि" : "Duration"}</th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {stage.subjects.map((sub, j) => {
                        const counts = getSubjectCounts(sub);
                        return (
                          <tr key={j}>
                            <td data-label={lang === "hi" ? "विषय / खंड" : "Subject / Section"}>
                              <strong>
                                {bilingual
                                  ? `${sub.nameEn} / ${sub.nameHi}`
                                  : lang === "hi"
                                    ? sub.nameHi || sub.nameEn
                                    : sub.nameEn}
                              </strong>
                            </td>
                            <td className="num-col" data-label={lang === "hi" ? "प्रश्नों की संख्या" : "No. of Questions"}>
                              {counts.questionCount !== null ? counts.questionCount : "—"}
                            </td>
                            <td className="num-col" data-label={lang === "hi" ? "कुल अंक" : "Total Marks"}>
                              {counts.totalMarks !== null ? counts.totalMarks : sub.marks || "—"}
                            </td>
                            {hasSectionDuration && (
                              <td className="num-col" data-label={lang === "hi" ? "अवधि" : "Duration"}>
                                {sub.durationEn || "Composite"}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                    {(totals.totalQuestions !== null || totals.totalMarks !== null) && (
                      <tfoot>
                        <tr className="pattern-total-row">
                          <td>{lang === "hi" ? "कुल योग (Total)" : "Total"}</td>
                          <td className="num-col">
                            {totals.totalQuestions !== null ? `${totals.totalQuestions} Qs` : "—"}
                          </td>
                          <td className="num-col">
                            {totals.totalMarks !== null ? `${totals.totalMarks} Marks` : "—"}
                          </td>
                          {hasSectionDuration && (
                            <td className="num-col">
                              {(lang === "hi" ? stage.durationHi || stage.durationEn : stage.durationEn) || "—"}
                            </td>
                          )}
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>

                <div className="syllabus-subjects">
                  {stage.subjects.map((sub, j) => {
                    const counts = getSubjectCounts(sub);
                    const badgeLabel =
                      formatSubjectMarksLabel(counts.questionCount, counts.totalMarks, sub.marks) ||
                      (lang === "hi" ? "सिलेबस" : "Syllabus");
                    return (
                      <div className="syllabus-subject" key={j}>
                        <div className="syllabus-subject-top">
                          <strong>
                            {bilingual
                              ? `${sub.nameEn} / ${sub.nameHi}`
                              : lang === "hi"
                                ? sub.nameHi || sub.nameEn
                                : sub.nameEn}
                          </strong>
                          <span className="syllabus-subject-counts tabular-nums">{badgeLabel}</span>
                        </div>
                        {sub.topicsEn.length > 0 ? (
                          <ul className="syllabus-topics">
                            {sub.topicsEn.map((topicEn, k) => (
                              <li key={k}>
                                {bilingual
                                  ? `${topicEn}${sub.topicsHi?.[k] && sub.topicsHi[k] !== topicEn ? ` (${sub.topicsHi[k]})` : ""}`
                                  : lang === "hi"
                                    ? sub.topicsHi?.[k] || topicEn
                                    : topicEn}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="syllabus-topics-empty">
                            {lang === "hi"
                              ? "आधिकारिक परीक्षा स्तर के अनुसार सभी प्रमुख विषय।"
                              : "Covers core topics as per official exam standard."}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
