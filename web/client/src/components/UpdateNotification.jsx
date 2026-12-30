import React from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

/**
 * PWA requirement: "Update notification." vite.config.js registers the
 * service worker with `registerType: 'prompt'` specifically so a new
 * version never activates silently — it sits installed-but-waiting until
 * the person clicks "Update" here, which calls `updateServiceWorker(true)`
 * to activate it and reload. `offlineReady` covers the first-ever install
 * (confirms the offline app shell is ready) and is a quieter, self-
 * dismissing confirmation rather than an action the person needs to take.
 */
export function UpdateNotification() {
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // Check for a new version periodically while the tab stays open,
      // since a long-lived session would otherwise only notice an update
      // on its next full reload.
      if (!registration) return;
      setInterval(() => registration.update(), 60 * 60 * 1000);
    },
  });

  const close = () => {
    setOfflineReady(false);
    setNeedRefresh(false);
  };

  if (!offlineReady && !needRefresh) return null;

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center p-4"
      aria-live="polite"
    >
      <div className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-lg border border-brand-700 bg-brand-900 px-4 py-3 text-white shadow-overlay">
        <div className="flex-1 text-sm">
          {needRefresh ? (
            <p>A new version of BeelaPay is available.</p>
          ) : (
            <p>BeelaPay is ready to work offline.</p>
          )}
        </div>
        {needRefresh && (
          <button type="button" className="shrink-0 rounded-md bg-brand-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-600" onClick={() => updateServiceWorker(true)}>
            Update
          </button>
        )}
        <button type="button" className="shrink-0 text-sm font-medium text-ink-300 hover:text-white" onClick={close} aria-label="Dismiss">
          ✕
        </button>
      </div>
    </div>
  );
}

export default UpdateNotification;
