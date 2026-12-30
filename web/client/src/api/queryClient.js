import { QueryClient, QueryCache, MutationCache } from '@tanstack/react-query';

/**
 * A module-level hook into the toast system, set once from the app root
 * (see components/GlobalErrorToaster.jsx) — mirrors the existing
 * setUnauthorizedHandler pattern in api/client.js, since QueryClient is
 * constructed outside React and cannot call a hook directly.
 */
let notifyError = null;
export function setGlobalErrorNotifier(fn) {
  notifyError = fn;
}

/**
 * Only a mutation's *unhandled* failures get a toast here — a mutation
 * whose own `onError` option already showed feedback (e.g. a form that
 * renders the error inline) opts out via `meta: { suppressErrorToast: true }`.
 * Queries are intentionally left out of this global handler: a failed
 * query almost always renders its own ErrorState with a retry button
 * (components/States.jsx via DataTable), and a toast on top of that would
 * be redundant noise on every background refetch.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
  queryCache: new QueryCache(),
  mutationCache: new MutationCache({
    onError: (error, _variables, _context, mutation) => {
      if (mutation?.meta?.suppressErrorToast) return;
      if (!notifyError) return;
      notifyError(error);
    },
  }),
});
