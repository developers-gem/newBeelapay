import React from 'react';

/**
 * Skeleton loading placeholders (redesign brief: "Add proper skeleton
 * loaders ... for every data-bearing screen"). Previously the only loading
 * treatment in the app was a single centered spinner (`LoadingState` in
 * States.jsx) regardless of how data-heavy the page was — fine for a short
 * wait on a simple page, but it throws away the page's layout while
 * waiting, which reads as less finished on a data-dense dashboard/table.
 * These are purely presentational placeholders; no query or mutation
 * behavior changes anywhere they're used.
 */

export function SkeletonLine({ className = '' }) {
  return <div className={`skeleton h-4 ${className}`} aria-hidden="true" />;
}

export function SkeletonCircle({ size = 40, className = '' }) {
  return (
    <div
      className={`skeleton rounded-full ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}

/** A skeleton standing in for one premium wallet card. */
export function SkeletonWalletCard() {
  return (
    <div className="rounded-xl bg-brand-900/5 p-6" aria-hidden="true">
      <div className="skeleton h-3 w-24 rounded-pill" />
      <div className="skeleton mt-4 h-8 w-36 rounded-md" />
      <div className="skeleton mt-6 h-3 w-16 rounded-pill" />
    </div>
  );
}

/** A skeleton standing in for a StatCard / generic metric card. */
export function SkeletonStatCard() {
  return (
    <div className="card flex flex-col gap-3" aria-hidden="true">
      <SkeletonLine className="w-28" />
      <SkeletonLine className="h-7 w-32" />
      <SkeletonLine className="w-20" />
    </div>
  );
}

/** A skeleton standing in for a table of N rows / C columns. */
export function SkeletonTable({ rows = 5, columns = 4 }) {
  return (
    <div className="animate-fade-in" aria-hidden="true">
      <table className="w-full text-sm">
        <tbody>
          {Array.from({ length: rows }).map((_, r) => (
            <tr key={r} className="border-t border-ink-100">
              {Array.from({ length: columns }).map((__, c) => (
                <td key={c} className="py-3 pr-4">
                  <SkeletonLine className={c === 0 ? 'w-28' : 'w-full max-w-[8rem]'} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A grid of N generic skeleton cards — dashboards, wallet grids, etc. */
export function SkeletonCardGrid({ count = 3, variant = 'stat' }) {
  const Item = variant === 'wallet' ? SkeletonWalletCard : SkeletonStatCard;
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading">
      {Array.from({ length: count }).map((_, i) => (
        <Item key={i} />
      ))}
    </div>
  );
}

export default { SkeletonLine, SkeletonCircle, SkeletonWalletCard, SkeletonStatCard, SkeletonTable, SkeletonCardGrid };
