import api from './api';

export async function createInvitation({ groupId, groupName, groupIcon, invitedEmail }) {
  const { data } = await api.post('/invitations', {
    groupId,
    groupName,
    groupIcon,
    invitedEmail,
  });
  return data;
}

export async function fetchInvitations(groupId) {
  const query = groupId ? `?groupId=${encodeURIComponent(groupId)}` : '';
  const { data } = await api.get(`/invitations${query}`);
  return data.invitations || [];
}

export async function fetchInvitationPreview(token) {
  const { data } = await api.get(`/invitations/${encodeURIComponent(token)}`);
  return data.invitation;
}

export async function acceptInvitation(token) {
  const { data } = await api.post(`/invitations/${encodeURIComponent(token)}/accept`);
  return data;
}

export async function revokeInvitation(invitationId) {
  const { data } = await api.post(`/invitations/${encodeURIComponent(invitationId)}/revoke`);
  return data.invitation;
}

