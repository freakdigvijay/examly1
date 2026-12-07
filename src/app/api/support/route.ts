import { NextRequest, NextResponse } from "next/server";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { supportMessages, supportThreads, users } from "@/db/schema";
import { ensureSeed } from "@/lib/seed";
import { getUser } from "@/lib/auth";
import { emitSupportEvent, type SupportMessageDto, type SupportThreadDto } from "@/lib/support-bus";

export const dynamic = "force-dynamic";

const error = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

function serializeMessage(m: typeof supportMessages.$inferSelect): SupportMessageDto {
  return {
    id: m.id,
    userId: m.userId,
    senderRole: m.senderRole === "admin" ? "admin" : "student",
    senderId: m.senderId,
    senderName: m.senderName,
    message: m.message,
    readByAdmin: Boolean(m.readByAdmin),
    readByStudent: Boolean(m.readByStudent),
    createdAt: new Date(m.createdAt).toISOString(),
  };
}

async function upsertThreadStatus(userId: string, status: "open" | "resolved") {
  const existing = (
    await db.select({ id: supportThreads.id }).from(supportThreads).where(eq(supportThreads.userId, userId)).limit(1)
  )[0];
  if (existing) {
    await db
      .update(supportThreads)
      .set({ status, updatedAt: new Date() })
      .where(eq(supportThreads.userId, userId));
  } else {
    await db.insert(supportThreads).values({ userId, status, updatedAt: new Date() });
  }
}

export async function GET(request: NextRequest) {
  try {
    await ensureSeed();
    const user = await getUser();
    if (!user) return error("Please sign in to access support chat.", 401);

    const scope = request.nextUrl.searchParams.get("scope") || "student";
    const unreadOnly = request.nextUrl.searchParams.get("unreadOnly") === "1";

    if (scope === "admin") {
      if (user.role !== "admin") return error("Forbidden", 403);

      // Lightweight badge query uses (sender_role, read_by_admin, created_at) index without scanning users/threads
      if (unreadOnly) {
        const [row] = await db
          .select({ count: sql<number>`COUNT(*)` })
          .from(supportMessages)
          .where(and(eq(supportMessages.senderRole, "student"), eq(supportMessages.readByAdmin, false)));
        return NextResponse.json({ totalUnread: Number(row?.count ?? 0) });
      }

      const [recentThreads, unreadUserRows] = await Promise.all([
        db.select().from(supportThreads).orderBy(desc(supportThreads.updatedAt)).limit(100),
        db
          .select({ userId: supportMessages.userId })
          .from(supportMessages)
          .where(and(eq(supportMessages.senderRole, "student"), eq(supportMessages.readByAdmin, false)))
          .orderBy(desc(supportMessages.createdAt))
          .limit(100),
      ]);

      const participantIds = Array.from(
        new Set<string>([
          ...recentThreads.map((th) => th.userId),
          ...unreadUserRows.map((r) => r.userId),
        ])
      ).slice(0, 100);

      if (participantIds.length === 0) {
        return NextResponse.json({ threads: [], totalUnread: 0 });
      }

      const participantUsers: Array<{
        id: string;
        name: string;
        email: string;
        avatar: string | null;
        membershipTier: string;
      }> = [];
      const participantMessages: Array<typeof supportMessages.$inferSelect> = [];

      for (let i = 0; i < participantIds.length; i += 40) {
        const chunk = participantIds.slice(i, i + 40);
        const [uRows, mRows] = await Promise.all([
          db
            .select({
              id: users.id,
              name: users.name,
              email: users.email,
              avatar: users.avatar,
              membershipTier: users.membershipTier,
            })
            .from(users)
            .where(inArray(users.id, chunk)),
          db
            .select()
            .from(supportMessages)
            .where(inArray(supportMessages.userId, chunk))
            .orderBy(desc(supportMessages.createdAt))
            .limit(400),
        ]);
        participantUsers.push(...uRows);
        participantMessages.push(...mRows);
      }

      participantMessages.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

      const userById = new Map(participantUsers.map((u) => [u.id, u]));
      const threadByUserId = new Map(recentThreads.map((th) => [th.userId, th]));
      const messagesByUserId = new Map<string, SupportMessageDto[]>();

      for (const m of participantMessages) {
        const list = messagesByUserId.get(m.userId) ?? [];
        list.push(serializeMessage(m));
        messagesByUserId.set(m.userId, list);
      }

      const threads: SupportThreadDto[] = [];
      for (const uid of participantIds) {
        const student = userById.get(uid);
        if (!student) continue;
        const msgs = messagesByUserId.get(uid) ?? [];
        const threadMeta = threadByUserId.get(uid);
        const last = msgs[msgs.length - 1];
        const unreadCount = msgs.filter((m) => m.senderRole === "student" && !m.readByAdmin).length;
        threads.push({
          userId: student.id,
          userName: student.name,
          userEmail: student.email,
          userAvatar: student.avatar ?? null,
          membershipTier: student.membershipTier ?? "free",
          status: threadMeta?.status === "resolved" ? "resolved" : "open",
          unreadCount,
          lastMessage: last?.message ?? "",
          lastMessageAt:
            last?.createdAt ??
            (threadMeta?.updatedAt ? new Date(threadMeta.updatedAt).toISOString() : new Date().toISOString()),
          lastSenderRole: last?.senderRole ?? "student",
          messages: msgs,
        });
      }

      threads.sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
      const totalUnread = threads.reduce((sum, th) => sum + th.unreadCount, 0);
      return NextResponse.json({ threads, totalUnread });
    }

    const [threadMeta, msgsDesc] = await Promise.all([
      db.select({ status: supportThreads.status }).from(supportThreads).where(eq(supportThreads.userId, user.id)).limit(1),
      db
        .select()
        .from(supportMessages)
        .where(eq(supportMessages.userId, user.id))
        .orderBy(desc(supportMessages.createdAt))
        .limit(200),
    ]);

    const serialized = msgsDesc.reverse().map(serializeMessage);
    const unreadCount = serialized.filter((m) => m.senderRole === "admin" && !m.readByStudent).length;

    return NextResponse.json({
      threadStatus: threadMeta[0]?.status === "resolved" ? "resolved" : "open",
      unreadCount,
      messages: serialized,
    });
  } catch (err) {
    console.error("GET /api/support error:", err);
    return error("Unable to load support messages.", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    await ensureSeed();
    const user = await getUser();
    if (!user) return error("Please sign in to send support messages.", 401);

    const body = await request.json();
    const action = String(body.action ?? "").trim();

    if (action === "send") {
      const text = String(body.message ?? "").trim().slice(0, 2000);
      if (!text) return error("Please enter a message before sending.");

      const [inserted] = await db
        .insert(supportMessages)
        .values({
          userId: user.id,
          senderRole: "student",
          senderId: user.id,
          senderName: user.name,
          message: text,
          readByAdmin: false,
          readByStudent: true,
        })
        .returning();

      await upsertThreadStatus(user.id, "open");
      const dto = serializeMessage(inserted);

      emitSupportEvent({
        type: "message:created",
        userId: user.id,
        message: dto,
        threadStatus: "open",
        userName: user.name,
        userEmail: user.email,
        userAvatar: user.avatar ?? null,
        membershipTier: user.membershipTier ?? "free",
      });

      return NextResponse.json({ ok: true, message: dto, threadStatus: "open" });
    }

    if (action === "reply") {
      if (user.role !== "admin") return error("Only administrators can reply to support chats.", 403);
      const targetUserId = String(body.userId ?? "").trim();
      const text = String(body.message ?? "").trim().slice(0, 2000);
      if (!targetUserId || !text) return error("Select a student conversation and enter a reply.");

      const targetUser = (await db.select().from(users).where(eq(users.id, targetUserId)).limit(1))[0];
      if (!targetUser) return error("Student account not found.", 404);

      const [inserted] = await db
        .insert(supportMessages)
        .values({
          userId: targetUserId,
          senderRole: "admin",
          senderId: user.id,
          senderName: user.name || "Support Team",
          message: text,
          readByAdmin: true,
          readByStudent: false,
        })
        .returning();

      await db
        .update(supportMessages)
        .set({ readByAdmin: true })
        .where(and(eq(supportMessages.userId, targetUserId), eq(supportMessages.senderRole, "student")));

      await upsertThreadStatus(targetUserId, "open");
      const dto = serializeMessage(inserted);

      emitSupportEvent({
        type: "message:created",
        userId: targetUserId,
        message: dto,
        threadStatus: "open",
        userName: targetUser.name,
        userEmail: targetUser.email,
        userAvatar: targetUser.avatar ?? null,
        membershipTier: targetUser.membershipTier ?? "free",
      });

      return NextResponse.json({ ok: true, message: dto, threadStatus: "open" });
    }

    if (action === "markRead") {
      const targetUserId = user.role === "admin" && body.userId ? String(body.userId).trim() : user.id;
      if (targetUserId !== user.id && user.role !== "admin") {
        return error("Forbidden", 403);
      }
      if (user.role === "admin" && body.userId) {
        await db
          .update(supportMessages)
          .set({ readByAdmin: true })
          .where(and(eq(supportMessages.userId, targetUserId), eq(supportMessages.senderRole, "student")));
        emitSupportEvent({ type: "thread:updated", userId: targetUserId, readBy: "admin" });
      } else {
        await db
          .update(supportMessages)
          .set({ readByStudent: true })
          .where(and(eq(supportMessages.userId, user.id), eq(supportMessages.senderRole, "admin")));
        emitSupportEvent({ type: "thread:updated", userId: user.id, readBy: "student" });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "setStatus") {
      if (user.role !== "admin") return error("Forbidden", 403);
      const targetUserId = String(body.userId ?? "").trim();
      const status = body.status === "resolved" ? "resolved" : "open";
      if (!targetUserId) return error("User ID is required.");
      await upsertThreadStatus(targetUserId, status);
      emitSupportEvent({ type: "thread:updated", userId: targetUserId, status });
      return NextResponse.json({ ok: true, status });
    }

    return error("Unsupported support action.");
  } catch (err) {
    console.error("POST /api/support error:", err);
    return error("Unable to process support request.", 500);
  }
}
