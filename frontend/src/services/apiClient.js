import axios from 'axios';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';

const ACCESS_KEY = 'recruitai_access_token';
const REFRESH_KEY = 'recruitai_refresh_token';

export function getStoredTokens() {
  try {
    return {
      access: localStorage.getItem(ACCESS_KEY),
      refresh: localStorage.getItem(REFRESH_KEY),
    };
  } catch {
    return { access: null, refresh: null };
  }
}

export function setStoredTokens(access, refresh) {
  try {
    if (access) localStorage.setItem(ACCESS_KEY, access);
    if (refresh) localStorage.setItem(REFRESH_KEY, refresh);
  } catch {
    // Ignore storage errors
  }
}

export function clearStoredTokens() {
  try {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
  } catch {
    // Ignore storage errors
  }
}

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
});

apiClient.interceptors.request.use((config) => {
  const { access } = getStoredTokens();
  if (access) {
    config.headers.Authorization = `Bearer ${access}`;
  }
  return config;
});

let refreshingPromise = null;

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    if (
      error.response?.status === 401 &&
      !original?._retry &&
      !original?.url?.includes('/auth/login/') &&
      !original?.url?.includes('/auth/token/refresh/')
    ) {
      original._retry = true;
      const { refresh } = getStoredTokens();
      if (refresh) {
        try {
          if (!refreshingPromise) {
            refreshingPromise = axios
              .post(`${API_BASE_URL}/auth/token/refresh/`, { refresh })
              .finally(() => {
                refreshingPromise = null;
              });
          }
          const res = await refreshingPromise;
          setStoredTokens(res.data.access, res.data.refresh || refresh);
          original.headers.Authorization = `Bearer ${res.data.access}`;
          return apiClient(original);
        } catch {
          clearStoredTokens();
        }
      }
    }
    return Promise.reject(error);
  }
);

export function extractApiError(err, fallback = 'Request failed.') {
  const data = err?.response?.data;
  if (data?.details && typeof data.details === 'object' && (!data.message || data.message === 'Request error')) {
    const firstKey = Object.keys(data.details)[0];
    const val = data.details[firstKey];
    if (Array.isArray(val) && val.length) return `${firstKey}: ${val[0]}`;
    if (typeof val === 'string') return `${firstKey}: ${val}`;
  }
  if (data?.message) return data.message;
  if (data?.detail) return data.detail;
  return err?.message || fallback;
}

export default apiClient;
