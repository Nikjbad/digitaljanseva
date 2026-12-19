const isLocalhost =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  (isLocalhost ? '/api/v1' : 'https://digitaljanseva-api.onrender.com/api/v1')
).replace(/\/+$/, '');

const ACCESS_KEY = 'jansathi_access_token';
const REFRESH_KEY = 'jansathi_refresh_token';

export function getAccessToken() {
  return localStorage.getItem(ACCESS_KEY);
}
export function setAuthTokens(accessToken, refreshToken) {
  localStorage.setItem(ACCESS_KEY, accessToken);
  if (refreshToken) localStorage.setItem(REFRESH_KEY, refreshToken);
}
export function clearAuthTokens() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

async function tryRefresh() {
  try {
    const refreshToken = localStorage.getItem(REFRESH_KEY);
    const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(refreshToken ? { refreshToken } : {}),
    });
    if (!res.ok) return clearAuthTokens(), null;
    const json = await res.json();
    if (json.data?.accessToken) {
      setAuthTokens(json.data.accessToken, json.data.refreshToken);
      return json.data.accessToken;
    }
    return null;
  } catch {
    clearAuthTokens();
    return null;
  }
}

export async function apiRequest(endpoint, options = {}, retry = true) {
  const token = getAccessToken();
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(!isFormData ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };
  const res = await fetch(`${API_BASE_URL}${endpoint}`, { ...options, headers, credentials: 'include' });
  if (res.status === 401 && retry && !endpoint.startsWith('/auth/login') && !endpoint.startsWith('/auth/refresh')) {
    const newTok = await tryRefresh();
    if (newTok) return apiRequest(endpoint, options, false);
  }
  const json = await res.json().catch(() => ({ success: false, error: { message: 'Cannot connect to API server' } }));
  if (!res.ok || json.success === false) {
    throw new Error(json.error?.message || 'Request failed');
  }
  return json;
}

export async function downloadBlob(endpoint, method = 'POST') {
  const token = getAccessToken();
  const res = await fetch(`${API_BASE_URL}${endpoint}`, {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    credentials: 'include',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || 'Download failed');
  }
  return res.blob();
}
