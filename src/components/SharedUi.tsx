"use client";

import Link from "next/link";
import { CircleHelp, Crown, QrCode, Target } from "lucide-react";

export function AdBanner({
  label,
  title,
  body,
  cta,
}: {
  label: string;
  title: string;
  body: string;
  cta: string;
}) {
  return (
    <aside className="ad-banner" aria-label={label}>
      <div className="ad-banner-copy">
        <span className="tiny-icon orange"><Crown size={17} /></span>
        <div>
          <span className="ad-banner-label">{label}</span>
          <strong>{title}</strong>
          <p>{body}</p>
        </div>
      </div>
      <Link href="/membership" prefetch={false} className="btn btn-primary btn-sm">
        <QrCode size={14} /> {cta}
      </Link>
    </aside>
  );
}

export function PageHeading({
  eyebrow,
  title,
  desc,
  action,
}: {
  eyebrow: string;
  title: string;
  desc: string;
  action?: React.ReactNode;
}) {
  return (
    <section className="page-heading heading-with-action">
      <div>
        <div className="heading-eyebrow"><span className="eyebrow-line" />{eyebrow}</div>
        <h1>{title}</h1>
        <p>{desc}</p>
      </div>
      {action && <div className="heading-actions">{action}</div>}
    </section>
  );
}

export function StatCard({
  icon: Icon,
  label,
  value,
  note,
  color,
}: {
  icon: typeof Target;
  label: string;
  value: string | number;
  note: string;
  color: string;
}) {
  return (
    <div className="card stat-card">
      <span className={`stat-icon ${color}`}><Icon size={22} strokeWidth={2} /></span>
      <div className="stat-value tabular-nums">{value}</div>
      <div className="stat-label">{label}</div>
      <div className="stat-note"><span className="note-dot" />{note}</div>
    </div>
  );
}

export function Empty({ text }: { text: string }) {
  return (
    <div className="empty-text">
      <CircleHelp size={25} />
      <p>{text}</p>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading your dashboard metrics">
      <div className="stat-grid">
        {[0, 1, 2, 3].map((i) => (
          <div className="card stat-card" key={i}>
            <div className="skeleton-block skeleton-circle" />
            <div className="skeleton-block skeleton-line lg" />
            <div className="skeleton-block skeleton-line" style={{ width: "75%" }} />
            <div className="skeleton-block skeleton-line sm" />
          </div>
        ))}
      </div>
      <div className="dashboard-grid">
        <div className="card activity-card skeleton-card">
          <div className="skeleton-block skeleton-line" style={{ width: "36%", height: "16px" }} />
          <div className="skeleton-block skeleton-line sm" style={{ width: "28%", marginBottom: "22px" }} />
          <div className="skeleton-block" style={{ width: "100%", height: "200px", borderRadius: "10px" }} />
        </div>
        <div className="card goal-card skeleton-card">
          <div className="skeleton-block skeleton-line" style={{ width: "45%", height: "16px" }} />
          <div className="skeleton-block skeleton-ring" />
          <div className="skeleton-block skeleton-line sm" style={{ width: "55%", margin: "8px auto 0" }} />
        </div>
      </div>
      <div className="bottom-grid">
        <div className="card recent-card skeleton-card">
          <div className="skeleton-block skeleton-line" style={{ width: "38%", height: "16px", marginBottom: "18px" }} />
          {[0, 1, 2].map((i) => (
            <div className="skeleton-row" key={i}>
              <div className="skeleton-block" style={{ width: "36px", height: "36px", borderRadius: "8px", flexShrink: 0 }} />
              <div style={{ flex: 1 }}>
                <div className="skeleton-block skeleton-line" style={{ width: "62%" }} />
                <div className="skeleton-block skeleton-line sm" style={{ width: "38%" }} />
              </div>
            </div>
          ))}
        </div>
        <div className="card quick-card skeleton-card">
          <div className="skeleton-block skeleton-line" style={{ width: "44%", height: "16px", marginBottom: "18px" }} />
          {[0, 1, 2].map((i) => (
            <div className="skeleton-row" key={i}>
              <div className="skeleton-block" style={{ width: "36px", height: "36px", borderRadius: "8px", flexShrink: 0 }} />
              <div style={{ flex: 1 }}>
                <div className="skeleton-block skeleton-line" style={{ width: "58%" }} />
                <div className="skeleton-block skeleton-line sm" style={{ width: "45%" }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

