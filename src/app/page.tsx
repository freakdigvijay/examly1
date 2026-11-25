import ExamlyApp from "@/components/ExamlyApp";

export default function HomePage() {
  return (
    <>
      <article className="sr-only" aria-label="Examly platform overview">
        <h1>Examly — Government Exam Preparation and Online MCQ Practice Platform</h1>
        <p>
          Examly helps students prepare for SSC CGL, SSC CHSL, UPSC, IBPS PO, SBI PO, Railway RRB NTPC,
          State PSC, and other government and competitive examinations with customizable mock tests and topic-wise practice.
        </p>
        <p>
          Create personalized MCQ tests by examination, subject, topic, difficulty, question count, duration, and language.
          Practice single-correct and multiple-correct questions, review detailed explanations, bookmark important questions,
          and analyze performance with accuracy, score, time, and subject-wise insights.
        </p>
        <p>
          Students can track daily practice goals, study streaks, question history, and weak topics. Administrators can manage
          exam categories, subjects, topics, and the central question bank through a secure dashboard.
        </p>
      </article>
      <ExamlyApp />
    </>
  );
}
