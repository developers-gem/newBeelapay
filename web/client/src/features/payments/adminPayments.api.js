import { apiClient } from '../../api/client.js';

// --- Payments: read-only inspection + controlled operations ---------------

export async function adminFetchPayments(status) {
  const { data } = await apiClient.get('/admin/payments', { params: status ? { status } : undefined });
  return data.payments;
}

export async function adminFetchPayment(paymentId) {
  const { data } = await apiClient.get(`/admin/payments/${paymentId}`);
  return data;
}

export async function adminDecideCompliance(paymentId, decision, note) {
  const { data } = await apiClient.post(`/admin/payments/${paymentId}/compliance-decision`, { decision, note: note || undefined });
  return data;
}

export async function adminReversePayment(paymentId, reason) {
  const { data } = await apiClient.post(`/admin/payments/${paymentId}/reverse`, { reason });
  return data;
}

export async function adminRefundPayment(paymentId, reason, amountMinor) {
  const { data } = await apiClient.post(`/admin/payments/${paymentId}/refund`, { reason, amountMinor: amountMinor || undefined });
  return data;
}

export async function adminManuallyResolvePayment(paymentId, outcome, note) {
  const { data } = await apiClient.post(`/admin/payments/${paymentId}/manual-resolve`, { outcome, note: note || undefined });
  return data;
}

export async function adminSweepStalePayments() {
  const { data } = await apiClient.post('/admin/payments/sweep-stale');
  return data;
}

// --- Dead-letter / manual exception recovery -------------------------------

export async function adminFetchDeadLetters(status) {
  const { data } = await apiClient.get('/admin/dead-letters', { params: status ? { status } : undefined });
  return data.entries;
}

export async function adminRecoverDeadLetter(dlqId, action, note) {
  const { data } = await apiClient.post(`/admin/dead-letters/${dlqId}/recover`, { action, note: note || undefined });
  return data;
}

// --- Integration monitoring dashboard: live provider-simulation config ----

export async function adminFetchProviderConfigs() {
  const { data } = await apiClient.get('/admin/payment-providers');
  return data.providers;
}

export async function adminSetProviderConfig(provider, mode, delayMs, chargeMinor) {
  const { data } = await apiClient.patch(`/admin/payment-providers/${provider}`, { mode, delayMs: delayMs || undefined, chargeMinor });
  return data;
}
