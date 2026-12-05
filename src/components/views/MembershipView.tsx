"use client";

import {
  CheckCircle2,
  Copy,
  Crown,
  ExternalLink,
  QrCode,
  Smartphone,
  Sparkles,
} from "lucide-react";
import type { Lang } from "@/lib/i18n";
import MembershipFaq from "../MembershipFaq";
import { PageHeading } from "../SharedUi";
import {
  fmtDate,
  MEMBERSHIP_PLANS,
  type Dict,
  type PaymentOrder,
  type User,
  type YoupiCheckoutSession,
} from "../types";

export default function MembershipView({
  t,
  lang,
  busy,
  user,
  isAdFree,
  youpiCheckout,
  utrInput,
  setUtrInput,
  paymentOrders,
  startYoupiCheckout,
  verifyYoupiOrder,
  onOpenAdminUpi,
  onCopyVpa,
}: {
  t: Dict;
  lang: Lang;
  busy: boolean;
  user: User | null;
  isAdFree: boolean;
  youpiCheckout: YoupiCheckoutSession | null;
  utrInput: string;
  setUtrInput: (v: string) => void;
  paymentOrders: PaymentOrder[];
  startYoupiCheckout: (planId: string) => Promise<void>;
  verifyYoupiOrder: (demoConfirm?: boolean) => Promise<void>;
  onOpenAdminUpi: () => void;
  onCopyVpa: (vpa: string) => void;
}) {
  return (
    <>
      <PageHeading
        eyebrow={t.membershipEyebrow}
        title={t.membershipTitle}
        desc={t.membershipDesc}
        action={
          <div className="heading-actions">
            {user?.role === "admin" && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={onOpenAdminUpi}
              >
                <QrCode size={14} /> Edit UPI ID &amp; QR
              </button>
            )}
            <span className="tag info"><QrCode size={13} /> {t.youpiBadge}</span>
          </div>
        }
      />

      {isAdFree && (
        <section className="card membership-active-card">
          <div className="membership-active-left">
            <span className="tiny-icon green"><Crown size={20} /></span>
            <div>
              <h2>{t.adFreeActiveTitle}</h2>
              <p>
                {t.adFreeActiveDesc}
                {user?.membershipExpiresAt ? ` (${lang === "hi" ? "मान्य तक" : "Valid until"}: ${fmtDate(user.membershipExpiresAt, lang)})` : ""}
              </p>
            </div>
          </div>
          <span className="tag success">{(user?.membershipTier || "PRO").toUpperCase()} ACTIVE</span>
        </section>
      )}

      <div className="plan-grid">
        {MEMBERSHIP_PLANS.map((plan) => (
          <div className={`card plan-card ${plan.popular ? "recommended" : ""}`} key={plan.id}>
            <span className="plan-kicker">{plan.popular ? (lang === "hi" ? "सबसे लोकप्रिय" : "Most Popular") : (lang === "hi" ? plan.durationHi : plan.durationEn)}</span>
            <h3>{lang === "hi" ? plan.nameHi : plan.nameEn}</h3>
            <div className="plan-price tabular-nums">
              ₹{plan.amountInr} <small>/ {lang === "hi" ? plan.durationHi : plan.durationEn}</small>
            </div>
            <p className="plan-desc">{lang === "hi" ? plan.descHi : plan.descEn}</p>
            <button type="button" className={`btn ${plan.popular ? "btn-primary" : "btn-outline"}`} disabled={busy} onClick={() => void startYoupiCheckout(plan.id)}>
              <QrCode size={16} /> {t.payViaYoupi}
            </button>
          </div>
        ))}
      </div>

      {youpiCheckout && (() => {
        const upiQuery = youpiCheckout.upiIntentUrl.includes("?")
          ? youpiCheckout.upiIntentUrl.split("?")[1]
          : "";
        const payerEmail = youpiCheckout.payerEmail || user?.email || "";
        const paymentNote =
          youpiCheckout.paymentNote ||
          `${youpiCheckout.order.orderCode}${payerEmail ? ` ${payerEmail}` : ""}`;
        const appLinks = upiQuery
          ? [
              { id: "gpay", label: "Google Pay", href: `tez://upi/pay?${upiQuery}` },
              { id: "phonepe", label: "PhonePe", href: `phonepe://pay?${upiQuery}` },
              { id: "paytm", label: "Paytm", href: `paytmmp://pay?${upiQuery}` },
              { id: "bhim", label: "BHIM UPI", href: `bhim://upi/pay?${upiQuery}` },
            ]
          : [];
        return (
          <section className="card youpi-panel" aria-label="YouPI-PG UPI Checkout">
            <div className="youpi-qr-box">
              {youpiCheckout.qrDataUrl && (
                <img src={youpiCheckout.qrDataUrl} alt="YouPI-PG UPI QR Code" width={196} height={196} />
              )}
              <span>{t.scanQrHint}</span>
              <strong className="tabular-nums">₹{youpiCheckout.order.amountInr} INR · 0% Fee</strong>
            </div>
            <div className="youpi-details">
              <h3>{lang === "hi" ? "त्वरित UPI भुगतान" : "Instant UPI Checkout"}</h3>
              <p>
                Order <strong className="tabular-nums">{youpiCheckout.order.orderCode}</strong> ·{" "}
                {lang === "hi"
                  ? "QR स्कैन करें या नीचे UPI ऐप बटन से भुगतान करें।"
                  : "Scan the QR or tap a UPI App button below to complete payment instantly via your Paytm merchant account."}
              </p>
              <div className="youpi-vpa-row">
                <span>{t.upiVpaLabel}:</span>
                <code>{youpiCheckout.vpa}</code>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => onCopyVpa(youpiCheckout.vpa)}
                >
                  <Copy size={13} /> {t.copyUpiBtn}
                </button>
              </div>
              {payerEmail && (
                <div className="youpi-vpa-row youpi-id-row">
                  <span>{lang === "hi" ? "भुगतान पहचान / ईमेल (Remark):" : "Payment Identifier / Registered Email:"}</span>
                  <code>{paymentNote}</code>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => onCopyVpa(paymentNote)}
                    title="Copy payment note with your registered email"
                  >
                    <Copy size={13} /> {lang === "hi" ? "कॉपी करें" : "Copy Note"}
                  </button>
                </div>
              )}
              <div className="youpi-actions-row">
                <a
                  href={youpiCheckout.upiIntentUrl}
                  target="_top"
                  rel="noopener noreferrer"
                  className="btn btn-primary btn-sm"
                >
                  <Smartphone size={15} /> {t.openUpiApp}
                </a>
                {youpiCheckout.checkoutUrl && (
                  <a
                    href={youpiCheckout.checkoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-outline btn-sm"
                  >
                    <ExternalLink size={14} /> Open YouPI-PG Checkout
                  </a>
                )}
              </div>
              {appLinks.length > 0 && (
                <div className="youpi-app-links" aria-label="Direct UPI App Launchers">
                  {appLinks.map((app) => (
                    <a
                      key={app.id}
                      href={app.href}
                      target="_top"
                      rel="noopener noreferrer"
                      className="btn btn-outline btn-sm youpi-app-btn"
                    >
                      <Smartphone size={13} /> {app.label}
                    </a>
                  ))}
                </div>
              )}
              <p className="youpi-mobile-hint">
                {lang === "hi"
                  ? `मोबाइल पर सीधे UPI ऐप खुलने पर रिमार्क में आपका ईमेल (${payerEmail || "registered email"}) स्वतः दिखेगा। डेस्कटॉप पर QR स्कैन करें।`
                  : `Tapping a UPI app on mobile pre-fills your registered email (${payerEmail || "account email"}) in the payment note. On desktop, scan the QR with your phone.`}
              </p>
              <form
                className="utr-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void verifyYoupiOrder(false);
                }}
              >
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{12}"
                  maxLength={12}
                  placeholder={t.enterUtrPlaceholder}
                  value={utrInput}
                  onChange={(e) => setUtrInput(e.target.value.replace(/\D/g, ""))}
                  required={youpiCheckout.gatewayMode === "standalone"}
                />
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                  <CheckCircle2 size={14} /> {t.verifyPaymentBtn}
                </button>
              </form>
              {youpiCheckout.gatewayMode === "standalone" && (
                <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => void verifyYoupiOrder(true)}>
                  <Sparkles size={14} /> {t.demoVerifyBtn}
                </button>
              )}
            </div>
          </section>
        );
      })()}

      {user && paymentOrders.length > 0 && (
        <section className="card orders-card">
          <h2>{t.orderHistoryTitle}</h2>
          <div className="table-scroll">
            <table className="vacancy-table tabular-nums">
              <thead>
                <tr>
                  <th>Order ID</th>
                  <th>Plan</th>
                  <th>Amount</th>
                  <th>UTR / Ref</th>
                  <th>Settlement</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {paymentOrders.map((ord) => (
                  <tr key={ord.id}>
                    <td><strong>{ord.orderCode}</strong></td>
                    <td>{ord.planId}</td>
                    <td>₹{ord.amountInr}</td>
                    <td>{ord.utrNumber || "—"}</td>
                    <td>{ord.settlementState}</td>
                    <td><span className={`tag ${ord.status === "paid" ? "success" : "warning"}`}>{ord.status.toUpperCase()}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <MembershipFaq lang={lang} />
    </>
  );
}
