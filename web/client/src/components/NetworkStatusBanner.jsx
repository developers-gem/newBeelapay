import React, { useEffect, useState } from 'react';
import { useToast } from './Toast.jsx';

/**
 * PWA requirement: "Network recovery." Shows a persistent, non-dismissable
 * banner while the browser is offline, and a brief confirmation toast when
 * connectivity returns — so a customer mid-task knows *why* an action just
 * failed (banner) and gets positive confirmation once it is safe to retry
 * a financial action again (toast on recovery).
 *
 * This is purely a connectivity indicator — it never gates or queues a
 * financial action itself. Per the brief's security constraint ("All
 * financial actions require a live, authenticated backend connection"),
 * every money-moving request still goes straight to the backend and
 * fails loudly (via the Toast/ErrorState error path) if it cannot reach
 * it; nothing here papers over that with an optimistic "queued offline"
 * state.
 */
export function NetworkStatusBanner() {
  const [isOnline, setIsOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const { showToast } = useToast();

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      showToast({ tone: 'success', message: 'Back online.', duration: 3000 });
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [showToast]);

  if (isOnline) return null;

  return (
    <div role="status" className="bg-amber-500 px-4 py-2 text-center text-sm font-medium text-white">
      You&apos;re offline. Financial actions need an internet connection and will not go through until it&apos;s back.
    </div>
  );
}

export default NetworkStatusBanner;
