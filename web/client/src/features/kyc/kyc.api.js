import { apiClient } from '../../api/client.js';

export async function uploadDocument({ docType, file }) {
  const form = new FormData();
  form.append('docType', docType);
  form.append('file', file);
  const { data } = await apiClient.post('/kyc/documents', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export async function fetchDocuments() {
  const { data } = await apiClient.get('/kyc/documents');
  return data.documents;
}

export async function submitKyc(documentIds) {
  const { data } = await apiClient.post('/kyc/submit', { documentIds });
  return data;
}

export async function fetchKycStatus() {
  const { data } = await apiClient.get('/kyc/status');
  return data;
}
