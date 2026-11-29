import { db } from "@/db";
import { exams, subjects, topics, questions, users, attempts, examPosts, type ExamDateItem, type VacancyRow, type SyllabusSection } from "@/db/schema";
import { eq, and, isNull, sql } from "drizzle-orm";
import { hashPassword } from "@/lib/auth";

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\+/g, " plus ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 96) || "item";
}

const catalog = [
  { name: "SSC CGL", category: "SSC Exams", icon: "layers", color: "blue", description: "Combined Graduate Level examination", subjects: ["Quantitative Aptitude", "General Intelligence", "English Language", "General Awareness", "Current Affairs"] },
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
  "Current Affairs": [
    {
      topic: "National Affairs",
      text: "Which organization conducts the Digital India BHASHINI mission for regional language translation?",
      textHi: "क्षेत्रीय भाषा अनुवाद के लिए 'डिजिटल इंडिया भाषिनी' मिशन किस मंत्रालय द्वारा संचालित है?",
      options: ["Ministry of Education", "MeitY", "Ministry of Home Affairs", "NITI Aayog"],
      optionsHi: ["शिक्षा मंत्रालय", "इलेक्ट्रॉनिक्स और आईटी मंत्रालय (MeitY)", "गृह मंत्रालय", "नीति आयोग"],
      answer: 1,
      explanation: "BHASHINI is an AI-led language translation initiative under the Ministry of Electronics and Information Technology (MeitY).",
      explanationHi: "भाषिनी इलेक्ट्रॉनिक्स और सूचना प्रौद्योगिकी मंत्रालय (MeitY) के अंतर्गत एक राष्ट्रीय भाषा अनुवाद पहल है।",
      difficulty: "Easy",
    },
    {
      topic: "Economy & RBI",
      text: "Which committee recommended the flexible inflation targeting framework (4% ± 2%) adopted by India?",
      textHi: "भारत द्वारा अपनाए गए लचीले मुद्रास्फीति लक्ष्य ढांचे (4% ± 2%) की सिफारिश किस समिति ने की थी?",
      options: ["Urjit Patel Committee", "Narasimham Committee", "Rangarajan Committee", "Kelkar Committee"],
      optionsHi: ["उर्जित पटेल समिति", "नरसिम्हम समिति", "रंगराजन समिति", "केलकर समिति"],
      answer: 0,
      explanation: "The Urjit Patel Committee (2014) recommended CPI-based inflation targeting of 4% with a ±2% tolerance band.",
      explanationHi: "उर्जित पटेल समिति (2014) ने ±2% बैंड के साथ 4% CPI-आधारित मुद्रास्फीति लक्ष्य की सिफारिश की थी।",
      difficulty: "Medium",
    },
    {
      topic: "Government Schemes",
      text: "PM Surya Ghar: Muft Bijli Yojana provides up to how many units of free electricity per month to eligible households?",
      textHi: "पीएम सूर्य घर: मुफ्त बिजली योजना के अंतर्गत पात्र परिवारों को प्रति माह अधिकतम कितनी यूनिट मुफ्त बिजली मिलती है?",
      options: ["150 units", "200 units", "300 units", "500 units"],
      optionsHi: ["150 यूनिट", "200 यूनिट", "300 यूनिट", "500 यूनिट"],
      answer: 2,
      explanation: "PM Surya Ghar: Muft Bijli Yojana offers rooftop solar subsidies and up to 300 units of free electricity monthly.",
      explanationHi: "पीएम सूर्य घर योजना के तहत छत पर सोलर पैनल सब्सिडी के साथ प्रति माह 300 यूनिट तक मुफ्त बिजली प्रदान की जाती है।",
      difficulty: "Easy",
    },
    {
      topic: "Science & Space",
      text: "ISRO's Aditya-L1 mission is positioned around which Lagrange point to study the Sun?",
      textHi: "सूर्य का अध्ययन करने के लिए ISRO का आदित्य-L1 मिशन किस लैग्रेंज बिंदु के चारों ओर स्थापित किया गया है?",
      options: ["L1 Point", "L2 Point", "L4 Point", "L5 Point"],
      optionsHi: ["L1 बिंदु", "L2 बिंदु", "L4 बिंदु", "L5 बिंदु"],
      answer: 0,
      explanation: "Aditya-L1 orbits the Sun-Earth Lagrange Point 1 (L1), about 1.5 million km from Earth.",
      explanationHi: "आदित्य-L1 पृथ्वी से लगभग 15 लाख किमी दूर सूर्य-पृथ्वी लैग्रेंज बिंदु 1 (L1) की प्रभामंडल कक्षा में स्थित है।",
      difficulty: "Easy",
    },
    {
      topic: "Polity & Governance",
      text: "Which Constitutional Amendment Act introduced the 10% Economically Weaker Sections (EWS) reservation?",
      textHi: "किस संविधान संशोधन अधिनियम द्वारा आर्थिक रूप से कमजोर वर्ग (EWS) के लिए 10% आरक्षण लागू किया गया?",
      options: ["101st Amendment", "102nd Amendment", "103rd Amendment", "104th Amendment"],
      optionsHi: ["101वां संशोधन", "102वां संशोधन", "103वां संशोधन", "104वां संशोधन"],
      answer: 2,
      explanation: "The 103rd Constitutional Amendment Act, 2019 inserted Articles 15(6) and 16(6) for 10% EWS reservation.",
      explanationHi: "103वें संविधान संशोधन अधिनियम, 2019 ने अनुच्छेद 15(6) और 16(6) जोड़कर 10% EWS आरक्षण का प्रावधान किया।",
      difficulty: "Medium",
    },
    {
      topic: "Digital Payments",
      text: "Which entity operates the Unified Payments Interface (UPI) infrastructure in India?",
      textHi: "भारत में यूनिफाइड पेमेंट्स इंटरफेस (UPI) प्रणाली का संचालन किस संस्था द्वारा किया जाता है?",
      options: ["SEBI", "NPCI", "SIDBI", "NABARD"],
      optionsHi: ["SEBI", "NPCI", "SIDBI", "NABARD"],
      answer: 1,
      explanation: "National Payments Corporation of India (NPCI) developed and operates UPI.",
      explanationHi: "भारतीय राष्ट्रीय भुगतान निगम (NPCI) UPI प्रणाली का विकास और संचालन करता है।",
      difficulty: "Easy",
    },
    {
      topic: "Defence & Security",
      text: "Exercise 'Yudh Abhyas' is a bilateral military exercise between India and which country?",
      textHi: "'युद्ध अभ्यास' भारत और किस देश के बीच आयोजित होने वाला एक द्विपक्षीय सैन्य अभ्यास है?",
      options: ["France", "United States", "Japan", "Australia"],
      optionsHi: ["फ्रांस", "संयुक्त राज्य अमेरिका", "जापान", "ऑस्ट्रेलिया"],
      answer: 1,
      explanation: "Yudh Abhyas is an annual joint army training exercise between India and the United States.",
      explanationHi: "'युद्ध अभ्यास' भारत और संयुक्त राज्य अमेरिका की सेनाओं के बीच एक वार्षिक संयुक्त प्रशिक्षण अभ्यास है।",
      difficulty: "Easy",
    },
    {
      topic: "Environment",
      text: "Project Cheetah in India first reintroduced cheetahs into which National Park in Madhya Pradesh?",
      textHi: "भारत में 'प्रोजेक्ट चीता' के तहत सबसे पहले मध्य प्रदेश के किस राष्ट्रीय उद्यान में चीतों को बसाया गया?",
      options: ["Kanha National Park", "Bandhavgarh National Park", "Kuno National Park", "Satpura National Park"],
      optionsHi: ["कान्हा राष्ट्रीय उद्यान", "बांधवगढ़ राष्ट्रीय उद्यान", "कूनो राष्ट्रीय उद्यान", "सतपुड़ा राष्ट्रीय उद्यान"],
      answer: 2,
      explanation: "Kuno National Park in Sheopur, Madhya Pradesh became the first site for India's cheetah reintroduction.",
      explanationHi: "मध्य प्रदेश के श्योपुर स्थित कूनो राष्ट्रीय उद्यान में भारत में चीतों को पुनः बसाया गया।",
      difficulty: "Easy",
    },
    {
      topic: "Finance Commission",
      text: "Who was appointed Chairman of the 16th Finance Commission of India?",
      textHi: "भारत के 16वें वित्त आयोग का अध्यक्ष किसे नियुक्त किया गया?",
      options: ["N.K. Singh", "Arvind Panagariya", "Raghuram Rajan", "Y.V. Reddy"],
      optionsHi: ["एन. के. सिंह", "अरविंद पनगढ़िया", "रघुराम राजन", "वाई. वी. रेड्डी"],
      answer: 1,
      explanation: "Dr. Arvind Panagariya was appointed Chairman of the 16th Finance Commission for the 2026–31 award period.",
      explanationHi: "डॉ. अरविंद पनगढ़िया को 2026–31 की अवधि के लिए 16वें वित्त आयोग का अध्यक्ष नियुक्त किया गया।",
      difficulty: "Medium",
    },
    {
      topic: "International Summits",
      text: "Which organization became a permanent member of the G20 during India's Presidency in New Delhi?",
      textHi: "नई दिल्ली में भारत की अध्यक्षता के दौरान कौन सा संगठन G20 का स्थायी सदस्य बना?",
      options: ["ASEAN", "African Union", "SAARC", "Mercosur"],
      optionsHi: ["आसियान (ASEAN)", "अफ्रीकी संघ (African Union)", "सार्क (SAARC)", "मर्कोसुर"],
      answer: 1,
      explanation: "The African Union was admitted as a permanent member of G20 at the 2023 New Delhi Summit.",
      explanationHi: "2023 के नई दिल्ली शिखर सम्मेलन में अफ्रीकी संघ (AU) को G20 का स्थायी सदस्य बनाया गया।",
      difficulty: "Easy",
    },
    {
      topic: "Railways & Infra",
      text: "India's first underwater metro river tunnel operates under which river in Kolkata?",
      textHi: "भारत की पहली अंडरवाटर मेट्रो सुरंग कोलकाता में किस नदी के नीचे संचालित होती है?",
      options: ["Damodar River", "Hooghly River", "Teesta River", "Mahanadi River"],
      optionsHi: ["दामोदर नदी", "हुगली नदी", "तीस्ता नदी", "महानदी"],
      answer: 1,
      explanation: "Kolkata Metro's East-West corridor crosses beneath the Hooghly River connecting Howrah Maidan and Esplanade.",
      explanationHi: "कोलकाता मेट्रो का ईस्ट-वेस्ट कॉरिडोर हुगली नदी के नीचे से होकर हावड़ा मैदान और एस्प्लेनेड को जोड़ता है।",
      difficulty: "Easy",
    },
    {
      topic: "Awards & Honours",
      text: "How many individuals were conferred the Bharat Ratna in 2024?",
      textHi: "वर्ष 2024 में कुल कितनी विभूतियों को 'भारत रत्न' से सम्मानित किया गया?",
      options: ["Three", "Four", "Five", "Two"],
      optionsHi: ["तीन", "चार", "पाँच", "दो"],
      answer: 2,
      explanation: "Five personalities—Karpoori Thakur, L.K. Advani, P.V. Narasimha Rao, Charan Singh, and M.S. Swaminathan—received Bharat Ratna in 2024.",
      explanationHi: "2024 में पांच विभूतियों (कर्पूरी ठाकुर, लालकृष्ण आडवाणी, पी.वी. नरसिम्हा राव, चौधरी चरण सिंह व एम.एस. स्वामीनाथन) को भारत रत्न मिला।",
      difficulty: "Medium",
    },
    {
      topic: "Sports Affairs",
      text: "Which city hosted the 2026 Asian Games or is scheduled as the 2026 host city?",
      textHi: "2026 के एशियाई खेलों (Asian Games) की मेजबानी किस शहर को सौंपी गई है?",
      options: ["Doha", "Aichi-Nagoya", "Bangkok", "Jakarta"],
      optionsHi: ["दोहा", "आइची-नागोया (जापान)", "बैंकॉक", "जकार्ता"],
      answer: 1,
      explanation: "Aichi-Nagoya in Japan is the host region for the 20th Asian Games in 2026.",
      explanationHi: "जापान के आइची-नागोया को 2026 के 20वें एशियाई खेलों की मेजबानी मिली है।",
      difficulty: "Medium",
    },
    {
      topic: "Polity & Law",
      text: "Which new criminal code replaced the Indian Penal Code (IPC), 1860 across India?",
      textHi: "भारतीय दंड संहिता (IPC), 1860 के स्थान पर कौन सा नया कानून लागू किया गया है?",
      options: ["Bharatiya Nyaya Sanhita", "Bharatiya Nagarik Suraksha Sanhita", "Bharatiya Sakshya Adhiniyam", "Bharatiya Vidhi Sanhita"],
      optionsHi: ["भारतीय न्याय संहिता (BNS)", "भारतीय नागरिक सुरक्षा संहिता", "भारतीय साक्ष्य अधिनियम", "भारतीय विधि संहिता"],
      answer: 0,
      explanation: "Bharatiya Nyaya Sanhita (BNS), 2023 replaced the Indian Penal Code (IPC), effective July 1, 2024.",
      explanationHi: "भारतीय न्याय संहिता (BNS), 2023 ने 1 जुलाई 2024 से भारतीय दंड संहिता (IPC) का स्थान लिया।",
      difficulty: "Easy",
    },
    {
      topic: "Science & Tech",
      text: "What is the name of India's upcoming human spaceflight mission by ISRO?",
      textHi: "ISRO के आगामी भारतीय मानव अंतरिक्ष उड़ान मिशन का नाम क्या है?",
      options: ["Samudrayaan", "Gaganyaan", "Shukrayaan", "Mangalyaan-2"],
      optionsHi: ["समुद्रयान", "गगनयान", "शुक्रयान", "मंगलयान-2"],
      answer: 1,
      explanation: "Gaganyaan is ISRO's crewed orbital spacecraft mission to carry Indian astronauts into Low Earth Orbit.",
      explanationHi: "गगनयान ISRO का मानवयुक्त अंतरिक्ष मिशन है जो भारतीय अंतरिक्ष यात्रियों को पृथ्वी की निचली कक्षा में भेजेगा।",
      difficulty: "Easy",
    },
    {
      topic: "Economy & Budget",
      text: "What is the statutory GST Council chairpersonship held by?",
      textHi: "वस्तु एवं सेवा कर (GST) परिषद की अध्यक्षता संवैधानिक रूप से कौन करता है?",
      options: ["Prime Minister", "RBI Governor", "Union Finance Minister", "Cabinet Secretary"],
      optionsHi: ["प्रधानमंत्री", "RBI गवर्नर", "केंद्रीय वित्त मंत्री", "कैबिनेट सचिव"],
      answer: 2,
      explanation: "Under Article 279A, the Union Finance Minister chairs the GST Council.",
      explanationHi: "अनुच्छेद 279A के अनुसार केंद्रीय वित्त मंत्री GST परिषद के अध्यक्ष होते हैं।",
      difficulty: "Easy",
    },
    {
      topic: "Reports & Indices",
      text: "Which institution releases the annual Financial Stability Report (FSR) in India?",
      textHi: "भारत में वार्षिक 'वित्तीय स्थिरता रिपोर्ट' (FSR) किस संस्था द्वारा जारी की जाती है?",
      options: ["NITI Aayog", "Reserve Bank of India", "Ministry of Finance", "SEBI"],
      optionsHi: ["नीति आयोग", "भारतीय रिज़र्व बैंक (RBI)", "वित्त मंत्रालय", "SEBI"],
      answer: 1,
      explanation: "The Reserve Bank of India publishes the biannual Financial Stability Report assessing systemic risks.",
      explanationHi: "भारतीय रिज़र्व बैंक (RBI) देश की वित्तीय प्रणाली की मजबूती का आकलन करने के लिए वित्तीय स्थिरता रिपोर्ट जारी करता है।",
      difficulty: "Medium",
    },
    {
      topic: "Agriculture & Rural",
      text: "Under PM-KISAN scheme, how much annual income support is transferred directly to eligible farmer families?",
      textHi: "पीएम-किसान (PM-KISAN) योजना के तहत पात्र किसान परिवारों को प्रति वर्ष कितनी आर्थिक सहायता दी जाती है?",
      options: ["₹4,000", "₹6,000", "₹8,000", "₹12,000"],
      optionsHi: ["₹4,000", "₹6,000", "₹8,000", "₹12,000"],
      answer: 1,
      explanation: "PM-KISAN provides ₹6,000 per year in three equal installments of ₹2,000 via Direct Benefit Transfer.",
      explanationHi: "पीएम-किसान योजना के अंतर्गत प्रति वर्ष ₹6,000 की राशि ₹2,000 की तीन समान किस्तों में सीधे खाते में भेजी जाती है।",
      difficulty: "Easy",
    },
    {
      topic: "Geography & Infra",
      text: "Which is the longest sea bridge in India, inaugurated connecting Mumbai and Navi Mumbai?",
      textHi: "मुंबई और नवी मुंबई को जोड़ने वाला भारत का सबसे लंबा समुद्री पुल कौन सा है?",
      options: ["Bandra-Worli Sea Link", "Atal Setu (MTHL)", "Bogibeel Bridge", "Pamban Bridge"],
      optionsHi: ["बांद्रा-वर्ली सी लिंक", "अटल सेतु (MTHL)", "बोगीबील पुल", "पंबन पुल"],
      answer: 1,
      explanation: "Atal Bihari Vajpayee Sewri–Nhava Sheva Atal Setu (21.8 km) is India's longest sea bridge.",
      explanationHi: "अटल बिहारी वाजपेयी सेवरी-न्हावा शेवा अटल सेतु (21.8 किमी) भारत का सबसे लंबा समुद्री पुल है।",
      difficulty: "Easy",
    },
    {
      topic: "National Commissions",
      text: "Which body replaced the Planning Commission of India in 2015 as the premier policy think tank?",
      textHi: "2015 में भारत के योजना आयोग के स्थान पर किस नीति थिंक टैंक का गठन किया गया?",
      options: ["National Development Council", "NITI Aayog", "Economic Advisory Council", "Central Vigilance Commission"],
      optionsHi: ["राष्ट्रीय विकास परिषद", "नीति आयोग (NITI Aayog)", "आर्थिक सलाहकार परिषद", "केंद्रीय सतर्कता आयोग"],
      answer: 1,
      explanation: "NITI Aayog (National Institution for Transforming India) replaced the Planning Commission on January 1, 2015.",
      explanationHi: "1 जनवरी 2015 को योजना आयोग के स्थान पर नीति आयोग (NITI Aayog) का गठन किया गया।",
      difficulty: "Easy",
    },
  ],
};

type PostCategory = "latest_jobs" | "admit_card" | "result" | "answer_key" | "syllabus";

type PostSeed = {
  slug: string;
  examName: string;
  category: PostCategory;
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
  featured: boolean;
  daysAgo: number;
  importantDates: ExamDateItem[];
  vacancyBreakdown: VacancyRow[];
  syllabus: SyllabusSection[];
};

const postCatalog: PostSeed[] = [
  {
    slug: "ssc-cgl-2026-27-notification",
    examName: "SSC CGL",
    category: "latest_jobs",
    organizationEn: "Staff Selection Commission (SSC)",
    organizationHi: "कर्मचारी चयन आयोग (SSC)",
    titleEn: "SSC CGL 2026–27 Online Form: 17,727+ Group B & C Posts, Fee, Age Limit & Tier Syllabus",
    titleHi: "SSC CGL 2026–27 ऑनलाइन फॉर्म: 17,727+ ग्रुप B और C पद, शुल्क, आयु सीमा और टियर सिलेबस",
    summaryEn: "Complete Tayari-style notification for SSC CGL across Income Tax, CBI, MEA, and GST Inspector posts including application fee, age criteria, and Tier-I & II syllabus.",
    summaryHi: "आयकर, CBI, विदेश मंत्रालय और GST इंस्पेक्टर पदों पर SSC CGL की 17,727+ भर्तियों का पूरा विवरण, आवेदन शुल्क, आयु सीमा और टियर-I व II परीक्षा पैटर्न।",
    bodyEn: "The Staff Selection Commission has invited online applications for Combined Graduate Level (CGL) recruitment across Group B Gazetted, Non-Gazetted, and Group C central ministries. Graduates aged 18–32 years can submit forms on ssc.gov.in. Selection consists of Tier-I (qualifying CBT) and Tier-II (merit-deciding CBT + Computer Knowledge & DEST Skill Test).",
    bodyHi: "कर्मचारी चयन आयोग (SSC) ने संयुक्त स्नातक स्तरीय (CGL) भर्ती चक्र के लिए ऑनलाइन आवेदन आमंत्रित किए हैं। 18 से 32 वर्ष की आयु के स्नातक उम्मीदवार ssc.gov.in पर आवेदन कर सकते हैं। चयन प्रक्रिया में टियर-I (अर्हक CBT) और टियर-II (मेधा सूची हेतु मुख्य परीक्षा व कंप्यूटर/DEST टेस्ट) शामिल हैं।",
    vacancies: "17,727 Posts",
    eligibilityEn: "Bachelor's Degree in any discipline from a recognized University",
    eligibilityHi: "मान्यता प्राप्त विश्वविद्यालय से किसी भी विषय में स्नातक डिग्री",
    applicationFeeEn: "Gen / OBC / EWS: ₹100 · SC / ST / PwBD / Female: ₹0 (Exempted)",
    applicationFeeHi: "सामान्य / OBC / EWS: ₹100 · SC / ST / दिव्यांग / महिला: ₹0 (निःशुल्क)",
    ageLimitEn: "18–32 Years (Post-wise · Relaxation as per Govt Rules)",
    ageLimitHi: "18–32 वर्ष (पद के अनुसार · सरकारी नियमों के तहत छूट)",
    selectionProcessEn: "Tier-I CBT → Tier-II CBT + DEST → Document Verification",
    selectionProcessHi: "टियर-I CBT → टियर-II CBT + कौशल परीक्षा → दस्तावेज़ सत्यापन",
    officialUrl: "https://ssc.gov.in",
    statusBadgeEn: "Apply Online Open",
    statusBadgeHi: "आवेदन प्रारंभ",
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
    slug: "rrb-ntpc-11558-posts-recruitment",
    examName: "Railway RRB NTPC",
    category: "latest_jobs",
    organizationEn: "Railway Recruitment Board (RRB)",
    organizationHi: "रेलवे भर्ती बोर्ड (RRB)",
    titleEn: "RRB NTPC Mega Recruitment 2027: 11,558 Graduate & 12th-Pass Railway Posts, Fee & CBT Pattern",
    titleHi: "RRB NTPC महाभर्ती 2027: स्नातक व 12वीं पास 11,558 रेलवे पद, शुल्क व CBT पैटर्न",
    summaryEn: "Station Master, Goods Train Manager, Commercial Apprentice, and Junior Clerk openings across Indian Railways with zone-wise vacancies and CBT-1/CBT-2 syllabus.",
    summaryHi: "भारतीय रेलवे में स्टेशन मास्टर, गुड्स ट्रेन मैनेजर, कमर्शियल अप्रेंटिस और जूनियर क्लर्क पदों की 11,558 भर्तियां, शुल्क व CBT-1/CBT-2 सिलेबस।",
    bodyEn: "The Railway Recruitment Boards have announced 11,558 Non-Technical Popular Categories (NTPC) vacancies split between Graduate Level (8,113 posts) and 10+2 Undergraduate Level (3,445 posts). Both stages feature 1/3rd negative marking, followed by CBAT (for Station Master) or Typing Skill Test (for Clerk/Typist posts).",
    bodyHi: "रेलवे भर्ती बोर्ड (RRB) ने गैर-तकनीकी लोकप्रिय श्रेणियों (NTPC) के अंतर्गत 11,558 पदों (8,113 स्नातक स्तर एवं 3,445 इंटरमीडिएट स्तर) पर भर्ती की घोषणा की है। परीक्षा में 1/3 नकारात्मक अंकन होगा और चयन CBT-1, CBT-2 तथा कौशल/एप्टीट्यूड टेस्ट के आधार पर किया जाएगा।",
    vacancies: "11,558 Posts",
    eligibilityEn: "12th Pass (UG Level) / Bachelor's Degree (Graduate Level)",
    eligibilityHi: "12वीं पास (अंडरग्रेजुएट) / स्नातक डिग्री (ग्रेजुएट स्तर)",
    applicationFeeEn: "Gen / OBC / EWS: ₹500 (₹400 Refundable) · SC / ST / Female: ₹250 (Full Refund)",
    applicationFeeHi: "सामान्य / OBC / EWS: ₹500 (₹400 वापसी योग्य) · SC / ST / महिला: ₹250 (पूर्ण वापसी)",
    ageLimitEn: "18–33 Years (12th Level) · 18–36 Years (Graduate Level)",
    ageLimitHi: "18–33 वर्ष (12वीं स्तर) · 18–36 वर्ष (स्नातक स्तर)",
    selectionProcessEn: "CBT-1 → CBT-2 → CBAT / Typing Skill Test → DV & Medical",
    selectionProcessHi: "CBT-1 → CBT-2 → CBAT / टाइपिंग टेस्ट → दस्तावेज़ व मेडिकल",
    officialUrl: "https://www.rrbcdg.gov.in",
    statusBadgeEn: "Form Live",
    statusBadgeHi: "आवेदन सक्रिय",
    applyDeadline: "28 Jan 2027",
    examDateLabel: "Apr–May 2027 (CBT-1)",
    featured: true,
    daysAgo: 2,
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
    slug: "rajasthan-cet-ras-police-bharti-2027",
    examName: "State PSC",
    category: "latest_jobs",
    organizationEn: "RSMSSB, RPSC & State PSC Boards",
    organizationHi: "RSMSSB, RPSC एवं राज्य लोक सेवा बोर्ड",
    titleEn: "Rajasthan CET, Patwari & State PSC Bharti 2027: 25,000+ State Govt Posts, Eligibility & Fee",
    titleHi: "राजस्थान CET, पटवारी व राज्य PSC भर्ती 2027: 25,000+ राज्य सरकारी पद, योग्यता व शुल्क",
    summaryEn: "Latest job notification board for Rajasthan CET (12th & Graduation Level), Patwari, VDO, RAS, UPPSC & State PSC cycles with OTR fee details and State GK syllabus.",
    summaryHi: "राजस्थान CET (12वीं व स्नातक स्तर), पटवारी, VDO, RAS व राज्य PCS भर्तियों की ताज़ा अधिसूचना, OTR शुल्क विवरण और राज्य GK पाठ्यक्रम।",
    bodyEn: "State Staff Selection Boards (RSMSSB / UPSSSC / BSSC) and Public Service Commissions (RPSC / UPPSC / BPSC) have opened One-Time Registration (OTR) and upcoming recruitment cycles covering Patwari, Village Development Officer (VDO), LDC, and State Civil Services. Candidates can use bilingual mock tests on AllIndiamocktest to prepare State Polity, History, General Hindi, and Reasoning.",
    bodyHi: "राज्य कर्मचारी चयन बोर्ड (RSMSSB / UPSSSC) और लोक सेवा आयोगों (RPSC / UPPSC / BPSC) ने वन-टाइम रजिस्ट्रेशन (OTR) और पटवारी, ग्राम विकास अधिकारी (VDO), LDC व राज्य सिविल सेवा भर्तियों का कार्यक्रम जारी किया है। AllIndiamocktest पर हिंदी व अंग्रेजी में मॉक टेस्ट उपलब्ध हैं।",
    vacancies: "25,000+ State Posts",
    eligibilityEn: "12th Pass (CET Senior Secondary / LDC) · Graduate (CET Grad / RAS / PCS)",
    eligibilityHi: "12वीं पास (CET सीनियर सेकेंडरी / LDC) · स्नातक (CET ग्रेजुएट / RAS / PCS)",
    applicationFeeEn: "OTR One-Time Fee — Gen/OBC: ₹600 · SC/ST/EWS/PwBD: ₹400",
    applicationFeeHi: "OTR एकमुश्त शुल्क — सामान्य/OBC: ₹600 · SC/ST/EWS/दिव्यांग: ₹400",
    ageLimitEn: "18–40 Years (State Govt Relaxation Applicable)",
    ageLimitHi: "18–40 वर्ष (राज्य सरकार के नियमों अनुसार आयु छूट)",
    selectionProcessEn: "CET Qualifying Exam → Mains Written CBT / OMR → Document Verification",
    selectionProcessHi: "CET अर्हक परीक्षा → मुख्य लिखित परीक्षा → दस्तावेज़ सत्यापन",
    officialUrl: "https://rssb.rajasthan.gov.in",
    statusBadgeEn: "OTR & Form Active",
    statusBadgeHi: "OTR व फॉर्म चालू",
    applyDeadline: "18 Feb 2027",
    examDateLabel: "May–Jul 2027",
    featured: true,
    daysAgo: 3,
    importantDates: [
      { labelEn: "OTR & Online Form Start", labelHi: "OTR व ऑनलाइन फॉर्म शुरू", dateEn: "15 Jan 2027", dateHi: "15 जनवरी 2027" },
      { labelEn: "Form Correction & Last Date", labelHi: "संशोधन व अंतिम तिथि", dateEn: "18 Feb 2027", dateHi: "18 फरवरी 2027" },
      { labelEn: "State CET & PCS Prelims", labelHi: "राज्य CET व PCS प्रारंभिक परीक्षा", dateEn: "May–Jul 2027", dateHi: "मई–जुलाई 2027" },
    ],
    vacancyBreakdown: [
      { postEn: "Patwari, VDO & Junior Accountant (CET Grad)", postHi: "पटवारी, ग्राम विकास अधिकारी व कनिष्ठ लेखाकार", count: "11,200+", eligibilityEn: "Graduate + RS-CIT / Computer Cert", eligibilityHi: "स्नातक + RS-CIT / कंप्यूटर प्रमाणपत्र" },
      { postEn: "LDC, Hostel Superintendent & Clerk (10+2 CET)", postHi: "LDC, छात्रावास अधीक्षक व लिपिक (12वीं CET)", count: "11,600+", eligibilityEn: "12th Pass + CET 10+2 Qualified", eligibilityHi: "12वीं पास + CET 10+2 उत्तीर्ण" },
      { postEn: "State PCS / RAS Officers (SDM, DSP, Tehsildar)", postHi: "राज्य PCS / RAS अधिकारी (SDM, DSP, तहसीलदार)", count: "2,200+", eligibilityEn: "Any Graduate (21–40 yrs)", eligibilityHi: "कोई भी स्नातक (21–40 वर्ष)" },
    ],
    syllabus: [
      {
        stageEn: "State CET & PCS Prelims Pattern (300 Marks · 150 Qs)",
        stageHi: "राज्य CET व PCS प्रारंभिक परीक्षा पैटर्न (300 अंक · 150 प्रश्न)",
        subjects: [
          { nameEn: "History, Art, Culture & State GK", nameHi: "इतिहास, कला, संस्कृति एवं राज्य विशेष GK", marks: "100 Marks", topicsEn: ["Ancient Civilizations, Forts, Temples & Folk Arts", "State Geography, Rivers, Wildlife & Minerals", "Indian Constitution, Governor, Vidhan Sabha & Panchayati Raj"], topicsHi: ["प्राचीन सभ्यताएं, दुर्ग, मंदिर और लोक कलाएं", "राज्य का भूगोल, नदियां, वन्यजीव और खनिज", "भारतीय संविधान, राज्यपाल, विधानसभा और पंचायती राज"] },
          { nameEn: "General Hindi, English, Maths & Reasoning", nameHi: "सामान्य हिंदी, अंग्रेजी, गणित एवं तर्कशक्ति", marks: "120 Marks", topicsEn: ["Hindi Sandhi, Samas, Upsarg-Pratyay & Muhavare", "Percentage, Ratio, Profit-Loss & Mensuration", "Computer Fundamentals (MS Office, Internet & Memory)"], topicsHi: ["हिंदी संधि, समास, उपसर्ग-प्रत्यय और मुहावरे", "प्रतिशत, अनुपात, लाभ-हानि और क्षेत्रमिति", "कंप्यूटर के मूल सिद्धांत (MS Office, इंटरनेट व मेमोरी)"] },
        ],
      },
    ],
  },
  {
    slug: "ssc-chsl-10-plus-2-tier-1-admit-card",
    examName: "SSC CHSL",
    category: "admit_card",
    organizationEn: "Staff Selection Commission (SSC)",
    organizationHi: "कर्मचारी चयन आयोग (SSC)",
    titleEn: "SSC CHSL (10+2) Tier-I Admit Card & Exam City Intimation Slip 2027 Out — Download Direct Link",
    titleHi: "SSC CHSL (10+2) टियर-I एडमिट कार्ड व परीक्षा शहर स्लिप 2027 जारी — डायरेक्ट डाउनलोड लिंक",
    summaryEn: "Download SSC CHSL Tier-I regional admit card, check exam city, shift timing, and exam day guidelines for 3,712 LDC, JSA & DEO vacancies.",
    summaryHi: "3,712 LDC, JSA और DEO पदों के लिए SSC CHSL टियर-I एडमिट कार्ड, परीक्षा शहर, शिफ्ट समय और आवश्यक निर्देश देखें।",
    bodyEn: "Staff Selection Commission regional portals (CR, NR, MPR, ER, SR, WR, KKR, NER, NWR) have activated the Exam City Intimation Slip and Tier-I E-Admit Card download link 4 days before each candidate's shift. Log in using your Registration Number and Date of Birth on ssc.gov.in and carry a valid Photo ID with two passport photographs.",
    bodyHi: "कर्मचारी चयन आयोग (SSC) ने सभी क्षेत्रीय पोर्टल पर परीक्षा शहर स्लिप और टियर-I ई-एडमिट कार्ड डाउनलोड लिंक सक्रिय कर दिया है। अभ्यर्थी ssc.gov.in पर रजिस्ट्रेशन नंबर व जन्मतिथि से प्रवेश पत्र डाउनलोड कर सकते हैं। परीक्षा केंद्र पर मूल फोटो पहचान पत्र साथ ले जाना अनिवार्य है।",
    vacancies: "3,712 Posts",
    eligibilityEn: "Registered SSC CHSL (10+2) 2027 Applicants",
    eligibilityHi: "SSC CHSL (10+2) 2027 के पंजीकृत अभ्यर्थी",
    applicationFeeEn: "No Fee for Admit Card Download",
    applicationFeeHi: "एडमिट कार्ड डाउनलोड हेतु कोई शुल्क नहीं",
    ageLimitEn: "18–27 Years (As per Notification)",
    ageLimitHi: "18–27 वर्ष (अधिसूचना के अनुसार)",
    selectionProcessEn: "Tier-I CBT → Tier-II CBT + Typing / Skill Test",
    selectionProcessHi: "टियर-I CBT → टियर-II CBT + टाइपिंग / कौशल परीक्षा",
    officialUrl: "https://ssc.gov.in",
    statusBadgeEn: "Admit Card Out",
    statusBadgeHi: "एडमिट कार्ड जारी",
    applyDeadline: "Exam Shift Active",
    examDateLabel: "Jun 2027 (Tier-I)",
    featured: false,
    daysAgo: 4,
    importantDates: [
      { labelEn: "Exam City & Shift Status", labelHi: "परीक्षा शहर व शिफ्ट स्थिति", dateEn: "10 Days Before Exam", dateHi: "परीक्षा से 10 दिन पूर्व" },
      { labelEn: "E-Admit Card Download", labelHi: "ई-एडमिट कार्ड डाउनलोड", dateEn: "4 Days Before Shift", dateHi: "शिफ्ट से 4 दिन पूर्व" },
      { labelEn: "Tier-I CBT Window", labelHi: "टियर-I CBT परीक्षा अवधि", dateEn: "Jun 2027", dateHi: "जून 2027" },
    ],
    vacancyBreakdown: [
      { postEn: "Lower Division Clerk (LDC) / JSA", postHi: "लोअर डिवीजन क्लर्क (LDC) / JSA", count: "3,180", eligibilityEn: "12th Pass + Typing (35 WPM Eng / 30 Hindi)", eligibilityHi: "12वीं पास + टाइपिंग (35 WPM Eng / 30 Hindi)" },
      { postEn: "Data Entry Operator (DEO / Grade A)", postHi: "डाटा एंट्री ऑपरेटर (DEO / ग्रेड A)", count: "532", eligibilityEn: "12th Pass (Science/Maths for CAG)", eligibilityHi: "12वीं पास (CAG हेतु विज्ञान/गणित)" },
    ],
    syllabus: [
      {
        stageEn: "Tier-I Exam Pattern (60 Minutes · 100 Questions)",
        stageHi: "टियर-I परीक्षा पैटर्न (60 मिनट · 100 प्रश्न)",
        subjects: [
          { nameEn: "English & Quantitative Aptitude", nameHi: "अंग्रेजी एवं गणित", marks: "50 + 50 Marks", topicsEn: ["Spot the Error, Fill in the Blanks, Idioms", "Percentage, Ratio, Profit-Loss, Mensuration", "Algebraic Identities & Trigonometry"], topicsHi: ["त्रुटि पहचान, रिक्त स्थान और मुहावरे", "प्रतिशत, अनुपात, लाभ-हानि, क्षेत्रमिति", "बीजगणितीय सर्वसमिकाएं एवं त्रिकोणमिति"] },
          { nameEn: "General Intelligence & Awareness", nameHi: "तर्कशक्ति एवं सामान्य जागरूकता", marks: "50 + 50 Marks", topicsEn: ["Symbolic Operations, Paper Folding & Mirror Images", "History, Culture, Geography & Economic Scene", "Scientific Research & Static GK"], topicsHi: ["प्रतीकात्मक संक्रियाएं, पेपर फोल्डिंग और दर्पण प्रतिबिंब", "इतिहास, संस्कृति, भूगोल और अर्थव्यवस्था", "वैज्ञानिक अनुसंधान और स्टैटिक GK"] },
        ],
      },
    ],
  },
  {
    slug: "state-police-constable-pet-admit-card",
    examName: "Police Recruitment",
    category: "admit_card",
    organizationEn: "State Police Recruitment & Promotion Board",
    organizationHi: "राज्य पुलिस भर्ती एवं प्रोन्नति बोर्ड",
    titleEn: "Police Constable 2027 Written Exam & PET/PST Admit Card Out — District Slip & Dress Code",
    titleHi: "पुलिस कांस्टेबल 2027 लिखित परीक्षा व PET/PST एडमिट कार्ड जारी — जिला स्लिप व निर्देश",
    summaryEn: "Download District Information & Hall Ticket for 23,000+ Police Constable and SI posts, including OMR exam instructions and PET running standards.",
    summaryHi: "23,000+ पुलिस कांस्टेबल व SI पदों की लिखित परीक्षा व शारीरिक दक्षता (PET/PST) प्रवेश पत्र, जिला स्लिप और दौड़ मानक देखें।",
    bodyEn: "State Police Recruitment Boards have published the Written Examination and Physical Efficiency Test (PET/PST) Admit Cards. Candidates must check their allotted exam district, reporting time, and biometric verification rules. Qualifying candidates from the written test will advance to 5 km / 1.6 km Physical Efficiency and Document Verification.",
    bodyHi: "राज्य पुलिस भर्ती बोर्ड ने कांस्टेबल व सब-इंस्पेक्टर लिखित परीक्षा एवं शारीरिक दक्षता परीक्षा (PET/PST) के प्रवेश पत्र जारी कर दिए हैं। अभ्यर्थी अपने परीक्षा जिले, रिपोर्टिंग समय और बायोमेट्रिक सत्यापन के नियमों की जांच करें।",
    vacancies: "23,000+ Posts",
    eligibilityEn: "12th Pass (Constable) · Graduate (Sub-Inspector) + Physical Standards",
    eligibilityHi: "12वीं पास (कांस्टेबल) · स्नातक (उप-निरीक्षक) + शारीरिक मानक",
    applicationFeeEn: "Gen/OBC: ₹400–₹600 · SC/ST: Exempted / Reduced Fee",
    applicationFeeHi: "सामान्य/OBC: ₹400–₹600 · SC/ST: छूट प्राप्त शुल्क",
    ageLimitEn: "18–25 Years (Constable) · 20–28 Years (SI)",
    ageLimitHi: "18–25 वर्ष (कांस्टेबल) · 20–28 वर्ष (उप-निरीक्षक)",
    selectionProcessEn: "Written OMR / CBT Exam → Physical Standard & Running (PET/PST) → Medical",
    selectionProcessHi: "लिखित परीक्षा → शारीरिक मानक व दौड़ (PET/PST) → मेडिकल परीक्षण",
    officialUrl: "https://police.rajasthan.gov.in",
    statusBadgeEn: "Hall Ticket Live",
    statusBadgeHi: "हॉल टिकट उपलब्ध",
    applyDeadline: "Download Now",
    examDateLabel: "Apr–Aug 2027",
    featured: false,
    daysAgo: 5,
    importantDates: [
      { labelEn: "Exam District Intimation", labelHi: "परीक्षा जिला सूचना जारी", dateEn: "7 Days Prior", dateHi: "परीक्षा से 7 दिन पूर्व" },
      { labelEn: "Admit Card Download", labelHi: "प्रवेश पत्र डाउनलोड", dateEn: "Available Now", dateHi: "अभी उपलब्ध" },
      { labelEn: "PET / Running Schedule", labelHi: "शारीरिक दक्षता / दौड़ कार्यक्रम", dateEn: "Post Written Result", dateHi: "लिखित परिणाम के बाद" },
    ],
    vacancyBreakdown: [
      { postEn: "Police Constable (GD / District / RAC)", postHi: "पुलिस कांस्टेबल (GD / जिला / RAC)", count: "21,200", eligibilityEn: "12th Pass + Height 168cm (M) / 152cm (F)", eligibilityHi: "12वीं पास + ऊंचाई 168 सेमी (पुरुष) / 152 सेमी (महिला)" },
      { postEn: "Police Sub-Inspector (SI)", postHi: "पुलिस उप-निरीक्षक (SI)", count: "1,800+", eligibilityEn: "Graduate + PET/PST + Interview", eligibilityHi: "स्नातक + शारीरिक दक्षता + साक्षात्कार" },
    ],
    syllabus: [
      {
        stageEn: "Police Written Exam Pattern (150 Marks)",
        stageHi: "पुलिस लिखित परीक्षा पैटर्न (150 अंक)",
        subjects: [
          { nameEn: "Reasoning, Logic & Basic Computer", nameHi: "तर्कशक्ति व बेसिक कंप्यूटर ज्ञान", marks: "60 Marks", topicsEn: ["Series, Coding-Decoding, Direction Sense", "Syllogism, Blood Relations, Venn Diagram", "Computer Hardware, MS Office & Internet"], topicsHi: ["श्रृंखला, कोडिंग-डिकोडिंग, दिशा ज्ञान", "न्याय निगमन, रक्त संबंध, वेन आरेख", "कंप्यूटर हार्डवेयर, MS Office और इंटरनेट"] },
          { nameEn: "General Awareness, Science & State GK", nameHi: "सामान्य ज्ञान, विज्ञान एवं राज्य GK", marks: "90 Marks", topicsEn: ["Indian Constitution, Polity & Current Affairs", "General Science & Environmental Studies", "Women & Child Rights Laws & State History"], topicsHi: ["भारतीय संविधान, राजव्यवस्था व समसामयिकी", "सामान्य विज्ञान व पर्यावरण", "महिला एवं बाल अपराध कानून व राज्य इतिहास"] },
        ],
      },
    ],
  },
  {
    slug: "ibps-po-sbi-po-prelims-result-scorecard",
    examName: "IBPS PO",
    category: "result",
    organizationEn: "Institute of Banking Personnel Selection (IBPS)",
    organizationHi: "बैंकिंग कार्मिक चयन संस्थान (IBPS)",
    titleEn: "IBPS PO & SBI PO Prelims Result 2027 Out — Check Scorecard, Category Cut-off & Mains Dates",
    titleHi: "IBPS PO व SBI PO प्रारंभिक परिणाम 2027 घोषित — स्कोरकार्ड, कट-ऑफ व मुख्य परीक्षा तिथि देखें",
    summaryEn: "IBPS & SBI Probationary Officer Prelims qualifying status and normalized scorecard link with expected category-wise cut-off and Mains 225-mark syllabus.",
    summaryHi: "6,000+ प्रोबेशनरी ऑफिसर (PO) पदों का प्रारंभिक परीक्षा परिणाम, नॉर्मलाइज्ड स्कोरकार्ड, श्रेणी-वार कट-ऑफ और मुख्य परीक्षा पाठ्यक्रम।",
    bodyEn: "The Institute of Banking Personnel Selection (IBPS) and State Bank of India have declared the Preliminary Examination Result for Probationary Officers (CRP PO/MT). Candidates who clear both sectional and overall cut-offs are shortlisted for the Mains Examination (Objective + Descriptive Letter/Essay). Download your scorecard using Registration No. and Password/DOB.",
    bodyHi: "बैंकिंग कार्मिक चयन संस्थान (IBPS) व SBI ने प्रोबेशनरी ऑफिसर (PO) प्रारंभिक परीक्षा का परिणाम घोषित कर दिया है। सेक्शनल और ओवरऑल कट-ऑफ पार करने वाले अभ्यर्थी मुख्य परीक्षा (वस्तुनिष्ठ + वर्णनात्मक पत्र/निबंध) के लिए पात्र होंगे।",
    vacancies: "6,055 Posts",
    eligibilityEn: "Graduate in any discipline; Age 20–30 years",
    eligibilityHi: "किसी भी विषय में स्नातक; आयु 20–30 वर्ष",
    applicationFeeEn: "Gen / OBC / EWS: ₹850 · SC / ST / PwBD: ₹175",
    applicationFeeHi: "सामान्य / OBC / EWS: ₹850 · SC / ST / दिव्यांग: ₹175",
    ageLimitEn: "20–30 Years (IBPS) · 21–30 Years (SBI)",
    ageLimitHi: "20–30 वर्ष (IBPS) · 21–30 वर्ष (SBI)",
    selectionProcessEn: "Prelims Exam (Result Out) → Mains + Descriptive → Interview",
    selectionProcessHi: "प्रारंभिक परीक्षा (परिणाम घोषित) → मुख्य परीक्षा + वर्णनात्मक → साक्षात्कार",
    officialUrl: "https://www.ibps.in",
    statusBadgeEn: "Result Declared",
    statusBadgeHi: "परिणाम घोषित",
    applyDeadline: "Mains Next",
    examDateLabel: "Mains: Jun 2027",
    featured: true,
    daysAgo: 6,
    importantDates: [
      { labelEn: "Prelims Result Declared", labelHi: "प्रारंभिक परिणाम घोषित", dateEn: "Available Now", dateHi: "अभी उपलब्ध" },
      { labelEn: "Scorecard & Cut-off Release", labelHi: "स्कोरकार्ड व कट-ऑफ जारी", dateEn: "Within 7 Days", dateHi: "7 दिनों के भीतर" },
      { labelEn: "Mains Exam Date", labelHi: "मुख्य परीक्षा तिथि", dateEn: "Jun 2027", dateHi: "जून 2027" },
    ],
    vacancyBreakdown: [
      { postEn: "IBPS Probationary Officer (11 Public Banks)", postHi: "IBPS प्रोबेशनरी ऑफिसर (11 सरकारी बैंक)", count: "4,455", eligibilityEn: "Any Graduate (20–30 yrs)", eligibilityHi: "कोई भी स्नातक (20–30 वर्ष)" },
      { postEn: "SBI Probationary Officer (PO)", postHi: "SBI प्रोबेशनरी ऑफिसर (PO)", count: "1,600", eligibilityEn: "Any Graduate (21–30 yrs)", eligibilityHi: "कोई भी स्नातक (21–30 वर्ष)" },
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
    slug: "ssc-gd-constable-answer-key-objection",
    examName: "SSC CGL",
    category: "answer_key",
    organizationEn: "Staff Selection Commission (SSC)",
    organizationHi: "कर्मचारी चयन आयोग (SSC)",
    titleEn: "SSC GD & Selection Post Provisional Answer Key 2027 Out — Check Response Sheet & Raise Objection",
    titleHi: "SSC GD व सेलेक्शन पोस्ट उत्तर कुंजी 2027 जारी — रिस्पॉन्स शीट देखें व आपत्ति दर्ज करें",
    summaryEn: "Download official shift-wise response sheet, calculate raw score with negative marking, and submit online question objections before the closing window.",
    summaryHi: "आधिकारिक शिफ्ट-वार रिस्पॉन्स शीट डाउनलोड करें, नकारात्मक अंकन के साथ स्कोर गणना करें और अंतिम तिथि से पहले ऑनलाइन आपत्ति दर्ज करें।",
    bodyEn: "SSC has uploaded the provisional Answer Keys along with Candidates' Response Sheets for the recently concluded Computer-Based Examination. Aspirants can match their marked options against official correct answers and challenge any doubtful question online by paying ₹100 per question challenge within the stipulated window.",
    bodyHi: "कर्मचारी चयन आयोग (SSC) ने हाल ही में आयोजित कंप्यूटर आधारित परीक्षा की अनंतिम उत्तर कुंजी (Answer Key) और अभ्यर्थियों की रिस्पॉन्स शीट अपलोड कर दी है। किसी भी संदिग्ध प्रश्न पर निर्धारित तिथि तक ₹100 प्रति प्रश्न शुल्क के साथ ऑनलाइन आपत्ति दर्ज की जा सकती है।",
    vacancies: "39,481 Posts",
    eligibilityEn: "10th / 12th / Graduate Exam Appeared Candidates",
    eligibilityHi: "10वीं / 12वीं / स्नातक परीक्षा में शामिल अभ्यर्थी",
    applicationFeeEn: "Objection Fee: ₹100 per Question Challenge",
    applicationFeeHi: "आपत्ति शुल्क: ₹100 प्रति प्रश्न चुनौती",
    ageLimitEn: "18–23 Years (GD) · 18–30 Years (Selection Post)",
    ageLimitHi: "18–23 वर्ष (GD) · 18–30 वर्ष (सेलेक्शन पोस्ट)",
    selectionProcessEn: "CBT Exam → Answer Key Challenge → Final Result & PET/PST",
    selectionProcessHi: "CBT परीक्षा → उत्तर कुंजी आपत्ति → अंतिम परिणाम व PET/PST",
    officialUrl: "https://ssc.gov.in",
    statusBadgeEn: "Answer Key Out",
    statusBadgeHi: "उत्तर कुंजी जारी",
    applyDeadline: "Objection Window Open",
    examDateLabel: "Final Key Soon",
    featured: false,
    daysAgo: 7,
    importantDates: [
      { labelEn: "Provisional Answer Key Release", labelHi: "अनंतिम उत्तर कुंजी जारी", dateEn: "Released Today", dateHi: "आज जारी" },
      { labelEn: "Objection Submission Deadline", labelHi: "आपत्ति दर्ज करने की अंतिम तिथि", dateEn: "5 Days Window", dateHi: "5 दिवसीय विंडो" },
      { labelEn: "Final Result & Normalized Marks", labelHi: "अंतिम परिणाम व नॉर्मलाइज्ड अंक", dateEn: "Next Month", dateHi: "अगले माह" },
    ],
    vacancyBreakdown: [
      { postEn: "BSF, CISF, CRPF, SSB, ITBP, AR & SSF", postHi: "BSF, CISF, CRPF, SSB, ITBP, AR व SSF", count: "39,481", eligibilityEn: "10th Pass + CBT Qualified + PET", eligibilityHi: "10वीं पास + CBT उत्तीर्ण + शारीरिक परीक्षा" },
    ],
    syllabus: [
      {
        stageEn: "Score Calculation & Normalization Guide",
        stageHi: "अंक गणना एवं नॉर्मलाइजेशन मार्गदर्शन",
        subjects: [
          { nameEn: "Marking Scheme & Cut-off Formula", nameHi: "अंकन योजना एवं कट-ऑफ सूत्र", marks: "160 Marks (80 Qs)", topicsEn: ["+2 Marks per Correct Answer", "-0.25 Marks Negative Marking per Wrong Answer", "Equipercentile Shift Normalization Applied"], topicsHi: ["प्रत्येक सही उत्तर के लिए +2 अंक", "प्रत्येक गलत उत्तर के लिए -0.25 नकारात्मक अंक", "मल्टी-शिफ्ट नॉर्मलाइजेशन लागू"] },
        ],
      },
    ],
  },
  {
    slug: "upsc-cse-2027-prelims-mains-syllabus",
    examName: "UPSC CSE",
    category: "syllabus",
    organizationEn: "Union Public Service Commission (UPSC)",
    organizationHi: "संघ लोक सेवा आयोग (UPSC)",
    titleEn: "UPSC Civil Services (IAS / IPS / IFS) 2027: Exam Calendar, 1,056 Vacancies & Complete Prelims-Mains Syllabus",
    titleHi: "UPSC सिविल सेवा (IAS / IPS / IFS) 2027: परीक्षा कैलेंडर, 1,056 पद व संपूर्ण प्रारंभिक-मुख्य पाठ्यक्रम",
    summaryEn: "Stay ahead of the UPSC CSE 2027 cycle with Prelims GS-I & CSAT syllabus, Mains 9-paper structure, eligibility rules, fee details, and preparation timeline.",
    summaryHi: "UPSC सिविल सेवा 2027 परीक्षा कैलेंडर, प्रारंभिक GS-I व CSAT सिलेबस, मुख्य परीक्षा के 9 पेपर, आवेदन शुल्क और पात्रता की संपूर्ण जानकारी।",
    bodyEn: "The Union Public Service Commission conducts the Civil Services Examination annually across three stages: Preliminary (Objective), Mains (Written Descriptive), and Personality Test (Interview). Prelims consists of General Studies Paper-I (merit for Mains cutoff) and CSAT Paper-II (33% qualifying). Aspirants should build strong NCERT fundamentals alongside daily current affairs and answer writing.",
    bodyHi: "संघ लोक सेवा आयोग (UPSC) द्वारा प्रतिवर्ष तीन चरणों—प्रारंभिक परीक्षा (वस्तुनिष्ठ), मुख्य परीक्षा (वर्णनात्मक लिखित) और साक्षात्कार—के माध्यम से IAS, IPS व IFS सेवाओं के लिए चयन किया जाता है। प्रारंभिक परीक्षा में सामान्य अध्ययन पेपर-I (कटऑफ हेतु) और CSAT पेपर-II (33% अर्हक) शामिल होते हैं।",
    vacancies: "1,056 Posts",
    eligibilityEn: "Graduate from recognized University; Age 21–32 years",
    eligibilityHi: "मान्यता प्राप्त विश्वविद्यालय से स्नातक; आयु 21–32 वर्ष",
    applicationFeeEn: "Gen / OBC / EWS (Male): ₹100 · Female / SC / ST / PwBD: ₹0 (Free)",
    applicationFeeHi: "सामान्य / OBC / EWS (पुरुष): ₹100 · महिला / SC / ST / दिव्यांग: ₹0 (निःशुल्क)",
    ageLimitEn: "21–32 Years (Gen) · 35 Yrs (OBC) · 37 Yrs (SC/ST)",
    ageLimitHi: "21–32 वर्ष (सामान्य) · 35 वर्ष (OBC) · 37 वर्ष (SC/ST)",
    selectionProcessEn: "Prelims (GS-I + CSAT) → Mains (9 Descriptive Papers) → Personality Interview",
    selectionProcessHi: "प्रारंभिक (GS-I + CSAT) → मुख्य (9 लिखित पेपर) → व्यक्तित्व साक्षात्कार",
    officialUrl: "https://upsc.gov.in",
    statusBadgeEn: "Official Syllabus",
    statusBadgeHi: "आधिकारिक पाठ्यक्रम",
    applyDeadline: "05 Mar 2027",
    examDateLabel: "23 May 2027 (Prelims)",
    featured: true,
    daysAgo: 8,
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
];

let pending: Promise<void> | null = null;
export function ensureSeed() {
  if (!pending) pending = seed().catch(e => { pending = null; throw e; });
  return pending;
}
async function seed() {
  if (process.env.DATABASE_URL) {
    await db.execute(sql`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "theme" text DEFAULT 'light' NOT NULL`);
    await db.execute(sql`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "membership_tier" text DEFAULT 'free' NOT NULL`);
    await db.execute(sql`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "membership_expires_at" timestamp`);
    await db.execute(sql`ALTER TABLE "exams" ADD COLUMN IF NOT EXISTS "slug" text`);
    await db.execute(sql`ALTER TABLE "questions" ADD COLUMN IF NOT EXISTS "text_hi" text`);
    await db.execute(sql`ALTER TABLE "questions" ADD COLUMN IF NOT EXISTS "options_hi" jsonb`);
    await db.execute(sql`ALTER TABLE "questions" ADD COLUMN IF NOT EXISTS "explanation_hi" text`);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "exam_posts" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "slug" text,
        "exam_id" uuid REFERENCES "exams"("id") ON DELETE SET NULL,
        "category" text DEFAULT 'latest_jobs' NOT NULL,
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
        "application_fee_en" text,
        "application_fee_hi" text,
        "age_limit_en" text,
        "age_limit_hi" text,
        "selection_process_en" text,
        "selection_process_hi" text,
        "official_url" text,
        "status_badge_en" text,
        "status_badge_hi" text,
        "apply_deadline" text NOT NULL,
        "exam_date_label" text NOT NULL,
        "important_dates" jsonb DEFAULT '[]'::jsonb NOT NULL,
        "vacancy_breakdown" jsonb DEFAULT '[]'::jsonb NOT NULL,
        "syllabus" jsonb DEFAULT '[]'::jsonb NOT NULL,
        "featured" boolean DEFAULT false NOT NULL,
        "published_at" timestamp DEFAULT now() NOT NULL
      )
    `);
    await db.execute(sql`ALTER TABLE "exam_posts" ADD COLUMN IF NOT EXISTS "slug" text`);
    await db.execute(sql`ALTER TABLE "exam_posts" ADD COLUMN IF NOT EXISTS "application_fee_en" text`);
    await db.execute(sql`ALTER TABLE "exam_posts" ADD COLUMN IF NOT EXISTS "application_fee_hi" text`);
    await db.execute(sql`ALTER TABLE "exam_posts" ADD COLUMN IF NOT EXISTS "age_limit_en" text`);
    await db.execute(sql`ALTER TABLE "exam_posts" ADD COLUMN IF NOT EXISTS "age_limit_hi" text`);
    await db.execute(sql`ALTER TABLE "exam_posts" ADD COLUMN IF NOT EXISTS "selection_process_en" text`);
    await db.execute(sql`ALTER TABLE "exam_posts" ADD COLUMN IF NOT EXISTS "selection_process_hi" text`);
    await db.execute(sql`ALTER TABLE "exam_posts" ADD COLUMN IF NOT EXISTS "official_url" text`);
    await db.execute(sql`ALTER TABLE "exam_posts" ADD COLUMN IF NOT EXISTS "status_badge_en" text`);
    await db.execute(sql`ALTER TABLE "exam_posts" ADD COLUMN IF NOT EXISTS "status_badge_hi" text`);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "newsletter_subscribers" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "email" text NOT NULL UNIQUE,
        "language" text DEFAULT 'both' NOT NULL,
        "categories" jsonb DEFAULT '[]'::jsonb NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "payment_orders" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "order_code" text NOT NULL UNIQUE,
        "plan_id" text NOT NULL,
        "amount_inr" integer NOT NULL,
        "currency" text DEFAULT 'INR' NOT NULL,
        "provider" text DEFAULT 'youpi_pg' NOT NULL,
        "gateway_session_id" text,
        "checkout_url" text,
        "upi_intent_url" text NOT NULL,
        "utr_number" text,
        "settlement_state" text DEFAULT 'PENDING' NOT NULL,
        "status" text DEFAULT 'pending' NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL,
        "paid_at" timestamp
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "payment_settings" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "key" text DEFAULT 'default' NOT NULL UNIQUE,
        "upi_vpa" text NOT NULL,
        "payee_name" text NOT NULL,
        "custom_qr_data_url" text,
        "updated_at" timestamp DEFAULT now() NOT NULL
      )
    `);
    await db.execute(sql`ALTER TABLE "attempts" ADD COLUMN IF NOT EXISTS "negative_marking" boolean DEFAULT true NOT NULL`);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "ai_usage_logs" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "usage_date" text NOT NULL,
        "count" integer DEFAULT 0 NOT NULL,
        "updated_at" timestamp DEFAULT now() NOT NULL
      )
    `);
    await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS "ai_usage_user_date_idx" ON "ai_usage_logs" ("user_id", "usage_date")`);
  }

  const existingExams = await db.select().from(exams);
  const examIdByName = new Map<string, string>();

  if (!existingExams.length) {
    const demo = (await db.insert(users).values({ name: "Alex Morgan", email: "demo@examly.com", mobile: "9999999999", passwordHash: hashPassword("Demo@123") }).returning())[0];
    await db.insert(users).values({ name: "Platform Admin", email: "admin@examly.com", mobile: "9000000000", passwordHash: hashPassword("Admin@123"), role: "admin" });
    let firstExamId = "";
    const sampleIds: string[] = [];
    for (const item of catalog) {
      const exam = (await db.insert(exams).values({ name: item.name, slug: slugify(item.name), category: item.category, icon: item.icon, color: item.color, description: item.description }).returning())[0];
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
            source: subjectName === "Current Affairs" ? "Daily Current Affairs" : "AllIndiamocktest curated practice",
            tags: subjectName === "Current Affairs" ? [q.topic, "daily-ca"] : [q.topic],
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
    for (const e of existingExams) {
      examIdByName.set(e.name, e.id);
      if (!e.slug) {
        await db.update(exams).set({ slug: slugify(e.name) }).where(eq(exams.id, e.id));
      }
    }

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

    // Ensure 20 Daily Current Affairs MCQs are seeded on existing DBs
    const sscId = examIdByName.get("SSC CGL") ?? existingExams[0]?.id;
    if (sscId) {
      const existingSubjects = await db.select().from(subjects).where(eq(subjects.examId, sscId));
      let caSub = existingSubjects.find(s => s.name === "Current Affairs");
      if (!caSub) {
        caSub = (await db.insert(subjects).values({ examId: sscId, name: "Current Affairs" }).returning())[0];
      }
      const existingCaQs = await db.select({ text: questions.text }).from(questions).where(eq(questions.subjectId, caSub.id));
      const existingCaSet = new Set(existingCaQs.map(r => r.text));
      const caTopics = await db.select().from(topics).where(eq(topics.subjectId, caSub.id));
      const topicMap = new Map(caTopics.map(t => [t.name, t.id]));
      for (const q of bank["Current Affairs"]) {
        if (existingCaSet.has(q.text)) continue;
        if (!topicMap.has(q.topic)) {
          const tp = (await db.insert(topics).values({ subjectId: caSub.id, name: q.topic }).returning())[0];
          topicMap.set(q.topic, tp.id);
        }
        await db.insert(questions).values({
          examId: sscId,
          subjectId: caSub.id,
          topicId: topicMap.get(q.topic),
          text: q.text,
          textHi: q.textHi,
          options: q.options,
          optionsHi: q.optionsHi,
          correctAnswers: [q.answer],
          explanation: q.explanation,
          explanationHi: q.explanationHi,
          difficulty: q.difficulty ?? "Medium",
          language: "Bilingual",
          source: "Daily Current Affairs",
          tags: [q.topic, "daily-ca"],
        });
      }
    }
  }

  const existingPosts = await db.select().from(examPosts);
  const existingBySlug = new Map<string, typeof examPosts.$inferSelect>();
  for (const row of existingPosts) {
    let nextSlug = row.slug;
    if (!nextSlug) {
      nextSlug = slugify(row.titleEn);
      await db.update(examPosts).set({
        slug: nextSlug,
        category: row.category === "upcoming" || row.category === "vacancy" ? "latest_jobs" : row.category,
        applicationFeeEn: row.applicationFeeEn || "As per Official Category Rules",
        applicationFeeHi: row.applicationFeeHi || "आधिकारिक श्रेणी नियमों के अनुसार",
        ageLimitEn: row.ageLimitEn || "18–32 Years (Govt Relaxation Applicable)",
        ageLimitHi: row.ageLimitHi || "18–32 वर्ष (सरकारी नियमों अनुसार छूट)",
        selectionProcessEn: row.selectionProcessEn || "Written CBT → Skill / Interview → Document Verification",
        selectionProcessHi: row.selectionProcessHi || "लिखित परीक्षा → कौशल / साक्षात्कार → दस्तावेज़ सत्यापन",
        statusBadgeEn: row.statusBadgeEn || (row.category === "syllabus" ? "Official Syllabus" : "Notification Live"),
        statusBadgeHi: row.statusBadgeHi || (row.category === "syllabus" ? "आधिकारिक पाठ्यक्रम" : "अधिसूचना सक्रिय"),
      }).where(eq(examPosts.id, row.id));
    } else if (row.category === "upcoming" || row.category === "vacancy") {
      await db.update(examPosts).set({ category: "latest_jobs" }).where(eq(examPosts.id, row.id));
    }
    existingBySlug.set(nextSlug, row);
  }

  for (const p of postCatalog) {
    const legacySlug = p.slug === "ssc-cgl-2026-27-notification"
      ? "ssc-cgl-2026-27-notification-17-727-group-b-and-c-vacancies-dates-and-tier-wise-syllabus"
      : p.slug === "rrb-ntpc-11558-posts-recruitment"
        ? "rrb-ntpc-mega-recruitment-11-558-graduate-and-12th-pass-railway-posts-zone-vacancies-and-cbt-syllabus"
        : p.slug === "upsc-cse-2027-prelims-mains-syllabus"
          ? "upsc-civil-services-ias-ips-ifs-2027-exam-calendar-1-056-vacancies-and-prelims-mains-syllabus"
          : null;

    const match = existingBySlug.get(p.slug) || (legacySlug ? existingBySlug.get(legacySlug) : undefined);
    const values = {
      slug: p.slug,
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
      applicationFeeEn: p.applicationFeeEn,
      applicationFeeHi: p.applicationFeeHi,
      ageLimitEn: p.ageLimitEn,
      ageLimitHi: p.ageLimitHi,
      selectionProcessEn: p.selectionProcessEn,
      selectionProcessHi: p.selectionProcessHi,
      officialUrl: p.officialUrl,
      statusBadgeEn: p.statusBadgeEn,
      statusBadgeHi: p.statusBadgeHi,
      applyDeadline: p.applyDeadline,
      examDateLabel: p.examDateLabel,
      importantDates: p.importantDates,
      vacancyBreakdown: p.vacancyBreakdown,
      syllabus: p.syllabus,
      featured: p.featured,
      publishedAt: new Date(Date.now() - p.daysAgo * 86400000),
    };

    if (match) {
      await db.update(examPosts).set(values).where(eq(examPosts.id, match.id));
    } else if (existingPosts.length < 8 || !existingBySlug.has(p.slug)) {
      await db.insert(examPosts).values(values);
    }
  }
}
