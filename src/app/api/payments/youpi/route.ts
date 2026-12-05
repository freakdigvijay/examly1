import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { paymentOrders } from "@/db/schema";
import { and, desc, eq, ne } from "drizzle-orm";
import { ensureSeed } from "@/lib/seed";
import { getUser } from "@/lib/auth";
import { safeUser } from "@/lib/workspace";
import {
  PLAN_CATALOG,
  activateMembershipForOrder,
  createYoupiPaymentSession,
  generateUpiQrDataUrl,
  getPaymentSettings,
  getPlan,
  isUserAdFree,
  isYoupiExternalConfigured,
} from "@/lib/youpi";

export const dynamic = "force-dynamic";

const err = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

export async function GET() {
  try {
    await ensureSeed();
    const user = await getUser();
    if (!user) return err("Authentication required.", 401);

    const orders = await db
      .select()
      .from(paymentOrders)
      .where(eq(paymentOrders.userId, user.id))
      .orderBy(desc(paymentOrders.createdAt))
      .limit(20);

    return NextResponse.json({
      plans: Object.values(PLAN_CATALOG),
      orders: orders.map((o) => ({
        ...o,
        createdAt: new Date(o.createdAt).toISOString(),
        paidAt: o.paidAt ? new Date(o.paidAt).toISOString() : null,
      })),
      isAdFree: isUserAdFree(user),
      youpiConfigured: isYoupiExternalConfigured(),
    });
  } catch (e) {
    console.error(e);
    return err("Unable to load payment records.", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    await ensureSeed();
    const user = await getUser();
    if (!user) return err("Please sign in to purchase an Ad-Free Membership.", 401);

    const body = await request.json();
    const action = String(body.action ?? "");

    if (action === "create") {
      const plan = getPlan(String(body.planId ?? ""));
      if (!plan) return err("Invalid membership plan selected.", 400);

      const orderCode = `AIM${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
      const baseOrigin = process.env.NEXT_PUBLIC_SITE_URL?.trim() || request.nextUrl.origin;
      const returnUrl = new URL("/membership", baseOrigin).toString();

      const session = await createYoupiPaymentSession({
        orderCode,
        amountInr: plan.amountInr,
        userId: user.id,
        userEmail: user.email,
        planId: plan.id,
        returnUrl,
      });

      const [order] = await db
        .insert(paymentOrders)
        .values({
          userId: user.id,
          orderCode,
          planId: plan.id,
          amountInr: plan.amountInr,
          currency: "INR",
          provider: "youpi_pg",
          gatewaySessionId: session.sessionId,
          checkoutUrl: session.checkoutUrl,
          upiIntentUrl: session.upiIntentUrl,
          settlementState: "PENDING",
          status: "pending",
        })
        .returning();

      return NextResponse.json({
        order: {
          ...order,
          createdAt: new Date(order.createdAt).toISOString(),
          paidAt: null,
        },
        qrDataUrl: session.qrDataUrl,
        upiIntentUrl: session.upiIntentUrl,
        checkoutUrl: session.checkoutUrl,
        vpa: session.vpa,
        payerEmail: user.email,
        paymentNote: session.paymentNote,
        gatewayMode: session.gatewayMode,
        youpiConfigured: isYoupiExternalConfigured(),
      });
    }

    if (action === "qr") {
      const orderId = String(body.orderId ?? "");
      if (!orderId) return err("Order ID is required.", 400);
      const [order] = await db
        .select()
        .from(paymentOrders)
        .where(and(eq(paymentOrders.id, orderId), eq(paymentOrders.userId, user.id)))
        .limit(1);
      if (!order) return err("Order not found.", 404);
      const settings = await getPaymentSettings();
      const qrDataUrl = settings.customQrDataUrl || (await generateUpiQrDataUrl(order.upiIntentUrl));
      return NextResponse.json({
        qrDataUrl,
        upiIntentUrl: order.upiIntentUrl,
        vpa: settings.upiVpa,
        payerEmail: user.email,
      });
    }

    if (action === "verify") {
      const orderId = String(body.orderId ?? "");
      if (!orderId) return err("Order ID is required.", 400);

      const [order] = await db
        .select()
        .from(paymentOrders)
        .where(and(eq(paymentOrders.id, orderId), eq(paymentOrders.userId, user.id)))
        .limit(1);

      if (!order) return err("Payment order not found.", 404);
      if (order.status === "paid") {
        return NextResponse.json({
          ok: true,
          order: {
            ...order,
            createdAt: new Date(order.createdAt).toISOString(),
            paidAt: order.paidAt ? new Date(order.paidAt).toISOString() : null,
          },
          user: safeUser(user),
        });
      }

      if (isYoupiExternalConfigured() && order.gatewaySessionId) {
        const baseUrl = new URL(process.env.YOUPI_PG_API_URL!.trim());
        const statusEndpoint = new URL(`/api/v1/payments/${encodeURIComponent(order.gatewaySessionId)}`, baseUrl);
        const headers: Record<string, string> = {
          "x-merchant-id": process.env.YOUPI_PG_MERCHANT_ID!.trim(),
        };
        if (process.env.YOUPI_PG_WEBHOOK_SECRET) {
          headers["Authorization"] = `Bearer ${process.env.YOUPI_PG_WEBHOOK_SECRET.trim()}`;
        }

        const gatewayRes = await fetch(statusEndpoint.toString(), { headers, cache: "no-store" });
        if (!gatewayRes.ok) {
          return err("Could not verify settlement with YouPI-PG right now. Please retry shortly.", 502);
        }
        const gatewayData = (await gatewayRes.json()) as {
          settlementState?: string;
          amount?: number | string;
          utrNumber?: string;
        };

        const acceptObserved = process.env.YOUPI_PG_ACCEPT_OBSERVED === "true";
        const state = gatewayData.settlementState ?? "PENDING";
        const settled = state === "RECONCILED" || (acceptObserved && state === "OBSERVED_SUCCESS");
        if (!settled) {
          return err(`Payment status is currently ${state}. Complete UPI payment and wait for confirmation.`, 402);
        }
        if (gatewayData.amount !== undefined && Math.round(Number(gatewayData.amount)) !== order.amountInr) {
          return err("Payment amount mismatch detected.", 400);
        }

        const result = await activateMembershipForOrder({
          orderId: order.id,
          utrNumber: gatewayData.utrNumber ? String(gatewayData.utrNumber) : null,
          settlementState: state === "RECONCILED" ? "RECONCILED" : "OBSERVED_SUCCESS",
        });

        return NextResponse.json({
          ok: true,
          order: {
            ...result.order,
            createdAt: new Date(result.order.createdAt).toISOString(),
            paidAt: result.order.paidAt ? new Date(result.order.paidAt).toISOString() : null,
          },
          user: safeUser(result.user),
        });
      }

      // Standalone / preview UPI mode when external YouPI-PG URL is not provisioned
      const demoConfirm = body.demoConfirm === true;
      let utr = String(body.utrNumber ?? "").trim();

      if (demoConfirm) {
        utr = `4${Date.now().toString().slice(-11)}`.padEnd(12, "0");
      } else if (!/^\d{12}$/.test(utr)) {
        return err("Enter a valid 12-digit numeric UPI UTR / Reference Number.", 400);
      }

      const duplicate = await db
        .select({ id: paymentOrders.id })
        .from(paymentOrders)
        .where(and(eq(paymentOrders.utrNumber, utr), ne(paymentOrders.id, order.id)))
        .limit(1);

      if (duplicate.length) {
        return err("This UTR number has already been applied to another payment order.", 400);
      }

      const result = await activateMembershipForOrder({
        orderId: order.id,
        utrNumber: utr,
        settlementState: "OBSERVED_SUCCESS",
      });

      return NextResponse.json({
        ok: true,
        order: {
          ...result.order,
          createdAt: new Date(result.order.createdAt).toISOString(),
          paidAt: result.order.paidAt ? new Date(result.order.paidAt).toISOString() : null,
        },
        user: safeUser(result.user),
      });
    }

    return err("Unsupported payment action.", 400);
  } catch (e) {
    console.error(e);
    return err("Payment processing failed. Please try again.", 500);
  }
}
