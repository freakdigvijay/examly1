import { db } from "@/db";
import { exams, subjects, topics, questions, users, attempts } from "@/db/schema";
import { hashPassword } from "@/lib/auth";

const catalog = [
  { name: "SSC CGL", category: "SSC Exams", icon: "layers", color: "blue", description: "Combined Graduate Level examination", subjects: ["Quantitative Aptitude", "General Intelligence", "English Language", "General Awareness"] },
  { name: "SSC CHSL", category: "SSC Exams", icon: "file", color: "purple", description: "Combined Higher Secondary Level", subjects: ["Quantitative Aptitude", "General Intelligence", "English Language", "General Awareness"] },
  { name: "UPSC CSE", category: "Civil Services", icon: "landmark", color: "orange", description: "Civil Services Examination", subjects: ["General Awareness", "General Intelligence", "English Language"] },
  { name: "IBPS PO", category: "Banking Exams", icon: "building", color: "teal", description: "Probationary Officer examination", subjects: ["Quantitative Aptitude", "General Intelligence", "English Language", "Banking Awareness"] },
  { name: "Railway RRB NTPC", category: "Railway Exams", icon: "train", color: "rose", description: "Non-Technical Popular Categories", subjects: ["Quantitative Aptitude", "General Intelligence", "General Awareness"] },
  { name: "SBI PO", category: "Banking Exams", icon: "building", color: "indigo", description: "State Bank Probationary Officer", subjects: ["Quantitative Aptitude", "General Intelligence", "English Language", "Banking Awareness"] },
  { name: "State PSC", category: "Civil Services", icon: "landmark", color: "green", description: "State Public Service Commission", subjects: ["General Awareness", "General Intelligence", "English Language"] },
  { name: "Police Recruitment", category: "Other Exams", icon: "shield", color: "blue", description: "Police constable and officer recruitment", subjects: ["Quantitative Aptitude", "General Intelligence", "General Awareness"] },
];

type Q = { topic: string; text: string; options: string[]; answer: number; explanation: string; difficulty?: string; year?: number };
const bank: Record<string, Q[]> = {
  "Quantitative Aptitude": [
    { topic: "Percentage", text: "If 25% of a number is 80, what is the number?", options: ["240", "300", "320", "400"], answer: 2, explanation: "Let the number be x. 25% of x = 80, so x = 80 × 100 / 25 = 320.", difficulty: "Easy" },
    { topic: "Percentage", text: "A price increases by 20% and then decreases by 20%. What is the net percentage change?", options: ["No change", "4% decrease", "4% increase", "2% decrease"], answer: 1, explanation: "Starting at 100, after a 20% increase it becomes 120. A 20% decrease gives 96, a net 4% decrease.", difficulty: "Medium" },
    { topic: "Profit & Loss", text: "A shopkeeper buys an item for ₹800 and sells it for ₹920. What is the profit percentage?", options: ["12%", "15%", "18%", "20%"], answer: 1, explanation: "Profit = 920 − 800 = 120. Profit percentage = (120 / 800) × 100 = 15%." },
    { topic: "Ratio & Proportion", text: "The ratio of boys to girls in a class is 3:2. If there are 30 boys, how many girls are there?", options: ["15", "20", "25", "45"], answer: 1, explanation: "3 parts represent 30 boys, so 1 part is 10. Girls = 2 × 10 = 20.", difficulty: "Easy" },
    { topic: "Time & Work", text: "A can finish a work in 12 days and B in 18 days. How many days will they take together?", options: ["6 days", "7.2 days", "8 days", "9 days"], answer: 1, explanation: "Combined rate = 1/12 + 1/18 = 5/36 per day. Time = 36/5 = 7.2 days.", difficulty: "Hard" },
    { topic: "Simple Interest", text: "Find the simple interest on ₹5,000 at 8% per annum for 3 years.", options: ["₹1,000", "₹1,200", "₹1,400", "₹1,500"], answer: 1, explanation: "Simple interest = (P × R × T) / 100 = (5000 × 8 × 3) / 100 = ₹1,200." },
    { topic: "Average", text: "The average of 12, 18, 24, and 30 is:", options: ["19", "20", "21", "22"], answer: 2, explanation: "Sum = 84. Average = 84 / 4 = 21.", difficulty: "Easy" },
    { topic: "Number System", text: "What is the least common multiple of 12 and 18?", options: ["24", "30", "36", "72"], answer: 2, explanation: "12 = 2² × 3 and 18 = 2 × 3². LCM = 2² × 3² = 36." },
  ],
  "General Intelligence": [
    { topic: "Series", text: "Find the next number in the series: 2, 6, 12, 20, 30, ?", options: ["36", "40", "42", "44"], answer: 2, explanation: "The differences are 4, 6, 8, 10, then 12. Thus 30 + 12 = 42." },
    { topic: "Analogy", text: "Book is to Reading as Fork is to:", options: ["Drawing", "Writing", "Eating", "Cooking"], answer: 2, explanation: "A book is used for reading; a fork is used for eating.", difficulty: "Easy" },
    { topic: "Coding-Decoding", text: "If CAT is coded as DBU, how is DOG coded?", options: ["EPH", "EOG", "DPH", "FPH"], answer: 0, explanation: "Each letter is shifted one place forward: D→E, O→P, G→H." },
    { topic: "Series", text: "Which letter comes next: A, C, F, J, O, ?", options: ["S", "T", "U", "V"], answer: 2, explanation: "Letter positions increase by 2, 3, 4, 5, and then 6. O (15) + 6 = U (21).", difficulty: "Hard" },
    { topic: "Direction Sense", text: "A person walks 5 km north, then 3 km east. In which direction is the person from the starting point?", options: ["North-West", "North-East", "South-East", "South-West"], answer: 1, explanation: "The final position is north and east of the starting point, i.e., North-East." },
    { topic: "Blood Relations", text: "A is the brother of B. B is the mother of C. How is A related to C?", options: ["Father", "Uncle", "Brother", "Grandfather"], answer: 1, explanation: "The brother of one's mother is one's maternal uncle." },
  ],
  "English Language": [
    { topic: "Vocabulary", text: "Choose the word most similar in meaning to 'ABUNDANT'.", options: ["Scarce", "Plentiful", "Limited", "Rare"], answer: 1, explanation: "Abundant means existing in large quantities; plentiful is its synonym.", difficulty: "Easy" },
    { topic: "Grammar", text: "Choose the grammatically correct sentence.", options: ["She don't like coffee.", "She doesn't likes coffee.", "She doesn't like coffee.", "She not like coffee."], answer: 2, explanation: "The third-person singular negative uses 'doesn't' followed by the base form 'like'." },
    { topic: "Vocabulary", text: "Select the antonym of 'BENEVOLENT'.", options: ["Kind", "Generous", "Malevolent", "Helpful"], answer: 2, explanation: "Benevolent means kind and well-meaning; malevolent means wishing harm." },
    { topic: "Fill in the Blanks", text: "She has been working here _____ 2019.", options: ["for", "since", "from", "by"], answer: 1, explanation: "Use 'since' with a specific starting point in time, such as 2019.", difficulty: "Easy" },
    { topic: "Idioms", text: "What does the idiom 'break the ice' mean?", options: ["To shatter something", "To start a conversation", "To feel cold", "To end a friendship"], answer: 1, explanation: "To break the ice is to ease tension and initiate a conversation." },
    { topic: "Grammar", text: "Identify the correctly spelled word.", options: ["Accomodation", "Accommodation", "Acommodation", "Accommondation"], answer: 1, explanation: "Accommodation is spelled with double 'c' and double 'm'." },
  ],
  "General Awareness": [
    { topic: "Indian Polity", text: "Which article of the Indian Constitution guarantees equality before the law?", options: ["Article 14", "Article 19", "Article 21", "Article 32"], answer: 0, explanation: "Article 14 guarantees equality before the law and equal protection of the laws." },
    { topic: "Geography", text: "Which is the longest river entirely within India?", options: ["Ganga", "Godavari", "Krishna", "Narmada"], answer: 1, explanation: "The Godavari is the longest river flowing entirely within India." },
    { topic: "History", text: "Who founded the Mauryan Empire?", options: ["Ashoka", "Bindusara", "Chandragupta Maurya", "Harsha"], answer: 2, explanation: "Chandragupta Maurya founded the Mauryan Empire around 322 BCE." },
    { topic: "Science", text: "What is the chemical symbol for potassium?", options: ["P", "Pt", "K", "Po"], answer: 2, explanation: "Potassium has the chemical symbol K, from the Latin word kalium.", difficulty: "Easy" },
    { topic: "Indian Polity", text: "The Directive Principles of State Policy are found in which part of the Constitution?", options: ["Part II", "Part III", "Part IV", "Part V"], answer: 2, explanation: "Directive Principles of State Policy are contained in Part IV of the Indian Constitution.", difficulty: "Hard" },
    { topic: "Geography", text: "The Tropic of Cancer passes through how many Indian states?", options: ["6", "7", "8", "9"], answer: 2, explanation: "The Tropic of Cancer passes through eight Indian states." },
  ],
  "Banking Awareness": [
    { topic: "Banking Basics", text: "What does RBI stand for?", options: ["Regional Bank of India", "Reserve Bank of India", "Rural Bank of India", "Revenue Bank of India"], answer: 1, explanation: "RBI stands for Reserve Bank of India, the country's central bank.", difficulty: "Easy" },
    { topic: "Banking Basics", text: "What is the full form of CRR in banking?", options: ["Cash Reserve Ratio", "Credit Reserve Rate", "Capital Return Ratio", "Cash Return Rate"], answer: 0, explanation: "CRR stands for Cash Reserve Ratio, the share of deposits banks must keep with RBI." },
    { topic: "Financial Terms", text: "Which institution regulates the securities market in India?", options: ["RBI", "SEBI", "NABARD", "IRDAI"], answer: 1, explanation: "The Securities and Exchange Board of India (SEBI) regulates the securities market." },
    { topic: "Financial Terms", text: "What is the maximum amount insured per depositor under DICGC?", options: ["₹1 lakh", "₹2 lakh", "₹5 lakh", "₹10 lakh"], answer: 2, explanation: "DICGC insures eligible bank deposits up to ₹5 lakh per depositor per bank." },
  ],
};

let pending: Promise<void> | null = null;
export function ensureSeed() {
  if (!pending) pending = seed().catch(e => { pending = null; throw e; });
  return pending;
}
async function seed() {
  const existing = await db.select({ id: exams.id }).from(exams).limit(1);
  if (existing.length) return;
  const demo = (await db.insert(users).values({ name: "Alex Morgan", email: "demo@examly.com", mobile: "9999999999", passwordHash: hashPassword("Demo@123") }).returning())[0];
  await db.insert(users).values({ name: "Platform Admin", email: "admin@examly.com", mobile: "9000000000", passwordHash: hashPassword("Admin@123"), role: "admin" });
  let firstExamId = ""; const sampleIds: string[] = [];
  for (const item of catalog) {
    const exam = (await db.insert(exams).values({ name: item.name, category: item.category, icon: item.icon, color: item.color, description: item.description }).returning())[0];
    if (!firstExamId) firstExamId = exam.id;
    for (const subjectName of item.subjects) {
      const subject = (await db.insert(subjects).values({ examId: exam.id, name: subjectName }).returning())[0];
      const topicMap = new Map<string, string>();
      for (const q of bank[subjectName]) {
        if (!topicMap.has(q.topic)) {
          const topic = (await db.insert(topics).values({ subjectId: subject.id, name: q.topic }).returning())[0];
          topicMap.set(q.topic, topic.id);
        }
        const inserted = (await db.insert(questions).values({ examId: exam.id, subjectId: subject.id, topicId: topicMap.get(q.topic), text: q.text, options: q.options, correctAnswers: [q.answer], explanation: q.explanation, difficulty: q.difficulty ?? "Medium", year: q.year, source: "Examly curated practice", tags: [q.topic] }).returning())[0];
        if (item.name === "SSC CGL") sampleIds.push(inserted.id);
      }
    }
  }
  for (let i = 0; i < 7; i++) {
    const ids = sampleIds.slice(i, i + 10);
    const date = new Date(Date.now() - i * 86400000);
    await db.insert(attempts).values({ userId: demo.id, examId: firstExamId, title: i % 2 ? "SSC CGL Topic Practice" : "SSC CGL Mock Test", mode: i % 2 ? "practice" : "mock", status: "completed", questionIds: ids, responses: {}, duration: 30, score: 6 + (i % 4), maxScore: 10, correct: 6 + (i % 4), incorrect: 4 - (i % 4), timeSpent: 820 + i * 95, startedAt: date, completedAt: date });
  }
}
