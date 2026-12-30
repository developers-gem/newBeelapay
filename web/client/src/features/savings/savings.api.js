import { apiClient } from '../../api/client.js';

const post = (path, body, key) => apiClient.post(path, body, key && { headers: { 'Idempotency-Key': key } }).then((r) => r.data);

export const fetchSavings = () => apiClient.get('/savings').then((r) => r.data.savings);
export const createSavings = (goal) => post('/savings', goal);
export const addSavingsMoney = (id, body, key) => post(`/savings/${id}/deposits`, body, key);
export const setAutomaticSaving = (id, terms) => apiClient.put(`/savings/${id}/automatic`, terms).then((r) => r.data);
export const stopAutomaticSaving = (id) => apiClient.delete(`/savings/${id}/automatic`).then((r) => r.data);
export const takeOutSavingsMoney = (id, body, key) => post(`/savings/${id}/withdrawals`, body, key);
