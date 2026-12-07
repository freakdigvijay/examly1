import { NextRequest, NextResponse } from "next/server";
import {
  createGoogleStateAsync,
  getAppOriginAsync,
  getGoogleCredentialsAsync,
  GOOGLE_COOKIE,
  isRequestHttps,
} from "@/lib/google";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const origin = await getAppOriginAsync(request);
  const creds = await getGoogleCredentialsAsync();
  if (!creds) {
    return NextResponse.redirect(new URL("/?authError=google-not-configured", origin));
  }

  const { state, challenge, cookieValue } = await createGoogleStateAsync();
  const params = new URLSearchParams({
    client_id: creds.clientId,
    redirect_uri: `${origin}/api/auth/google/callback`,
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  });

  const isHttps = isRequestHttps(request, origin);
  const response = NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  response.cookies.set(GOOGLE_COOKIE, cookieValue, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? "none" : "lax",
    path: "/",
    maxAge: 600,
  });
  return response;
}
