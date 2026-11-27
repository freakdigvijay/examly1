import { db } from "@/db";
import { exams, subjects, topics, questions, users, attempts, examPosts, type ExamDateItem, type VacancyRow, type SyllabusSection } from "@/db/schema";
import { eq, and, isNull, sql } from "drizzle-orm";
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

type Q = {
  topic: string;
  text: string;
  textHi: string;
  options: string[];
  optionsHi: string[];
  answer: number;
  explanation: string;
  explanationHi: string;
  difficulty?: string;
  year?: number;
};

const bank: Record<string, Q[]> = {
  "Quantitative Aptitude": [
    {
      topic: "Percentage",
      text: "If 25% of a number is 80, what is the number?",
      textHi: "यदि किसी संख्या का 25% मान 80 है, तो वह संख्या क्या है?",
      options: ["240", "300", "320", "400"],
      optionsHi: ["240", "300", "320", "400"],
      answer: 2,
      explanation: "Let the number be x. 25% of x = 80, so x = 80 × 100 / 25 = 320.",
      explanationHi: "मान लीजिए संख्या x है। x का 25% = 80, इसलिए x = 80 × 100 / 25 = 320 होगा।",
      difficulty: "Easy",
    },
    {
      topic: "Percentage",
      text: "A price increases by 20% and then decreases by 20%. What is the net percentage change?",
      textHi: "किसी वस्तु की कीमत में पहले 20% की वृद्धि होती है और फिर 20% की कमी होती है। शुद्ध प्रतिशत परिवर्तन क्या होगा?",
      options: ["No change", "4% decrease", "4% increase", "2% decrease"],
      optionsHi: ["कोई बदलाव नहीं", "4% की कमी", "4% की वृद्धि", "2% की कमी"],
      answer: 1,
      explanation: "Starting at 100, after a 20% increase it becomes 120. A 20% decrease gives 96, a net 4% decrease.",
      explanationHi: "100 से शुरू करने पर, 20% वृद्धि के बाद कीमत 120 हो जाती है। 20% कमी करने पर 96 मिलता है, अर्थात शुद्ध 4% की कमी।",
      difficulty: "Medium",
    },
    {
      topic: "Profit & Loss",
      text: "A shopkeeper buys an item for ₹800 and sells it for ₹920. What is the profit percentage?",
      textHi: "एक दुकानदार ₹800 में एक वस्तु खरीदता है और ₹920 में बेचता है। लाभ प्रतिशत क्या है?",
      options: ["12%", "15%", "18%", "20%"],
      optionsHi: ["12%", "15%", "18%", "20%"],
      answer: 1,
      explanation: "Profit = 920 − 800 = 120. Profit percentage = (120 / 800) × 100 = 15%.",
      explanationHi: "लाभ = 920 − 800 = ₹120। लाभ प्रतिशत = (120 / 800) × 100 = 15%।",
    },
    {
      topic: "Ratio & Proportion",
      text: "The ratio of boys to girls in a class is 3:2. If there are 30 boys, how many girls are there?",
      textHi: "एक कक्षा में लड़कों और लड़कियों का अनुपात 3:2 है। यदि 30 लड़के हैं, तो लड़कियाँ कितनी हैं?",
      options: ["15", "20", "25", "45"],
      optionsHi: ["15", "20", "25", "45"],
      answer: 1,
      explanation: "3 parts represent 30 boys, so 1 part is 10. Girls = 2 × 10 = 20.",
      explanationHi: "3 भाग = 30 लड़के, इसलिए 1 भाग = 10। अतः लड़कियाँ = 2 × 10 = 20।",
      difficulty: "Easy",
    },
    {
      topic: "Time & Work",
      text: "A can finish a work in 12 days and B in 18 days. How many days will they take together?",
      textHi: "A किसी कार्य को 12 दिनों में और B उसे 18 दिनों में पूरा कर सकता है। दोनों मिलकर उस कार्य को कितने दिनों में पूरा करेंगे?",
      options: ["6 days", "7.2 days", "8 days", "9 days"],
      optionsHi: ["6 दिन", "7.2 दिन", "8 दिन", "9 दिन"],
      answer: 1,
      explanation: "Combined rate = 1/12 + 1/18 = 5/36 per day. Time = 36/5 = 7.2 days.",
      explanationHi: "दोनों की संयुक्त कार्य दर = 1/12 + 1/18 = 5/36 प्रति दिन। कुल समय = 36/5 = 7.2 दिन।",
      difficulty: "Hard",
    },
    {
      topic: "Simple Interest",
      text: "Find the simple interest on ₹5,000 at 8% per annum for 3 years.",
      textHi: "₹5,000 पर 8% वार्षिक ब्याज दर से 3 वर्षों का साधारण ब्याज ज्ञात कीजिए।",
      options: ["₹1,000", "₹1,200", "₹1,400", "₹1,500"],
      optionsHi: ["₹1,000", "₹1,200", "₹1,400", "₹1,500"],
      answer: 1,
      explanation: "Simple interest = (P × R × T) / 100 = (5000 × 8 × 3) / 100 = ₹1,200.",
      explanationHi: "साधारण ब्याज = (मूलधन × दर × समय) / 100 = (5000 × 8 × 3) / 100 = ₹1,200।",
    },
    {
      topic: "Average",
      text: "The average of 12, 18, 24, and 30 is:",
      textHi: "12, 18, 24 और 30 का औसत क्या है?",
      options: ["19", "20", "21", "22"],
      optionsHi: ["19", "20", "21", "22"],
      answer: 2,
      explanation: "Sum = 84. Average = 84 / 4 = 21.",
      explanationHi: "योग = 12 + 18 + 24 + 30 = 84। औसत = 84 / 4 = 21।",
      difficulty: "Easy",
    },
    {
      topic: "Number System",
      text: "What is the least common multiple of 12 and 18?",
      textHi: "12 और 18 का लघुत्तम समापवर्त्य (LCM) क्या है?",
      options: ["24", "30", "36", "72"],
      optionsHi: ["24", "30", "36", "72"],
      answer: 2,
      explanation: "12 = 2² × 3 and 18 = 2 × 3². LCM = 2² × 3² = 36.",
      explanationHi: "12 = 2² × 3 और 18 = 2 × 3²। लघुत्तम समापवर्त्य = 2² × 3² = 36।",
    },
  ],
  "General Intelligence": [
    {
      topic: "Series",
      text: "Find the next number in the series: 2, 6, 12, 20, 30, ?",
      textHi: "श्रेणी में अगली संख्या ज्ञात कीजिए: 2, 6, 12, 20, 30, ?",
      options: ["36", "40", "42", "44"],
      optionsHi: ["36", "40", "42", "44"],
      answer: 2,
      explanation: "The differences are 4, 6, 8, 10, then 12. Thus 30 + 12 = 42.",
      explanationHi: "अंतर क्रमशः 4, 6, 8, 10 और फिर 12 है। इसलिए 30 + 12 = 42 होगा।",
    },
    {
      topic: "Analogy",
      text: "Book is to Reading as Fork is to:",
      textHi: "जिस प्रकार 'पुस्तक' का संबंध 'पढ़ने' से है, उसी प्रकार 'कांटा (Fork)' का संबंध किससे है?",
      options: ["Drawing", "Writing", "Eating", "Cooking"],
      optionsHi: ["चित्र बनाना", "लिखना", "खाना", "पकाना"],
      answer: 2,
      explanation: "A book is used for reading; a fork is used for eating.",
      explanationHi: "पुस्तक का उपयोग पढ़ने के लिए किया जाता है; उसी प्रकार कांटे का उपयोग खाने के लिए किया जाता है।",
      difficulty: "Easy",
    },
    {
      topic: "Coding-Decoding",
      text: "If CAT is coded as DBU, how is DOG coded?",
      textHi: "यदि CAT को DBU लिखा जाता है, तो DOG को क्या लिखा जाएगा?",
      options: ["EPH", "EOG", "DPH", "FPH"],
      optionsHi: ["EPH", "EOG", "DPH", "FPH"],
      answer: 0,
      explanation: "Each letter is shifted one place forward: D→E, O→P, G→H.",
      explanationHi: "प्रत्येक अक्षर को एक स्थान आगे बढ़ाया गया है: D→E, O→P, G→H। अतः उत्तर EPH है।",
    },
    {
      topic: "Series",
      text: "Which letter comes next: A, C, F, J, O, ?",
      textHi: "अगला अक्षर कौन सा होगा: A, C, F, J, O, ?",
      options: ["S", "T", "U", "V"],
      optionsHi: ["S", "T", "U", "V"],
      answer: 2,
      explanation: "Letter positions increase by 2, 3, 4, 5, and then 6. O (15) + 6 = U (21).",
      explanationHi: "अक्षरों के स्थान क्रमशः +2, +3, +4, +5 और फिर +6 बढ़ रहे हैं। O (15) + 6 = U (21)।",
      difficulty: "Hard",
    },
    {
      topic: "Direction Sense",
      text: "A person walks 5 km north, then 3 km east. In which direction is the person from the starting point?",
      textHi: "एक व्यक्ति 5 किमी उत्तर की ओर चलता है, फिर 3 किमी पूर्व की ओर मुड़ता है। वह प्रारंभिक बिंदु से किस दिशा में है?",
      options: ["North-West", "North-East", "South-East", "South-West"],
      optionsHi: ["उत्तर-पश्चिम", "उत्तर-पूर्व", "दक्षिण-पूर्व", "दक्षिण-पश्चिम"],
      answer: 1,
      explanation: "The final position is north and east of the starting point, i.e., North-East.",
      explanationHi: "अंतिम स्थिति प्रारंभिक बिंदु के उत्तर और पूर्व में है, अर्थात उत्तर-पूर्व दिशा में।",
    },
    {
      topic: "Blood Relations",
      text: "A is the brother of B. B is the mother of C. How is A related to C?",
      textHi: "A, B का भाई है। B, C की माँ है। A का C से क्या संबंध है?",
      options: ["Father", "Uncle", "Brother", "Grandfather"],
      optionsHi: ["पिता", "मामा", "भाई", "दादा"],
      answer: 1,
      explanation: "The brother of one's mother is one's maternal uncle.",
      explanationHi: "माँ का भाई मामा कहलाता है। अतः A, C का मामा है।",
    },
  ],
  "English Language": [
    {
      topic: "Vocabulary",
      text: "Choose the word most similar in meaning to 'ABUNDANT'.",
      textHi: "'ABUNDANT' शब्द का सबसे समानार्थी (पर्यायवाची) शब्द चुनें।",
      options: ["Scarce", "Plentiful", "Limited", "Rare"],
      optionsHi: ["Scarce (कम)", "Plentiful (प्रचुर)", "Limited (सीमित)", "Rare (दुर्लभ)"],
      answer: 1,
      explanation: "Abundant means existing in large quantities; plentiful is its synonym.",
      explanationHi: "Abundant का अर्थ बड़ी मात्रा में उपलब्ध होना है; Plentiful इसका सही समानार्थी शब्द है।",
      difficulty: "Easy",
    },
    {
      topic: "Grammar",
      text: "Choose the grammatically correct sentence.",
      textHi: "व्याकरण की दृष्टि से सही वाक्य चुनें।",
      options: ["She don't like coffee.", "She doesn't likes coffee.", "She doesn't like coffee.", "She not like coffee."],
      optionsHi: ["She don't like coffee.", "She doesn't likes coffee.", "She doesn't like coffee.", "She not like coffee."],
      answer: 2,
      explanation: "The third-person singular negative uses 'doesn't' followed by the base form 'like'.",
      explanationHi: "तृतीय पुरुष एकवचन नकारात्मक वाक्य में 'doesn't' के साथ क्रिया के मूल रूप 'like' का उपयोग होता है।",
    },
    {
      topic: "Vocabulary",
      text: "Select the antonym of 'BENEVOLENT'.",
      textHi: "'BENEVOLENT' शब्द का विलोम (Antonym) चुनें।",
      options: ["Kind", "Generous", "Malevolent", "Helpful"],
      optionsHi: ["Kind (दयालु)", "Generous (उदार)", "Malevolent (द्वेषपूर्ण)", "Helpful (सहायक)"],
      answer: 2,
      explanation: "Benevolent means kind and well-meaning; malevolent means wishing harm.",
      explanationHi: "Benevolent का अर्थ दयालु और परोपकारी होता है; Malevolent का अर्थ बुरा चाहने वाला या द्वेषपूर्ण होता है।",
    },
    {
      topic: "Fill in the Blanks",
      text: "She has been working here _____ 2019.",
      textHi: "रिक्त स्थान भरें: She has been working here _____ 2019.",
      options: ["for", "since", "from", "by"],
      optionsHi: ["for", "since", "from", "by"],
      answer: 1,
      explanation: "Use 'since' with a specific starting point in time, such as 2019.",
      explanationHi: "किसी निश्चित प्रारंभिक समय (जैसे 2019) के साथ 'since' का प्रयोग किया जाता है।",
      difficulty: "Easy",
    },
    {
      topic: "Idioms",
      text: "What does the idiom 'break the ice' mean?",
      textHi: "मुहावरे 'break the ice' का क्या अर्थ है?",
      options: ["To shatter something", "To start a conversation", "To feel cold", "To end a friendship"],
      optionsHi: ["कुछ तोड़ देना", "बातचीत शुरू करना", "ठंड लगना", "दोस्ती खत्म करना"],
      answer: 1,
      explanation: "To break the ice is to ease tension and initiate a conversation.",
      explanationHi: "'Break the ice' का अर्थ झिझक या तनाव कम करके बातचीत शुरू करना होता है।",
    },
    {
      topic: "Grammar",
      text: "Identify the correctly spelled word.",
      textHi: "सही वर्तनी (Spelling) वाला शब्द पहचानें।",
      options: ["Accomodation", "Accommodation", "Acommodation", "Accommondation"],
      optionsHi: ["Accomodation", "Accommodation", "Acommodation", "Accommondation"],
      answer: 1,
      explanation: "Accommodation is spelled with double 'c' and double 'm'.",
      explanationHi: "Accommodation की सही वर्तनी में दो 'c' और दो 'm' आते हैं।",
    },
  ],
  "General Awareness": [
    {
      topic: "Indian Polity",
      text: "Which article of the Indian Constitution guarantees equality before the law?",
      textHi: "भारतीय संविधान का कौन सा अनुच्छेद कानून के समक्ष समानता की गारंटी देता है?",
      options: ["Article 14", "Article 19", "Article 21", "Article 32"],
      optionsHi: ["अनुच्छेद 14", "अनुच्छेद 19", "अनुच्छेद 21", "अनुच्छेद 32"],
      answer: 0,
      explanation: "Article 14 guarantees equality before the law and equal protection of the laws.",
      explanationHi: "अनुच्छेद 14 कानून के समक्ष समानता और कानूनों के समान संरक्षण की गारंटी देता है।",
    },
    {
      topic: "Geography",
      text: "Which is the longest river entirely within India?",
      textHi: "पूर्णतः भारत के भीतर बहने वाली सबसे लंबी नदी कौन सी है?",
      options: ["Ganga", "Godavari", "Krishna", "Narmada"],
      optionsHi: ["गंगा", "गोदावरी", "कृष्णा", "नर्मदा"],
      answer: 1,
      explanation: "The Godavari is the longest river flowing entirely within India.",
      explanationHi: "गोदावरी नदी पूर्ण रूप से भारत की सीमा के भीतर बहने वाली सबसे लंबी नदी है।",
    },
    {
      topic: "History",
      text: "Who founded the Mauryan Empire?",
      textHi: "मौर्य साम्राज्य की स्थापना किसने की थी?",
      options: ["Ashoka", "Bindusara", "Chandragupta Maurya", "Harsha"],
      optionsHi: ["अशोक", "बिंदुसार", "चंद्रगुप्त मौर्य", "हर्षवर्धन"],
      answer: 2,
      explanation: "Chandragupta Maurya founded the Mauryan Empire around 322 BCE.",
      explanationHi: "चंद्रगुप्त मौर्य ने लगभग 322 ईसा पूर्व में मौर्य साम्राज्य की स्थापना की थी।",
    },
    {
      topic: "Science",
      text: "What is the chemical symbol for potassium?",
      textHi: "पोटैशियम (Potassium) का रासायनिक प्रतीक क्या है?",
      options: ["P", "Pt", "K", "Po"],
      optionsHi: ["P", "Pt", "K", "Po"],
      answer: 2,
      explanation: "Potassium has the chemical symbol K, from the Latin word kalium.",
      explanationHi: "पोटैशियम का रासायनिक प्रतीक 'K' है, जो लैटिन शब्द 'kalium' से लिया गया है।",
      difficulty: "Easy",
    },
    {
      topic: "Indian Polity",
      text: "The Directive Principles of State Policy are found in which part of the Constitution?",
      textHi: "राज्य के नीति निदेशक तत्व संविधान के किस भाग में स्थित हैं?",
      options: ["Part II", "Part III", "Part IV", "Part V"],
      optionsHi: ["भाग II", "भाग III", "भाग IV", "भाग V"],
      answer: 2,
      explanation: "Directive Principles of State Policy are contained in Part IV of the Indian Constitution.",
      explanationHi: "राज्य के नीति निदेशक तत्व भारतीय संविधान के भाग IV (अनुच्छेद 36 से 51) में निहित हैं।",
      difficulty: "Hard",
    },
    {
      topic: "Geography",
      text: "The Tropic of Cancer passes through how many Indian states?",
      textHi: "कर्क रेखा भारत के कितने राज्यों से होकर गुजरती है?",
      options: ["6", "7", "8", "9"],
      optionsHi: ["6", "7", "8", "9"],
      answer: 2,
      explanation: "The Tropic of Cancer passes through eight Indian states.",
      explanationHi: "कर्क रेखा भारत के 8 राज्यों (गुजरात, राजस्थान, मध्य प्रदेश, छत्तीसगढ़, झारखंड, पश्चिम बंगाल, त्रिपुरा और मिजोरम) से होकर गुजरती है।",
    },
  ],
  "Banking Awareness": [
    {
      topic: "Banking Basics",
      text: "What does RBI stand for?",
      textHi: "RBI का पूरा नाम क्या है?",
      options: ["Regional Bank of India", "Reserve Bank of India", "Rural Bank of India", "Revenue Bank of India"],
      optionsHi: ["रीजनल बैंक ऑफ इंडिया", "रिज़र्व बैंक ऑफ इंडिया (भारतीय रिज़र्व बैंक)", "रूरल बैंक ऑफ इंडिया", "रेवेन्यू बैंक ऑफ इंडिया"],
      answer: 1,
      explanation: "RBI stands for Reserve Bank of India, the country's central bank.",
      explanationHi: "RBI का पूरा नाम भारतीय रिज़र्व बैंक (Reserve Bank of India) है, जो भारत का केंद्रीय बैंक है।",
      difficulty: "Easy",
    },
    {
      topic: "Banking Basics",
      text: "What is the full form of CRR in banking?",
      textHi: "बैंकिंग में CRR का पूर्ण रूप क्या है?",
      options: ["Cash Reserve Ratio", "Credit Reserve Rate", "Capital Return Ratio", "Cash Return Rate"],
      optionsHi: ["नकद आरक्षित अनुपात (Cash Reserve Ratio)", "क्रेडिट रिज़र्व रेट", "कैपिटल रिटर्न रेश्यो", "कैश रिटर्न रेट"],
      answer: 0,
      explanation: "CRR stands for Cash Reserve Ratio, the share of deposits banks must keep with RBI.",
      explanationHi: "CRR का अर्थ Cash Reserve Ratio (नकद आरक्षित अनुपात) है, जो बैंकों द्वारा RBI के पास रखी जाने वाली अनिवार्य नकद राशि है।",
    },
    {
      topic: "Financial Terms",
      text: "Which institution regulates the securities market in India?",
      textHi: "भारत में प्रतिभूति बाजार (Securities Market) को कौन सी संस्था नियंत्रित करती है?",
      options: ["RBI", "SEBI", "NABARD", "IRDAI"],
      optionsHi: ["RBI", "SEBI", "NABARD", "IRDAI"],
      answer: 1,
      explanation: "The Securities and Exchange Board of India (SEBI) regulates the securities market.",
      explanationHi: "भारतीय प्रतिभूति और विनिमय बोर्ड (SEBI) भारत में प्रतिभूति बाजार को नियंत्रित करता है।",
    },
    {
      topic: "Financial Terms",
      text: "What is the maximum amount insured per depositor under DICGC?",
      textHi: "DICGC के अंतर्गत प्रति जमाकर्ता अधिकतम कितनी राशि का बीमा किया जाता है?",
      options: ["₹1 lakh", "₹2 lakh", "₹5 lakh", "₹10 lakh"],
      optionsHi: ["₹1 लाख", "₹2 लाख", "₹5 लाख", "₹10 लाख"],
      answer: 2,
      explanation: "DICGC insures eligible bank deposits up to ₹5 lakh per depositor per bank.",
      explanationHi: "DICGC प्रति बैंक प्रति जमाकर्ता ₹5 लाख तक की पात्र बैंक जमा राशि का बीमा करता है।",
    },
  ],
};

type PostSeed = {
  examName: string;
  category: "upcoming" | "vacancy" | "syllabus";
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
  applyDeadline: string;
  examDateLabel: string;
  featured: boolean;
  daysAgo: number;
  importantDates: ExamDateItem[];
  vacancyBreakdown: VacancyRow[];
  syllabus: SyllabusSection[];
};

const postCatalog: PostSeed[] = [
  {
    examName: "SSC CGL",
    category: "vacancy",
    organizationEn: "Staff Selection Commission (SSC)",
    organizationHi: "कर्मचारी चयन आयोग (SSC)",
    titleEn: "SSC CGL 2026–27 Notification: 17,727+ Group B & C Vacancies, Dates & Tier-wise Syllabus",
    titleHi: "SSC CGL 2026–27 अधिसूचना: 17,727+ ग्रुप B और C रिक्तियां, तिथियां और टियर-वार सिलेबस",
    summaryEn: "Complete breakdown of SSC Combined Graduate Level vacancies across Income Tax, CBI, MEA, and GST Inspector posts along with the latest Tier-I and Tier-II exam pattern.",
    summaryHi: "आयकर, CBI, विदेश मंत्रालय और GST इंस्पेक्टर पदों पर SSC CGL की 17,727+ भर्तियों का पूरा विवरण और नवीनतम टियर-I व टियर-II परीक्षा पैटर्न।",
    bodyEn: "The Staff Selection Commission has released the annual calendar and vacancy projection for the Combined Graduate Level (CGL) recruitment cycle. Graduates aged 18–32 (post-dependent) can apply online for prestigious Group B Gazetted, Non-Gazetted, and Group C ministries. Selection comprises Tier-I (qualifying screening) and Tier-II (merit-deciding computer-based papers with Computer Knowledge and Data Entry Skill Test).",
    bodyHi: "कर्मचारी चयन आयोग (SSC) ने संयुक्त स्नातक स्तरीय (CGL) भर्ती चक्र के लिए अधिसूचना और संभावित रिक्तियों का विवरण जारी किया है। 18 से 32 वर्ष की आयु के स्नातक उम्मीदवार आयकर निरीक्षक, ASO, CBI सब-इंस्पेक्टर और विभिन्न केंद्रीय मंत्रालयों के पदों के लिए आवेदन कर सकते हैं। चयन प्रक्रिया दो चरणों (टियर-I स्क्रीनिंग और टियर-II मेरिट परीक्षा) में आयोजित की जाएगी।",
    vacancies: "17,727 Posts",
    eligibilityEn: "Bachelor's Degree in any discipline; Age 18–32 years",
    eligibilityHi: "किसी भी विषय में स्नातक डिग्री; आयु 18–32 वर्ष",
    applyDeadline: "15 Jan 2027",
    examDateLabel: "Mar–Apr 2027 (Tier-I)",
    featured: true,
    daysAgo: 1,
    importantDates: [
      { labelEn: "Online Application Starts", labelHi: "ऑनलाइन आवेदन प्रारंभ", dateEn: "10 Dec 2026", dateHi: "10 दिसंबर 2026" },
      { labelEn: "Last Date to Apply", labelHi: "आवेदन की अंतिम तिथि", dateEn: "15 Jan 2027", dateHi: "15 जनवरी 2027" },
      { labelEn: "Tier-I CBT Exam", labelHi: "टियर-I कंप्यूटर आधारित परीक्षा", dateEn: "Mar–Apr 2027", dateHi: "मार्च–अप्रैल 2027" },
      { labelEn: "Tier-II Main Exam", labelHi: "टियर-II मुख्य परीक्षा", dateEn: "Jul 2027 (Tentative)", dateHi: "जुलाई 2027 (संभावित)" },
    ],
    vacancyBreakdown: [
      { postEn: "Assistant Section Officer (MEA / CSS)", postHi: "सहायक अनुभाग अधिकारी (MEA / CSS)", count: "1,480", eligibilityEn: "Any Graduate (20–30 yrs)", eligibilityHi: "कोई भी स्नातक (20–30 वर्ष)" },
      { postEn: "Inspector of Income Tax / GST & Excise", postHi: "आयकर / GST एवं उत्पाद शुल्क निरीक्षक", count: "3,620", eligibilityEn: "Any Graduate (18–30 yrs)", eligibilityHi: "कोई भी स्नातक (18–30 वर्ष)" },
      { postEn: "Junior Statistical Officer (JSO)", postHi: "कनिष्ठ सांख्यिकी अधिकारी (JSO)", count: "640", eligibilityEn: "Graduate with 60% in Maths / Stats", eligibilityHi: "गणित/सांख्यिकी में 60% अंकों के साथ स्नातक" },
      { postEn: "Tax Assistant & Auditor (CAG / CBIC)", postHi: "कर सहायक एवं लेखा परीक्षक (CAG / CBIC)", count: "11,987", eligibilityEn: "Any Graduate + Skill Test", eligibilityHi: "स्नातक + टाइपिंग कौशल परीक्षा" },
    ],
    syllabus: [
      {
        stageEn: "Tier-I Examination (60 Minutes · 200 Marks)",
        stageHi: "टियर-I परीक्षा (60 मिनट · 200 अंक)",
        subjects: [
          { nameEn: "General Intelligence & Reasoning", nameHi: "सामान्य बुद्धिमत्ता और तर्कशक्ति", marks: "50 Marks (25 Qs)", topicsEn: ["Analogy & Classification", "Number & Alphabet Series", "Coding-Decoding", "Syllogism & Venn Diagrams", "Blood Relations & Direction Sense"], topicsHi: ["सादृश्य और वर्गीकरण", "संख्या व अक्षर श्रृंखला", "कोडिंग-डिकोडिंग", "न्याय निगमन और वेन आरेख", "रक्त संबंध और दिशा ज्ञान"] },
          { nameEn: "Quantitative Aptitude", nameHi: "मात्रात्मक अभिरुचि (गणित)", marks: "50 Marks (25 Qs)", topicsEn: ["Percentage, Profit & Loss", "Ratio, Proportion & Averages", "Time, Work & Speed-Distance", "Trigonometry, Geometry & Mensuration", "Data Interpretation"], topicsHi: ["प्रतिशत, लाभ और हानि", "अनुपात, समानुपात और औसत", "समय, कार्य और चाल-दूरी", "त्रिकोणमिति, ज्यामिति और क्षेत्रमिति", "आंकड़ों की व्याख्या (DI)"] },
          { nameEn: "General Awareness", nameHi: "सामान्य जागरूकता", marks: "50 Marks (25 Qs)", topicsEn: ["Indian History & Polity", "Geography & Environment", "Indian Economy & Budget", "General Science (Physics, Chemistry, Biology)", "Current Affairs & Sports"], topicsHi: ["भारतीय इतिहास और राजव्यवस्था", "भूगोल और पर्यावरण", "भारतीय अर्थव्यवस्था व बजट", "सामान्य विज्ञान", "समसामयिकी व खेल"] },
          { nameEn: "English Comprehension", nameHi: "अंग्रेजी समझ (English)", marks: "50 Marks (25 Qs)", topicsEn: ["Reading Comprehension", "Error Spotting & Sentence Improvement", "Synonyms, Antonyms & Idioms", "Active/Passive & Direct/Indirect"], topicsHi: ["पठन बोध (Comprehension)", "त्रुटि पहचान व वाक्य सुधार", "पर्यायवाची, विलोम और मुहावरे", "वाच्य एवं कथन परिवर्तन"] },
        ],
      },
      {
        stageEn: "Tier-II Merit Paper (2 Hours 15 Minutes · 390 Marks)",
        stageHi: "टियर-II मेरिट पेपर (2 घंटे 15 मिनट · 390 अंक)",
        subjects: [
          { nameEn: "Mathematical Abilities & Reasoning", nameHi: "गणितीय योग्यता एवं तर्कशक्ति", marks: "180 Marks (60 Qs)", topicsEn: ["Advanced Algebra & Number System", "Mensuration 2D/3D & Coordinate Geometry", "Probability & Statistics", "Statement-Assumption & Puzzles"], topicsHi: ["बीजगणित व संख्या पद्धति", "क्षेत्रमिति 2D/3D व निर्देशांक ज्यामिति", "प्रायिकता और सांख्यिकी", "कथन-धारणा और पहेलियाँ"] },
          { nameEn: "English Language & General Awareness", nameHi: "अंग्रेजी भाषा एवं सामान्य ज्ञान", marks: "210 Marks (70 Qs)", topicsEn: ["Cloze Test & Para Jumbles", "Vocabulary & Grammar Usage", "Constitutional Governance & Science Tech"], topicsHi: ["क्लोज़ टेस्ट और पैरा जंबल्स", "शब्दावली और व्याकरण", "संवैधानिक शासन व विज्ञान प्रौद्योगिकी"] },
        ],
      },
    ],
  },
  {
    examName: "UPSC CSE",
    category: "upcoming",
    organizationEn: "Union Public Service Commission (UPSC)",
    organizationHi: "संघ लोक सेवा आयोग (UPSC)",
    titleEn: "UPSC Civil Services (IAS / IPS / IFS) 2027: Exam Calendar, 1,056 Vacancies & Prelims-Mains Syllabus",
    titleHi: "UPSC सिविल सेवा (IAS / IPS / IFS) 2027: परीक्षा कैलेंडर, 1,056 पद और प्रारंभिक-मुख्य पाठ्यक्रम",
    summaryEn: "Stay ahead of the UPSC CSE 2027 cycle with Prelims GS-I & CSAT syllabus, Mains 9-paper structure, eligibility rules, and preparation timeline.",
    summaryHi: "UPSC सिविल सेवा 2027 परीक्षा कैलेंडर, प्रारंभिक GS-I व CSAT सिलेबस, मुख्य परीक्षा के 9 पेपर और पात्रता मानदंड की संपूर्ण जानकारी।",
    bodyEn: "The Union Public Service Commission conducts the Civil Services Examination annually across three rigorous stages: Preliminary (Objective), Mains (Written Descriptive), and Personality Test (Interview). Prelims consists of General Studies Paper-I (merit for Mains cutoff) and CSAT Paper-II (33% qualifying). Aspirants should build strong NCERT fundamentals alongside daily current affairs and answer writing.",
    bodyHi: "संघ लोक सेवा आयोग (UPSC) द्वारा प्रतिवर्ष तीन चरणों—प्रारंभिक परीक्षा (वस्तुनिष्ठ), मुख्य परीक्षा (वर्णनात्मक लिखित) और साक्षात्कार—के माध्यम से IAS, IPS व IFS सेवाओं के लिए चयन किया जाता है। प्रारंभिक परीक्षा में सामान्य अध्ययन पेपर-I (कटऑफ हेतु) और CSAT पेपर-II (33% अर्हक) शामिल होते हैं।",
    vacancies: "1,056 Posts",
    eligibilityEn: "Graduate from recognized University; Age 21–32 years",
    eligibilityHi: "मान्यता प्राप्त विश्वविद्यालय से स्नातक; आयु 21–32 वर्ष",
    applyDeadline: "05 Mar 2027",
    examDateLabel: "23 May 2027 (Prelims)",
    featured: true,
    daysAgo: 2,
    importantDates: [
      { labelEn: "Official Notification Release", labelHi: "आधिकारिक अधिसूचना जारी", dateEn: "12 Feb 2027", dateHi: "12 फरवरी 2027" },
      { labelEn: "Online Form Deadline", labelHi: "ऑनलाइन आवेदन अंतिम तिथि", dateEn: "05 Mar 2027", dateHi: "05 मार्च 2027" },
      { labelEn: "Civil Services Prelims Exam", labelHi: "सिविल सेवा प्रारंभिक परीक्षा", dateEn: "23 May 2027", dateHi: "23 मई 2027" },
      { labelEn: "Civil Services Mains Exam", labelHi: "सिविल सेवा मुख्य परीक्षा", dateEn: "Sep 2027", dateHi: "सितंबर 2027" },
    ],
    vacancyBreakdown: [
      { postEn: "Indian Administrative Service (IAS)", postHi: "भारतीय प्रशासनिक सेवा (IAS)", count: "180", eligibilityEn: "Graduate, Age 21–32", eligibilityHi: "स्नातक, आयु 21–32 वर्ष" },
      { postEn: "Indian Police Service (IPS)", postHi: "भारतीय पुलिस सेवा (IPS)", count: "200", eligibilityEn: "Graduate + Physical Standards", eligibilityHi: "स्नातक + शारीरिक मानक" },
      { postEn: "Indian Foreign & Revenue Services (IFS / IRS)", postHi: "भारतीय विदेश एवं राजस्व सेवा (IFS / IRS)", count: "676", eligibilityEn: "Graduate, 6 Attempts (Gen)", eligibilityHi: "स्नातक, 6 अवसर (सामान्य)" },
    ],
    syllabus: [
      {
        stageEn: "Prelims Stage (GS Paper-I & CSAT Paper-II · 400 Marks)",
        stageHi: "प्रारंभिक परीक्षा (सामान्य अध्ययन पेपर-I व CSAT पेपर-II · 400 अंक)",
        subjects: [
          { nameEn: "General Studies Paper-I", nameHi: "सामान्य अध्ययन पेपर-I", marks: "200 Marks (100 Qs)", topicsEn: ["Current Events of National & International Importance", "History of India & Indian National Movement", "Indian & World Geography", "Indian Polity, Constitution & Panchayati Raj", "Economic & Social Development, Ecology & Science"], topicsHi: ["राष्ट्रीय और अंतर्राष्ट्रीय महत्व की समसामयिक घटनाएँ", "भारत का इतिहास एवं भारतीय राष्ट्रीय आंदोलन", "भारत एवं विश्व भूगोल", "भारतीय राजव्यवस्था, संविधान एवं पंचायती राज", "आर्थिक विकास, पारिस्थितिकी और सामान्य विज्ञान"] },
          { nameEn: "CSAT Paper-II (33% Qualifying)", nameHi: "CSAT पेपर-II (33% अर्हक)", marks: "200 Marks (80 Qs)", topicsEn: ["Comprehension & Interpersonal Skills", "Logical Reasoning & Analytical Ability", "Basic Numeracy & Data Interpretation (Class X level)"], topicsHi: ["बोधगम्यता (Comprehension)", "तार्किक कौशल और विश्लेषणात्मक क्षमता", "आधारभूत संख्यात्मक योग्यता एवं आंकड़े (कक्षा 10 स्तर)"] },
        ],
      },
    ],
  },
  {
    examName: "Railway RRB NTPC",
    category: "vacancy",
    organizationEn: "Railway Recruitment Board (RRB)",
    organizationHi: "रेलवे भर्ती बोर्ड (RRB)",
    titleEn: "RRB NTPC Mega Recruitment: 11,558 Graduate & 12th-Pass Railway Posts, Zone Vacancies & CBT Syllabus",
    titleHi: "RRB NTPC महाभर्ती: स्नातक व 12वीं पास 11,558 रेलवे पद, ज़ोन-वार रिक्तियां और CBT सिलेबस",
    summaryEn: "Station Master, Goods Train Manager, Commercial Apprentice, and Junior Clerk openings across Indian Railways with full CBT-1 and CBT-2 exam structure.",
    summaryHi: "भारतीय रेलवे में स्टेशन मास्टर, गुड्स ट्रेन मैनेजर, कमर्शियल अप्रेंटिस और जूनियर क्लर्क पदों की भर्ती तथा CBT-1 व CBT-2 का पूरा सिलेबस।",
    bodyEn: "The Railway Recruitment Boards have announced 11,558 Non-Technical Popular Categories (NTPC) vacancies split between Graduate Level (8,113 posts) and 10+2 Undergraduate Level (3,445 posts). Both stages feature 1/3rd negative marking, followed by CBAT (for Station Master) or Typing Skill Test (for Clerk/Typist posts).",
    bodyHi: "रेलवे भर्ती बोर्ड (RRB) ने गैर-तकनीकी लोकप्रिय श्रेणियों (NTPC) के अंतर्गत 11,558 पदों (8,113 स्नातक स्तर एवं 3,445 इंटरमीडिएट स्तर) पर भर्ती की घोषणा की है। परीक्षा में 1/3 नकारात्मक अंकन होगा और चयन CBT-1, CBT-2 तथा कौशल/एप्टीट्यूड टेस्ट के आधार पर किया जाएगा।",
    vacancies: "11,558 Posts",
    eligibilityEn: "12th Pass (UG Level) / Bachelor's Degree (Graduate Level)",
    eligibilityHi: "12वीं पास (अंडरग्रेजुएट) / स्नातक डिग्री (ग्रेजुएट स्तर)",
    applyDeadline: "28 Jan 2027",
    examDateLabel: "Apr–May 2027 (CBT-1)",
    featured: true,
    daysAgo: 3,
    importantDates: [
      { labelEn: "Application Window Opens", labelHi: "आवेदन विंडो प्रारंभ", dateEn: "20 Dec 2026", dateHi: "20 दिसंबर 2026" },
      { labelEn: "Last Date for Fee & Form", labelHi: "शुल्क व फॉर्म की अंतिम तिथि", dateEn: "28 Jan 2027", dateHi: "28 जनवरी 2027" },
      { labelEn: "CBT-1 Exam Schedule", labelHi: "CBT-1 परीक्षा तिथि", dateEn: "Apr–May 2027", dateHi: "अप्रैल–मई 2027" },
    ],
    vacancyBreakdown: [
      { postEn: "Station Master & Goods Train Manager", postHi: "स्टेशन मास्टर एवं गुड्स ट्रेन मैनेजर", count: "4,134", eligibilityEn: "Graduate (18–36 yrs)", eligibilityHi: "स्नातक (18–36 वर्ष)" },
      { postEn: "Chief Commercial cum Ticket Supervisor", postHi: "मुख्य वाणिज्यिक सह टिकट पर्यवेक्षक", count: "1,736", eligibilityEn: "Graduate (18–36 yrs)", eligibilityHi: "स्नातक (18–36 वर्ष)" },
      { postEn: "Junior Clerk cum Typist / Accounts Clerk", postHi: "कनिष्ठ लिपिक सह टंकक / लेखा लिपिक", count: "5,688", eligibilityEn: "12th Pass (18–33 yrs)", eligibilityHi: "12वीं पास (18–33 वर्ष)" },
    ],
    syllabus: [
      {
        stageEn: "CBT-1 Exam Pattern (90 Minutes · 100 Questions)",
        stageHi: "CBT-1 परीक्षा पैटर्न (90 मिनट · 100 प्रश्न)",
        subjects: [
          { nameEn: "Mathematics", nameHi: "गणित", marks: "30 Marks (30 Qs)", topicsEn: ["Number System, Decimals & Fractions", "LCM/HCF, Ratio, Percentage", "Mensuration, Time & Work, SI/CI", "Elementary Algebra & Geometry"], topicsHi: ["संख्या पद्धति, दशमलव और भिन्न", "ल.स./म.स., अनुपात और प्रतिशत", "क्षेत्रमिति, समय-कार्य, साधारण व चक्रवृद्धि ब्याज", "प्रारंभिक बीजगणित और ज्यामिति"] },
          { nameEn: "General Intelligence & Reasoning", nameHi: "सामान्य बुद्धिमत्ता और तर्कशक्ति", marks: "30 Marks (30 Qs)", topicsEn: ["Analogies & Coding-Decoding", "Mathematical Operations & Venn Diagrams", "Puzzles, Data Sufficiency & Syllogism"], topicsHi: ["सादृश्य और कोडिंग-डिकोडिंग", "गणितीय संक्रियाएँ और वेन आरेख", "पहेलियाँ, आंकड़ा पर्याप्तता और न्याय निगमन"] },
          { nameEn: "General Awareness", nameHi: "सामान्य जागरूकता", marks: "40 Marks (40 Qs)", topicsEn: ["Current Events & Indian Railways Facts", "History, Polity & Indian Geography", "General Science & Life Sciences (10th CBSE level)", "UN, Space & Nuclear Programs of India"], topicsHi: ["समसामयिक घटनाएँ व भारतीय रेलवे तथ्य", "इतिहास, राजव्यवस्था और भूगोल", "सामान्य एवं जीव विज्ञान (10वीं स्तर)", "अंतरिक्ष, परमाणु कार्यक्रम और अंतर्राष्ट्रीय संगठन"] },
        ],
      },
    ],
  },
  {
    examName: "IBPS PO",
    category: "syllabus",
    organizationEn: "Institute of Banking Personnel Selection (IBPS)",
    organizationHi: "बैंकिंग कार्मिक चयन संस्थान (IBPS)",
    titleEn: "IBPS PO & SBI PO 2027 Complete Syllabus Guide: Prelims, Mains, Descriptive Test & Banking Awareness",
    titleHi: "IBPS PO व SBI PO 2027 संपूर्ण सिलेबस गाइड: प्रारंभिक, मुख्य, वर्णनात्मक परीक्षा व बैंकिंग जागरूकता",
    summaryEn: "Sectional timing, high-weightage Reasoning puzzles, Data Interpretation sets, and Financial & Banking Awareness topics for 6,000+ Probationary Officer posts.",
    summaryHi: "6,000+ प्रोबेशनरी ऑफिसर (PO) पदों के लिए सेक्शनल समय सीमा, रीज़निंग पज़ल्स, डेटा इंटरप्रिटेशन और बैंकिंग जागरूकता का विस्तृत पाठ्यक्रम।",
    bodyEn: "Public Sector Bank Officer exams (IBPS PO and SBI PO) test speed, accuracy, and financial awareness across three phases: Prelims (60-minute sectional test), Mains (Objective + 30-minute Descriptive Essay & Letter), and Group Discussion / Interview. Mastering Seating Arrangement, DI Caselets, and RBI Monetary Policy gives aspirants a decisive edge.",
    bodyHi: "सरकारी बैंकों में पीओ (IBPS PO और SBI PO) परीक्षा तीन चरणों में होती है: प्रारंभिक परीक्षा (60 मिनट का सेक्शनल टेस्ट), मुख्य परीक्षा (वस्तुनिष्ठ + 30 मिनट का निबंध व पत्र लेखन), और साक्षात्कार। सिटिंग अरेंजमेंट, डेटा इंटरप्रिटेशन और आरबीआई की मौद्रिक नीति पर पकड़ से सफलता सुनिश्चित होती है।",
    vacancies: "6,000+ Posts",
    eligibilityEn: "Graduate in any discipline; Age 20–30 years",
    eligibilityHi: "किसी भी विषय में स्नातक; आयु 20–30 वर्ष",
    applyDeadline: "22 Feb 2027",
    examDateLabel: "May 2027 (Prelims)",
    featured: false,
    daysAgo: 5,
    importantDates: [
      { labelEn: "IBPS Calendar Notification", labelHi: "IBPS परीक्षा कैलेंडर जारी", dateEn: "16 Jan 2027", dateHi: "16 जनवरी 2027" },
      { labelEn: "Registration Closes", labelHi: "पंजीकरण की अंतिम तिथि", dateEn: "22 Feb 2027", dateHi: "22 फरवरी 2027" },
      { labelEn: "Prelims Exam Dates", labelHi: "प्रारंभिक परीक्षा तिथियां", dateEn: "May 2027", dateHi: "मई 2027" },
    ],
    vacancyBreakdown: [
      { postEn: "IBPS Probationary Officer (11 Public Banks)", postHi: "IBPS प्रोबेशनरी ऑफिसर (11 सरकारी बैंक)", count: "4,455", eligibilityEn: "Any Graduate (20–30 yrs)", eligibilityHi: "कोई भी स्नातक (20–30 वर्ष)" },
      { postEn: "SBI Probationary Officer (PO)", postHi: "SBI प्रोबेशनरी ऑफिसर (PO)", count: "1,600+", eligibilityEn: "Any Graduate (21–30 yrs)", eligibilityHi: "कोई भी स्नातक (21–30 वर्ष)" },
    ],
    syllabus: [
      {
        stageEn: "Mains & Interview Preparation Topics (225 Marks)",
        stageHi: "मुख्य परीक्षा एवं साक्षात्कार सिलेबस (225 अंक)",
        subjects: [
          { nameEn: "Reasoning & Computer Aptitude", nameHi: "तर्कशक्ति व कंप्यूटर अभिरुचि", marks: "60 Marks", topicsEn: ["Floor, Box & Circular Seating Puzzles", "Input-Output & Coded Inequalities", "Critical Reasoning & Course of Action", "Computer Networking & DBMS Basics"], topicsHi: ["फ्लोर, बॉक्स व वृत्ताकार पहेलियाँ", "इनपुट-आउटपुट व असमानता", "तर्कसंगत निर्णय व कार्यप्रणाली", "कंप्यूटर नेटवर्किंग व DBMS आधार"] },
          { nameEn: "Data Analysis & Interpretation", nameHi: "आंकड़ा विश्लेषण एवं व्याख्या", marks: "60 Marks", topicsEn: ["Caselet, Radar & Funnel DI", "Probability & Permutation-Combination", "Quadratic Equations & Quantity Comparison"], topicsHi: ["केसलेट, रडार व फनेल DI", "प्रायिकता व क्रमचय-संचय", "द्विघात समीकरण व मात्रा तुलना"] },
          { nameEn: "General, Economy & Banking Awareness", nameHi: "सामान्य, आर्थिक एवं बैंकिंग जागरूकता", marks: "40 Marks", topicsEn: ["RBI Monetary Policy, Repo/CRR/SLR", "Union Budget, Economic Survey & Schemes", "SEBI, NABARD, Basel Norms & NPAs", "Last 6 Months Financial Current Affairs"], topicsHi: ["RBI मौद्रिक नीति, रेपो/CRR/SLR", "केंद्रीय बजट, आर्थिक सर्वेक्षण व योजनाएँ", "SEBI, NABARD, बेसल मानक व NPA", "पिछले 6 माह का वित्तीय करंट अफेयर्स"] },
        ],
      },
    ],
  },
  {
    examName: "SSC CHSL",
    category: "upcoming",
    organizationEn: "Staff Selection Commission (SSC)",
    organizationHi: "कर्मचारी चयन आयोग (SSC)",
    titleEn: "SSC CHSL (10+2) 2027 Upcoming Exam: 3,712 LDC, JSA & DEO Vacancies & Complete Syllabus",
    titleHi: "SSC CHSL (10+2) 2027 आगामी परीक्षा: 3,712 LDC, JSA व DEO पद और संपूर्ण पाठ्यक्रम",
    summaryEn: "Great opportunity for 12th-pass candidates seeking Central Government clerical and Data Entry Operator posts with pay levels up to Level-5.",
    summaryHi: "12वीं पास उम्मीदवारों के लिए केंद्र सरकार में LDC, JSA और डाटा एंट्री ऑपरेटर (DEO) पदों पर भर्ती का सुनहरा अवसर।",
    bodyEn: "SSC Combined Higher Secondary Level (CHSL) recruits Lower Division Clerks (LDC), Junior Secretariat Assistants (JSA), and Data Entry Operators (DEO) across central ministries and CAG offices. Candidates aged 18–27 who have passed Class 12th are eligible to apply.",
    bodyHi: "SSC CHSL परीक्षा के माध्यम से केंद्र सरकार के विभिन्न मंत्रालयों और विभागों में लोअर डिवीजन क्लर्क (LDC), जूनियर सेक्रेटेरिएट असिस्टेंट (JSA) और डाटा एंट्री ऑपरेटर (DEO) के पदों पर भर्ती की जाती है। 18 से 27 वर्ष के 12वीं पास उम्मीदवार आवेदन कर सकते हैं।",
    vacancies: "3,712 Posts",
    eligibilityEn: "12th Pass (10+2) from a recognized Board; Age 18–27",
    eligibilityHi: "मान्यता प्राप्त बोर्ड से 12वीं पास; आयु 18–27 वर्ष",
    applyDeadline: "10 Mar 2027",
    examDateLabel: "Jun 2027 (Tier-I)",
    featured: false,
    daysAgo: 6,
    importantDates: [
      { labelEn: "Notification & Apply Start", labelHi: "अधिसूचना एवं आवेदन प्रारंभ", dateEn: "08 Feb 2027", dateHi: "08 फरवरी 2027" },
      { labelEn: "Last Date for Submission", labelHi: "आवेदन की अंतिम तिथि", dateEn: "10 Mar 2027", dateHi: "10 मार्च 2027" },
      { labelEn: "Tier-I Computer Exam", labelHi: "टियर-I कंप्यूटर परीक्षा", dateEn: "Jun 2027", dateHi: "जून 2027" },
    ],
    vacancyBreakdown: [
      { postEn: "Lower Division Clerk (LDC) / JSA", postHi: "लोअर डिवीजन क्लर्क (LDC) / JSA", count: "3,180", eligibilityEn: "12th Pass + Typing (35 WPM Eng / 30 Hindi)", eligibilityHi: "12वीं पास + टाइपिंग (35 WPM Eng / 30 Hindi)" },
      { postEn: "Data Entry Operator (DEO / Grade A)", postHi: "डाटा एंट्री ऑपरेटर (DEO / ग्रेड A)", count: "532", eligibilityEn: "12th Pass (Science/Maths for CAG)", eligibilityHi: "12वीं पास (CAG हेतु विज्ञान/गणित)" },
    ],
    syllabus: [
      {
        stageEn: "CHSL Tier-I & Tier-II Core Syllabus",
        stageHi: "CHSL टियर-I व टियर-II मुख्य पाठ्यक्रम",
        subjects: [
          { nameEn: "English & Quantitative Aptitude", nameHi: "अंग्रेजी एवं गणित", marks: "50 + 50 Marks", topicsEn: ["Spot the Error, Fill in the Blanks, Idioms", "Percentage, Ratio, Profit-Loss, Mensuration", "Algebraic Identities & Trigonometry"], topicsHi: ["त्रुटि पहचान, रिक्त स्थान और मुहावरे", "प्रतिशत, अनुपात, लाभ-हानि, क्षेत्रमिति", "बीजगणितीय सर्वसमिकाएं एवं त्रिकोणमिति"] },
          { nameEn: "General Intelligence & Awareness", nameHi: "तर्कशक्ति एवं सामान्य जागरूकता", marks: "50 + 50 Marks", topicsEn: ["Symbolic Operations, Paper Folding & Mirror Images", "History, Culture, Geography & Economic Scene", "Scientific Research & Static GK"], topicsHi: ["प्रतीकात्मक संक्रियाएं, पेपर फोल्डिंग और दर्पण प्रतिबिंब", "इतिहास, संस्कृति, भूगोल और अर्थव्यवस्था", "वैज्ञानिक अनुसंधान और स्टैटिक GK"] },
        ],
      },
    ],
  },
  {
    examName: "State PSC",
    category: "syllabus",
    organizationEn: "State Public Service Commissions & Police Boards",
    organizationHi: "राज्य लोक सेवा आयोग एवं पुलिस भर्ती बोर्ड",
    titleEn: "State PSC & Police Constable 2027: Upcoming State Vacancies, Physical Standards & Bilingual Syllabus",
    titleHi: "राज्य PSC व पुलिस कांस्टेबल 2027: आगामी राज्य भर्तियां, शारीरिक मानक और द्विभाषी पाठ्यक्रम",
    summaryEn: "Combined preparation roadmap for UPPSC, BPSC, MPPSC, RAS, and State Police Constable/SI exams covering State GK, Polity, and Reasoning.",
    summaryHi: "UPPSC, BPSC, MPPSC, RAS और राज्य पुलिस कांस्टेबल/SI परीक्षाओं के लिए राज्य विशेष GK, राजव्यवस्था और रीज़निंग का संपूर्ण रोडमैप।",
    bodyEn: "State Public Service Commissions and State Police Recruitment Boards offer massive annual opportunities in both Hindi and English mediums. State PCS Prelims emphasize Indian Polity, Modern History, Geography, and State-Specific GK, whereas Police Recruitment tests Quantitative Aptitude, Reasoning, Hindi/General Knowledge, and Physical Efficiency.",
    bodyHi: "राज्य लोक सेवा आयोग (PCS) और राज्य पुलिस भर्ती बोर्ड प्रतिवर्ष हिंदी एवं अंग्रेजी दोनों माध्यमों में बड़ी संख्या में भर्तियां निकालते हैं। PCS परीक्षा में भारतीय राजव्यवस्था, आधुनिक इतिहास और राज्य विशेष सामान्य ज्ञान पर विशेष जोर रहता है, जबकि पुलिस भर्ती में गणित, तर्कशक्ति, सामान्य ज्ञान और शारीरिक दक्षता की जांच होती है।",
    vacancies: "25,000+ State Posts",
    eligibilityEn: "12th Pass (Constable) / Graduate (PCS & SI)",
    eligibilityHi: "12वीं पास (कांस्टेबल) / स्नातक (PCS और SI)",
    applyDeadline: "Ongoing Cycles",
    examDateLabel: "Q2–Q3 2027",
    featured: false,
    daysAgo: 8,
    importantDates: [
      { labelEn: "State PCS Prelims Windows", labelHi: "राज्य PCS प्रारंभिक परीक्षा विंडो", dateEn: "May–Jul 2027", dateHi: "मई–जुलाई 2027" },
      { labelEn: "Police Written & PET Cycles", labelHi: "पुलिस लिखित एवं शारीरिक परीक्षा", dateEn: "Apr–Aug 2027", dateHi: "अप्रैल–अगस्त 2027" },
    ],
    vacancyBreakdown: [
      { postEn: "State PCS (SDM, DSP, BDO, Naib Tehsildar)", postHi: "राज्य PCS (SDM, DSP, BDO, नायब तहसीलदार)", count: "2,200+", eligibilityEn: "Any Graduate (21–40 yrs)", eligibilityHi: "कोई भी स्नातक (21–40 वर्ष)" },
      { postEn: "Police Sub-Inspector & Constable", postHi: "पुलिस उप-निरीक्षक (SI) एवं कांस्टेबल", count: "23,000+", eligibilityEn: "12th / Graduate + PET/PST", eligibilityHi: "12वीं / स्नातक + शारीरिक दक्षता" },
    ],
    syllabus: [
      {
        stageEn: "State PCS & Police Written Syllabus",
        stageHi: "राज्य PCS व पुलिस लिखित परीक्षा पाठ्यक्रम",
        subjects: [
          { nameEn: "General Studies & State Special GK", nameHi: "सामान्य अध्ययन एवं राज्य विशेष GK", marks: "150–200 Marks", topicsEn: ["Indian Constitution & Panchayati Raj", "State History, Art, Culture & Rivers", "Current Affairs, Census & Welfare Schemes"], topicsHi: ["भारतीय संविधान एवं पंचायती राज", "राज्य का इतिहास, कला, संस्कृति और नदियाँ", "समसामयिकी, जनगणना और जनकल्याणकारी योजनाएँ"] },
          { nameEn: "Numerical, Mental Ability & General Hindi", nameHi: "संख्यात्मक, मानसिक योग्यता व सामान्य हिंदी", marks: "100–150 Marks", topicsEn: ["Profit & Loss, Ratio, Average & Time-Distance", "Series, Blood Relations & Direction Sense", "Hindi Grammar, Sandhi, Samas & Tatsam-Tadbhav"], topicsHi: ["लाभ-हानि, अनुपात, औसत व समय-दूरी", "श्रृंखला, रक्त संबंध और दिशा ज्ञान", "हिंदी व्याकरण, संधि, समास व तत्सम-तद्भव"] },
        ],
      },
    ],
  },
];

let pending: Promise<void> | null = null;
export function ensureSeed() {
  if (!pending) pending = seed().catch(e => { pending = null; throw e; });
  return pending;
}
async function seed() {
  if (process.env.DATABASE_URL) {
    await db.execute(sql`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "theme" text DEFAULT 'light' NOT NULL`);
    await db.execute(sql`ALTER TABLE "questions" ADD COLUMN IF NOT EXISTS "text_hi" text`);
    await db.execute(sql`ALTER TABLE "questions" ADD COLUMN IF NOT EXISTS "options_hi" jsonb`);
    await db.execute(sql`ALTER TABLE "questions" ADD COLUMN IF NOT EXISTS "explanation_hi" text`);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "exam_posts" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "exam_id" uuid REFERENCES "exams"("id") ON DELETE SET NULL,
        "category" text DEFAULT 'upcoming' NOT NULL,
        "organization_en" text NOT NULL,
        "organization_hi" text NOT NULL,
        "title_en" text NOT NULL,
        "title_hi" text NOT NULL,
        "summary_en" text NOT NULL,
        "summary_hi" text NOT NULL,
        "body_en" text NOT NULL,
        "body_hi" text NOT NULL,
        "vacancies" text NOT NULL,
        "eligibility_en" text NOT NULL,
        "eligibility_hi" text NOT NULL,
        "apply_deadline" text NOT NULL,
        "exam_date_label" text NOT NULL,
        "important_dates" jsonb DEFAULT '[]'::jsonb NOT NULL,
        "vacancy_breakdown" jsonb DEFAULT '[]'::jsonb NOT NULL,
        "syllabus" jsonb DEFAULT '[]'::jsonb NOT NULL,
        "featured" boolean DEFAULT false NOT NULL,
        "published_at" timestamp DEFAULT now() NOT NULL
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "newsletter_subscribers" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "email" text NOT NULL UNIQUE,
        "language" text DEFAULT 'both' NOT NULL,
        "categories" jsonb DEFAULT '[]'::jsonb NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL
      )
    `);
  }

  const existingExams = await db.select({ id: exams.id }).from(exams).limit(1);
  const examIdByName = new Map<string, string>();

  if (!existingExams.length) {
    const demo = (await db.insert(users).values({ name: "Alex Morgan", email: "demo@examly.com", mobile: "9999999999", passwordHash: hashPassword("Demo@123") }).returning())[0];
    await db.insert(users).values({ name: "Platform Admin", email: "admin@examly.com", mobile: "9000000000", passwordHash: hashPassword("Admin@123"), role: "admin" });
    let firstExamId = "";
    const sampleIds: string[] = [];
    for (const item of catalog) {
      const exam = (await db.insert(exams).values({ name: item.name, category: item.category, icon: item.icon, color: item.color, description: item.description }).returning())[0];
      examIdByName.set(item.name, exam.id);
      if (!firstExamId) firstExamId = exam.id;
      for (const subjectName of item.subjects) {
        const subject = (await db.insert(subjects).values({ examId: exam.id, name: subjectName }).returning())[0];
        const topicMap = new Map<string, string>();
        for (const q of bank[subjectName]) {
          if (!topicMap.has(q.topic)) {
            const topic = (await db.insert(topics).values({ subjectId: subject.id, name: q.topic }).returning())[0];
            topicMap.set(q.topic, topic.id);
          }
          const inserted = (await db.insert(questions).values({
            examId: exam.id,
            subjectId: subject.id,
            topicId: topicMap.get(q.topic),
            text: q.text,
            textHi: q.textHi,
            options: q.options,
            optionsHi: q.optionsHi,
            correctAnswers: [q.answer],
            explanation: q.explanation,
            explanationHi: q.explanationHi,
            difficulty: q.difficulty ?? "Medium",
            year: q.year,
            language: "Bilingual",
            source: "Examly curated practice",
            tags: [q.topic],
          }).returning())[0];
          if (item.name === "SSC CGL") sampleIds.push(inserted.id);
        }
      }
    }
    for (let i = 0; i < 7; i++) {
      const ids = sampleIds.slice(i, i + 10);
      const date = new Date(Date.now() - i * 86400000);
      await db.insert(attempts).values({ userId: demo.id, examId: firstExamId, title: i % 2 ? "SSC CGL Topic Practice" : "SSC CGL Mock Test", mode: i % 2 ? "practice" : "mock", status: "completed", questionIds: ids, responses: {}, duration: 30, score: 6 + (i % 4), maxScore: 10, correct: 6 + (i % 4), incorrect: 4 - (i % 4), timeSpent: 820 + i * 95, startedAt: date, completedAt: date });
    }
  } else {
    const allExams = await db.select().from(exams);
    for (const e of allExams) examIdByName.set(e.name, e.id);

    const missingHindi = await db.select({ id: questions.id, text: questions.text }).from(questions).where(isNull(questions.textHi)).limit(1);
    if (missingHindi.length) {
      const allBankQs = Object.values(bank).flat();
      await Promise.all(allBankQs.map(q =>
        db.update(questions).set({
          textHi: q.textHi,
          optionsHi: q.optionsHi,
          explanationHi: q.explanationHi,
          language: "Bilingual",
        }).where(and(eq(questions.text, q.text), isNull(questions.textHi)))
      ));
    }
  }

  const existingPosts = await db.select({ id: examPosts.id }).from(examPosts).limit(1);
  if (!existingPosts.length) {
    for (const p of postCatalog) {
      await db.insert(examPosts).values({
        examId: examIdByName.get(p.examName) ?? null,
        category: p.category,
        organizationEn: p.organizationEn,
        organizationHi: p.organizationHi,
        titleEn: p.titleEn,
        titleHi: p.titleHi,
        summaryEn: p.summaryEn,
        summaryHi: p.summaryHi,
        bodyEn: p.bodyEn,
        bodyHi: p.bodyHi,
        vacancies: p.vacancies,
        eligibilityEn: p.eligibilityEn,
        eligibilityHi: p.eligibilityHi,
        applyDeadline: p.applyDeadline,
        examDateLabel: p.examDateLabel,
        importantDates: p.importantDates,
        vacancyBreakdown: p.vacancyBreakdown,
        syllabus: p.syllabus,
        featured: p.featured,
        publishedAt: new Date(Date.now() - p.daysAgo * 86400000),
      });
    }
  }
}
