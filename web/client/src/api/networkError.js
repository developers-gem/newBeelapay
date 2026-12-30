/**
 * A user-facing classification of a failed request — the web counterpart
 * of the mobile app's NetworkFailure/describeNetworkError
 * (../mobile/lib/core/network/network_exception.dart), so the same kind
 * of failure (offline, timeout, server unavailable, session expired,
 * validation, conflict, forbidden, not found) reads the same way on both
 * platforms. This is presentation only — it classifies an error that the
 * backend already raised; it never decides whether a request succeeded.
 */
export const NETWORK_FAILURE_KIND = Object.freeze({
  OFFLINE: 'offline',
  TIMEOUT: 'timeout',
  SERVER_UNAVAILABLE: 'server_unavailable',
  SESSION_EXPIRED: 'session_expired',
  VALIDATION: 'validation',
  CONFLICT: 'conflict',
  FORBIDDEN: 'forbidden',
  NOT_FOUND: 'not_found',
  UNKNOWN: 'unknown',
});

const RETRYABLE_KINDS = new Set([
  NETWORK_FAILURE_KIND.OFFLINE,
  NETWORK_FAILURE_KIND.TIMEOUT,
  NETWORK_FAILURE_KIND.SERVER_UNAVAILABLE,
]);

function extractServerMessage(data) {
  if (data && typeof data === 'object') {
    if (typeof data.message === 'string') return data.message;
    if (typeof data.error === 'string') return data.error;
    if (data.error && typeof data.error === 'object' && typeof data.error.message === 'string') return data.error.message;
  }
  return null;
}

/**
 * Converts an Axios error (or anything thrown by `apiClient`) into
 * `{ kind, message, statusCode, serverMessage, isRetryable }`. Always
 * returns a value — never throws — so it is safe to call unconditionally
 * from a catch block or a global query/mutation error handler.
 */
export function describeNetworkError(error) {
  if (error && error.__isNetworkFailure) return error;

  const make = (kind, message, { statusCode, serverMessage } = {}) => ({
    __isNetworkFailure: true,
    kind,
    message,
    statusCode: statusCode ?? null,
    serverMessage: serverMessage ?? null,
    isRetryable: RETRYABLE_KINDS.has(kind),
    toString: () => message,
  });

  if (!error || typeof error !== 'object') {
    return make(NETWORK_FAILURE_KIND.UNKNOWN, String(error ?? 'Something went wrong. Please try again.'));
  }

  // Axios sets `code` for transport-level failures that never got a response.
  if (!error.response) {
    if (error.code === 'ECONNABORTED' || error.message?.toLowerCase().includes('timeout')) {
      return make(NETWORK_FAILURE_KIND.TIMEOUT, 'The connection is too slow right now. Please check your internet and try again.');
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return make(NETWORK_FAILURE_KIND.OFFLINE, 'No connection to BeelaPay right now. Check your internet connection and try again.');
    }
    return make(NETWORK_FAILURE_KIND.OFFLINE, 'No connection to BeelaPay right now. Check your internet connection and try again.');
  }

  const status = error.response.status;
  const serverMessage = extractServerMessage(error.response.data);

  if (status === 401 && error.response.data?.error?.code === 'INCORRECT_PIN') {
    return make(NETWORK_FAILURE_KIND.VALIDATION, serverMessage || 'Incorrect PIN.', { statusCode: status, serverMessage });
  }
  if (status === 401) {
    return make(NETWORK_FAILURE_KIND.SESSION_EXPIRED, 'Your session has expired. Please log in again.', { statusCode: status, serverMessage });
  }
  if (status === 403) {
    return make(NETWORK_FAILURE_KIND.FORBIDDEN, serverMessage || 'You do not have permission to do that.', { statusCode: status, serverMessage });
  }
  if (status === 404) {
    return make(NETWORK_FAILURE_KIND.NOT_FOUND, serverMessage || 'We could not find what you were looking for.', { statusCode: status, serverMessage });
  }
  if (status === 409) {
    return make(
      NETWORK_FAILURE_KIND.CONFLICT,
      serverMessage || 'That could not be completed because something has changed. Please refresh and try again.',
      { statusCode: status, serverMessage },
    );
  }
  if (status === 400 || status === 422) {
    return make(NETWORK_FAILURE_KIND.VALIDATION, serverMessage || 'Please check the details you entered and try again.', {
      statusCode: status,
      serverMessage,
    });
  }
  if (status >= 500) {
    return make(NETWORK_FAILURE_KIND.SERVER_UNAVAILABLE, 'BeelaPay is temporarily unavailable. Please try again in a moment.', {
      statusCode: status,
      serverMessage,
    });
  }
  return make(NETWORK_FAILURE_KIND.UNKNOWN, serverMessage || 'Something went wrong. Please try again.', { statusCode: status, serverMessage });
}

export default describeNetworkError;
