"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, MessageSquare, Send, UserRound, X } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import type { SupportMessage, User } from "./types";

function formatMsgTime(iso: string, lang: Lang): string {
  try {
    return new Date(iso).toLocaleTimeString(lang === "hi" ? "hi-IN" : "en-US", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export default function SupportChatDrawer({
  open,
  onClose,
  user,
  lang,
  onOpenAuth,
  onTryDemo,
  onUnreadChange,
}: {
  open: boolean;
  onClose: () => void;
  user: User | null;
  lang: Lang;
  onOpenAuth: () => void;
  onTryDemo: () => void;
  onUnreadChange: (count: number) => void;
}) {
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [threadStatus, setThreadStatus] = useState<"open" | "resolved">("open");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState("");
  const [errMsg, setErrMsg] = useState("");
  const endRef = useRef<HTMLDivElement | null>(null);
  const userId = user?.id ?? "";

  const markRead = useCallback(async () => {
    if (!userId) return;
    try {
      const r = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "markRead" }),
      });
      if (!r.ok) return;
      onUnreadChange(0);
      setMessages((prev) => prev.map((m) => (m.senderRole === "admin" ? { ...m, readByStudent: true } : m)));
    } catch {
      // ignore transient network failures
    }
  }, [userId, onUnreadChange]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void fetch("/api/support?scope=student", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          json: {
            threadStatus?: "open" | "resolved";
            unreadCount?: number;
            messages?: SupportMessage[];
          } | null
        ) => {
          if (cancelled || !json) return;
          setThreadStatus(json.threadStatus === "resolved" ? "resolved" : "open");
          setMessages(json.messages ?? []);
          onUnreadChange(json.unreadCount ?? 0);
          setLoading(false);
        }
      )
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userId, onUnreadChange]);

  useEffect(() => {
    if (!userId) return;
    const es = new EventSource("/api/support/stream?scope=student");
    es.onmessage = (ev) => {
      try {
        const evt = JSON.parse(ev.data) as {
          type?: string;
          message?: SupportMessage;
          threadStatus?: "open" | "resolved";
          status?: "open" | "resolved";
          readBy?: string;
        };
        if (evt.type === "message:created" && evt.message) {
          const incoming = evt.message;
          setMessages((prev) => (prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]));
          if (evt.threadStatus) setThreadStatus(evt.threadStatus);
          if (incoming.senderRole === "admin") {
            if (open) {
              void markRead();
            } else {
              void fetch("/api/support?scope=student", { cache: "no-store" })
                .then((r) => (r.ok ? r.json() : null))
                .then((json: { unreadCount?: number } | null) => {
                  if (json && typeof json.unreadCount === "number") {
                    onUnreadChange(json.unreadCount);
                  }
                })
                .catch(() => {});
            }
          }
        } else if (evt.type === "thread:updated") {
          if (evt.status) setThreadStatus(evt.status);
          if (evt.readBy === "student") onUnreadChange(0);
        }
      } catch {
        // ignore parse errors
      }
    };
    return () => {
      es.close();
    };
  }, [userId, open, markRead, onUnreadChange]);

  useEffect(() => {
    if (!open || !userId) return;
    let cancelled = false;
    void fetch("/api/support", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "markRead" }),
    })
      .then((r) => {
        if (cancelled || !r.ok) return;
        onUnreadChange(0);
        setMessages((prev) => prev.map((m) => (m.senderRole === "admin" ? { ...m, readByStudent: true } : m)));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, userId, onUnreadChange]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 60);
    return () => clearTimeout(t);
  }, [open, messages.length]);

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? draft).trim();
    if (!content || sending || !userId) return;
    setErrMsg("");
    setSending(true);
    try {
      const r = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send", message: content }),
      });
      const json = (await r.json()) as { ok?: boolean; error?: string; message?: SupportMessage };
      if (!r.ok) {
        setErrMsg(json.error || "Failed to send message.");
        return;
      }
      if (!textOverride) setDraft("");
      if (json.message) {
        setMessages((prev) => (prev.some((m) => m.id === json.message!.id) ? prev : [...prev, json.message!]));
        setThreadStatus("open");
      }
    } catch {
      setErrMsg(lang === "hi" ? "संदेश भेजने में समस्या आई।" : "Unable to send message. Please try again.");
    } finally {
      setSending(false);
    }
  };

  if (!open) return null;

  const quickPrompts =
    lang === "hi"
      ? [
          "मेरा UPI भुगतान / प्रो प्लान सक्रिय नहीं हुआ",
          "एक प्रश्न या उत्तर में त्रुटि है",
          "टेस्ट शुरू करने में सहायता चाहिए",
        ]
      : [
          "UPI payment or Pro activation help",
          "Report an error in a question",
          "Help with subject-wise or mock tests",
        ];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card support-chat-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header support-chat-head">
          <div className="support-chat-title-wrap">
            <span className="tiny-icon blue">
              <MessageSquare size={18} />
            </span>
            <div>
              <span className="eyebrow">
                {lang === "hi" ? "सीधी सहायता" : "DIRECT HELP DESK"}
              </span>
              <h2>{lang === "hi" ? "स्टूडेंट सपोर्ट चैट" : "Student Support Chat"}</h2>
              <p className="support-status-line">
                {user
                  ? threadStatus === "resolved"
                    ? lang === "hi"
                      ? "स्थिति: हल हो गया · नया संदेश लिखकर फिर खोलें"
                      : "Status: Resolved · Send a message anytime to reopen"
                    : lang === "hi"
                    ? "एडमिन टीम आपकी सहायता के लिए उपलब्ध है"
                    : "Admin support team responds directly here"
                  : lang === "hi"
                  ? "चैट शुरू करने के लिए साइन इन करें"
                  : "Sign in to chat directly with our Admin team"}
              </p>
            </div>
          </div>
          <button type="button" className="icon-button" aria-label="Close support chat" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        {!user ? (
          <div className="support-guest-box">
            <UserRound size={32} />
            <h3>{lang === "hi" ? "सपोर्ट चैट के लिए साइन इन करें" : "Sign in to start Support Chat"}</h3>
            <p>
              {lang === "hi"
                ? "लॉग इन करने पर आपके सभी संदेश सहेजे जाते हैं और एडमिन का उत्तर तुरंत यहाँ दिखाई देता है।"
                : "Your conversation is linked to your account so you receive Admin replies in real time across devices."}
            </p>
            <div className="support-guest-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  onClose();
                  onOpenAuth();
                }}
              >
                {lang === "hi" ? "साइन इन / खाता बनाएं" : "Sign in / Create account"}
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  onTryDemo();
                }}
              >
                {lang === "hi" ? "डेमो छात्र से लॉग इन करें" : "Try Demo Student"}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="support-chat-body">
              {loading && messages.length === 0 ? (
                <div className="support-empty-state">
                  <p>{lang === "hi" ? "संदेश लोड हो रहे हैं..." : "Loading conversation..."}</p>
                </div>
              ) : messages.length === 0 ? (
                <div className="support-empty-state">
                  <CheckCircle2 size={28} />
                  <strong>{lang === "hi" ? "नमस्ते! हम आपकी क्या मदद कर सकते हैं?" : "Hi! How can we help you today?"}</strong>
                  <p>
                    {lang === "hi"
                      ? "नीचे किसी विषय पर टैप करें या अपना प्रश्न लिखें।"
                      : "Choose a quick topic below or write a message to reach an Admin."}
                  </p>
                  <div className="support-quick-chips">
                    {quickPrompts.map((qp) => (
                      <button
                        key={qp}
                        type="button"
                        className="filter-chip"
                        disabled={sending}
                        onClick={() => void sendMessage(qp)}
                      >
                        {qp}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="support-messages-list">
                  {messages.map((m) => {
                    const isStudent = m.senderRole === "student";
                    return (
                      <div key={m.id} className={`support-msg-row ${isStudent ? "from-me" : "from-other"}`}>
                        <div className="support-msg-bubble">
                          <div className="support-msg-meta">
                            <span>{isStudent ? (lang === "hi" ? "आप" : "You") : `${m.senderName} · Admin`}</span>
                            <span className="tabular-nums">{formatMsgTime(m.createdAt, lang)}</span>
                          </div>
                          <p>{m.message}</p>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={endRef} />
                </div>
              )}
            </div>

            {errMsg && <div className="support-inline-err">{errMsg}</div>}

            <form
              className="support-chat-composer"
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage();
              }}
            >
              <textarea
                rows={2}
                placeholder={
                  lang === "hi"
                    ? "यहाँ अपना संदेश लिखें... (Enter से भेजें)"
                    : "Write your message to Support... (Enter to send)"
                }
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage();
                  }
                }}
              />
              <button type="submit" className="btn btn-primary" disabled={sending || !draft.trim()}>
                <Send size={15} />
                <span>{sending ? (lang === "hi" ? "भेजा जा रहा..." : "Sending...") : (lang === "hi" ? "भेजें" : "Send")}</span>
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
