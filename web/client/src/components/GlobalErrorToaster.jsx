import { useEffect } from 'react';
import { useToast } from './Toast.jsx';
import { setGlobalErrorNotifier } from '../api/queryClient.js';
import { describeNetworkError } from '../api/networkError.js';

/**
 * Bridges TanStack Query's MutationCache (outside React) to the Toast
 * system (inside React) — renders nothing itself. Mount once near the
 * root, inside both <ToastProvider> and <QueryClientProvider>.
 */
export function GlobalErrorToaster() {
  const { showToast } = useToast();

  useEffect(() => {
    setGlobalErrorNotifier((error) => {
      const classified = describeNetworkError(error);
      showToast({
        tone: classified.kind === 'session_expired' ? 'warning' : 'error',
        title: classified.kind === 'session_expired' ? 'Session expired' : 'Action failed',
        message: classified.message,
      });
    });
    return () => setGlobalErrorNotifier(null);
  }, [showToast]);

  return null;
}

export default GlobalErrorToaster;
