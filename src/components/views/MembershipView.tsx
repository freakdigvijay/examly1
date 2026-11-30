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

      {youpiCheckout && (
        <section className="card youpi-panel" aria-label="YouPI-PG UPI Checkout">
          <div className="youpi-qr-box">
            {youpiCheckout.qrDataUrl && (
              <img src={youpiCheckout.qrDataUrl} alt="YouPI-PG UPI QR Code" width={196} height={196} />
            )}
            <span>{t.scanQrHint}</span>
            <strong className="tabular-nums">₹{youpiCheckout.order.amountInr} INR · 0% Fee</strong>
          </div>
          <div className="youpi-details">
            <h3>{lang === "hi" ? "YouPI-PG शून्य-शुल्क UPI भुगतान" : "YouPI-PG Zero-Fee UPI Checkout"}</h3>
            <p>
              Order <strong className="tabular-nums">{youpiCheckout.order.orderCode}</strong> · {lang === "hi" ? "स्कैन करें या नीचे UPI ऐप बटन से भुगतान करें और 12-अंकों का UTR दर्ज करें।" : "Scan the QR or tap Pay with UPI App, then submit your 12-digit UTR to unlock Ad-Free access."}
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
            <div className="youpi-actions-row">
              <a href={youpiCheckout.upiIntentUrl} className="btn btn-primary btn-sm">
                <Smartphone size={15} /> {t.openUpiApp}
              </a>
              {youpiCheckout.checkoutUrl && (
                <a href={youpiCheckout.checkoutUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">
                  <ExternalLink size={14} /> Open YouPI-PG Checkout
                </a>
              )}
            </div>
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
      )}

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
