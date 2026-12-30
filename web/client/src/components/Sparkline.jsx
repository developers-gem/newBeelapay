import React, { useId } from 'react';

/**
 * Zero-dependency inline SVG line chart (redesign brief: "Clear financial
 * charts"). No charting library was added — these screens' data (a wallet
 * balance trend, a reconciliation/report series) is a handful of points,
 * and a dependency-free primitive keeps the bundle small and avoids this
 * phase's rule against introducing new financial logic in the frontend: it
 * only ever renders numbers the backend already returned.
 */
export function Sparkline({ values = [], width = 160, height = 48, stroke = '#30257F', fill = true, className = '' }) {
  const gradientId = useId();
  if (!values || values.length < 2) {
    return (
      <div className={`flex items-center justify-center text-xs text-ink-400 ${className}`} style={{ width, height }}>
        Not enough data
      </div>
    );
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const stepX = width / (values.length - 1);
  const points = values.map((v, i) => [i * stepX, height - ((v - min) / range) * height]);
  const linePath = points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
  const areaPath = `${linePath} L${width},${height} L0,${height} Z`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      role="img"
      aria-label="Trend chart"
    >
      {fill && (
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
            <stop offset="100%" stopColor={stroke} stopOpacity="0" />
          </linearGradient>
        </defs>
      )}
      {fill && <path d={areaPath} fill={`url(#${gradientId})`} stroke="none" />}
      <path d={linePath} fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Simple horizontal bar chart for category comparisons (reports/reconciliation). */
export function BarChart({ data = [], max, barColor = 'bg-brand-700', className = '' }) {
  const computedMax = max ?? Math.max(1, ...data.map((d) => d.value));
  return (
    <div className={`flex flex-col gap-2.5 ${className}`}>
      {data.map((d) => (
        <div key={d.label} className="flex items-center gap-3">
          <span className="w-24 shrink-0 truncate text-xs text-ink-500">{d.label}</span>
          <div className="h-2.5 flex-1 overflow-hidden rounded-pill bg-surface-100">
            <div
              className={`h-full rounded-pill ${barColor} transition-all duration-slow`}
              style={{ width: `${Math.min(100, (d.value / computedMax) * 100)}%` }}
            />
          </div>
          <span className="figure w-20 shrink-0 text-right text-xs font-medium text-ink-700">{d.displayValue ?? d.value}</span>
        </div>
      ))}
    </div>
  );
}

export default { Sparkline, BarChart };
