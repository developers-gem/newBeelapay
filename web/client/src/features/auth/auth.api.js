import { apiClient } from '../../api/client.js';
import { getDeviceInfo } from './device.js';

export async function registerRequest(payload) {
  const { data } = await apiClient.post('/auth/register', payload);
  return data;
}

export async function verifyOtpRequest({ phone, code, purpose }) {
  const { data } = await apiClient.post('/auth/otp/verify', {
    phone,
    code,
    purpose,
    device: getDeviceInfo(),
  });
  return data;
}

export async function requestOtpRequest({ phone, purpose }) {
  const { data } = await apiClient.post('/auth/otp/request', { phone, purpose });
  return data;
}

export async function loginRequest(payload) {
  const { data } = await apiClient.post('/auth/login', { ...payload, device: getDeviceInfo() });
  return data;
}

export async function logoutRequest(refreshToken) {
  await apiClient.post('/auth/logout', { refreshToken });
}

export async function forgotPasswordRequest(phone) {
  const { data } = await apiClient.post('/auth/forgot-password', { phone });
  return data;
}

export async function resetPasswordRequest(payload) {
  await apiClient.post('/auth/reset-password', payload);
}

export async function fetchMe() {
  const { data } = await apiClient.get('/me');
  return data;
}

export async function updateProfileRequest(payload) {
  const { data } = await apiClient.patch('/me', payload);
  return data;
}

export async function fetchConsents() {
  const { data } = await apiClient.get('/me/consents');
  return data.consents;
}

export async function setConsentRequest({ type, granted }) {
  const { data } = await apiClient.post('/me/consents', { type, granted });
  return data.consents;
}

export async function fetchDevices() {
  const { data } = await apiClient.get('/me/devices');
  return data.devices;
}

export async function revokeDeviceRequest(deviceId) {
  await apiClient.delete(`/me/devices/${deviceId}`);
}
