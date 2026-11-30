"use client";

import { useId, useState } from "react";

export type AreaChartPoint = {
  name: string;
  score: number;
  tests?: number;
};

export function PerformanceAreaChart({
  data,
  scoreLabel = "Score",
  height = 178,
}: {
  data: AreaChartPoint[];
  scoreLabel?: string;
  height?: number;
}) {
  const gradId = useId().replace(/:/g, "");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const safeData = data.length ? data : [{ name: "Mon", score: 0 }];
  const w = 540;
  const h = height;
  const padLeft = 16;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 26;
  const innerW = w - padLeft - padRight;
  const innerH = h - padTop - padBottom;

  const coords = safeData.map((d, idx) => {
    const x = safeData.length === 1 ? padLeft + innerW / 2 : padLeft + (idx / (safeData.length - 1)) * innerW;
    const clamped = Math.max(0, Math.min(100, d.score));
    const y = padTop + innerH - (clamped / 100) * innerH;
    return { x, y, ...d };
  });

  const linePath = coords.reduce((acc, pt, idx) => {
    if (idx === 0) return `M ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
    const prev = coords[idx - 1];
    const cx = ((prev.x + pt.x) / 2).toFixed(1);
    return `${acc} C ${cx} ${prev.y.toFixed(1)}, ${cx} ${pt.y.toFixed(1)}, ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
  }, "");

  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`
      : "";

  const activePoint = hoveredIdx !== null ? coords[hoveredIdx] : null;

  return (
    <div className="svg-chart-wrap" onMouseLeave={() => setHoveredIdx(null)}>
      {activePoint && (
        <div className="svg-chart-tooltip tabular-nums">
          <span>{activePoint.name}</span>
          <strong>{activePoint.score}% {scoreLabel}</strong>
        </div>
      )}
      <svg viewBox={`0 0 ${w} ${h}`} className="svg-chart-svg" role="img" aria-label="Performance score chart">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4263e9" stopOpacity="0.25" />
            <stop offset="95%" stopColor="#4263e9" stopOpacity="0" />
          </linearGradient>
        </defs>

        {[0, 0.33, 0.66, 1].map((ratio, idx) => {
          const gy = padTop + ratio * innerH;
          return (
            <line
              key={idx}
              x1={padLeft}
              y1={gy}
              x2={w - padRight}
              y2={gy}
              stroke="var(--line)"
              strokeDasharray="4 5"
              strokeWidth="1"
            />
          );
        })}

        {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke="#4263e9"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {coords.map((pt, idx) => {
          const isHovered = hoveredIdx === idx;
          return (
            <g
              key={`${pt.name}-${idx}`}
              onMouseEnter={() => setHoveredIdx(idx)}
              style={{ cursor: "pointer" }}
            >
              <circle cx={pt.x} cy={pt.y} r="14" fill="transparent" />
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isHovered ? 6 : 4}
                fill="var(--card)"
                stroke="#4263e9"
                strokeWidth={isHovered ? 2.8 : 2}
              />
              <text
                x={pt.x}
                y={h - 6}
                textAnchor="middle"
                fill="var(--muted)"
                fontSize="11"
                fontWeight="600"
              >
                {pt.name}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function AccuracyDonutChart({
  correct,
  incorrect,
  accuracyPct,
  accuracyLabel,
}: {
  correct: number;
  incorrect: number;
  accuracyPct: number;
  accuracyLabel: string;
}) {
  const total = Math.max(1, correct + incorrect);
  const ratio = correct / total;
  const size = 186;
  const stroke = 20;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const filledLen = Math.max(6, Math.min(circumference, ratio * circumference));

  return (
    <div className="donut-wrap" style={{ height: 190, display: "grid", placeItems: "center" }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${accuracyPct}% ${accuracyLabel}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--soft)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#4c6df0"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${filledLen} ${circumference}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="donut-center tabular-nums">
        <strong>{accuracyPct}%</strong>
        <span>{accuracyLabel}</span>
      </div>
    </div>
  );
}

export type TopperPoint = {
  metric: string;
  youSec: number;
  topperSec: number;
};

export function TopperComparisonChart({
  data,
  youLabel,
  topperLabel,
}: {
  data: TopperPoint[];
  youLabel: string;
  topperLabel: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const w = 520;
  const h = 215;
  const padLeft = 30;
  const padRight = 14;
  const padTop = 14;
  const padBottom = 28;
  const innerW = w - padLeft - padRight;
  const innerH = h - padTop - padBottom;

  const maxVal = Math.max(60, ...data.flatMap((d) => [d.youSec, d.topperSec]));
  const groupW = innerW / Math.max(1, data.length);
  const barW = Math.min(26, groupW * 0.28);

  const active = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <div className="svg-chart-wrap" onMouseLeave={() => setHoveredIdx(null)}>
      <div className="svg-chart-legend">
        <span><i style={{ background: "#4868ed" }} />{youLabel}</span>
        <span><i style={{ background: "#2ca777" }} />{topperLabel}</span>
      </div>
      {active && (
        <div className="svg-chart-tooltip tabular-nums">
          <span>{active.metric}:</span>
          <strong>{active.youSec}s vs {active.topperSec}s</strong>
        </div>
      )}
      <svg viewBox={`0 0 ${w} ${h}`} className="svg-chart-svg" role="img" aria-label="Time per question comparison chart">
        {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
          const gy = padTop + ratio * innerH;
          const tick = Math.round(maxVal * (1 - ratio));
          return (
            <g key={idx}>
              <line
                x1={padLeft}
                y1={gy}
                x2={w - padRight}
                y2={gy}
                stroke="var(--line)"
                strokeDasharray="4 5"
                strokeWidth="1"
              />
              <text x={padLeft - 6} y={gy + 4} textAnchor="end" fill="var(--muted)" fontSize="10">
                {tick}s
              </text>
            </g>
          );
        })}

        {data.map((d, idx) => {
          const cx = padLeft + groupW * idx + groupW / 2;
          const hYou = Math.max(2, (d.youSec / maxVal) * innerH);
          const hTop = Math.max(2, (d.topperSec / maxVal) * innerH);
          const yYou = padTop + innerH - hYou;
          const yTop = padTop + innerH - hTop;

          return (
            <g
              key={d.metric}
              onMouseEnter={() => setHoveredIdx(idx)}
              style={{ cursor: "pointer" }}
            >
              <rect
                x={cx - barW - 3}
                y={yYou}
                width={barW}
                height={hYou}
                rx="5"
                fill="#4868ed"
                opacity={hoveredIdx === null || hoveredIdx === idx ? 1 : 0.65}
              />
              <rect
                x={cx + 3}
                y={yTop}
                width={barW}
                height={hTop}
                rx="5"
                fill="#2ca777"
                opacity={hoveredIdx === null || hoveredIdx === idx ? 1 : 0.65}
              />
              <text
                x={cx}
                y={h - 6}
                textAnchor="middle"
                fill="var(--muted)"
                fontSize="11"
                fontWeight="600"
              >
                {d.metric}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
