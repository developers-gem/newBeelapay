import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

/**
 * App-wide toast notifications (Phase I brief: "Toast notifications").
 * Before this file existed there was no notification/toast system anywhere
 * in client/src — mutation results were shown as inline page text only,
 * which is easy to miss and gives no feedback for actions off-screen (e.g.
 * a sidebar action while scrolled down a long table).
 *
 * Usage: wrap the app once in <ToastProvider>, then call useToast() from
 * any component: const { showToast } = useToast(); showToast({ tone: 'success', message: '...' }).
 */

const ToastContext = createContext(null);
const DEFAULT_DURATION_MS = 5000;

const TONE_STYLES = {
  success: 'border-mint bg-mint-100 text-mint-ink',
  error: 'border-red-200 bg-red-50 text-red-800',
  info: 'border-brand-300 bg-brand-100 text-brand-800',
  warning: 'border-amber-200 bg-amber-50 text-amber-800',
};

const TONE_ICON = {
  success: '✓',
  error: '✕',
  info: 'ℹ',
  warning: '!',
};

let nextId = 1;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const showToast = useCallback(
    ({ tone = 'info', title, message, duration = DEFAULT_DURATION_MS }) => {
      const id = nextId++;
      setToasts((prev) => [...prev, { id, tone, title, message }]);
      if (duration !== false) {
        const timer = setTimeout(() => dismissToast(id), duration);
        timers.current.set(id, timer);
      }
      return id;
    },
    [dismissToast],
  );

  const value = useMemo(() => ({ showToast, dismissToast }), [showToast, dismissToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 p-4 sm:items-end sm:p-6"
        aria-live="polite"
        aria-atomic="false"
        role="region"
        aria-label="Notifications"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.tone === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-lg border px-4 py-3 shadow-overlay ${TONE_STYLES[t.tone] || TONE_STYLES.info}`}
          >
            <span className="mt-0.5 font-semibold" aria-hidden="true">
              {TONE_ICON[t.tone] || TONE_ICON.info}
            </span>
            <div className="flex-1 text-sm">
              {t.title && <p className="font-semibold">{t.title}</p>}
              {t.message && <p className={t.title ? 'mt-0.5' : ''}>{t.message}</p>}
            </div>
            <button
              type="button"
              className="shrink-0 text-sm font-medium opacity-70 hover:opacity-100"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within a ToastProvider');
  return ctx;
}

export default ToastProvider;
