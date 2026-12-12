import { cache } from "react";
import { getQuestionBankStats } from "@/lib/data-service";
import { getStaticCatalog, getStaticUpdates, slugify } from "@/lib/static-data";
import { getCachedMockTests } from "@/lib/workspace";

export const RAJASTHAN_HUB_SLUG = "rajasthan-free-mock-test";

export const STATE_PSC_EXAM_ID = "11111111-1111-4111-8111-000000000007";
export const POLICE_EXAM_ID = "11111111-1111-4111-8111-000000000008";

export interface RajasthanGkSampleQa {
  questionEn: string;
  questionHi: string;
  answerEn: string;
  answerHi: string;
  explanationEn: string;
  explanationHi: string;
}

export interface RajasthanSeoConfig {
  slug: string;
  isHub?: boolean;
  shortLabel: string;
  breadcrumbLabel: string;
  seoTitle: string;
  metaDescription: string;
  h1: string;
  h1Hi: string;
  eyebrow: string;
  keywords: string[];
  primaryKeyword: string;
  examIds: string[];
  preferredPracticeLang: "Bilingual" | "Hindi" | "English";
  preferredSubjectNames: string[];
  matchRegex: RegExp;
  introEn: string[];
  introHi: string[];
  hindiSectionTitle: string;
  hindiParagraph: string;
  examHighlights: Array<{ label: string; value: string }>;
  pyqFocusTopics: Array<{ title: string; detail: string }>;
  sampleQas: RajasthanGkSampleQa[];
  faqs: Array<{ question: string; answer: string }>;
  relatedSlugs: string[];
}

export const RAJASTHAN_GK_SAMPLE_QAS: RajasthanGkSampleQa[] = [
  {
    questionEn: "Which mountain range divides Rajasthan into the western Thar Desert and the eastern fertile plains?",
    questionHi: "कौन-सी पर्वत श्रृंखला राजस्थान को पश्चिमी थार मरुस्थल और पूर्वी उपजाऊ मैदानों में विभाजित करती है?",
    answerEn: "Aravalli Range",
    answerHi: "अरावली पर्वतमाला",
    explanationEn:
      "The Aravalli Range runs southwest to northeast across Rajasthan, acting as a climatic and physiographic divide with Guru Shikhar (1,722 m) in Mount Abu as its highest peak.",
    explanationHi:
      "अरावली पर्वतमाला राजस्थान में दक्षिण-पश्चिम से उत्तर-पूर्व की ओर फैली है; माउंट आबू स्थित गुरु शिखर (1,722 मी.) इसकी सर्वोच्च चोटी है।",
  },
  {
    questionEn: "Under which Article of the Indian Constitution is the Rajasthan Legislative Assembly (Vidhan Sabha) constituted?",
    questionHi: "भारतीय संविधान के किस अनुच्छेद के अंतर्गत राजस्थान विधानसभा का गठन किया जाता है?",
    answerEn: "Article 170",
    answerHi: "अनुच्छेद 170",
    explanationEn:
      "Article 170 specifies the composition of State Legislative Assemblies (minimum 60, maximum 500 members). Rajasthan Vidhan Sabha comprises 200 elected constituencies.",
    explanationHi:
      "अनुच्छेद 170 राज्यों की विधानसभाओं की संरचना निर्धारित करता है; राजस्थान विधानसभा में 200 निर्वाचित सीटें हैं।",
  },
  {
    questionEn: "Where is the Rajasthan High Court principal seat located, and where is its bench?",
    questionHi: "राजस्थान उच्च न्यायालय की मुख्य पीठ तथा खंडपीठ कहाँ स्थित हैं?",
    answerEn: "Principal seat in Jodhpur; Bench in Jaipur",
    answerHi: "मुख्य पीठ जोधपुर में तथा खंडपीठ जयपुर में स्थित है",
    explanationEn:
      "Established in 1949 under the Rajasthan High Court Ordinance, the principal seat functions at Jodhpur while a permanent bench sits at Jaipur.",
    explanationHi:
      "1949 में स्थापित राजस्थान उच्च न्यायालय की मुख्य पीठ जोधपुर में कार्यरत है तथा स्थायी खंडपीठ जयपुर में है।",
  },
  {
    questionEn: "Which river is known as the 'Van Ki Asha' (Hope of the Forest) in Rajasthan geography?",
    questionHi: "राजस्थान के भूगोल में किस नदी को 'वन की आशा' के नाम से जाना जाता है?",
    answerEn: "Banas River",
    answerHi: "बनास नदी",
    explanationEn:
      "Originating in the Khamnor Hills of Rajsamand district, the Banas River flows entirely within Rajasthan before joining the Chambal River near Rameshwar Ghat.",
    explanationHi:
      "राजसमंद की खमनौर पहाड़ियों से निकलने वाली बनास नदी पूर्णतः राजस्थान में प्रवाहित होकर चंबल नदी में मिलती है।",
  },
  {
    questionEn: "Who founded the historic fort of Chittorgarh according to traditional historical chronicles?",
    questionHi: "ऐतिहासिक परंपरा के अनुसार चित्तौड़गढ़ दुर्ग की नींव किसने रखी थी?",
    answerEn: "Chitrangada Mori (Maurya ruler)",
    answerHi: "चित्रांगद मौर्य",
    explanationEn:
      "Built on a high hill plateau overlooking the Gambhiri and Berach rivers, Chittorgarh is a UNESCO World Heritage hill fort originally attributed to Chitrangada Mori.",
    explanationHi:
      "गंभीरी और बेड़च नदियों के संगम के पास स्थित चित्तौड़गढ़ दुर्ग की स्थापना चित्रांगद मौर्य द्वारा मानी जाती है।",
  },
];

export const RAJASTHAN_EXAM_CONFIGS: RajasthanSeoConfig[] = [
  {
    slug: RAJASTHAN_HUB_SLUG,
    isHub: true,
    shortLabel: "Rajasthan Mock Tests Hub",
    breadcrumbLabel: "Rajasthan Free Mock Test",
    seoTitle: "Rajasthan Free Mock Test 2026 – Online GK & Govt Exam Tests",
    metaDescription:
      "Attempt free Rajasthan online mock tests for CET, Patwari, Rajasthan Police, RAS, REET and other government exams. Practice Rajasthan GK questions with answers and explanations.",
    h1: "Rajasthan Free Online Mock Test for Government Exams",
    h1Hi: "राजस्थान सरकारी परीक्षाओं के लिए फ्री ऑनलाइन मॉक टेस्ट",
    eyebrow: "RAJASTHAN GOVT EXAM PREPARATION HUB",
    primaryKeyword: "Rajasthan Free Mock Test",
    keywords: [
      "Rajasthan Free Mock Test",
      "Rajasthan GK Online Test",
      "Rajasthan Government Exam Mock Test",
      "Rajasthan Free Online Test",
      "Rajasthan GK Free Mock Test",
      "Rajasthan Competitive Exam Mock Test",
      "Rajasthan GK Quiz in Hindi",
      "Rajasthan Online Practice Test",
      "Rajasthan Previous Year Question Paper",
      "Rajasthan Government Exam Preparation",
      "राजस्थान जीके मॉक टेस्ट",
      "राजस्थान सामान्य ज्ञान ऑनलाइन टेस्ट",
    ],
    examIds: [STATE_PSC_EXAM_ID, POLICE_EXAM_ID],
    preferredPracticeLang: "Bilingual",
    preferredSubjectNames: ["General Awareness", "General Intelligence", "English Language", "Quantitative Aptitude"],
    matchRegex: /rajasthan|rsmssb|rpsc|ras|cet|reet|patwari|vdo|ldc|police|si\b|gk/i,
    introEn: [
      "Preparing for Rajasthan government recruitment exams conducted by RPSC, RSSB (RSMSSB), and Rajasthan Police requires consistent timed practice in both Hindi and English. AllIndiamocktest provides free Rajasthan online mock tests connected directly to our bilingual Practice Zone so aspirants can drill Rajasthan GK, Polity, History, Reasoning, Mathematics, and Current Affairs with real negative marking and detailed solutions.",
      "Whether you are targeting Rajasthan CET (Graduation & 10+2), Patwari, Village Development Officer (VDO), LDC, Police Constable, Sub-Inspector (SI), RAS Prelims, or REET, every practice flow below launches real published mock tests or State PSC & Police question tracks without registration barriers or paywalls.",
    ],
    introHi: [
      "राजस्थान लोक सेवा आयोग (RPSC), राजस्थान कर्मचारी चयन बोर्ड (RSSB/RSMSSB) और राजस्थान पुलिस की आगामी भर्तियों में सफलता के लिए नियमित अभ्यास आवश्यक है। यहाँ आप हिंदी और अंग्रेजी दोनों माध्यमों में राजस्थान सामान्य ज्ञान, इतिहास, भूगोल, राजव्यवस्था और रीजनिंग के नि:शुल्क ऑनलाइन टेस्ट दे सकते हैं।",
    ],
    hindiSectionTitle: "राजस्थान जीके मॉक टेस्ट और प्रतियोगी परीक्षा अभ्यास (Hindi Medium)",
    hindiParagraph:
      "राजस्थान प्रतियोगी परीक्षा मॉक टेस्ट श्रृंखला के अंतर्गत छात्र राजस्थान सामान्य ज्ञान ऑनलाइन टेस्ट, राजस्थान फ्री ऑनलाइन टेस्ट और राजस्थान जीके प्रश्न उत्तर का अभ्यास कर सकते हैं। नियमित राजस्थान सामान्य ज्ञान क्विज हल करने से RPSC और RSSB की परीक्षाओं में समय प्रबंधन, सटीकता तथा नकारात्मक अंकन (Negative Marking) पर मजबूत पकड़ बनती है।",
    examHighlights: [
      { label: "Boards Covered", value: "RPSC, RSSB (RSMSSB), Rajasthan Police & RBSE" },
      { label: "Languages", value: "Bilingual (Hindi & English) with Explanations" },
      { label: "Cost", value: "100% Free Practice & Timed Mock Access" },
      { label: "Focus Areas", value: "Rajasthan GK, Polity, Reasoning, Hindi & Maths" },
    ],
    pyqFocusTopics: [
      {
        title: "Rajasthan History, Art & Heritage",
        detail: "Indus sites (Kalibangan, Ahar), Rajput dynasties, forts, folk dances, fairs, and saints.",
      },
      {
        title: "Rajasthan Geography & Economy",
        detail: "Thar desert & Aravalli physiography, drainage systems, mineral belts, agriculture & state budget schemes.",
      },
      {
        title: "Polity & Panchayati Raj",
        detail: "Governor powers, Rajasthan Vidhan Sabha, High Court, RPSC, State Finance Commission & 73rd/74th Amendments.",
      },
      {
        title: "Previous Year Paper Strategy",
        detail: "Attempt mixed timed sets with 1/3rd or 1/4th negative marking to mirror actual RPSC & RSSB OMR/CBT papers.",
      },
    ],
    sampleQas: RAJASTHAN_GK_SAMPLE_QAS,
    faqs: [
      {
        question: "Are Rajasthan government exam mock tests really free on AllIndiamocktest?",
        answer:
          "Yes. You can launch Rajasthan State PSC, Police Recruitment, General Awareness, and timed custom practice tests completely free with full answer keys and explanations.",
      },
      {
        question: "Can I attempt Rajasthan GK mock tests in Hindi?",
        answer:
          "Yes. Our Practice Zone supports Bilingual (Hindi & English), Hindi-only, and English-only modes so Hindi medium aspirants can read questions and explanations comfortably.",
      },
      {
        question: "Which Rajasthan exams are covered on this platform?",
        answer:
          "You will find dedicated preparation hubs and mapped test tracks for Rajasthan GK, CET (10+2 & Graduation), Patwari, Rajasthan Police Constable, RAS, REET, LDC, VDO, and SI.",
      },
      {
        question: "How can I practice Rajasthan previous year question patterns?",
        answer:
          "Use the Start Free Test buttons on this page to open the State PSC or Police Recruitment test configurator, select difficulty, timer duration, and negative marking matching RPSC/RSSB papers.",
      },
    ],
    relatedSlugs: [
      "rajasthan-gk-online-test",
      "rajasthan-cet-free-mock-test",
      "rajasthan-patwari-mock-test",
      "rajasthan-police-mock-test",
      "ras-free-mock-test",
      "reet-free-mock-test",
      "rajasthan-ldc-mock-test",
      "rajasthan-vdo-mock-test",
      "rajasthan-si-mock-test",
      "rajasthan-gk-quiz-in-hindi",
    ],
  },
  {
    slug: "rajasthan-gk-online-test",
    shortLabel: "Rajasthan GK Mock Test",
    breadcrumbLabel: "Rajasthan GK Online Test",
    seoTitle: "Rajasthan GK Online Test Free – History, Geography & Polity Quiz",
    metaDescription:
      "Attempt free Rajasthan GK online test with bilingual answers and explanations. Practice Rajasthan history, geography, art, culture, and polity questions for RPSC & RSSB exams.",
    h1: "Rajasthan GK Online Test – Free Practice Questions & Explanations",
    h1Hi: "राजस्थान जीके ऑनलाइन टेस्ट – इतिहास, भूगोल एवं राजव्यवस्था अभ्यास",
    eyebrow: "RAJASTHAN GENERAL KNOWLEDGE SERIES",
    primaryKeyword: "Rajasthan GK Online Test",
    keywords: [
      "Rajasthan GK Online Test",
      "Rajasthan GK Free Mock Test",
      "Rajasthan GK questions with answers",
      "राजस्थान जीके मॉक टेस्ट",
      "राजस्थान सामान्य ज्ञान ऑनलाइन टेस्ट",
    ],
    examIds: [STATE_PSC_EXAM_ID, POLICE_EXAM_ID],
    preferredPracticeLang: "Bilingual",
    preferredSubjectNames: ["General Awareness"],
    matchRegex: /rajasthan.*gk|state gk|general awareness|gk quiz/i,
    introEn: [
      "Rajasthan General Knowledge carries 30% to 50% weightage across almost every RPSC, RSSB, and State Police recruitment test. Consistent drilling of Rajasthan History, Heritage, Rivers, Districts, Mineral Zones, and State Governance prevents careless factual errors under exam pressure.",
      "Launch bilingual General Awareness mock sessions below or review high-yield Rajasthan GK Q&As before starting your timed practice set.",
    ],
    introHi: [
      "राजस्थान की लगभग सभी सरकारी परीक्षाओं में राजस्थान सामान्य ज्ञान से सर्वाधिक प्रश्न पूछे जाते हैं। इस पेज पर आप राजस्थान जीके मॉक टेस्ट और राजस्थान सामान्य ज्ञान ऑनलाइन टेस्ट द्वारा अपनी तैयारी का आकलन कर सकते हैं।",
    ],
    hindiSectionTitle: "राजस्थान सामान्य ज्ञान ऑनलाइन टेस्ट एवं महत्वपूर्ण प्रश्नोत्तर",
    hindiParagraph:
      "राजस्थान जीके प्रश्न उत्तर का नियमित अभ्यास करने से मेवाड़-मारवाड़ इतिहास, अरावली पर्वतमाला, राजस्थान की प्रमुख नदियाँ, लोक देवता तथा पंचायती राज व्यवस्था जैसे अध्याय पूरी तरह तैयार हो जाते हैं।",
    examHighlights: [
      { label: "Core Subjects", value: "Rajasthan History, Art & Culture, Geography & Polity" },
      { label: "Question Format", value: "Objective MCQ (Bilingual Hindi & English)" },
      { label: "Connected Track", value: "State PSC & Police General Awareness Pool" },
      { label: "Review Feature", value: "Instant Scorecard & Concept Explanations" },
    ],
    pyqFocusTopics: [
      { title: "Forts, Palaces & Painting Schools", detail: "Mewar, Marwar, Hadoti, Dhundhar styles & UNESCO hill forts." },
      { title: "Drainage & Conservation Reserves", detail: "Chambal, Banas, Luni basins, national parks & Ramsar wetlands." },
    ],
    sampleQas: RAJASTHAN_GK_SAMPLE_QAS,
    faqs: [
      {
        question: "What topics are included in the Rajasthan GK Online Test?",
        answer:
          "Questions cover Rajasthan History, Art & Culture, Physical & Economic Geography, State Polity, Administrative Divisions, and Current Developments.",
      },
      {
        question: "Are explanations provided after submitting the Rajasthan GK test?",
        answer:
          "Yes, every submitted test reveals the full solution sheet with correct option highlighting and bilingual explanations.",
      },
    ],
    relatedSlugs: [
      "rajasthan-gk-quiz-in-hindi",
      "rajasthan-cet-free-mock-test",
      "ras-free-mock-test",
      "rajasthan-patwari-mock-test",
    ],
  },
  {
    slug: "rajasthan-cet-free-mock-test",
    shortLabel: "Rajasthan CET Mock Test",
    breadcrumbLabel: "Rajasthan CET Free Mock Test",
    seoTitle: "Rajasthan CET Free Mock Test 2026 – 10+2 & Graduate Level Online Test",
    metaDescription:
      "Practice free Rajasthan CET (Graduation & 12th Level) online mock tests as per RSSB exam pattern. Solve bilingual MCQs on Rajasthan GK, Reasoning, Maths & Hindi.",
    h1: "Rajasthan CET Free Mock Test (Graduation & 10+2 Level)",
    h1Hi: "राजस्थान सीईटी (CET) फ्री मॉक टेस्ट – स्नातक एवं 12वीं स्तर",
    eyebrow: "RSSB COMMON ELIGIBILITY TEST",
    primaryKeyword: "Rajasthan CET Free Mock Test",
    keywords: [
      "Rajasthan CET Free Mock Test",
      "Rajasthan CET 10+2 mock test",
      "Rajasthan CET Graduation level test",
      "राजस्थान फ्री ऑनलाइन टेस्ट",
    ],
    examIds: [STATE_PSC_EXAM_ID],
    preferredPracticeLang: "Bilingual",
    preferredSubjectNames: ["General Awareness", "General Intelligence", "English Language"],
    matchRegex: /\bcet\b|common eligibility|state psc|rajasthan/i,
    introEn: [
      "The Rajasthan Common Eligibility Test (CET) conducted by RSSB is mandatory for major state vacancies including Patwari, Junior Accountant, Hostel Superintendent, LDC, and Forest Guard. High CET scores directly determine shortlisting for mains examinations.",
      "Practice full-length and subject-wise mock sessions aligned with the 150-question, 300-mark RSSB CET framework across General Awareness, Reasoning, Quantitative Aptitude, and Language skills.",
    ],
    introHi: [
      "राजस्थान सीईटी (स्नातक एवं सीनियर सेकेंडरी स्तर) के माध्यम से पटवारी, एलडीसी, जूनियर अकाउंटेंट और छात्रावास अधीक्षक जैसी प्रमुख भर्तियों के लिए पात्रता तय होती है।",
    ],
    hindiSectionTitle: "राजस्थान सीईटी ऑनलाइन मॉक टेस्ट (CET Preparation)",
    hindiParagraph:
      "राजस्थान प्रतियोगी परीक्षा मॉक टेस्ट के तहत सीईटी के दोनों स्तरों (10+2 तथा स्नातक) के लिए राजस्थान सामान्य ज्ञान, रीजनिंग, गणित, कंप्यूटर तथा हिंदी के बहुविकल्पीय प्रश्नों का अभ्यास करें।",
    examHighlights: [
      { label: "Conducting Body", value: "Rajasthan Staff Selection Board (RSSB)" },
      { label: "Exam Levels", value: "Graduation Level & Senior Secondary (10+2)" },
      { label: "Marking Scheme", value: "150 Questions · 300 Marks · 3 Hours" },
      { label: "Key Sections", value: "State GK, Reasoning, Maths, Computer, Hindi & English" },
    ],
    pyqFocusTopics: [
      { title: "State GK + India GK", detail: "Modern Indian History, Rajasthan Freedom Struggle & Current Schemes." },
      { title: "Computer & Mental Ability", detail: "MS Office, Memory Units, Number Series, Coding-Decoding & Data Sufficiency." },
    ],
    sampleQas: RAJASTHAN_GK_SAMPLE_QAS.slice(0, 3),
    faqs: [
      {
        question: "Is there negative marking in Rajasthan CET mock tests?",
        answer:
          "You can toggle negative marking ON or OFF in the Practice Zone configurator before starting your CET practice test to match official RSSB updates.",
      },
      {
        question: "Does one CET page cover both 12th and Graduation levels?",
        answer:
          "Yes, both levels share core subjects—Rajasthan GK, General Science, Reasoning, Quantitative Aptitude, Computer, Hindi, and English—which you can customize directly.",
      },
    ],
    relatedSlugs: [
      "rajasthan-patwari-mock-test",
      "rajasthan-ldc-mock-test",
      "rajasthan-vdo-mock-test",
      "rajasthan-gk-online-test",
    ],
  },
  {
    slug: "rajasthan-patwari-mock-test",
    shortLabel: "Rajasthan Patwari Mock Test",
    breadcrumbLabel: "Rajasthan Patwari Mock Test",
    seoTitle: "Rajasthan Patwari Mock Test Free – Bilingual Online Practice Series",
    metaDescription:
      "Attempt free Rajasthan Patwari online mock tests with Rajasthan GK, Maths, Reasoning, General Hindi & Computer questions. Check solutions and boost accuracy.",
    h1: "Rajasthan Patwari Free Online Mock Test Series",
    h1Hi: "राजस्थान पटवारी फ्री ऑनलाइन मॉक टेस्ट सीरीज़",
    eyebrow: "RSSB PATWARI RECRUITMENT TEST",
    primaryKeyword: "Rajasthan Patwari Mock Test",
    keywords: [
      "Rajasthan Patwari Mock Test",
      "राजस्थान पटवारी ऑनलाइन टेस्ट",
      "Patwari free online test Rajasthan",
    ],
    examIds: [STATE_PSC_EXAM_ID, POLICE_EXAM_ID],
    preferredPracticeLang: "Bilingual",
    preferredSubjectNames: ["General Awareness", "General Intelligence", "Quantitative Aptitude"],
    matchRegex: /patwari|rssb|state psc|rajasthan/i,
    introEn: [
      "Rajasthan Patwari selection tests both speed in Quantitative Aptitude/Reasoning and factual mastery of Rajasthan History, Geography, Polity, General Hindi, and Basic Computer. Negative marking of 1/3rd makes smart question selection critical.",
      "Start practicing State GK, Reasoning, and Maths test modules here using real active questions with instant performance analytics.",
    ],
    introHi: [
      "राजस्थान पटवारी परीक्षा में सफल होने के लिए गणित, तार्किक क्षमता, कंप्यूटर और राजस्थान जीके का संतुलित अभ्यास जरूरी है। यहाँ राजस्थान पटवारी ऑनलाइन टेस्ट से अपनी गति और सटीकता सुधारें।",
    ],
    hindiSectionTitle: "राजस्थान पटवारी ऑनलाइन टेस्ट एवं पाठ्यक्रम रणनीति",
    hindiParagraph:
      "राजस्थान पटवारी ऑनलाइन टेस्ट में भारतीय व राजस्थान सामान्य ज्ञान, मानसिक योग्यता, गणित, सामान्य हिंदी और कंप्यूटर ज्ञान से प्रश्न पूछे जाते हैं। नियमित मॉक टेस्ट से नेगेटिव मार्किंग कम करने में मदद मिलती है।",
    examHighlights: [
      { label: "Total Pattern", value: "150 Questions · 300 Marks · 3 Hours" },
      { label: "Negative Marking", value: "1/3rd Mark Deduction per Wrong Answer" },
      { label: "Core Weightage", value: "Mental Ability & Maths (30%) + Rajasthan GK (20%)" },
      { label: "Language", value: "Hindi & English Bilingual" },
    ],
    pyqFocusTopics: [
      { title: "Quantitative & Reasoning Focus", detail: "Percentage, Profit-Loss, Mensuration, Averages, Series & Syllogism." },
      { title: "Revenue & State Governance", detail: "Rajasthan Administrative Setup, Local Self-Government & Panchayati Raj." },
    ],
    sampleQas: RAJASTHAN_GK_SAMPLE_QAS.slice(1, 4),
    faqs: [
      {
        question: "What is the negative marking rule for Rajasthan Patwari mock tests?",
        answer:
          "Official Patwari papers deduct 1/3rd mark per wrong response. Our configurator lets you set negative marking ratios before launching the mock.",
      },
      {
        question: "Can I practice subject-wise tests for Patwari?",
        answer:
          "Yes, you can pick General Awareness, General Intelligence, or Quantitative Aptitude individually in the Practice Zone.",
      },
    ],
    relatedSlugs: [
      "rajasthan-cet-free-mock-test",
      "rajasthan-vdo-mock-test",
      "rajasthan-gk-online-test",
      "rajasthan-ldc-mock-test",
    ],
  },
  {
    slug: "rajasthan-police-mock-test",
    shortLabel: "Rajasthan Police Mock Test",
    breadcrumbLabel: "Rajasthan Police Mock Test",
    seoTitle: "Rajasthan Police Constable Mock Test Free – Online Practice Test",
    metaDescription:
      "Take free Rajasthan Police Constable online mock tests covering Reasoning, Basic Computer, General Science, Women & Child Rights & Rajasthan GK in Hindi & English.",
    h1: "Rajasthan Police Constable Free Online Mock Test",
    h1Hi: "राजस्थान पुलिस कांस्टेबल फ्री ऑनलाइन मॉक टेस्ट",
    eyebrow: "RAJASTHAN POLICE CONSTABLE EXAM",
    primaryKeyword: "Rajasthan Police Mock Test",
    keywords: [
      "Rajasthan Police Mock Test",
      "राजस्थान पुलिस मॉक टेस्ट",
      "Rajasthan Police Constable free online test",
    ],
    examIds: [POLICE_EXAM_ID],
    preferredPracticeLang: "Bilingual",
    preferredSubjectNames: ["General Intelligence", "General Awareness", "Quantitative Aptitude"],
    matchRegex: /police|constable|rac|rajasthan/i,
    introEn: [
      "Rajasthan Police Constable CBT/OMR examination tests logical reasoning, basic computer literacy, general awareness, science, and Rajasthan history/culture across 150 questions.",
      "Connected directly to our Police Recruitment test engine below, aspirants can launch timed full-subject mocks and check instant accuracy reports.",
    ],
    introHi: [
      "राजस्थान पुलिस कांस्टेबल भर्ती परीक्षा में रीजनिंग, बेसिक कंप्यूटर, सामान्य विज्ञान और राजस्थान जीके के प्रश्न निर्णायक होते हैं। यहाँ उपलब्ध राजस्थान पुलिस मॉक टेस्ट से परीक्षा का वास्तविक अनुभव प्राप्त करें।",
    ],
    hindiSectionTitle: "राजस्थान पुलिस मॉक टेस्ट एवं कंप्यूटर-रीजनिंग अभ्यास",
    hindiParagraph:
      "राजस्थान पुलिस मॉक टेस्ट के जरिए अभ्यर्थी तर्कशक्ति, कंप्यूटर ज्ञान, भारतीय संविधान तथा राजस्थान इतिहास-कला के प्रश्नों को समय सीमा के भीतर हल करने का अभ्यास कर सकते हैं।",
    examHighlights: [
      { label: "Written Exam", value: "150 Questions · 150 Marks · 2 Hours" },
      { label: "Part A", value: "Reasoning, Logic & Basic Computer (60 Qs)" },
      { label: "Part B/C/D", value: "General Knowledge, Science & Rajasthan GK (90 Qs)" },
      { label: "Next Stage", value: "PET / PST Running & Medical Verification" },
    ],
    pyqFocusTopics: [
      { title: "Reasoning & Computer Literacy", detail: "Analogy, Blood Relations, Direction Sense, Hardware, OS & MS Word/Excel." },
      { title: "State History & Polity", detail: "1857 Revolt in Rajasthan, Praja Mandal Movements, Constabulary Districts & Art." },
    ],
    sampleQas: RAJASTHAN_GK_SAMPLE_QAS.slice(0, 3),
    faqs: [
      {
        question: "Are Police Recruitment mock tests mapped to actual syllabus sections?",
        answer:
          "Yes. Our Police Recruitment track covers General Intelligence, General Awareness, and Quantitative Aptitude with customizable difficulty and timer.",
      },
      {
        question: "Is Rajasthan Police mock test available in Hindi?",
        answer:
          "Yes, choose Hindi or Bilingual mode when launching the Practice Zone configurator.",
      },
    ],
    relatedSlugs: [
      "rajasthan-si-mock-test",
      "rajasthan-gk-online-test",
      "rajasthan-gk-quiz-in-hindi",
      "rajasthan-cet-free-mock-test",
    ],
  },
  {
    slug: "ras-free-mock-test",
    shortLabel: "RAS Free Mock Test",
    breadcrumbLabel: "RAS Free Mock Test",
    seoTitle: "RAS Free Mock Test 2026 – RPSC RAS Prelims Online Test Series",
    metaDescription:
      "Practice RPSC RAS Prelims free online mock tests for Rajasthan History, Economy, Indian Polity, Geography & Reasoning with bilingual answers and negative marking.",
    h1: "RPSC RAS Prelims Free Online Mock Test",
    h1Hi: "आरपीएससी आरएएस (RPSC RAS) प्रारंभिक परीक्षा फ्री मॉक टेस्ट",
    eyebrow: "RPSC STATE CIVIL SERVICES",
    primaryKeyword: "RAS Free Mock Test",
    keywords: [
      "RAS Free Mock Test",
      "RPSC RAS Prelims online test",
      "State PSC Rajasthan mock test",
    ],
    examIds: [STATE_PSC_EXAM_ID],
    preferredPracticeLang: "Bilingual",
    preferredSubjectNames: ["General Awareness", "General Intelligence", "English Language"],
    matchRegex: /\bras\b|rpsc|state psc|civil services/i,
    introEn: [
      "The Rajasthan Administrative Service (RAS) Preliminary examination conducted by RPSC evaluates analytical depth across Rajasthan History, Art & Culture, Economy, Indian Polity, Geography, Science & Tech, and Mental Ability.",
      "Connected to our State PSC test bank, launch timed bilingual mocks below with 1/3rd negative marking simulation and solution explanations.",
    ],
    introHi: [
      "आरपीएससी आरएएस (RAS) प्रारंभिक परीक्षा में राजस्थान के इतिहास, अर्थव्यवस्था, भारतीय राजव्यवस्था और तार्किक अभियोग्यता के उच्च-स्तरीय प्रश्न पूछे जाते हैं।",
    ],
    hindiSectionTitle: "आरएएस (RAS) प्रारंभिक परीक्षा हेतु राजस्थान सामान्य ज्ञान अभ्यास",
    hindiParagraph:
      "आरपीएससी की प्रारंभिक परीक्षा में नेगेटिव मार्किंग के साथ सटीक उत्तर चुनना आवश्यक होता है। हमारे State PSC मॉक टेस्ट से आप राजस्थान जीके एवं सामान्य अध्ययन के प्रश्नों का गहन अभ्यास कर सकते हैं।",
    examHighlights: [
      { label: "Commission", value: "Rajasthan Public Service Commission (RPSC)" },
      { label: "Prelims Paper", value: "150 Questions · 200 Marks · 3 Hours" },
      { label: "Negative Marking", value: "1/3rd Mark Deduction" },
      { label: "Major Weightage", value: "Rajasthan History, Economy, Polity & Geography" },
    ],
    pyqFocusTopics: [
      { title: "Rajasthan Economic Survey & Schemes", detail: "Fiscal indicators, flagship welfare schemes, energy & industrial corridors." },
      { title: "Constitutional Polity & Current Affairs", detail: "State Human Rights Commission, Lokayukta, Governor & Parliament." },
    ],
    sampleQas: RAJASTHAN_GK_SAMPLE_QAS.slice(1, 5),
    faqs: [
      {
        question: "Does the State PSC track include RAS-level General Awareness questions?",
        answer:
          "Yes, our State PSC exam module specifically mentions Rajasthan Administrative Services (RAS) & State PSC General Awareness, Intelligence, and Language sets.",
      },
      {
        question: "Can I adjust question count and duration for RAS practice?",
        answer:
          "Yes, you can pick Custom Test in the Practice Zone to configure question count, difficulty level (Easy/Medium/Hard/Mixed), and timer.",
      },
    ],
    relatedSlugs: [
      "rajasthan-gk-online-test",
      "rajasthan-si-mock-test",
      "rajasthan-cet-free-mock-test",
      "rajasthan-gk-quiz-in-hindi",
    ],
  },
  {
    slug: "reet-free-mock-test",
    shortLabel: "REET Free Mock Test",
    breadcrumbLabel: "REET Free Mock Test",
    seoTitle: "REET Free Mock Test 2026 – Level 1 & Level 2 Online Practice",
    metaDescription:
      "Attempt free REET (RTET) Level 1 & Level 2 online practice tests for Language, Rajasthan GK, Social Studies & General Intelligence in Hindi and English.",
    h1: "REET Free Online Mock Test (Level 1 & Level 2 Preparation)",
    h1Hi: "रीट (REET) फ्री ऑनलाइन मॉक टेस्ट – लेवल 1 एवं लेवल 2",
    eyebrow: "RAJASTHAN ELIGIBILITY EXAM FOR TEACHERS",
    primaryKeyword: "REET Free Mock Test",
    keywords: [
      "REET Free Mock Test",
      "REET Level 1 Level 2 online test",
      "Rajasthan teacher eligibility mock test",
    ],
    examIds: [STATE_PSC_EXAM_ID],
    preferredPracticeLang: "Bilingual",
    preferredSubjectNames: ["General Awareness", "English Language"],
    matchRegex: /\breet\b|rtet|teacher|state psc/i,
    introEn: [
      "REET (Rajasthan Eligibility Examination for Teachers) qualifies aspirants for Primary (Level 1) and Upper Primary (Level 2) teaching positions, followed by the RSSB Grade-III Teacher Mains test heavy on Rajasthan GK.",
      "Use our bilingual General Awareness and English Language modules below to strengthen core GK, comprehension, and objective accuracy.",
    ],
    introHi: [
      "रीट (REET) पात्रता परीक्षा और तृतीय श्रेणी शिक्षक मुख्य परीक्षा में भाषा कौशल, सामाजिक अध्ययन और राजस्थान सामान्य ज्ञान की महत्वपूर्ण भूमिका होती है।",
    ],
    hindiSectionTitle: "रीट (REET) तथा शिक्षक भर्ती सामान्य ज्ञान क्विज",
    hindiParagraph:
      "शिक्षक भर्ती मुख्य परीक्षा में राजस्थान का भौगोलिक, ऐतिहासिक एवं सांस्कृतिक ज्ञान प्रमुख खंड है। राजस्थान सामान्य ज्ञान क्विज के नियमित अभ्यास से प्रश्नों की प्रकृति को आसानी से समझा जा सकता है।",
    examHighlights: [
      { label: "Levels Covered", value: "Level 1 (Classes I–V) & Level 2 (Classes VI–VIII)" },
      { label: "Exam Pattern", value: "150 Questions · 150 Marks · 2.5 Hours" },
      { label: "Key Overlap", value: "Language I/II, Social Studies & Rajasthan GK" },
      { label: "Mode", value: "Bilingual (Hindi & English)" },
    ],
    pyqFocusTopics: [
      { title: "Rajasthan History & Culture (SST/Mains)", detail: "Folk deities, dialects, historic battles, heritage monuments & RTE Act." },
      { title: "Language Proficiency", detail: "Comprehension, grammar usage, pedagogy vocabulary & error spotting." },
    ],
    sampleQas: RAJASTHAN_GK_SAMPLE_QAS.slice(0, 3),
    faqs: [
      {
        question: "Does this page include dedicated Child Development & Pedagogy mock tests?",
        answer:
          "If dedicated Child Pedagogy tests are not yet published in our mock catalog, we transparently link you to live Rajasthan GK, General Awareness, and English Language sets from our active question bank.",
      },
      {
        question: "Is REET practice free without registration?",
        answer:
          "Yes, guests can start free online practice directly from the Practice Zone button.",
      },
    ],
    relatedSlugs: [
      "rajasthan-gk-online-test",
      "rajasthan-gk-quiz-in-hindi",
      "rajasthan-cet-free-mock-test",
      "rajasthan-ldc-mock-test",
    ],
  },
  {
    slug: "rajasthan-ldc-mock-test",
    shortLabel: "Rajasthan LDC Mock Test",
    breadcrumbLabel: "Rajasthan LDC Mock Test",
    seoTitle: "Rajasthan LDC Mock Test Free – RSSB Clerk Grade II Online Test",
    metaDescription:
      "Prepare for RSSB Rajasthan LDC (Clerk Grade-II / Junior Assistant) with free online mock tests for GK, Maths, Science, Hindi & English.",
    h1: "Rajasthan LDC (Clerk Grade-II) Free Online Mock Test",
    h1Hi: "राजस्थान एलडीसी (LDC) फ्री ऑनलाइन मॉक टेस्ट",
    eyebrow: "RSSB LDC & JUNIOR ASSISTANT",
    primaryKeyword: "Rajasthan LDC Mock Test",
    keywords: [
      "Rajasthan LDC Mock Test",
      "RSSB LDC free online test",
      "Rajasthan Clerk Grade II mock test",
    ],
    examIds: [STATE_PSC_EXAM_ID],
    preferredPracticeLang: "Bilingual",
    preferredSubjectNames: ["General Awareness", "English Language", "General Intelligence"],
    matchRegex: /\bldc\b|junior assistant|clerk|rssb/i,
    introEn: [
      "Rajasthan LDC (Lower Division Clerk / Junior Assistant) recruitment features two written papers—Paper I (General Knowledge, Everyday Science, Mathematics) and Paper II (General Hindi & English)—followed by a typing efficiency test.",
      "Build speed on English grammar, Mathematics fundamentals, and Rajasthan General Awareness using our real active test tracks below.",
    ],
    introHi: [
      "राजस्थान कर्मचारी चयन बोर्ड की एलडीसी (LDC) परीक्षा में सामान्य ज्ञान, गणित, दैनिक विज्ञान तथा हिंदी-अंग्रेजी के दो प्रश्न पत्र होते हैं।",
    ],
    hindiSectionTitle: "राजस्थान एलडीसी परीक्षा ऑनलाइन अभ्यास",
    hindiParagraph:
      "राजस्थान एलडीसी के लिए सामान्य ज्ञान, गणित तथा अंग्रेजी व्याकरण के नियमित मॉक टेस्ट हल करने से दोनों प्रश्न पत्रों में उच्च स्कोर प्राप्त करने की संभावना बढ़ती है।",
    examHighlights: [
      { label: "Paper I", value: "GK, Everyday Science & Maths (150 Qs · 100 Marks)" },
      { label: "Paper II", value: "General Hindi & General English (150 Qs · 100 Marks)" },
      { label: "Phase II", value: "Hindi / English Computer Typing & Efficiency Test" },
      { label: "Practice Mode", value: "Timed & Negative Marking Enabled" },
    ],
    pyqFocusTopics: [
      { title: "English Grammar & Vocabulary", detail: "Tenses, Active-Passive, Direct-Indirect, Articles, Synonyms & Idioms." },
      { title: "Rajasthan GK & Arithmetic", detail: "State Geography, Minerals, Industrial Growth, Ratio, Percentage & Trigonometry basics." },
    ],
    sampleQas: RAJASTHAN_GK_SAMPLE_QAS.slice(2, 5),
    faqs: [
      {
        question: "Is Rajasthan CET 10+2 required for Rajasthan LDC?",
        answer:
          "Yes, under current RSSB rules candidates qualify through CET Senior Secondary (10+2) before appearing for LDC.",
      },
      {
        question: "Which active subjects help most for Rajasthan LDC here?",
        answer:
          "General Awareness, English Language, General Intelligence, and Quantitative Aptitude modules map directly to LDC Paper I & II objective areas.",
      },
    ],
    relatedSlugs: [
      "rajasthan-cet-free-mock-test",
      "rajasthan-patwari-mock-test",
      "rajasthan-vdo-mock-test",
      "rajasthan-gk-online-test",
    ],
  },
  {
    slug: "rajasthan-vdo-mock-test",
    shortLabel: "Rajasthan VDO Mock Test",
    breadcrumbLabel: "Rajasthan VDO Mock Test",
    seoTitle: "Rajasthan VDO Mock Test Free – Gram Vikas Adhikari Online Test",
    metaDescription:
      "Practice free Rajasthan VDO (Village Development Officer / Gram Vikas Adhikari) online mock tests covering Rajasthan GK, Panchayati Raj, Maths & Reasoning.",
    h1: "Rajasthan VDO (Gram Vikas Adhikari) Free Online Mock Test",
    h1Hi: "राजस्थान ग्राम विकास अधिकारी (VDO) फ्री ऑनलाइन मॉक टेस्ट",
    eyebrow: "RSSB GRAM VIKAS ADHIKARI EXAM",
    primaryKeyword: "Rajasthan VDO Mock Test",
    keywords: [
      "Rajasthan VDO Mock Test",
      "Gram Vikas Adhikari online test",
      "Rajasthan VDO free practice test",
    ],
    examIds: [STATE_PSC_EXAM_ID],
    preferredPracticeLang: "Bilingual",
    preferredSubjectNames: ["General Awareness", "General Intelligence", "English Language"],
    matchRegex: /\bvdo\b|gram vikas|village development/i,
    introEn: [
      "The Rajasthan Village Development Officer (VDO / Gram Vikas Adhikari) examination emphasizes rural administration, Panchayati Raj institutions, Rajasthan Geography & Culture, General Science, Mathematics, and Language skills.",
      "Drill State PSC General Awareness, Reasoning, and English sections below with full timer and scorecard tracking.",
    ],
    introHi: [
      "राजस्थान ग्राम विकास अधिकारी (VDO) परीक्षा में पंचायती राज व्यवस्था, राजस्थान के संसाधन, भूगोल, इतिहास और गणित-रीजनिंग का विशेष महत्व है।",
    ],
    hindiSectionTitle: "ग्राम विकास अधिकारी (VDO) मॉक टेस्ट रणनीति",
    hindiParagraph:
      "राजस्थान सामान्य ज्ञान ऑनलाइन टेस्ट की सहायता से ग्राम विकास अधिकारी पाठ्यक्रम के प्रमुख विषय—राजस्थान की कृषि, सिंचाई परियोजनाएँ, पंचायती राज व राज्य प्रशासन—अच्छी तरह दोहराए जा सकते हैं।",
    examHighlights: [
      { label: "Post Name", value: "Village Development Officer (Gram Vikas Adhikari)" },
      { label: "Board", value: "Rajasthan Staff Selection Board (RSSB)" },
      { label: "Core Topics", value: "Panchayati Raj, Rajasthan Geography, Maths & Languages" },
      { label: "Language Support", value: "Hindi & English Bilingual" },
    ],
    pyqFocusTopics: [
      { title: "Panchayati Raj & Rural Economy", detail: "73rd Amendment, Gram Sabha, MNREGA, State Irrigation & Livestock Census." },
      { title: "Mental Ability & Maths", detail: "Data Interpretation, Geometry basics, Profit-Loss, Series & Coding." },
    ],
    sampleQas: RAJASTHAN_GK_SAMPLE_QAS.slice(1, 4),
    faqs: [
      {
        question: "What subjects are tested in Rajasthan VDO?",
        answer:
          "Key areas include Current Affairs, Rajasthan & Indian Geography, Agriculture & Economic Resources, History & Culture, Reasoning, Maths, Hindi, English, and Computer Basics.",
      },
      {
        question: "Can I launch a mixed practice test for VDO right away?",
        answer:
          "Yes, click Start Free Test below to open the Practice Zone with State PSC General Awareness and Reasoning pre-selected.",
      },
    ],
    relatedSlugs: [
      "rajasthan-patwari-mock-test",
      "rajasthan-cet-free-mock-test",
      "rajasthan-ldc-mock-test",
      "rajasthan-gk-online-test",
    ],
  },
  {
    slug: "rajasthan-si-mock-test",
    shortLabel: "Rajasthan SI Mock Test",
    breadcrumbLabel: "Rajasthan SI Mock Test",
    seoTitle: "Rajasthan SI Mock Test Free – RPSC Sub-Inspector Online Test Series",
    metaDescription:
      "Attempt free RPSC Rajasthan Police Sub-Inspector (SI) online mock tests covering Paper I Hindi & Paper II General Knowledge, General Science & Reasoning.",
    h1: "RPSC Rajasthan Police SI (Sub-Inspector) Free Mock Test",
    h1Hi: "राजस्थान पुलिस उप-निरीक्षक (SI) फ्री ऑनलाइन मॉक टेस्ट",
    eyebrow: "RPSC SUB-INSPECTOR RECRUITMENT",
    primaryKeyword: "Rajasthan SI Mock Test",
    keywords: [
      "Rajasthan SI Mock Test",
      "RPSC SI free online test",
      "Rajasthan Sub Inspector mock test",
    ],
    examIds: [POLICE_EXAM_ID, STATE_PSC_EXAM_ID],
    preferredPracticeLang: "Bilingual",
    preferredSubjectNames: ["General Awareness", "General Intelligence", "Quantitative Aptitude"],
    matchRegex: /\bsi\b|sub[-\s]?inspector|police/i,
    introEn: [
      "RPSC Rajasthan Police Sub-Inspector (SI / Platoon Commander) recruitment tests graduates across two 200-mark written papers—Paper I (General Hindi) and Paper II (General Knowledge & General Science including Rajasthan GK, Polity, Economy, and Reasoning)—prior to PET and Interview.",
      "Practice our live Police Recruitment & State PSC objective tests below with realistic 1/3rd negative marking simulation.",
    ],
    introHi: [
      "राजस्थान पुलिस उप-निरीक्षक (SI) भर्ती में दो लिखित प्रश्न पत्र—सामान्य हिंदी तथा सामान्य ज्ञान व सामान्य विज्ञान—के साथ शारीरिक दक्षता परीक्षा (PET) आयोजित होती है।",
    ],
    hindiSectionTitle: "राजस्थान एसआई (SI) परीक्षा हेतु सामान्य ज्ञान एवं तर्कशक्ति अभ्यास",
    hindiParagraph:
      "राजस्थान पुलिस मॉक टेस्ट एवं State PSC सामान्य ज्ञान श्रृंखला की मदद से एसआई पेपर-2 (राजस्थान इतिहास, संविधान, अर्थव्यवस्था, विज्ञान व रीजनिंग) का सटीक समयबद्ध अभ्यास किया जा सकता है।",
    examHighlights: [
      { label: "Recruiting Authority", value: "RPSC & Rajasthan Police" },
      { label: "Written Papers", value: "Paper I: Hindi (200 Marks) · Paper II: GK & Science (200 Marks)" },
      { label: "Negative Marking", value: "1/3rd Mark Deduction" },
      { label: "Selection Stages", value: "Written Exam → Physical Efficiency (PET) → Interview" },
    ],
    pyqFocusTopics: [
      { title: "Paper II High-Scoring Sections", detail: "Rajasthan Art & History, Indian Constitution, Current Affairs, Reasoning & Data Analysis." },
      { title: "Accuracy Discipline", detail: "Maintain 75%+ accuracy under 1/3rd negative marking to stay safely above category cutoffs." },
    ],
    sampleQas: RAJASTHAN_GK_SAMPLE_QAS.slice(0, 4),
    faqs: [
      {
        question: "How is Rajasthan SI different from Rajasthan Police Constable exam?",
        answer:
          "Constable is a single 150-mark test at 12th level, whereas RPSC SI is a graduate-level selection with two 200-mark papers (Hindi + GK/GS), PET, and Interview.",
      },
      {
        question: "Which live test tracks on AllIndiamocktest help with SI Paper II?",
        answer:
          "Both Police Recruitment and State PSC General Awareness & Intelligence tracks align directly with SI Paper II topics.",
      },
    ],
    relatedSlugs: [
      "rajasthan-police-mock-test",
      "ras-free-mock-test",
      "rajasthan-gk-online-test",
      "rajasthan-gk-quiz-in-hindi",
    ],
  },
  {
    slug: "rajasthan-gk-quiz-in-hindi",
    shortLabel: "Rajasthan GK Quiz in Hindi",
    breadcrumbLabel: "Rajasthan GK Quiz in Hindi",
    seoTitle: "Rajasthan GK Quiz in Hindi Free – राजस्थान जीके मॉक टेस्ट",
    metaDescription:
      "Attempt free Rajasthan GK Quiz in Hindi (राजस्थान सामान्य ज्ञान ऑनलाइन टेस्ट) with instant answers & Hindi explanations for CET, Patwari, Police, RAS & REET.",
    h1: "Rajasthan GK Quiz in Hindi – राजस्थान सामान्य ज्ञान ऑनलाइन टेस्ट",
    h1Hi: "राजस्थान जीके प्रश्न उत्तर एवं फ्री ऑनलाइन क्विज",
    eyebrow: "HINDI MEDIUM RAJASTHAN GK QUIZ",
    primaryKeyword: "Rajasthan GK Quiz in Hindi",
    keywords: [
      "Rajasthan GK Quiz in Hindi",
      "राजस्थान जीके मॉक टेस्ट",
      "राजस्थान सामान्य ज्ञान ऑनलाइन टेस्ट",
      "राजस्थान जीके प्रश्न उत्तर",
      "राजस्थान सामान्य ज्ञान क्विज",
    ],
    examIds: [STATE_PSC_EXAM_ID, POLICE_EXAM_ID],
    preferredPracticeLang: "Hindi",
    preferredSubjectNames: ["General Awareness"],
    matchRegex: /hindi|gk|general awareness|rajasthan/i,
    introEn: [
      "Designed specifically for Hindi medium aspirants across Jaipur, Jodhpur, Kota, Udaipur, Ajmer, Bikaner, and every district of Rajasthan, this page opens our Practice Zone directly in Hindi mode so you can practice Rajasthan GK questions with Hindi answers and explanations.",
      "Review our curated Hindi GK Q&As below or launch a live Hindi quiz session in one click.",
    ],
    introHi: [
      "राजस्थान के सभी जिलों के हिंदी माध्यम विद्यार्थियों के लिए तैयार इस खंड में आप राजस्थान सामान्य ज्ञान क्विज, राजस्थान जीके मॉक टेस्ट और राजस्थान जीके प्रश्न उत्तर का नि:शुल्क अभ्यास कर सकते हैं। प्रत्येक प्रश्न के साथ सही उत्तर और संक्षिप्त व्याख्या उपलब्ध है।",
    ],
    hindiSectionTitle: "राजस्थान सामान्य ज्ञान क्विज (Hindi Medium Test Guide)",
    hindiParagraph:
      "राजस्थान फ्री ऑनलाइन टेस्ट शुरू करने पर टेस्ट इंजन स्वतः हिंदी भाषा मोड में खुलता है। इसमें राजस्थान का इतिहास, भूगोल, राजव्यवस्था, प्रमुख नदियाँ, किले, लोक कलाएँ एवं समसामयिकी से जुड़े वस्तुनिष्ठ प्रश्न शामिल रहते हैं।",
    examHighlights: [
      { label: "माध्यम (Language)", value: "100% हिंदी एवं द्विभाषी विकल्प" },
      { label: "लक्षित परीक्षाएँ", value: "CET, पटवारी, पुलिस, RAS, REET, LDC, VDO, SI" },
      { label: "व्याख्या", value: "प्रत्येक प्रश्न का उत्तर व हिंदी विवरण" },
      { label: "शुल्क", value: "पूर्णतः नि:शुल्क (Free Online Quiz)" },
    ],
    pyqFocusTopics: [
      { title: "इतिहास व कला-संस्कृति", detail: "सभ्यता स्थल, राजवंश, दुर्ग, चित्रकला शैलियाँ, लोक नृत्य व साहित्य।" },
      { title: "भूगोल व राजव्यवस्था", detail: "भौतिक प्रदेश, अपवाह तंत्र, खनिज, सिंचाई परियोजनाएँ व विधानसभा।" },
    ],
    sampleQas: RAJASTHAN_GK_SAMPLE_QAS,
    faqs: [
      {
        question: "क्या राजस्थान जीके क्विज पूरी तरह हिंदी में उपलब्ध है?",
        answer:
          "हाँ, इस पेज के Start Hindi Quiz बटन से प्रैक्टिस ज़ोन सीधे हिंदी भाषा चयन के साथ खुलता है और आप उत्तरों की हिंदी व्याख्या भी देख सकते हैं।",
      },
      {
        question: "राजस्थान सामान्य ज्ञान क्विज से किन परीक्षाओं की तैयारी होती है?",
        answer:
          "यह क्विज RPSC RAS, SI, RSSB CET, पटवारी, ग्राम विकास अधिकारी (VDO), एलडीसी, पुलिस कांस्टेबल और रीट जैसी सभी राज्य परीक्षाओं के लिए उपयोगी है।",
      },
    ],
    relatedSlugs: [
      "rajasthan-gk-online-test",
      "rajasthan-free-mock-test",
      "rajasthan-police-mock-test",
      "rajasthan-patwari-mock-test",
    ],
  },
];

export const ALL_RAJASTHAN_SLUGS = RAJASTHAN_EXAM_CONFIGS.map((c) => c.slug);

export function getRajasthanConfigBySlug(slug: string): RajasthanSeoConfig | undefined {
  return RAJASTHAN_EXAM_CONFIGS.find((c) => c.slug === slug);
}

export interface RajasthanLandingData {
  config: RajasthanSeoConfig;
  matchedMockTests: Array<{
    id: string;
    title: string;
    description: string | null;
    examId: string | null;
    defaultDuration: number;
    questionCount: number;
    negativeMarking: boolean;
    negativeMarkRatio: number;
  }>;
  hasDedicatedMockTests: boolean;
  matchedCatalogExams: Array<{
    id: string;
    name: string;
    slug: string;
    category: string;
    description: string | null;
    questionCount: number;
    subjects: Array<{ id: string; name: string; questionCount: number }>;
  }>;
  matchedUpdates: Array<{
    id: string;
    slug: string;
    titleEn: string;
    summaryEn: string;
    organizationEn: string;
    vacancies: string;
    examDateLabel: string;
    category: string;
  }>;
  totalMappedQuestions: number;
  relatedConfigs: RajasthanSeoConfig[];
}

export const getRajasthanLandingData = cache(async (slug: string): Promise<RajasthanLandingData | null> => {
  const config = getRajasthanConfigBySlug(slug);
  if (!config) return null;

  const [allMockTests, catalog, allUpdates, stats] = await Promise.all([
    getCachedMockTests(false),
    getStaticCatalog(),
    getStaticUpdates(),
    getQuestionBankStats(),
  ]);

  const activeMockTests = allMockTests.filter((m) => m.active);
  const matchedMockTests = activeMockTests
    .filter((m) => {
      const text = `${m.title} ${m.description ?? ""}`;
      return config.matchRegex.test(text) || (m.examId ? config.examIds.includes(m.examId) : false);
    })
    .map((m) => ({
      id: m.id,
      title: m.title,
      description: m.description ?? null,
      examId: m.examId ?? null,
      defaultDuration: m.defaultDuration,
      questionCount: m.questionCount,
      negativeMarking: (m.negativeMarkRatio ?? (m.negativeMarking ? 0.25 : 0)) > 0,
      negativeMarkRatio: m.negativeMarkRatio ?? (m.negativeMarking ? 0.25 : 0),
    }));

  const hasDedicatedMockTests = activeMockTests.some((m) => {
    const text = `${m.title} ${m.description ?? ""}`;
    return config.matchRegex.test(text);
  });

  const activeExams = catalog.exams.filter((e) => e.active && !e.deleted);
  const activeSubjects = catalog.subjects.filter((s) => !s.deleted);

  const matchedCatalogExams = activeExams
    .filter((e) => config.examIds.includes(e.id))
    .map((e) => {
      const subjects = activeSubjects
        .filter((s) => s.examId === e.id)
        .map((s) => ({
          id: s.id,
          name: s.name,
          questionCount: stats.subjectQuestionCounts[s.id] ?? 0,
        }));
      return {
        id: e.id,
        name: e.name,
        slug: e.slug || slugify(e.name),
        category: e.category,
        description: e.description ?? null,
        questionCount: stats.examQuestionCounts[e.id] ?? 0,
        subjects,
      };
    });

  const matchedUpdates = allUpdates
    .filter(
      (u) =>
        (u.examId && config.examIds.includes(u.examId)) ||
        /rajasthan|rsmssb|rpsc|police/i.test(`${u.titleEn} ${u.organizationEn} ${u.summaryEn}`)
    )
    .slice(0, 4)
    .map((u) => ({
      id: u.id,
      slug: u.slug || slugify(u.titleEn),
      titleEn: u.titleEn,
      summaryEn: u.summaryEn,
      organizationEn: u.organizationEn,
      vacancies: u.vacancies,
      examDateLabel: u.examDateLabel,
      category: u.category,
    }));

  const totalMappedQuestions = matchedCatalogExams.reduce((sum, ex) => sum + ex.questionCount, 0);

  const relatedConfigs = config.relatedSlugs
    .map((s) => getRajasthanConfigBySlug(s))
    .filter((item): item is RajasthanSeoConfig => Boolean(item));

  return {
    config,
    matchedMockTests,
    hasDedicatedMockTests,
    matchedCatalogExams,
    matchedUpdates,
    totalMappedQuestions,
    relatedConfigs,
  };
});
