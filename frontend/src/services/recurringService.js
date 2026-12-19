import api from './api';

export async function fetchRecurringExpenses(groupId) {
  const query = groupId ? `?groupId=${encodeURIComponent(groupId)}` : '';
  const { data } = await api.get(`/recurring-expenses${query}`);
  return data.recurringExpenses || [];
}

export async function createRecurringExpense(payload) {
  const { data } = await api.post('/recurring-expenses', payload);
  return data.recurringExpense;
}

export async function updateRecurringExpense(id, payload) {
  const { data } = await api.put(`/recurring-expenses/${encodeURIComponent(id)}`, payload);
  return data.recurringExpense;
}

export async function stopRecurringExpense(id) {
  const { data } = await api.post(`/recurring-expenses/${encodeURIComponent(id)}/stop`);
  return data.recurringExpense;
}

export async function deleteRecurringExpense(id) {
  const { data } = await api.delete(`/recurring-expenses/${encodeURIComponent(id)}`);
  return data;
}

