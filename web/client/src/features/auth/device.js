import { storage } from '../../api/storage.js';

/**
 * A stable per-browser device fingerprint, sent with register/login/OTP
 * calls so the backend can implement "device registration and session
 * management" (brief item 11). This is a locally generated id, not a
 * tracking fingerprint — it only ever identifies "this browser profile" to
 * the user's own account, for their own session list.
 */
const STORAGE_KEY = 'beelapay.deviceFingerprint';

export function getDeviceInfo() {
  let fingerprint = storage.get(STORAGE_KEY);
  if (!fingerprint) {
    fingerprint =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `web-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    storage.set(STORAGE_KEY, fingerprint);
  }

  return {
    fingerprint,
    platform: 'web',
    name: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 80) : 'Web browser',
  };
}

export default getDeviceInfo;
