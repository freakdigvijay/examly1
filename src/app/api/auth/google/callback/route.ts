import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { randomBytes } from "crypto";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, hashPassword, SESSION_COOKIE } from "@/lib/auth";
import { ensureSeed } from "@/lib/seed";
import {
  getAppOriginAsync,
  getGoogleCredentialsAsync,
  GOOGLE_COOKIE,
  isRequestHttps,
  verifyGoogleStateAsync,
} from "@/lib/google";

export const dynamic = "force-dynamic";

type GoogleProfile = {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
};

export async function GET(request: NextRequest) {
  const origin = await getAppOriginAsync(request);
  const fail = (reason: string) => NextResponse.redirect(new URL(`/?authError=${reason}`, origin));
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state") ?? "";

  if (request.nextUrl.searchParams.get("error") || !code) return fail("google-denied");

  const creds = await getGoogleCredentialsAsync();
  if (!creds) return fail("google-not-configured");

  const verifier = await verifyGoogleStateAsync(request.cookies.get(GOOGLE_COOKIE)?.value, state);
  if (!verifier) return fail("google-invalid-state");

  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        redirect_uri: `${origin}/api/auth/google/callback`,
        grant_type: "authorization_code",
        code_verifier: verifier,
      }),
    });

    if (!tokenResponse.ok) {
      const errBody = await tokenResponse.text().catch(() => "");
      console.error("[google-oauth] token exchange failed:", tokenResponse.status, errBody);
      return fail("google-failed");
    }

    const tokenData = (await tokenResponse.json()) as { access_token?: string };
    if (!tokenData.access_token) return fail("google-failed");

    const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (!profileResponse.ok) {
      const errBody = await profileResponse.text().catch(() => "");
      console.error("[google-oauth] userinfo failed:", profileResponse.status, errBody);
      return fail("google-failed");
    }

    const profile = (await profileResponse.json()) as GoogleProfile;
    if (!profile.sub || !profile.email || profile.email_verified !== true) {
      return fail("google-email-unverified");
    }

    await ensureSeed();

    let user = (await db.select().from(users).where(eq(users.googleId, profile.sub)).limit(1))[0];
    if (!user) {
      const email = profile.email.trim().toLowerCase();
      const byEmail = (await db.select().from(users).where(eq(users.email, email)).limit(1))[0];
      if (byEmail) {
        [user] = await db
          .update(users)
          .set({ googleId: profile.sub, avatar: byEmail.avatar ?? profile.picture ?? null })
          .where(eq(users.id, byEmail.id))
          .returning();
      } else {
        const name = profile.name?.trim() || email.split("@")[0];
        [user] = await db
          .insert(users)
          .values({
            name,
            email,
            googleId: profile.sub,
            avatar: profile.picture ?? null,
            passwordHash: hashPassword(randomBytes(32).toString("hex")),
          })
          .returning();
      }
    }

    const sessionToken = await createSession(user.id);
    const isHttps = isRequestHttps(request, origin);
    const response = NextResponse.redirect(new URL("/", origin));
    response.cookies.set(SESSION_COOKIE, sessionToken, {
      httpOnly: true,
      secure: isHttps,
      sameSite: isHttps ? "none" : "lax",
      path: "/",
      maxAge: 30 * 86400,
    });
    response.cookies.delete(GOOGLE_COOKIE);
    return response;
  } catch (error) {
    console.error("Google OAuth callback failed", error);
    return fail("google-failed");
  }
}
