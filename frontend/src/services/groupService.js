import api from './api';

export async function fetchGroups() {
  const { data } = await api.get('/groups');
  return data.groups || [];
}

export async function createGroup({ name, icon, memberIds }) {
  const { data } = await api.post('/groups', { name, icon, memberIds });
  return data.group;
}

export async function updateGroup(groupId, { name, icon }) {
  const { data } = await api.patch(`/groups/${groupId}`, { name, icon });
  return data.group;
}

export async function fetchGroupDetails(groupId) {
  const { data } = await api.get(`/groups/${groupId}`);
  return data;
}

export async function addGroupMember(groupId, userId) {
  const { data } = await api.post(`/groups/${groupId}/members`, { userId });
  return data.group;
}

export async function removeGroupMember(groupId, memberId) {
  const { data } = await api.delete(`/groups/${groupId}/members/${memberId}`);
  return data.group;
}

export async function addGroupExpense(
  groupId,
  {
    description,
    category,
    amount,
    paidBy,
    participantIds,
    splitType = 'equal',
    exactAmounts,
    percentages,
    shares,
    expenseDate,
  }
) {
  const { data } = await api.post(`/groups/${groupId}/expenses`, {
    description,
    category,
    amount,
    paidBy,
    participantIds,
    splitType,
    exactAmounts,
    percentages,
    shares,
    expenseDate,
  });
  return data;
}

export async function updateGroupExpense(
  groupId,
  expenseId,
  {
    description,
    category,
    amount,
    paidBy,
    participantIds,
    splitType = 'equal',
    exactAmounts,
    percentages,
    shares,
    expenseDate,
  }
) {
  const { data } = await api.put(`/groups/${groupId}/expenses/${expenseId}`, {
    description,
    category,
    amount,
    paidBy,
    participantIds,
    splitType,
    exactAmounts,
    percentages,
    shares,
    expenseDate,
  });
  return data;
}

export async function deleteGroupExpense(groupId, expenseId) {
  const { data } = await api.delete(`/groups/${groupId}/expenses/${expenseId}`);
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
