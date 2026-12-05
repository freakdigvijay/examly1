"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, MessageSquare, RotateCcw, Search, Send } from "lucide-react";
import type { SupportMessage, SupportThread } from "../types";

function formatShortDate(iso: string): string {
  try {
    const d = new Date(iso);
    const now = new Date();
    const sameDay = d.toDateString() === now.toDateString();
    return sameDay
      ? d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })
      : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

export default function AdminSupportView({
  onUnreadChange,
  setNotice,
  setError,
}: {
  onUnreadChange: (count: number) => void;
  setNotice: (msg: string) => void;
  setError: (msg: string) => void;
}) {
  const [threads, setThreads] = useState<SupportThread[]>([]);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "unread" | "open" | "resolved">("all");
  const [search, setSearch] = useState("");
  const [replyDraft, setReplyDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  const loadThreads = useCallback(async () => {
    try {
      const r = await fetch("/api/support?scope=admin", { cache: "no-store" });
      if (!r.ok) return;
      const json = (await r.json()) as { threads?: SupportThread[]; totalUnread?: number };
      const list = json.threads ?? [];
      setThreads(list);
      onUnreadChange(json.totalUnread ?? list.reduce((s, th) => s + th.unreadCount, 0));
      setSelectedUserId((prev) => {
        if (prev && list.some((th) => th.userId === prev)) return prev;
        return list[0]?.userId ?? "";
      });
    } finally {
      setLoading(false);
    }
  }, [onUnreadChange]);

  const markThreadRead = useCallback(
    async (uid: string) => {
      if (!uid) return;
      try {
        await fetch("/api/support", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "markRead", userId: uid }),
        });
        setThreads((prev) => {
          const next = prev.map((th) =>
            th.userId === uid
              ? {
                  ...th,
                  unreadCount: 0,
                  messages: th.messages.map((m) =>
                    m.senderRole === "student" ? { ...m, readByAdmin: true } : m
                  ),
                }
              : th
          );
          onUnreadChange(next.reduce((s, th) => s + th.unreadCount, 0));
          return next;
        });
      } catch {
        // ignore
      }
    },
    [onUnreadChange]
  );

  useEffect(() => {
    void loadThreads();
  }, [loadThreads]);

  useEffect(() => {
    const es = new EventSource("/api/support/stream?scope=admin");
    es.onmessage = (ev) => {
      try {
        const evt = JSON.parse(ev.data) as {
          type?: string;
          userId?: string;
          message?: SupportMessage;
          threadStatus?: "open" | "resolved";
          status?: "open" | "resolved";
          userName?: string;
          userEmail?: string;
          userAvatar?: string | null;
          membershipTier?: string;
          readBy?: string;
        };
        if (evt.type === "message:created" && evt.message && evt.userId) {
          const msg = evt.message;
          const uid = evt.userId;
          setThreads((prev) => {
            const idx = prev.findIndex((th) => th.userId === uid);
            let next: SupportThread[];
            if (idx === -1) {
              const newThread: SupportThread = {
                userId: uid,
                userName: evt.userName || msg.senderName || "Student",
                userEmail: evt.userEmail || "",
                userAvatar: evt.userAvatar ?? null,
                membershipTier: evt.membershipTier || "free",
                status: evt.threadStatus || "open",
                unreadCount: msg.senderRole === "student" ? 1 : 0,
                lastMessage: msg.message,
                lastMessageAt: msg.createdAt,
                lastSenderRole: msg.senderRole,
                messages: [msg],
              };
              next = [newThread, ...prev];
            } else {
              next = prev.map((th) => {
                if (th.userId !== uid) return th;
                const exists = th.messages.some((m) => m.id === msg.id);
                const msgs = exists ? th.messages : [...th.messages, msg];
                const isSelected = uid === selectedUserId;
                const unread =
                  msg.senderRole === "student" && !isSelected && !exists
                    ? th.unreadCount + 1
                    : msg.senderRole === "admin"
                    ? 0
                    : th.unreadCount;
                return {
                  ...th,
                  status: evt.threadStatus || th.status,
                  unreadCount: unread,
                  lastMessage: msg.message,
                  lastMessageAt: msg.createdAt,
                  lastSenderRole: msg.senderRole,
                  messages: msgs,
                };
              });
              next.sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
            }
            onUnreadChange(next.reduce((s, th) => s + th.unreadCount, 0));
            return next;
          });
          if (uid === selectedUserId && msg.senderRole === "student") {
            void markThreadRead(uid);
          }
        } else if (evt.type === "thread:updated" && evt.userId) {
          setThreads((prev) => {
            const next = prev.map((th) => {
              if (th.userId !== evt.userId) return th;
              return {
                ...th,
                status: evt.status ?? th.status,
                unreadCount: evt.readBy === "admin" ? 0 : th.unreadCount,
              };
            });
            onUnreadChange(next.reduce((s, th) => s + th.unreadCount, 0));
            return next;
          });
        }
      } catch {
        // ignore parse issues
      }
    };
    return () => {
      es.close();
    };
  }, [selectedUserId, markThreadRead, onUnreadChange]);

  const activeThread = useMemo(
    () => threads.find((th) => th.userId === selectedUserId) ?? null,
    [threads, selectedUserId]
  );

  const activeThreadUnread = activeThread?.unreadCount ?? 0;
  const activeThreadUserId = activeThread?.userId ?? "";

  useEffect(() => {
    if (!activeThreadUserId || activeThreadUnread === 0) return;
    let cancelled = false;
    void fetch("/api/support", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "markRead", userId: activeThreadUserId }),
    })
      .then((r) => {
        if (cancelled || !r.ok) return;
        setThreads((prev) => {
          const next = prev.map((th) =>
            th.userId === activeThreadUserId
              ? {
                  ...th,
                  unreadCount: 0,
                  messages: th.messages.map((m) =>
                    m.senderRole === "student" ? { ...m, readByAdmin: true } : m
                  ),
                }
              : th
          );
          onUnreadChange(next.reduce((s, th) => s + th.unreadCount, 0));
          return next;
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeThreadUserId, activeThreadUnread, onUnreadChange]);

  useEffect(() => {
    if (!activeThread) return;
    const t = setTimeout(() => {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 50);
    return () => clearTimeout(t);
  }, [activeThread?.userId, activeThread?.messages.length, activeThread]);

  const filteredThreads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return threads.filter((th) => {
      if (filterMode === "unread" && th.unreadCount === 0) return false;
      if (filterMode === "open" && th.status !== "open") return false;
      if (filterMode === "resolved" && th.status !== "resolved") return false;
      if (!q) return true;
      return `${th.userName} ${th.userEmail} ${th.lastMessage}`.toLowerCase().includes(q);
    });
  }, [threads, filterMode, search]);

  const sendReply = async () => {
    if (!activeThread || !replyDraft.trim() || sending) return;
    setSending(true);
    setError("");
    try {
      const r = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reply",
          userId: activeThread.userId,
          message: replyDraft.trim(),
        }),
      });
      const json = (await r.json()) as { error?: string; message?: SupportMessage };
      if (!r.ok) {
        setError(json.error || "Failed to send reply.");
        return;
      }
      setReplyDraft("");
      if (json.message) {
        const msg = json.message;
        setThreads((prev) =>
          prev
            .map((th) =>
              th.userId === activeThread.userId
                ? {
                    ...th,
                    status: "open" as const,
                    unreadCount: 0,
                    lastMessage: msg.message,
                    lastMessageAt: msg.createdAt,
                    lastSenderRole: "admin" as const,
                    messages: th.messages.some((m) => m.id === msg.id) ? th.messages : [...th.messages, msg],
                  }
                : th
            )
            .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime())
        );
      }
      setNotice(`Reply sent to ${activeThread.userName}`);
    } catch {
      setError("Network error while sending reply.");
    } finally {
      setSending(false);
    }
  };

  const toggleStatus = async () => {
    if (!activeThread) return;
    const nextStatus = activeThread.status === "resolved" ? "open" : "resolved";
    try {
      const r = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "setStatus",
          userId: activeThread.userId,
          status: nextStatus,
        }),
      });
      if (!r.ok) {
        setError("Failed to update conversation status.");
        return;
      }
      setThreads((prev) =>
        prev.map((th) => (th.userId === activeThread.userId ? { ...th, status: nextStatus } : th))
      );
      setNotice(nextStatus === "resolved" ? "Conversation marked resolved" : "Conversation reopened");
    } catch {
      setError("Unable to update conversation status.");
    }
  };

  return (
    <div className="admin-support-wrap">
      <div className="card admin-support-grid">
        <div className={`support-inbox-list ${activeThread ? "has-active-mobile" : ""}`}>
          <div className="support-inbox-head">
            <h2>Student Support Inbox</h2>
            <span className="tabular-nums">{threads.length} threads</span>
          </div>

          <div className="support-search-box">
            <Search size={15} />
            <input
              placeholder="Search student name, email, or query..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="support-filter-tabs">
            {(
              [
                { id: "all", label: "All" },
                { id: "unread", label: "Unread" },
                { id: "open", label: "Open" },
                { id: "resolved", label: "Resolved" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={filterMode === tab.id ? "active" : ""}
                onClick={() => setFilterMode(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="support-thread-items">
            {loading && threads.length === 0 ? (
              <div className="support-empty-pane">Loading student conversations...</div>
            ) : filteredThreads.length === 0 ? (
              <div className="support-empty-pane">
                No student support conversations match this filter yet.
              </div>
            ) : (
              filteredThreads.map((th) => (
                <button
                  key={th.userId}
                  type="button"
                  className={`support-thread-card ${selectedUserId === th.userId ? "selected" : ""}`}
                  onClick={() => setSelectedUserId(th.userId)}
                >
                  <div className="support-thread-top">
                    <strong>{th.userName}</strong>
                    <span className="tabular-nums">{formatShortDate(th.lastMessageAt)}</span>
                  </div>
                  <div className="support-thread-email">
                    {th.userEmail} · {th.status === "resolved" ? "Resolved" : "Open"}
                  </div>
                  <div className="support-thread-preview">
                    <span>
                      {th.lastSenderRole === "admin" ? "You: " : ""}
                      {th.lastMessage || "Started a conversation"}
                    </span>
                    {th.unreadCount > 0 && (
                      <span className="support-unread-count tabular-nums">{th.unreadCount}</span>
                    )}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        <div className={`support-inbox-thread ${activeThread ? "is-open-mobile" : ""}`}>
          {!activeThread ? (
            <div className="support-empty-pane">
              <MessageSquare size={28} />
              <strong>Select a student conversation</strong>
              <p>Student messages sent from Support Chat appear here in real time so you can reply directly.</p>
            </div>
          ) : (
            <>
              <div className="support-thread-header">
                <div className="support-thread-user">
                  <button
                    type="button"
                    className="icon-button support-back-mobile"
                    aria-label="Back to conversations"
                    onClick={() => setSelectedUserId("")}
                  >
                    <ArrowLeft size={18} />
                  </button>
                  <div>
                    <h3>{activeThread.userName}</h3>
                    <p>
                      {activeThread.userEmail} · {activeThread.membershipTier === "free" ? "Free Tier" : `Pro (${activeThread.membershipTier})`} ·{" "}
                      {activeThread.status === "resolved" ? "Resolved" : "Open"}
                    </p>
                  </div>
                </div>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => void toggleStatus()}>
                  {activeThread.status === "resolved" ? (
                    <>
                      <RotateCcw size={14} /> Reopen
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={14} /> Mark Resolved
                    </>
                  )}
                </button>
              </div>

              <div className="support-thread-messages">
                {activeThread.messages.map((m) => {
                  const isAdmin = m.senderRole === "admin";
                  return (
                    <div key={m.id} className={`support-msg-row ${isAdmin ? "from-me" : "from-other"}`}>
                      <div className="support-msg-bubble">
                        <div className="support-msg-meta">
                          <span>{isAdmin ? `${m.senderName} (Admin)` : activeThread.userName}</span>
                          <span className="tabular-nums">{formatShortDate(m.createdAt)}</span>
                        </div>
                        <p>{m.message}</p>
                      </div>
                    </div>
                  );
                })}
                <div ref={endRef} />
              </div>

              <form
                className="support-reply-composer"
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendReply();
                }}
              >
                <textarea
                  rows={2}
                  placeholder={`Reply to ${activeThread.userName}... (Enter to send)`}
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void sendReply();
                    }
                  }}
                />
                <button type="submit" className="btn btn-primary" disabled={sending || !replyDraft.trim()}>
                  <Send size={15} />
                  <span>{sending ? "Sending..." : "Send Reply"}</span>
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
