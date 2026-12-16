import { Trophy, Medal, Award, Search, UserCheck, Bot } from "lucide-react";
import { PageHeading } from "../SharedUi";
import { useState } from "react";

export type LeaderboardEntry = {
  id: string;
  name: string;
  correctAnswers: number;
  avatar: string | null;
  isFake: boolean;
};

export default function LeaderboardView({
  leaderboard,
  lang,
}: {
  leaderboard: LeaderboardEntry[];
  lang: string;
}) {
  const [search, setSearch] = useState("");
  const filtered = leaderboard.filter((item) =>
    item.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <>
      <PageHeading
        eyebrow={lang === "hi" ? "दैनिक लीडरबोर्ड" : "DAILY LEADERBOARD"}
        title={lang === "hi" ? "शीर्ष प्रदर्शन करने वाले अभ्यर्थी" : "Top Aspirants Leaderboard"}
        desc={
          lang === "hi"
            ? "लॉगिन किए गए सभी अभ्यर्थियों की कुल सही उत्तरों के आधार पर दैनिक रैंकिंग।"
            : "Live daily rankings of logged-in aspirants ranked by total correct answers."
        }
      />

      <div className="card" style={{ padding: "20px", marginBottom: "20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap", marginBottom: "16px" }}>
          <div className="explore-search" style={{ flex: "1", minWidth: "220px", maxWidth: "360px" }}>
            <Search size={17} />
            <input
              placeholder={lang === "hi" ? "अभ्यर्थी खोजें..." : "Search aspirant..."}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <span className="tabular-nums" style={{ fontSize: "12px", fontWeight: "700", color: "var(--muted)" }}>
            <Trophy size={15} style={{ display: "inline", marginRight: "5px", verticalAlign: "middle", color: "#f59e0b" }} />
            {leaderboard.length} {lang === "hi" ? "अभ्यर्थी रैंक किए गए" : "aspirants ranked"}
          </span>
        </div>

        <div className="table-scroll">
          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "12.5px" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--line)", color: "var(--muted)", fontSize: "11px", textTransform: "uppercase", letterSpacing: ".5px" }}>
                <th style={{ padding: "11px 12px", width: "70px" }}>{lang === "hi" ? "रैंक" : "Rank"}</th>
                <th style={{ padding: "11px 12px" }}>{lang === "hi" ? "अभ्यर्थी का नाम" : "Aspirant Name"}</th>
                <th style={{ padding: "11px 12px", textAlign: "right" }}>{lang === "hi" ? "सही उत्तर" : "Correct Answers"}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((entry, index) => {
                const rank = leaderboard.findIndex((item) => item.id === entry.id) + 1;
                return (
                  <tr key={entry.id} style={{ borderBottom: "1px solid var(--line)", transition: "background 0.15s" }}>
                    <td style={{ padding: "14px 12px", fontWeight: "800" }}>
                      {rank === 1 ? (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", color: "#d97706", background: "#fef3c7", padding: "3px 8px", borderRadius: "6px" }}>
                          <Trophy size={14} /> #1
                        </span>
                      ) : rank === 2 ? (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", color: "#475569", background: "#f1f5f9", padding: "3px 8px", borderRadius: "6px" }}>
                          <Medal size={14} /> #2
                        </span>
                      ) : rank === 3 ? (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", color: "#b45309", background: "#fff7ed", padding: "3px 8px", borderRadius: "6px" }}>
                          <Award size={14} /> #3
                        </span>
                      ) : (
                        <span style={{ color: "var(--muted)", paddingLeft: "6px" }}>#{rank}</span>
                      )}
                    </td>
                    <td style={{ padding: "14px 12px", fontWeight: "700", color: "var(--text)" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        {entry.avatar ? (
                          <img src={entry.avatar} alt={entry.name} style={{ width: "32px", height: "32px", borderRadius: "50%", objectFit: "cover" }} />
                        ) : (
                          <div style={{ width: "32px", height: "32px", borderRadius: "50%", background: "var(--soft)", color: "var(--blue)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: "800", fontSize: "12px" }}>
                            {entry.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <div>{entry.name}</div>
                          <small style={{ fontSize: "10px", color: "var(--muted)", fontWeight: "600" }}>
                            {entry.isFake ? (
                              <span style={{ display: "inline-flex", alignItems: "center", gap: "3px", color: "#8b5cf6" }}>
                                <Bot size={11} /> Community Top Performer
                              </span>
                            ) : (
                              <span style={{ display: "inline-flex", alignItems: "center", gap: "3px", color: "#10b981" }}>
                                <UserCheck size={11} /> Verified Aspirant
                              </span>
                            )}
                          </small>
                        </div>
                      </div>
                    </td>
                    <td style={{ padding: "14px 12px", textAlign: "right", fontWeight: "800", fontSize: "14px", color: "var(--blue)", fontFamily: "Manrope, sans-serif" }}>
                      {entry.correctAnswers} <span style={{ fontSize: "11px", color: "var(--muted)", fontWeight: "600" }}>{lang === "hi" ? "प्रश्न" : "correct"}</span>
                    </td>
                  </tr>
                );
              })}
              {!filtered.length && (
                <tr>
                  <td colSpan={3} style={{ padding: "30px", textAlign: "center", color: "var(--muted)" }}>
                    {lang === "hi" ? "कोई लीडरबोर्ड प्रविष्टि नहीं मिली।" : "No leaderboard entries found."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
