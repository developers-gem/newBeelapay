import React from 'react';
import { SkeletonStatCard } from './Skeleton.jsx';
import { Sparkline } from './Sparkline.jsx';

/**
 * Premium-dashboard-style figure card: label, large mono-figure amount, an
 * optional trend badge, and (new in the redesign pass) an optional icon
 * and inline sparkline for an at-a-glance trend. `loading` renders the
 * matching skeleton instead, so every page using StatCard gets a proper
 * loading state for free.
 */
export function StatCard({ label, value, currency, trend, icon, sparkline, loading = false, className = '' }) {
  if (loading) return <SkeletonStatCard />;

  const trendColor = trend == null ? '' : trend >= 0 ? 'text-mint-ink' : 'text-danger';

  return (
    <div className={`card-interactive flex flex-col gap-2 ${className}`}>
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-ink-500">{label}</span>
        {icon && <span className="flex h-9 w-9 items-center justify-center rounded-md bg-brand-100 text-brand-700">{icon}</span>}
      </div>
      <div className="flex items-baseline gap-2">
        <span className="figure text-3xl font-semibold text-brand-900">{value}</span>
        {currency && <span className="text-sm font-medium text-ink-500">{currency}</span>}
      </div>
      <div className="flex items-center justify-between gap-2">
        {trend != null ? (
          <span className={`text-sm font-medium ${trendColor}`}>
            {trend >= 0 ? '▲' : '▼'} {Math.abs(trend)}% vs. last period
          </span>
        ) : (
          <span />
        )}
        {sparkline && sparkline.length > 1 && (
          <Sparkline values={sparkline} width={72} height={28} stroke={trend >= 0 ? '#0A6B45' : '#B3123A'} />
        )}
      </div>
    </div>
  );
}

export default StatCard;
