"use client";

import { useState } from "react";
import { ChevronDown, CircleHelp } from "lucide-react";
import type { Lang } from "@/lib/i18n";

const FAQ_ITEMS = [
  {
    qEn: "How do the ₹29 Monthly, ₹179 6-Month, and ₹299 Annual Pro plans work?",
    qHi: "₹29 मासिक, ₹179 6-माह और ₹299 वार्षिक प्रो प्लान कैसे काम करते हैं?",
    aEn: "Each plan is a one-time, zero-fee YouPI-PG UPI payment with no recurring auto-debit. Pro Monthly unlocks full access for 30 days (₹29), Pro 6-Month for 180 days (₹179), and Pro Annual for 365 days (₹299).",
    aHi: "प्रत्येक प्लान शून्य-शुल्क YouPI-PG UPI भुगतान पर आधारित है जिसमें कोई ऑटो-डेबिट नहीं है। मासिक पास (₹29) 30 दिनों, 6-माह पास (₹179) 180 दिनों और वार्षिक पास (₹299) पूरे 365 दिनों के लिए सभी प्रो सुविधाएँ अनलॉक करता है।",
  },
  {
    qEn: "How do I pay via YouPI-PG and verify my 12-digit UTR number?",
    qHi: "YouPI-PG से UPI भुगतान और 12-अंकों के UTR का सत्यापन कैसे करें?",
    aEn: "Select any plan to generate a dynamic NPCI UPI QR code or tap Open UPI App (PhonePe, GPay, Paytm, BHIM). Once paid, enter your 12-digit UPI Transaction Reference (UTR) number in the checkout box to activate Pro immediately.",
    aHi: "किसी भी प्लान पर क्लिक करके डायनेमिक UPI QR कोड स्कैन करें या PhonePe / GPay / Paytm से भुगतान करें। भुगतान के बाद अपने ऐप से 12-अंकों का UTR नंबर दर्ज करें और तुरंत प्रो सदस्यता सक्रिय करें।",
  },
  {
    qEn: "What extra features do Pro Members get compared to Free Users?",
    qHi: "फ्री यूज़र की तुलना में प्रो सदस्यों को क्या अतिरिक्त लाभ मिलते हैं?",
    aEn: "Free accounts get unlimited practice questions, Daily Current Affairs, detailed explanations, AI Mentor, and 1 full-length mock test per week (with ads). Pro Members unlock a 100% ad-free experience, unlimited mock tests, Performance Analytics & Percentile Simulator, Bookmarks & Revision Notes, and the Mistake Notebook.",
    aHi: "फ्री खातों में असीमित अभ्यास प्रश्न, दैनिक करंट अफेयर्स, विस्तृत व्याख्या, AI मेंटर और प्रति सप्ताह 1 पूर्ण मॉक टेस्ट (विज्ञापनों के साथ) मिलता है। प्रो सदस्यता में 100% विज्ञापन-मुक्त तैयारी, असीमित मॉक टेस्ट, प्रदर्शन विश्लेषण (Analytics), बुकमार्क व नोट्स और मिस्टेक नोटबुक अनलॉक हो जाते हैं।",
  },
  {
    qEn: "Are there any convenience charges or auto-renewals on UPI payments?",
    qHi: "क्या UPI भुगतान पर कोई अतिरिक्त शुल्क या ऑटो-रिन्यूअल लागू होता है?",
    aEn: "No. YouPI-PG connects directly to the active UPI VPA with 0% payment gateway markup, so you pay the exact ₹29, ₹179, or ₹299 plan price. Your membership never auto-renews without your consent.",
    aHi: "नहीं। YouPI-PG सीधे UPI VPA के माध्यम से 0% शुल्क पर काम करता है—आपको केवल ₹29, ₹179 या ₹299 का सटीक शुल्क देना होता है और कोई स्वचालित कटौती नहीं होती।",
  },
  {
    qEn: "What is the fair-usage limit on AI Explanations, AI Quizzes & AI Study Plans?",
    qHi: "AI समाधान, कस्टम AI क्विज़ और AI स्टडी प्लान की दैनिक सीमा क्या है?",
    aEn: "To keep platform performance fast for all aspirants, every signed-in account receives up to 30 AI generations per day (covering Explain with AI shortcut tricks, Weak-Topic Quiz generation, and 7-day AI Study Plans). Your quota resets automatically every day.",
    aHi: "तेज़ गति बनाए रखने के लिए प्रत्येक साइन-इन खाते को प्रतिदिन 30 AI जनरेशन (AI शॉर्टकट व्याख्या, कमजोर-टॉपिक क्विज़ और 7-दिवसीय AI स्टडी प्लान सहित) मिलते हैं, जो हर दिन स्वतः रीसेट होते हैं।",
  },
  {
    qEn: "What happens if I renew early before my current Pro pass expires?",
    qHi: "यदि मैं अपना वर्तमान प्रो पास समाप्त होने से पहले रिन्यू करूँ तो क्या होगा?",
    aEn: "Your new plan duration stacks onto your existing remaining days automatically, so you never lose any paid validity days.",
    aHi: "आपकी नई प्लान अवधि आपके शेष दिनों में स्वतः जुड़ जाती है, जिससे आपका कोई भी वैधता दिन व्यर्थ नहीं जाता।",
  },
  {
    qEn: "Can I practice in both English and Hindi with a single Pro pass?",
    qHi: "क्या मैं एक ही प्रो पास से हिंदी और अंग्रेजी दोनों भाषाओं में अभ्यास कर सकता हूँ?",
    aEn: "Yes! Every Pro and Free plan supports full bilingual preparation across SSC, Banking, Railways, UPSC, State PSC, and Police exams with an instant EN / हिंदी switch inside tests, results, and Latest Job Updates.",
    aHi: "हाँ! आप एक ही पास से SSC, बैंकिंग, रेलवे, UPSC, राज्य PSC व पुलिस परीक्षाओं की तैयारी हिंदी और English दोनों में कर सकते हैं और टेस्ट के दौरान तुरंत भाषा बदल सकते हैं।",
  },
];

export default function MembershipFaq({ lang }: { lang: Lang }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section className="card faq-section" aria-label="Frequently Asked Questions">
      <div className="faq-header">
        <div>
          <span className="eyebrow">
            {lang === "hi" ? "बिलिंग एवं प्रो सुविधाएँ" : "BILLING & PRO FEATURES"}
          </span>
          <h2>{lang === "hi" ? "अक्सर पूछे जाने वाले प्रश्न (FAQ)" : "Frequently Asked Questions"}</h2>
          <p>
            {lang === "hi"
              ? "YouPI-PG UPI भुगतान, प्लान वैधता और प्रो परीक्षा टूल्स के बारे में स्पष्ट जानकारी।"
              : "Clear answers on YouPI-PG UPI billing, plan validity, and AllIndiamocktest Pro features."}
          </p>
        </div>
        <span className="tiny-icon blue">
          <CircleHelp size={18} />
        </span>
      </div>

      <div className="faq-list">
        {FAQ_ITEMS.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div className={`faq-item ${isOpen ? "open" : ""}`} key={idx}>
              <button
                type="button"
                className="faq-trigger"
                aria-expanded={isOpen}
                onClick={() => setOpenIndex(isOpen ? null : idx)}
              >
                <span>{lang === "hi" ? item.qHi : item.qEn}</span>
                <ChevronDown size={17} className="faq-chevron" />
              </button>
              {isOpen && (
                <div className="faq-panel">
                  {lang === "hi" ? item.aHi : item.aEn}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
