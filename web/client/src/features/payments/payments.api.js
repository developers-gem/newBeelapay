import { apiClient } from '../../api/client.js';

export function newIdempotencyKey() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `web-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

// --- Beneficiaries (Module M07: "Beneficiary management") -----------------

export async function fetchBeneficiaries() {
  const { data } = await apiClient.get('/beneficiaries');
  return data.beneficiaries;
}

export const fetchBanks = () => apiClient.get('/beneficiaries/banks').then((r) => r.data.banks);

export async function createBeneficiary(body) {
  const { data } = await apiClient.post('/beneficiaries', body);
  return data;
}

export async function removeBeneficiary(beneficiaryId) {
  await apiClient.delete(`/beneficiaries/${beneficiaryId}`);
}

// --- Payments ----------------------------------------------------------

export async function fetchPayments() {
  const { data } = await apiClient.get('/payments');
  return data.payments;
}

export async function fetchPayment(paymentId) {
  const { data } = await apiClient.get(`/payments/${paymentId}`);
  return data;
}

/**
 * `idempotencyKey` is caller-supplied and reused across retries of the
 * *same* logical submission (brief: "Protection against accidental
 * duplicate payment submissions") — a fresh key is minted only when the
 * caller starts a genuinely new payment (see useIdempotencyKey below), not
 * on every call. Falls back to a one-off key so existing callers that
 * don't pass one keep working, but every payment-initiating screen in
 * this phase passes a stable key explicitly.
 */
export async function initiatePayment(body, idempotencyKey = newIdempotencyKey()) {
  const { data } = await apiClient.post('/payments', body, { headers: { 'Idempotency-Key': idempotencyKey } });
  return data;
}

export async function confirmPayment(paymentId, pin) {
  const { data } = await apiClient.post(`/payments/${paymentId}/confirm`, { pin });
  return data;
}

export async function fetchReceipt(paymentId) {
  const { data } = await apiClient.get(`/payments/${paymentId}/receipt`);
  return data;
}

// --- Notifications (functionality item 15) --------------------------------

export async function fetchNotifications() {
  const { data } = await apiClient.get('/me/notifications');
  return data.notifications;
}

export async function markNotificationRead(notificationId) {
  const { data } = await apiClient.post(`/me/notifications/${notificationId}/read`);
  return data;
}
