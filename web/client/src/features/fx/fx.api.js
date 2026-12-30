import { apiClient } from '../../api/client.js';

function newIdempotencyKey() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `web-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export async function fetchRate(base, quote) {
  const { data } = await apiClient.get('/fx/rates', { params: { base, quote } });
  return data;
}

export async function createQuote({ sourceCurrency, targetCurrency, sourceAmountMinor }) {
  const { data } = await apiClient.post('/fx/quotes', { sourceCurrency, targetCurrency, sourceAmountMinor });
  return data;
}

export async function lockQuote(quoteId) {
  const { data } = await apiClient.post(`/fx/quotes/${quoteId}/lock`);
  return data;
}

export async function convertQuote(quoteId, { sourceWalletId, targetWalletId }) {
  const { data } = await apiClient.post(
    `/fx/quotes/${quoteId}/convert`,
    { sourceWalletId, targetWalletId },
    { headers: { 'Idempotency-Key': newIdempotencyKey() } },
  );
  return data;
}
