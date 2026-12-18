import axios from 'axios';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

// Short-lived access token kept strictly in JS memory (never in localStorage).
// Long-lived session persistence is handled via the HttpOnly refresh token cookie.
let accessToken = null;
let unauthorizedHandler = null;
let refreshPromise = null;

export function setAccessToken(token) {
  accessToken = token || null;
}

export function getAccessToken() {
  return accessToken;
}

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

async function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = axios
      .post(`${API_BASE_URL}/auth/refresh`, {}, { withCredentials: true, timeout: 15000 })
      .then((res) => {
        const nextToken = res?.data?.accessToken || res?.data?.token || null;
        setAccessToken(nextToken);
        return res.data;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status = error?.response?.status;
    const originalRequest = error?.config;
    const reqUrl = originalRequest?.url || '';

    const isSkipRefreshEndpoint =
      reqUrl.includes('/auth/login') ||
      reqUrl.includes('/auth/register') ||
      reqUrl.includes('/auth/refresh') ||
      reqUrl.includes('/auth/logout');

    if (status === 401 && originalRequest && !originalRequest._retry && !isSkipRefreshEndpoint) {
      originalRequest._retry = true;
      try {
        const refreshed = await refreshAccessToken();
        const nextToken = refreshed?.accessToken || refreshed?.token;
        if (nextToken) {
          originalRequest.headers = originalRequest.headers || {};
          originalRequest.headers.Authorization = `Bearer ${nextToken}`;
        }
        return api(originalRequest);
      } catch (refreshError) {
        setAccessToken(null);
        const refreshStatus = refreshError?.response?.status;
        if (refreshStatus === 401 && unauthorizedHandler) {
          unauthorizedHandler();
        }
        return Promise.reject(formatApiError(refreshError));
      }
    }

    if (status === 401 && reqUrl.includes('/auth/refresh') && unauthorizedHandler) {
      setAccessToken(null);
      unauthorizedHandler();
    }

    return Promise.reject(formatApiError(error));
  }
);

function formatApiError(error) {
  const status = error?.response?.status;
  if (!error?.response) {
    const err = new Error(
      'Unable to reach the Splitora backend server. Check that Express and MongoDB are running.'
    );
    err.status = 0;
    return err;
  }

  const message =
    error?.response?.data?.error ||
    error?.message ||
    'Something went wrong. Please try again.';
  const err = new Error(message);
  err.status = status;
  return err;
}

export default api;
