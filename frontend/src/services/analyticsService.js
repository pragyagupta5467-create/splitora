import api from './api';

export async function fetchDashboardOverview() {
  const { data } = await api.get('/dashboard');
  return data;
}

export async function fetchAnalyticsOverview() {
  const { data } = await api.get('/analytics');
  return data;
}

export async function fetchSettlementsOverview() {
  const { data } = await api.get('/settlements');
  return data;
}

export async function fetchActivityTimeline(filters = {}) {
  const params = new URLSearchParams();
  if (filters.groupId) params.set('groupId', filters.groupId);
  if (filters.type) params.set('type', filters.type);
  const query = params.toString();
  const { data } = await api.get(`/activity${query ? `?${query}` : ''}`);
  return data;
}

