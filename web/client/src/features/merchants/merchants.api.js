import { apiClient } from '../../api/client.js';

// --- Merchant registration, profile, KYB (Module M08) ----------------------

export async function registerMerchant(body) {
  const { data } = await apiClient.post('/merchants', body);
  return data;
}

export async function fetchMerchants() {
  const { data } = await apiClient.get('/merchants');
  return data.merchants;
}

export async function fetchMerchant(merchantId) {
  const { data } = await apiClient.get(`/merchants/${merchantId}`);
  return data;
}

export async function updateMerchantProfile(merchantId, body) {
  const { data } = await apiClient.patch(`/merchants/${merchantId}`, body);
  return data;
}

export async function submitMerchantKyb(merchantId, documentIds) {
  const { data } = await apiClient.post(`/merchants/${merchantId}/kyb/submit`, { documentIds });
  return data;
}

// --- Merchant dashboard: balance, transactions, settlements, reports -------

export async function fetchSettlementBalance(merchantId, currency) {
  const { data } = await apiClient.get(`/merchants/${merchantId}/balance`, { params: { currency } });
  return data;
}

export async function fetchMerchantTransactions(merchantId, status) {
  const { data } = await apiClient.get(`/merchants/${merchantId}/transactions`, { params: status ? { status } : undefined });
  return data.transactions;
}

export async function fetchMerchantSettlements(merchantId) {
  const { data } = await apiClient.get(`/merchants/${merchantId}/settlements`);
  return data.settlements;
}

export async function fetchMerchantReport(merchantId, { granularity = 'day', from, to } = {}) {
  const { data } = await apiClient.get(`/merchants/${merchantId}/reports`, { params: { granularity, from, to } });
  return data.report;
}

// --- Dynamic QR payment requests --------------------------------------------

export async function createPaymentRequest(merchantId, body) {
  const { data } = await apiClient.post(`/merchants/${merchantId}/payment-requests`, body);
  return data;
}

export async function fetchPaymentRequests(merchantId, status) {
  const { data } = await apiClient.get(`/merchants/${merchantId}/payment-requests`, { params: status ? { status } : undefined });
  return data.requests;
}

export async function fetchPaymentRequestQr(requestId) {
  const { data } = await apiClient.get(`/merchants/payment-requests/${requestId}/qr`);
  return data;
}

export async function cancelPaymentRequest(requestId) {
  const { data } = await apiClient.delete(`/merchants/payment-requests/${requestId}`);
  return data;
}

/** Customer-facing QR-scan / typed-code resolve (any authenticated customer), used by the mobile scan flow and reachable here too for a web "pay by code" fallback. */
export async function resolvePaymentRequest({ requestId, reference }) {
  const { data } = await apiClient.get('/pay/resolve', { params: { requestId, reference } });
  return data;
}

// --- Merchant-initiated refund requests ------------------------------------

export async function requestRefund(merchantId, body) {
  const { data } = await apiClient.post(`/merchants/${merchantId}/refund-requests`, body);
  return data;
}

export async function fetchRefundRequests(merchantId) {
  const { data } = await apiClient.get(`/merchants/${merchantId}/refund-requests`);
  return data.requests;
}

// --- Admin: approval workflow + monitoring ---------------------------------

export async function adminFetchMerchants({ status, kybStatus } = {}) {
  const { data } = await apiClient.get('/admin/merchants', { params: { status, kybStatus } });
  return data.merchants;
}

export async function adminFetchMerchant(merchantId) {
  const { data } = await apiClient.get(`/admin/merchants/${merchantId}`);
  return data;
}

export async function adminDecideKyb(merchantId, decision, note) {
  const { data } = await apiClient.post(`/admin/merchants/${merchantId}/kyb-decision`, { decision, note });
  return data;
}

export async function adminSetMerchantStatus(merchantId, status, reason) {
  const { data } = await apiClient.post(`/admin/merchants/${merchantId}/status`, { status, reason });
  return data;
}

export async function adminFetchMerchantTransactions(merchantId, status) {
  const { data } = await apiClient.get(`/admin/merchants/${merchantId}/transactions`, { params: status ? { status } : undefined });
  return data.transactions;
}

export async function adminFetchMerchantSettlements(merchantId) {
  const { data } = await apiClient.get(`/admin/merchants/${merchantId}/settlements`);
  return data.settlements;
}

export async function adminFetchMerchantBalance(merchantId, currency) {
  const { data } = await apiClient.get(`/admin/merchants/${merchantId}/balance`, { params: { currency } });
  return data;
}

export async function adminFetchRefundRequests(status) {
  const { data } = await apiClient.get('/admin/refund-requests', { params: status ? { status } : undefined });
  return data.requests;
}

export async function adminDecideRefundRequest(requestId, decision, note) {
  const { data } = await apiClient.post(`/admin/refund-requests/${requestId}/decision`, { decision, note });
  return data;
}

// --- Admin: SMS gateway + USSD session monitoring (Module M09) ------------

export async function adminFetchSmsConfig() {
  const { data } = await apiClient.get('/admin/sms/config');
  return data;
}

export async function adminSetSmsConfig(mode, delayMs) {
  const { data } = await apiClient.patch('/admin/sms/config', { mode, delayMs });
  return data;
}

export async function adminFetchSmsMessages(params) {
  const { data } = await apiClient.get('/admin/sms/messages', { params });
  return data.messages;
}

export async function adminFetchUssdSessions(params) {
  const { data } = await apiClient.get('/admin/ussd/sessions', { params });
  return data.sessions;
}
