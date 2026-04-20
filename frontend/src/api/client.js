const API_BASE = '/api';
const TOKEN_KEY = 'qualpay_jwt';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request(method, path, body) {
  const headers = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(API_BASE + path, {
    method,
    headers,
    body: body !== undefined && body !== null ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401) {
    setToken(null);
    localStorage.removeItem('qualpay_user');
    localStorage.removeItem('qualpay_tenant');
    // Notify the app so it can re-render and route back to login on next tick.
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('qualpay:auth-cleared'));
    }
  }

  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      if (errBody && errBody.error) msg = errBody.error;
    } catch (_) {
      // non-JSON error body — keep default message
    }
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }

  // DELETE (and some other endpoints) may return 204 with no body
  if (res.status === 204) return null;

  // Defensive: if there is no body at all, avoid .json() throwing
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch (_) {
    return text;
  }
}

export const api = {
  get: (path) => request('GET', path),
  post: (path, data) => request('POST', path, data),
  put: (path, data) => request('PUT', path, data),
  del: (path) => request('DELETE', path),
};
