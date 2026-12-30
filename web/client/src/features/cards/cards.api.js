import { apiClient } from '../../api/client.js';

const get = (path, params) => apiClient.get(path, { params }).then((r) => r.data);
const post = (path, body) => apiClient.post(path, body).then((r) => r.data);

export const fetchCards = () => get('/cards').then((d) => d.cards);
export const fetchCardProducts = () => get('/cards/products');
export const fetchCardPayments = (id) => get(`/cards/${id}/payments`).then((d) => d.payments);
export const orderCard = (order) => post('/cards', order);
export const activateCard = (id, pin) => post(`/cards/${id}/activate`, { pin });
export const freezeCard = (id) => post(`/cards/${id}/freeze`);
export const unfreezeCard = (id) => post(`/cards/${id}/unfreeze`);
export const closeCard = (id, reason) => post(`/cards/${id}/close`, { reason });
export const setCardLimits = (id, limits) => apiClient.patch(`/cards/${id}/limits`, limits).then((r) => r.data);

export const adminFetchCards = (filters) => get('/admin/cards', filters).then((d) => d.cards);
export const adminSetCardStatus = (id, body) => post(`/admin/cards/${id}/status`, body);
export const adminTestPurchase = (id, body) => post(`/admin/cards/${id}/test-purchase`, body);
