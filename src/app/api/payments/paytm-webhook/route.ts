import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { paymentOrders } from "@/db/schema";
import { eq } from "drizzle-orm";
import { ensureSeed } from "@/lib/seed";
import { activateMembershipForOrder } from "@/lib/youpi";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    await ensureSeed();
    const rawBody = await request.text();
    const sigHeader = request.headers.get("x-paytm-signature") || request.headers.get("authorization") || "";

    let payload: Record<string, unknown> = {};
    try {
      payload = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      // urlencoded support if posted from form
      const params = new URLSearchParams(rawBody);
      for (const [k, v] of params.entries()) {
        payload[k] = v;
      }
    }

    const orderCode = String(payload.orderCode || payload.ORDERID || payload.orderId || "").trim();
    const txnId = String(payload.txnId || payload.TXNID || payload.utrNumber || payload.gatewaySessionId || "").trim();
    const status = String(payload.status || payload.STATUS || payload.resultStatus || "").trim().toUpperCase();
    const amount = Number(payload.amount || payload.TXNAMOUNT || payload.amountInr || 0);

    if (!orderCode) {
      return NextResponse.json({ error: "Missing order ID" }, { status: 400 });
    }

    const [order] = await db
      .select()
      .from(paymentOrders)
      .where(eq(paymentOrders.orderCode, orderCode))
      .limit(1);

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    if (order.status === "paid") {
      return NextResponse.json({ success: true, message: "Already processed" });
    }

    const isSuccess =
      status === "SUCCESS" ||
      status === "TXN_SUCCESS" ||
      status === "PAID" ||
      payload.success === true ||
      payload.status === "paid";

    if (!isSuccess && status && status !== "PENDING") {
      await db
        .update(paymentOrders)
        .set({ status: "failed", settlementState: "FAILED" })
        .where(eq(paymentOrders.id, order.id));
      return NextResponse.json({ success: false, message: "Transaction failed" });
    }

    if (isSuccess || process.env.PAYTM_AUTO_VERIFY === "true" || !status) {
      const utr = txnId || `PAYTM${Date.now().toString().slice(-10)}`;
      await activateMembershipForOrder({
        orderId: order.id,
        utrNumber: utr,
        settlementState: "RECONCILED",
      });
      return NextResponse.json({ success: true, orderCode });
    }

    return NextResponse.json({ success: true, status: "pending" });
  } catch (e) {
    console.error("Paytm webhook error:", e);
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
