import { randomBytes, scryptSync, timingSafeEqual, createHash } from "crypto";
import { cookies, headers } from "next/headers";
import { db } from "@/db";
import { sessions, users, passwordResets } from "@/db/schema";
import { and, eq, gt, isNull, or } from "drizzle-orm";

export const SESSION_COOKIE = "examly_session";
export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}
export function verifyPassword(password: string, stored: string) {
  try {
    const [salt, hash] = stored.split(":");
    return timingSafeEqual(Buffer.from(hash, "hex"), scryptSync(password, salt, 64));
  } catch { return false; }
}
const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
export async function createSession(userId: string) {
  const token = randomBytes(32).toString("hex");
  await db.insert(sessions).values({ userId, tokenHash: tokenHash(token), expiresAt: new Date(Date.now() + 30 * 86400000) });
  const proto = (await headers()).get("x-forwarded-proto")?.split(",")[0].trim();
  const isHttps = proto === "https" || process.env.NODE_ENV === "production";
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? "none" : "lax",
    path: "/",
    maxAge: 30 * 86400,
  });
}
export async function getUser() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const rows = await db.select({ user: users }).from(sessions).innerJoin(users, eq(sessions.userId, users.id)).where(and(eq(sessions.tokenHash, tokenHash(token)), gt(sessions.expiresAt, new Date()))).limit(1);
  return rows[0]?.user ?? null;
}
export async function clearSession() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash(token)));
  (await cookies()).delete(SESSION_COOKIE);
}
export async function createPasswordReset(identifier: string) {
  const value = identifier.trim().toLowerCase();
  if (!value) return null;
  const found = (await db.select().from(users).where(or(eq(users.email, value), eq(users.mobile, value))).limit(1))[0];
  if (!found) return null;
  const token = randomBytes(32).toString("hex");
  await db.insert(passwordResets).values({ userId: found.id, tokenHash: tokenHash(token), expiresAt: new Date(Date.now() + 30 * 60000) });
  return { token, email: found.email };
}
export async function resetPassword(token: string, newPassword: string) {
  if (!token || newPassword.length < 8) return false;
  const [row] = await db.select().from(passwordResets).where(and(eq(passwordResets.tokenHash, tokenHash(token)), gt(passwordResets.expiresAt, new Date()), isNull(passwordResets.usedAt))).limit(1);
  if (!row) return false;
  await db.update(users).set({ passwordHash: hashPassword(newPassword) }).where(eq(users.id, row.userId));
  await db.update(passwordResets).set({ usedAt: new Date() }).where(eq(passwordResets.id, row.id));
  await db.delete(sessions).where(eq(sessions.userId, row.userId));
  return true;
}
