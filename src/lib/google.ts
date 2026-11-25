import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import type { NextRequest } from "next/server";

export const GOOGLE_COOKIE = "examly_google_oauth";
const stateSecret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET ?? process.env.DATABASE_URL ?? "examly-local-oauth-state";

export function isGoogleConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}
export function getAppOrigin(request: NextRequest) {
  if (process.env.NEXT_PUBLIC_SITE_URL) return new URL(process.env.NEXT_PUBLIC_SITE_URL).origin;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const proto = (request.headers.get("x-forwarded-proto") ?? "https").split(",")[0].trim();
  if (host) return `${proto}://${host.split(",")[0].trim()}`;
  return new URL(request.url).origin;
}
function sign(data: string) {
  return createHmac("sha256", stateSecret).update(data).digest("base64url");
}
export function createGoogleState() {
  const state = randomBytes(20).toString("hex");
  const verifier = randomBytes(40).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const payload = `${state}.${verifier}`;
  return { state, challenge, cookieValue: `${payload}.${sign(payload)}` };
}
export function verifyGoogleState(cookieValue: string | undefined, returnedState: string) {
  if (!cookieValue) return null;
  const parts = cookieValue.split(".");
  if (parts.length !== 3) return null;
  const [state, verifier, signature] = parts;
  if (state !== returnedState) return null;
  const expected = Buffer.from(sign(`${state}.${verifier}`));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  return verifier;
}
