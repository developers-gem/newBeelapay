import axios from 'axios';
import { describeNetworkError } from './networkError.js';
import { storage } from './storage.js';
import { DEMO } from '../demo/demoMode.js';

/**
 * Single Axios instance for all backend calls, matching the endpoint
 * catalogue in 03_System_Architecture_Database_API_Integration.md. Every
 * request gets a client-generated correlation id (the API also accepts and
 * echoes x-correlation-id — see api/src/middleware/requestContext.js)
 * so a support ticket can be traced end-to-end.
 */
const baseURL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

export const apiClient = axios.create({
  baseURL,
  timeout: 15_000,
  // The demo build answers every request inside the browser. A normal build leaves this out completely.
  ...(DEMO && { adapter: async (config) => (await import('../demo/backend.js')).demoAdapter(config) }),
});

function generateCorrelationId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `web-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

let accessToken = null;
let onUnauthorized = () => {};

export function setAccessToken(token) {
  accessToken = token;
}

export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

apiClient.interceptors.request.use((config) => {
  config.headers['x-correlation-id'] = generateCorrelationId();
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

let refreshPromise = null;

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;

    // A mistyped PIN is also a 401, but the session is fine: refreshing and
    // replaying it would burn a second PIN attempt.
    const isIncorrectPin = error.response?.data?.error?.code === 'INCORRECT_PIN';

    if (error.response?.status === 401 && !isIncorrectPin && !original?._retry) {
      original._retry = true;
      try {
        refreshPromise = refreshPromise || refreshAccessToken();
        const newAccessToken = await refreshPromise;
        refreshPromise = null;
        setAccessToken(newAccessToken);
        original.headers.Authorization = `Bearer ${newAccessToken}`;
        return apiClient(original);
      } catch (refreshError) {
        refreshPromise = null;
        onUnauthorized();
        return Promise.reject(attachFriendlyMessage(refreshError));
      }
    }

    return Promise.reject(attachFriendlyMessage(error));
  },
);

/**
 * Classifies every failed request once, here, and tags it with a
 * `friendlyMessage` (web analogue of the mobile app's
 * describeNetworkError — see api/networkError.js) so every call site can
 * show `error.friendlyMessage` in an ErrorState/toast instead of each
 * screen re-deriving its own wording from `error.response.data`.
 */
function attachFriendlyMessage(error) {
  try {
    const classified = describeNetworkError(error);
    error.friendlyMessage = classified.message;
    error.networkFailureKind = classified.kind;
    error.isRetryable = classified.isRetryable;
  } catch {
    // Classification is a presentation nicety — never let it mask the real error.
  }
  return error;
}

async function refreshAccessToken() {
  const storedRefreshToken = storage.get('beelapay.refreshToken');
  if (!storedRefreshToken) {
    throw new Error('No refresh token available');
  }
  const { data } = await axios.post(`${baseURL}/auth/refresh`, {
    refreshToken: storedRefreshToken,
  });
  storage.set('beelapay.refreshToken', data.refreshToken);
  return data.accessToken;
}

export default apiClient;
