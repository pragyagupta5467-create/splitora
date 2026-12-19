import axios from 'axios';

const DEFAULT_API_BASE_URL = 'https://splitora-backend-6j5i.onrender.com';

function resolveApiBaseUrl() {
  const configured = (import.meta.env.VITE_API_BASE_URL || '').trim();
  if (!configured) {
    return DEFAULT_API_BASE_URL;
  }
  const withoutTrailingSlash = configured.replace(/\/+$/, '');
  // Backend routes already mount at both `/` and `/api`, so strip trailing `/api` on full URLs
  // to prevent double `/api/api` or trailing slash mismatches.
  if (/^https?:\/\//i.test(withoutTrailingSlash)) {
    return withoutTrailingSlash.replace(/(\/api)+$/i, '');
  }
  return withoutTrailingSlash;
}

export const API_BASE_URL = resolveApiBaseUrl();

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
  // 45s timeout avoids false Network Errors when hosted backends wake from cold start
  timeout: 45000,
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
      .post(`${API_BASE_URL}/auth/refresh`, {}, { withCredentials: true, timeout: 45000 })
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
  (response) => {
    const contentType = String(response?.headers?.['content-type'] || '').toLowerCase();
    const isBlobResponse = response?.config?.responseType === 'blob';
    if (!isBlobResponse && contentType.includes('text/html')) {
      const err = new Error(
        `API returned HTML instead of JSON from "${API_BASE_URL}". Configure VITE_API_BASE_URL to your deployed backend URL.`
      );
      err.status = 502;
      return Promise.reject(err);
    }
    return response;
  },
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
    let message =
      'Unable to reach the Splitora backend server. Verify the backend URL, server status, and CORS configuration.';

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      message = 'No internet connection detected. Please reconnect and try again.';
    } else if (error?.code === 'ECONNABORTED') {
      message = 'The backend server took too long to respond. Please try again in a few seconds.';
    }

    const err = new Error(message);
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
