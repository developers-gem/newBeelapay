import { apiClient } from '../../api/client.js';

export async function fetchMyFamily() {
  try {
    const { data } = await apiClient.get('/family/me');
    return data;
  } catch (err) {
    if (err.response?.status === 404) return null;
    throw err;
  }
}

export async function createFamily(name) {
  const { data } = await apiClient.post('/family', { name });
  return data;
}

export async function fetchFamilyMembers(familyId) {
  const { data } = await apiClient.get(`/family/${familyId}/members`);
  return data.members;
}

export async function createInvitation(familyId, phone) {
  const { data } = await apiClient.post(`/family/${familyId}/invitations`, { phone });
  return data;
}

export async function acceptInvitation(token) {
  const { data } = await apiClient.post('/family/invitations/accept', { token });
  return data;
}

export async function updateMember(familyId, userId, patch) {
  const { data } = await apiClient.patch(`/family/${familyId}/members/${userId}`, patch);
  return data;
}

export async function removeMember(familyId, userId) {
  const { data } = await apiClient.delete(`/family/${familyId}/members/${userId}`);
  return data;
}
