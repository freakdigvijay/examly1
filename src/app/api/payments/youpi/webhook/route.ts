import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { paymentOrders } from "@/db/schema";
import { and, eq, ne } from "drizzle-orm";
import { ensureSeed } from "@/lib/seed";
import { activateMembershipForOrder, verifyYoupiWebhookSignature } from "@/lib/youpi";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    await ensureSeed();
    const rawBody = await request.text();
    const signature = request.headers.get("x-gateway-signature");

    if (!verifyYoupiWebhookSignature(rawBody, signature)) {
      return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
    }

    const payload = JSON.parse(rawBody) as {
      orderId?: string;
      orderCode?: string;
      amount?: number | string;
      settlementState?: string;
      utrNumber?: string;
    };

    const code = String(payload.orderCode ?? payload.orderId ?? "").trim();
    if (!code) {
      return NextResponse.json({ error: "Missing order reference." }, { status: 400 });
    }

    const [order] = await db
      .select()
      .from(paymentOrders)
      .where(eq(paymentOrders.orderCode, code))
      .limit(1);

    if (!order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    if (payload.amount !== undefined && Math.round(Number(payload.amount)) !== order.amountInr) {
      return NextResponse.json({ error: "Order amount mismatch." }, { status: 400 });
    }

    const state = String(payload.settlementState ?? "PENDING").toUpperCase();
    const acceptObserved = process.env.YOUPI_PG_ACCEPT_OBSERVED === "true";
    const isFinalSuccess = state === "RECONCILED" || (acceptObserved && state === "OBSERVED_SUCCESS");

    if (!isFinalSuccess) {
      await db
        .update(paymentOrders)
        .set({ settlementState: state })
        .where(eq(paymentOrders.id, order.id));
      return NextResponse.json({ ok: true, status: "pending", settlementState: state });
    }

    const utr = payload.utrNumber ? String(payload.utrNumber).trim() : null;
    if (utr) {
      const replay = await db
        .select({ id: paymentOrders.id })
        .from(paymentOrders)
        .where(and(eq(paymentOrders.utrNumber, utr), ne(paymentOrders.id, order.id)))
        .limit(1);
      if (replay.length) {
        return NextResponse.json({ error: "Duplicate UTR reference." }, { status: 400 });
      }
    }

    const { order: updatedOrder } = await activateMembershipForOrder({
      orderId: order.id,
      utrNumber: utr,
      settlementState: state === "RECONCILED" ? "RECONCILED" : "OBSERVED_SUCCESS",
    });

    return NextResponse.json({ ok: true, orderCode: updatedOrder.orderCode, status: updatedOrder.status });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Webhook processing failed." }, { status: 500 });
  }
}
