import crypto from "crypto";
import { db } from "@/db";
import { paymentOrders, paymentSettings, systemSettings, users } from "@/db/schema";
import { eq } from "drizzle-orm";

export type MembershipPlanId = "adfree_monthly" | "adfree_halfyearly" | "adfree_yearly";

export type MembershipPlan = {
  id: MembershipPlanId;
  tier: "monthly" | "halfyearly" | "yearly";
  nameEn: string;
  nameHi: string;
  amountInr: number;
  days: number;
  descEn: string;
  descHi: string;
  popular?: boolean;
};

export const PLAN_CATALOG: Record<MembershipPlanId, MembershipPlan> = {
  adfree_monthly: {
    id: "adfree_monthly",
    tier: "monthly",
    nameEn: "Pro Monthly Pass",
    nameHi: "मासिक प्रो पास",
    amountInr: 29,
    days: 30,
    descEn: "Zero ads, unlimited full-length TCS iON mocks, AI explanations & Mistake Notebook for 30 days.",
    descHi: "30 दिनों तक विज्ञापन-मुक्त अनुभव, असीमित मॉक टेस्ट, AI समाधान व मिस्टेक नोटबुक।",
  },
  adfree_halfyearly: {
    id: "adfree_halfyearly",
    tier: "halfyearly",
    nameEn: "Pro 6-Month Pass",
    nameHi: "6-माह प्रो पास",
    amountInr: 179,
    days: 180,
    descEn: "6 months of full mocks, AI Weak-Topic Quiz Generator, percentile analytics & AI Study Plan.",
    descHi: "6 महीनों के लिए सभी मॉक टेस्ट, AI क्विज़ जनरेटर, पर्सेंटाइल विश्लेषण व AI स्टडी प्लान।",
  },
  adfree_yearly: {
    id: "adfree_yearly",
    tier: "yearly",
    nameEn: "Pro Annual Pass",
    nameHi: "वार्षिक प्रो पास",
    amountInr: 299,
    days: 365,
    popular: true,
    descEn: "Best value for 1 full year: unlimited mocks across SSC, Banking, Railways, UPSC & State PSC + AI mentor.",
    descHi: "पूरे 1 वर्ष के लिए सर्वश्रेष्ठ: SSC, बैंकिंग, रेलवे, UPSC व राज्य परीक्षाओं के असीमित टेस्ट व AI गाइड।",
  },
};

export function getPlan(planId: string): MembershipPlan | null {
  return (PLAN_CATALOG as Record<string, MembershipPlan | undefined>)[planId] ?? null;
}

export function isUserAdFree(user: { membershipTier?: string | null; membershipExpiresAt?: Date | string | null } | null | undefined): boolean {
  if (!user?.membershipTier || user.membershipTier === "free") return false;
  if (!user.membershipExpiresAt) return true;
  return new Date(user.membershipExpiresAt).getTime() > Date.now();
}

export function isYoupiExternalConfigured(): boolean {
  const rawUrl = process.env.YOUPI_PG_API_URL?.trim();
  const merchantId = process.env.YOUPI_PG_MERCHANT_ID?.trim();
  if (!rawUrl || !merchantId) return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export type UpiSettings = {
  upiVpa: string;
  payeeName: string;
  customQrDataUrl: string | null;
};

export function validateUpiVpa(raw: unknown): string | null {
  const vpa = String(raw ?? "").trim();
  return /^[a-zA-Z0-9.\-_]{2,64}@[a-zA-Z0-9]{2,32}$/.test(vpa) ? vpa : null;
}

export function validateCustomQrInput(raw: unknown): { ok: true; value: string | null } | { ok: false; error: string } {
  const value = String(raw ?? "").trim();
  if (!value) return { ok: true, value: null };
  if (value.startsWith("data:image/")) {
    if (!/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(value)) {
      return { ok: false, error: "Custom QR image must be a PNG, JPG, or WebP image." };
    }
    if (value.length > 450000) {
      return { ok: false, error: "Custom QR image is too large (max ~320 KB)." };
    }
    return { ok: true, value };
  }
  try {
    const parsed = new URL(value);
    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol !== "https:" || value.length > 1000) {
      return { ok: false, error: "Custom QR URL must be a valid https:// image link." };
    }
    if (host === "localhost" || host === "127.0.0.1" || host.startsWith("10.") || host.startsWith("192.168.") || host === "169.254.169.254") {
      return { ok: false, error: "Custom QR URL must use a public https:// host." };
    }
    return { ok: true, value: parsed.toString() };
  } catch {
    return { ok: false, error: "Custom QR must be a valid PNG/JPG/WebP upload or https:// image URL." };
  }
}

export function getDefaultPaymentSettings(): UpiSettings {
  const fallbackVpa = (process.env.YOUPI_PG_UPI_VPA || "allindiamocktest@upi").trim();
  const fallbackPayee = (process.env.YOUPI_PG_PAYEE_NAME || "AllIndiamocktest").trim();
  return { upiVpa: fallbackVpa, payeeName: fallbackPayee, customQrDataUrl: null };
}

const SETTINGS_CACHE_TTL_MS = 10 * 60_000; // 10 minutes
let paymentSettingsCache: { value: UpiSettings; expiresAt: number } | null = null;
let systemSettingsCache: { value: SystemSettings; expiresAt: number } | null = null;

export async function getPaymentSettings(options?: { allowCache?: boolean }): Promise<UpiSettings> {
  if (options?.allowCache && paymentSettingsCache && Date.now() < paymentSettingsCache.expiresAt) {
    return paymentSettingsCache.value;
  }
  const defaults = getDefaultPaymentSettings();
  try {
    const [row] = await db.select().from(paymentSettings).where(eq(paymentSettings.key, "default")).limit(1);
    const resolved = !row
      ? defaults
      : {
          upiVpa: row.upiVpa || defaults.upiVpa,
          payeeName: row.payeeName || defaults.payeeName,
          customQrDataUrl: row.customQrDataUrl ?? null,
        };
    paymentSettingsCache = { value: resolved, expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS };
    return resolved;
  } catch {
    return defaults;
  }
}

export async function savePaymentSettings(input: {
  upiVpa: string;
  payeeName: string;
  customQrDataUrl: string | null;
}): Promise<UpiSettings> {
  const now = new Date();
  const [existing] = await db.select({ id: paymentSettings.id }).from(paymentSettings).where(eq(paymentSettings.key, "default")).limit(1);
  let saved: UpiSettings;
  if (existing) {
    const [updated] = await db
      .update(paymentSettings)
      .set({
        upiVpa: input.upiVpa,
        payeeName: input.payeeName,
        customQrDataUrl: input.customQrDataUrl,
        updatedAt: now,
      })
      .where(eq(paymentSettings.id, existing.id))
      .returning();
    saved = {
      upiVpa: updated.upiVpa,
      payeeName: updated.payeeName,
      customQrDataUrl: updated.customQrDataUrl ?? null,
    };
  } else {
    const [created] = await db
      .insert(paymentSettings)
      .values({
        key: "default",
        upiVpa: input.upiVpa,
        payeeName: input.payeeName,
        customQrDataUrl: input.customQrDataUrl,
        updatedAt: now,
      })
      .returning();
    saved = {
      upiVpa: created.upiVpa,
      payeeName: created.payeeName,
      customQrDataUrl: created.customQrDataUrl ?? null,
    };
  }
  paymentSettingsCache = { value: saved, expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS };
  return saved;
}

export function buildPaymentNote(orderCode: string, userEmail?: string | null): string {
  const cleanEmail = String(userEmail ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9@._+-]/g, "");
  const brand = "Allindiamocktest.com";
  if (cleanEmail) {
    const note = `${orderCode} ${cleanEmail} ${brand}`;
    return note.slice(0, 50);
  }
  return `${orderCode} ${brand}`.slice(0, 50);
}

export function buildUpiQueryString({
  orderCode,
  amountInr,
  note,
  vpa,
  payeeName,
}: {
  orderCode: string;
  amountInr: number;
  note: string;
  vpa?: string;
  payeeName?: string;
}): string {
  const resolvedVpa = (vpa || process.env.YOUPI_PG_UPI_VPA || "allindiamocktest@upi").trim();
  const resolvedPayee = (payeeName || process.env.YOUPI_PG_PAYEE_NAME || "Allindiamocktest.com").trim();
  const cleanNote = note.trim().slice(0, 50);
  // NPCI UPI Linking Spec requires percent-encoded spaces (%20, not '+') and raw '@' in payee VPA
  const parts = [
    `pa=${encodeURIComponent(resolvedVpa).replace(/%40/g, "@")}`,
    `pn=${encodeURIComponent(resolvedPayee)}`,
    `tr=${encodeURIComponent(orderCode)}`,
    `tn=${encodeURIComponent(cleanNote)}`,
    `am=${amountInr.toFixed(2)}`,
    `cu=INR`,
  ];
  return parts.join("&");
}

export type SystemSettings = {
  defaultTestDuration: number;
  defaultQuestionCount: number;
  defaultNegativeMarking: boolean;
  defaultNegativeMarkRatio: number;
  defaultDifficulty: string;
};

export async function getSystemSettings(options?: { allowCache?: boolean }): Promise<SystemSettings> {
  if (options?.allowCache && systemSettingsCache && Date.now() < systemSettingsCache.expiresAt) {
    return systemSettingsCache.value;
  }
  const defaults: SystemSettings = {
    defaultTestDuration: 30,
    defaultQuestionCount: 25,
    defaultNegativeMarking: true,
    defaultNegativeMarkRatio: 0.25,
    defaultDifficulty: "Medium",
  };
  try {
    const [row] = await db.select().from(systemSettings).where(eq(systemSettings.key, "default")).limit(1);
    const ratio = !row
      ? defaults.defaultNegativeMarkRatio
      : row.defaultNegativeMarkRatio !== undefined && row.defaultNegativeMarkRatio !== null
        ? Number(row.defaultNegativeMarkRatio)
        : row.defaultNegativeMarking === false
          ? 0
          : 0.25;
    const resolved = !row
      ? defaults
      : {
          defaultTestDuration: row.defaultTestDuration ?? defaults.defaultTestDuration,
          defaultQuestionCount: row.defaultQuestionCount ?? defaults.defaultQuestionCount,
          defaultNegativeMarking: ratio > 0,
          defaultNegativeMarkRatio: ratio,
          defaultDifficulty: row.defaultDifficulty ?? defaults.defaultDifficulty,
        };
    systemSettingsCache = { value: resolved, expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS };
    return resolved;
  } catch {
    return defaults;
  }
}

export async function saveSystemSettings(input: SystemSettings): Promise<SystemSettings> {
  const now = new Date();
  const ratio = Number.isFinite(Number(input.defaultNegativeMarkRatio))
    ? Math.min(2, Math.max(0, Math.round(Number(input.defaultNegativeMarkRatio) * 100) / 100))
    : input.defaultNegativeMarking
      ? 0.25
      : 0;
  const negBool = ratio > 0;
  const [existing] = await db.select({ id: systemSettings.id }).from(systemSettings).where(eq(systemSettings.key, "default")).limit(1);
  let saved: SystemSettings;
  if (existing) {
    const [updated] = await db
      .update(systemSettings)
      .set({
        defaultTestDuration: input.defaultTestDuration,
        defaultQuestionCount: input.defaultQuestionCount,
        defaultNegativeMarking: negBool,
        defaultNegativeMarkRatio: ratio,
        defaultDifficulty: input.defaultDifficulty,
        updatedAt: now,
      })
      .where(eq(systemSettings.id, existing.id))
      .returning();
    saved = {
      defaultTestDuration: updated.defaultTestDuration,
      defaultQuestionCount: updated.defaultQuestionCount,
      defaultNegativeMarking: ratio > 0,
      defaultNegativeMarkRatio: updated.defaultNegativeMarkRatio ?? ratio,
      defaultDifficulty: updated.defaultDifficulty,
    };
  } else {
    const [created] = await db
      .insert(systemSettings)
      .values({
        key: "default",
        defaultTestDuration: input.defaultTestDuration,
        defaultQuestionCount: input.defaultQuestionCount,
        defaultNegativeMarking: negBool,
        defaultNegativeMarkRatio: ratio,
        defaultDifficulty: input.defaultDifficulty,
        updatedAt: now,
      })
      .returning();
    saved = {
      defaultTestDuration: created.defaultTestDuration,
      defaultQuestionCount: created.defaultQuestionCount,
      defaultNegativeMarking: ratio > 0,
      defaultNegativeMarkRatio: created.defaultNegativeMarkRatio ?? ratio,
      defaultDifficulty: created.defaultDifficulty,
    };
  }
  systemSettingsCache = { value: saved, expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS };
  return saved;
}

export function buildUpiIntentUrl({
  orderCode,
  amountInr,
  note,
  vpa,
  payeeName,
}: {
  orderCode: string;
  amountInr: number;
  note: string;
  vpa?: string;
  payeeName?: string;
}): string {
  return `upi://pay?${buildUpiQueryString({ orderCode, amountInr, note, vpa, payeeName })}`;
}

export async function generateUpiQrDataUrl(upiIntentUrl: string): Promise<string> {
  const QRCode = await import("qrcode");
  return QRCode.toDataURL(upiIntentUrl, {
    width: 240,
    margin: 2,
    color: { dark: "#1d2a44", light: "#ffffff" },
  });
}

export async function createYoupiPaymentSession({
  orderCode,
  amountInr,
  userId,
  userEmail,
  planId,
  returnUrl,
}: {
  orderCode: string;
  amountInr: number;
  userId: string;
  userEmail?: string | null;
  planId: MembershipPlanId;
  returnUrl: string;
}): Promise<{
  gatewayMode: "external" | "standalone";
  sessionId: string;
  checkoutUrl: string | null;
  upiIntentUrl: string;
  qrDataUrl: string;
  vpa: string;
  paymentNote: string;
}> {
  const settings = await getPaymentSettings();
  const vpa = settings.upiVpa;
  const paymentNote = buildPaymentNote(orderCode, userEmail);
  const fallbackIntent = buildUpiIntentUrl({
    orderCode,
    amountInr,
    note: paymentNote,
    vpa: settings.upiVpa,
    payeeName: settings.payeeName,
  });

  if (isYoupiExternalConfigured()) {
    const baseUrl = new URL(process.env.YOUPI_PG_API_URL!.trim());
    const endpoint = new URL("/api/v1/payments", baseUrl);
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "x-merchant-id": process.env.YOUPI_PG_MERCHANT_ID!.trim(),
    };
    if (process.env.YOUPI_PG_WEBHOOK_SECRET) {
      headers["Authorization"] = `Bearer ${process.env.YOUPI_PG_WEBHOOK_SECRET.trim()}`;
    }

    const res = await fetch(endpoint.toString(), {
      method: "POST",
      headers,
      body: JSON.stringify({
        merchantId: process.env.YOUPI_PG_MERCHANT_ID!.trim(),
        orderId: orderCode,
        amount: amountInr.toFixed(2),
        currency: "INR",
        returnUrl,
        metadata: {
          userId,
          email: userEmail ?? undefined,
          planId,
          platform: "AllIndiamocktest",
          upiVpa: settings.upiVpa,
          paymentNote,
        },
      }),
    });

    if (!res.ok) {
      throw new Error("YouPI-PG gateway could not create a payment session.");
    }

    const payload = await res.json() as {
      id?: string;
      sessionId?: string;
      checkoutUrl?: string;
      upiIntentUrl?: string;
      qrDataUrl?: string;
    };

    const intent = payload.upiIntentUrl || fallbackIntent;
    const qrDataUrl = settings.customQrDataUrl || payload.qrDataUrl || "";
    return {
      gatewayMode: "external",
      sessionId: payload.sessionId || payload.id || orderCode,
      checkoutUrl: payload.checkoutUrl ?? null,
      upiIntentUrl: intent,
      qrDataUrl,
      vpa,
      paymentNote,
    };
  }

  return {
    gatewayMode: "standalone",
    sessionId: `YOUPI-${orderCode}`,
    checkoutUrl: null,
    upiIntentUrl: fallbackIntent,
    qrDataUrl: settings.customQrDataUrl || "",
    vpa,
    paymentNote,
  };
}

export function verifyYoupiWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
  const secret = process.env.YOUPI_PG_WEBHOOK_SECRET?.trim();
  if (!secret || !signatureHeader) return false;
  const provided = signatureHeader.replace(/^sha256=/i, "").trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(provided)) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex").toLowerCase();
  const a = Buffer.from(provided, "hex");
  const b = Buffer.from(expected, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function activateMembershipForOrder({
  orderId,
  utrNumber,
  settlementState,
}: {
  orderId: string;
  utrNumber: string | null;
  settlementState: "OBSERVED_SUCCESS" | "RECONCILED";
}) {
  const [order] = await db.select().from(paymentOrders).where(eq(paymentOrders.id, orderId)).limit(1);
  if (!order) throw new Error("Payment order not found.");

  const [existingUser] = await db.select().from(users).where(eq(users.id, order.userId)).limit(1);
  if (!existingUser) throw new Error("Account not found.");

  if (order.status === "paid") {
    return { order, user: existingUser };
  }

  const plan = getPlan(order.planId);
  if (!plan) throw new Error("Invalid membership plan.");

  const now = new Date();
  const currentExpiry = existingUser.membershipExpiresAt ? new Date(existingUser.membershipExpiresAt) : null;
  const baseTime = currentExpiry && currentExpiry.getTime() > now.getTime() ? currentExpiry.getTime() : now.getTime();
  const nextExpiry = new Date(baseTime + plan.days * 86400000);

  const [updatedOrder] = await db
    .update(paymentOrders)
    .set({
      status: "paid",
      settlementState,
      utrNumber: utrNumber || order.utrNumber,
      paidAt: now,
    })
    .where(eq(paymentOrders.id, order.id))
    .returning();

  const [updatedUser] = await db
    .update(users)
    .set({
      membershipTier: plan.tier,
      membershipExpiresAt: nextExpiry,
    })
    .where(eq(users.id, existingUser.id))
    .returning();

  return { order: updatedOrder, user: updatedUser };
}
