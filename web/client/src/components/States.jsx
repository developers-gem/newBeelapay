import React from 'react';

/**
 * Loading / empty / error state primitives (Phase I brief: "Loading
 * states. Empty states. Error states."). Before this file existed, pages
 * showed these ad hoc — usually nothing at all while loading, and a bare
 * "No X yet" string for empty tables — with no consistent visual
 * treatment and no shared retry affordance for errors.
 */

export function LoadingState({ label = 'Loading…' }) {
  return (
    <div className="flex items-center justify-center gap-3 py-10 text-sm text-ink-500" role="status" aria-live="polite">
      <span
        className="h-5 w-5 animate-spin rounded-full border-2 border-ink-200 border-t-brand-700"
        aria-hidden="true"
      />
      {label}
    </div>
  );
}

export function EmptyState({ title = 'Nothing here yet', description, action }) {
  return (
    <div className="flex flex-col items-center gap-2 py-10 text-center">
      <p className="text-sm font-semibold text-ink-700">{title}</p>
      {description && <p className="max-w-sm text-sm text-ink-500">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/**
 * `error` may be an Axios error (classified by describeNetworkError in
 * api/client.js), a plain Error, or a string. `onRetry`, when given, shows
 * a "Try again" button — most query/mutation failures in this app are
 * transient (network, a timed-out backend call), so a retry affordance
 * belongs on the error state itself rather than requiring a full page
 * reload.
 */
export function ErrorState({ error, title = 'Something went wrong', onRetry }) {
  const message =
    typeof error === 'string'
      ? error
      : error?.friendlyMessage || error?.response?.data?.error?.message || error?.message || 'Please try again.';

  return (
    <div className="flex flex-col items-center gap-3 rounded-card border border-red-100 bg-red-50 py-8 text-center" role="alert">
      <p className="text-sm font-semibold text-danger">{title}</p>
      <p className="max-w-sm text-sm text-red-700">{message}</p>
      {onRetry && (
        <button type="button" className="btn-secondary mt-1" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

/**
 * Full-screen-within-card confirmation state (redesign brief: "confirmation
 * screens"). Used after a financial action actually settles (never
 * optimistically) to give the moment its own clear, celebratory-but-sober
 * screen instead of only a transient toast — the toast still fires too,
 * for anyone who navigates away before reading this.
 */
export function SuccessState({ title = 'Done', description, details, primaryAction, secondaryAction }) {
  return (
    <div className="flex flex-col items-center gap-3 py-10 text-center animate-scale-in" role="status">
      <span className="flex h-14 w-14 items-center justify-center rounded-pill bg-mint-100 text-mint-ink" aria-hidden="true">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
          <path d="M5 13l4 4L19 7" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <p className="text-lg font-semibold text-brand-900">{title}</p>
      {description && <p className="max-w-sm text-sm text-ink-500">{description}</p>}
      {details && <div className="mt-2 w-full max-w-sm rounded-md bg-surface-50 p-4 text-left text-sm">{details}</div>}
      {(primaryAction || secondaryAction) && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          {primaryAction}
          {secondaryAction}
        </div>
      )}
    </div>
  );
}

export default { LoadingState, EmptyState, ErrorState, SuccessState };
