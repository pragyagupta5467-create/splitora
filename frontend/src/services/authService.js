import api, { setAccessToken } from './api';

export async function loginWithCredentials(email, password, rememberMe = true) {
  const { data } = await api.post('/auth/login', { email, password, rememberMe });
  setAccessToken(data.accessToken || data.token);
  return data;
}

export async function registerCandidate({ name, email, password, inviteToken }) {
  const { data } = await api.post('/auth/register', {
    name,
    email,
    password,
    inviteToken,
  });
  setAccessToken(data.accessToken || data.token);
  return data;
}

export async function refreshSession() {
  const { data } = await api.post('/auth/refresh');
  setAccessToken(data.accessToken || data.token);
  return data;
}

export async function fetchCurrentUser() {
  const { data } = await api.get('/auth/me');
  return data.user;
}

export async function logoutSession() {
  try {
    const { data } = await api.post('/auth/logout');
    return data;
  } finally {
    setAccessToken(null);
  }
}

export async function fetchAllUsers() {
  const { data } = await api.get('/users');
  return data.users || [];
}

export async function updateUserPreferences(preferences) {
  const { data } = await api.patch('/users/me/preferences', preferences);
  return data.user;
}

export async function updateUserProfile(profile) {
  const { data } = await api.patch('/users/me/profile', profile);
  return data.user;
}
