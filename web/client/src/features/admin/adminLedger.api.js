import { apiClient } from '../../api/client.js';

export async function inspectWallet(walletId) {
  const { data } = await apiClient.get(`/admin/ledger/wallets/${walletId}`);
  return data;
}

export async function reconcileWallet(walletId) {
  const { data } = await apiClient.get(`/admin/ledger/wallets/${walletId}/reconcile`);
  return data;
}

export async function fetchAccountByCode(code) {
  const { data } = await apiClient.get(`/admin/ledger/accounts/${encodeURIComponent(code)}`);
  return data;
}

export async function fetchAccountHistory(code, { limit = 50 } = {}) {
  const { data } = await apiClient.get(`/admin/ledger/accounts/${encodeURIComponent(code)}/history`, { params: { limit } });
  return data.entries;
}

export async function fetchTransaction(transactionId) {
  const { data } = await apiClient.get(`/admin/ledger/transactions/${transactionId}`);
  return data;
}

export async function reverseTransaction(transactionId, reason) {
  const { data } = await apiClient.post(`/admin/ledger/transactions/${transactionId}/reverse`, { reason });
  return data;
}

export async function adminFreezeWallet(walletId, reason) {
  const { data } = await apiClient.post(`/admin/wallets/${walletId}/freeze`, { reason });
  return data;
}
