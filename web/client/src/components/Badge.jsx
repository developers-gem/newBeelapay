import React from 'react';

/**
 * Status badge — one shared mapping from a backend status string to a
 * tone, reused by wallets, payments, merchants, KYC, admin approvals, etc.
 * Before this existed, every page that rendered a status wrote its own
 * ad-hoc `text-mint-ink` / `text-amber-600` map, so the same word
 * ("pending", "active") could read in a different color from one screen
 * to the next. `tone` can be given explicitly, or inferred from `status`
 * via the shared STATUS_TONE_MAP below for the common vocabulary this
 * backend actually uses.
 */
const STATUS_TONE_MAP = {
  // positive / settled
  active: 'success',
  settled: 'success',
  approved: 'success',
  verified: 'success',
  completed: 'success',
  resolved: 'success',
  matched: 'success',
  // caution / in-flight
  pending: 'warning',
  processing: 'warning',
  under_review: 'warning',
  submitted: 'warning',
  initiated: 'warning',
  validated: 'warning',
  authorized: 'warning',
  frozen: 'warning',
  additional_info_required: 'warning',
  pending_approval: 'warning',
  // negative
  failed: 'danger',
  rejected: 'danger',
  reversed: 'danger',
  closed: 'danger',
  expired: 'danger',
  suspended: 'danger',
  // informational / neutral
  archived: 'neutral',
  draft: 'neutral',
  refunded: 'info',
};

function toneClass(tone) {
  return (
    {
      success: 'badge-success',
      warning: 'badge-warning',
      danger: 'badge-danger',
      info: 'badge-info',
      neutral: 'badge-neutral',
    }[tone] || 'badge-neutral'
  );
}

export function Badge({ status, tone, children, className = '' }) {
  const resolvedTone = tone || STATUS_TONE_MAP[String(status).toLowerCase()] || 'neutral';
  const label = children ?? String(status || '').replace(/_/g, ' ');
  return (
    <span className={`${toneClass(resolvedTone)} ${className}`}>
      <span className="h-1.5 w-1.5 rounded-pill bg-current" aria-hidden="true" />
      <span className="capitalize">{label}</span>
    </span>
  );
}

export default Badge;
