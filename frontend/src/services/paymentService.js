import api from './api';

export async function fetchPaymentSettings() {
  const { data } = await api.get('/users/me/payment-settings');
  return data;
}

export async function savePaymentSettings({ upiId, preferredApp }) {
  const { data } = await api.put('/users/me/payment-settings', { upiId, preferredApp });
  return data;
}

export async function removePaymentSettings() {
  const { data } = await api.delete('/users/me/payment-settings');
  return data;
}

export async function fetchPaymentsDashboard() {
  const { data } = await api.get('/payments');
  return data;
}

export async function createRequestFromSettlement({ groupId, toUser, amount }) {
  const { data } = await api.post('/payments/requests/from-settlement', {
    groupId,
    toUser,
    amount,
  });
  return data.paymentRequest;
}

export async function initiatePaymentRequest(requestId, { upiApp }) {
  const { data } = await api.post(`/payments/requests/${requestId}/initiate`, { upiApp });
  return data;
}

export async function cancelPaymentAttempt(requestId, reason) {
  const { data } = await api.post(`/payments/requests/${requestId}/cancel`, { reason });
  return data;
}

