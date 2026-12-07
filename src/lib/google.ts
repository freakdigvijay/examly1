import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import type { NextRequest } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export const GOOGLE_COOKIE = "examly_google_oauth";

function readSyncCfEnv(key: string): string | undefined {
  try {
    const ctx = getCloudflareContext();
    const env = ctx?.env as Record<string, unknown> | undefined;
    const val = env?.[key];
    if (typeof val === "string" && val.trim()) return val.trim();
  } catch {
    // Outside Cloudflare sync context
  }
  const proc = process.env[key];
  return typeof proc === "string" && proc.trim() ? proc.trim() : undefined;
}

async function readAsyncCfEnv(key: string): Promise<string | undefined> {
  try {
    const ctx = await getCloudflareContext({ async: true });
    const env = ctx?.env as Record<string, unknown> | undefined;
    const val = env?.[key];
    if (typeof val === "string" && val.trim()) return val.trim();
  } catch {
    // Outside Cloudflare async context
  }
  return readSyncCfEnv(key);
}

export function isGoogleConfigured(): boolean {
  return Boolean(readSyncCfEnv("GOOGLE_CLIENT_ID") && readSyncCfEnv("GOOGLE_CLIENT_SECRET"));
}

export async function isGoogleConfiguredAsync(): Promise<boolean> {
  const [clientId, clientSecret] = await Promise.all([
    readAsyncCfEnv("GOOGLE_CLIENT_ID"),
    readAsyncCfEnv("GOOGLE_CLIENT_SECRET"),
  ]);
  return Boolean(clientId && clientSecret);
}

export async function getGoogleCredentialsAsync(): Promise<{
  clientId: string;
  clientSecret: string;
} | null> {
  const [clientId, clientSecret] = await Promise.all([
    readAsyncCfEnv("GOOGLE_CLIENT_ID"),
    readAsyncCfEnv("GOOGLE_CLIENT_SECRET"),
  ]);
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

export async function getAppOriginAsync(request: NextRequest): Promise<string> {
  const fromReq = getOriginFromRequestHeaders(request);
  if (fromReq) return fromReq;
  const siteUrl = await readAsyncCfEnv("NEXT_PUBLIC_SITE_URL");
  if (siteUrl) {
    try {
      return new URL(siteUrl).origin;
    } catch {
      // Ignore malformed NEXT_PUBLIC_SITE_URL and fall back to request URL origin
    }
  }
  return new URL(request.url).origin;
}

function getOriginFromRequestHeaders(request: NextRequest): string | null {
  const reqUrl = new URL(request.url);
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host"))?.split(",")[0].trim();
  if (!host || host.startsWith("0.0.0.0")) return null;
  const protoHeader = request.headers.get("x-forwarded-proto")?.split(",")[0].trim();
  const proto = protoHeader || reqUrl.protocol.replace(":", "") || "https";
  return `${proto}://${host}`;
}

export function getAppOrigin(request: NextRequest): string {
  const fromReq = getOriginFromRequestHeaders(request);
  if (fromReq) return fromReq;
  const siteUrl = readSyncCfEnv("NEXT_PUBLIC_SITE_URL");
  if (siteUrl) {
    try {
      return new URL(siteUrl).origin;
    } catch {
      // Fall back to request URL origin
    }
  }
  return new URL(request.url).origin;
}

export function isRequestHttps(request: NextRequest, origin: string): boolean {
  return (
    origin.startsWith("https://") ||
    request.headers.get("x-forwarded-proto")?.split(",")[0].trim() === "https"
  );
}

async function getStateSecretAsync(): Promise<string> {
  return (
    (await readAsyncCfEnv("AUTH_SECRET")) ??
    (await readAsyncCfEnv("NEXTAUTH_SECRET")) ??
    "examly-local-oauth-state"
  );
}

function signWithSecret(data: string, secret: string): string {
  return createHmac("sha256", secret).update(data).digest("base64url");
}

export async function createGoogleStateAsync() {
  const secret = await getStateSecretAsync();
  const state = randomBytes(20).toString("hex");
  const verifier = randomBytes(40).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const payload = `${state}.${verifier}`;
  return { state, challenge, cookieValue: `${payload}.${signWithSecret(payload, secret)}` };
}

export async function verifyGoogleStateAsync(cookieValue: string | undefined, returnedState: string) {
  if (!cookieValue) return null;
  const parts = cookieValue.split(".");
  if (parts.length !== 3) return null;
  const [state, verifier, signature] = parts;
  if (!state || !verifier || !signature || state !== returnedState) return null;
  const secret = await getStateSecretAsync();
  const expected = Buffer.from(signWithSecret(`${state}.${verifier}`, secret));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  return verifier;
}

export function createGoogleState() {
  const secret = readSyncCfEnv("AUTH_SECRET") ?? readSyncCfEnv("NEXTAUTH_SECRET") ?? "examly-local-oauth-state";
  const state = randomBytes(20).toString("hex");
  const verifier = randomBytes(40).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const payload = `${state}.${verifier}`;
  return { state, challenge, cookieValue: `${payload}.${signWithSecret(payload, secret)}` };
}

export function verifyGoogleState(cookieValue: string | undefined, returnedState: string) {
  if (!cookieValue) return null;
  const parts = cookieValue.split(".");
  if (parts.length !== 3) return null;
  const [state, verifier, signature] = parts;
  if (!state || !verifier || !signature || state !== returnedState) return null;
  const secret = readSyncCfEnv("AUTH_SECRET") ?? readSyncCfEnv("NEXTAUTH_SECRET") ?? "examly-local-oauth-state";
  const expected = Buffer.from(signWithSecret(`${state}.${verifier}`, secret));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  return verifier;
}
