import { apiClient } from '../../api/client.js';

export async function fetchWallets() {
  const { data } = await apiClient.get('/wallets');
  return data.wallets;
}

export async function fetchWallet(walletId) {
  const { data } = await apiClient.get(`/wallets/${walletId}`);
  return data;
}

export async function fetchWalletBalance(walletId) {
  const { data } = await apiClient.get(`/wallets/${walletId}/balance`);
  return data;
}

export async function fetchWalletHistory(walletId, { limit = 50 } = {}) {
  const { data } = await apiClient.get(`/wallets/${walletId}/transactions`, { params: { limit } });
  return data.entries;
}

export async function createWallet({ currency, label }) {
  const { data } = await apiClient.post('/wallets', { currency, label });
  return data;
}

export async function activateWallet(walletId) {
  const { data } = await apiClient.post(`/wallets/${walletId}/activate`);
  return data;
}

export async function freezeWallet(walletId, reason) {
  const { data } = await apiClient.post(`/wallets/${walletId}/freeze`, { reason });
  return data;
}

export async function unfreezeWallet(walletId) {
  const { data } = await apiClient.post(`/wallets/${walletId}/unfreeze`);
  return data;
}

function newIdempotencyKey() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `web-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export async function transferFromWallet(walletId, { destinationWalletId, amountMinor, memo, pin }) {
  const { data } = await apiClient.post(
    `/wallets/${walletId}/transfers`,
    { destinationWalletId, amountMinor, memo, pin },
    { headers: { 'Idempotency-Key': newIdempotencyKey() } },
  );
  return data;
}
