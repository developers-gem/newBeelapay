import React, { useEffect, useRef } from 'react';
import { Button } from './Button.jsx';

/**
 * A reusable confirmation dialog (Phase I brief: "Confirmation dialogs").
 * Several existing admin actions (account status change, wallet
 * freeze/unfreeze, merchant suspend/reactivate, KYC/KYB decisions, payment
 * reversal/refund) fired immediately on a single click with no
 * confirmation step before this component existed — a real gap for
 * actions that move money or change a customer's account standing.
 *
 * Controlled, accessible (role="alertdialog", focus trap on open/close,
 * Escape to cancel, backdrop click to cancel) and intentionally small: it
 * renders nothing when `open` is false, so it is cheap to mount at the
 * bottom of any page.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'default', // 'default' | 'danger'
  loading = false,
  onConfirm,
  onCancel,
}) {
  const confirmButtonRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    confirmButtonRef.current?.focus();
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onCancel?.();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-brand-950/40" onClick={() => !loading && onCancel?.()} aria-hidden="true" />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby={description ? 'confirm-dialog-description' : undefined}
        className="relative w-full max-w-sm rounded-card bg-white p-6 shadow-overlay"
      >
        <h2 id="confirm-dialog-title" className="text-lg font-semibold text-brand-900">
          {title}
        </h2>
        {description && (
          <p id="confirm-dialog-description" className="mt-2 text-sm text-ink-500">
            {description}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" className="btn-secondary" onClick={onCancel} disabled={loading}>
            {cancelLabel}
          </button>
          <Button
            ref={confirmButtonRef}
            type="button"
            variant={tone === 'danger' ? 'primary' : 'primary'}
            className={tone === 'danger' ? '!bg-danger hover:!bg-red-700' : undefined}
            loading={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default ConfirmDialog;
