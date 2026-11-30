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
      <Link href="/membership" className="btn btn-primary btn-sm">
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
