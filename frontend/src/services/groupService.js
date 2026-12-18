import api from './api';

export async function fetchGroups() {
  const { data } = await api.get('/groups');
  return data.groups || [];
}

export async function createGroup({ name, icon, memberIds }) {
  const { data } = await api.post('/groups', { name, icon, memberIds });
  return data.group;
}

export async function fetchGroupDetails(groupId) {
  const { data } = await api.get(`/groups/${groupId}`);
  return data;
}

export async function addGroupExpense(
  groupId,
  { description, category, amount, paidBy, participantIds }
) {
  const { data } = await api.post(`/groups/${groupId}/expenses`, {
    description,
    category,
    amount,
    paidBy,
    participantIds,
  });
  return data;
}

export async function recordGroupSettlement(
  groupId,
  { fromUser, toUser, amount, note, paymentRequestId }
) {
  const { data } = await api.post(`/groups/${groupId}/settlements`, {
    fromUser,
    toUser,
    amount,
    note,
    paymentRequestId,
  });
  return data.settlement;
}

export async function downloadGroupExpensesCsv(groupId) {
  const response = await api.get(`/groups/${groupId}/expenses/export`, {
    responseType: 'blob',
  });
  const disposition = response.headers?.['content-disposition'] || '';
  const match = disposition.match(/filename="([^"]+)"/i);
  const filename = match ? match[1] : `splitora-group-${groupId}-expenses.csv`;
  return { blob: response.data, filename };
}
