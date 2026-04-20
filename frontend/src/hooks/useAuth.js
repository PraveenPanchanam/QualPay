import { useCallback, useEffect, useState } from 'react';
import { api, getToken, setToken } from '../api/client';

/**
 * Multi-tenant auth hook.
 *
 * State is kept in a module-scope store and persisted to localStorage.
 * Every useAuth() consumer subscribes, so a login/logout/tenant-select in
 * one component triggers a re-render everywhere.
 *
 * Keys used in localStorage:
 *   qualpay_jwt    — the JWT (handled by api/client.js)
 *   qualpay_user   — the serialized user object
 *   qualpay_tenant — the serialized active tenant object (or missing for null)
 */

const USER_KEY = 'qualpay_user';
const TENANT_KEY = 'qualpay_tenant';

function readJSON(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (_) {
    return null;
  }
}

function writeJSON(key, value) {
  if (value === null || value === undefined) {
    localStorage.removeItem(key);
  } else {
    localStorage.setItem(key, JSON.stringify(value));
  }
}

// ── module-scope store ────────────────────────────────────────────────
const store = {
  user: readJSON(USER_KEY),
  tenant: readJSON(TENANT_KEY),
};
const listeners = new Set();

function emit() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch (_) {
      // ignore listener errors
    }
  });
}

function setAuth({ token, user, tenant }) {
  if (token !== undefined) setToken(token);
  if (user !== undefined) {
    store.user = user || null;
    writeJSON(USER_KEY, store.user);
  }
  if (tenant !== undefined) {
    store.tenant = tenant || null;
    writeJSON(TENANT_KEY, store.tenant);
  }
  emit();
}

function clearAuth() {
  setToken(null);
  store.user = null;
  store.tenant = null;
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(TENANT_KEY);
  emit();
}

// Listen once for 401 cascades dispatched by api/client.js.
if (typeof window !== 'undefined') {
  window.addEventListener('qualpay:auth-cleared', () => {
    // Token + storage are already cleared by the client; just sync local store.
    store.user = null;
    store.tenant = null;
    emit();
  });
}

// ── hook ──────────────────────────────────────────────────────────────
export function useAuth() {
  const [, force] = useState(0);

  useEffect(() => {
    const sub = () => force((n) => n + 1);
    listeners.add(sub);
    return () => {
      listeners.delete(sub);
    };
  }, []);

  const user = store.user;
  const tenant = store.tenant;
  const token = getToken();
  const loggedIn = !!token && !!user;
  const isSuperAdmin = !!(user && user.isSuperAdmin);

  const login = useCallback(async (email, password) => {
    // Make sure any stale token is gone so the pre-auth flow isn't polluted.
    setToken(null);
    const data = await api.post('/auth/login', { email, password });

    if (data && data.token && data.tenant) {
      // Single-tenant user — fully authenticated.
      setAuth({ token: data.token, user: data.user, tenant: data.tenant });
    } else if (data && data.token && Array.isArray(data.tenants)) {
      // Super admin — fully authenticated but no tenant context yet.
      setAuth({ token: data.token, user: data.user, tenant: null });
    } else if (data && data.preAuthToken && Array.isArray(data.tenants)) {
      // Multi-tenant user — must call select-tenant next.
      setAuth({ token: data.preAuthToken, user: data.user, tenant: null });
    }
    return data;
  }, []);

  const selectTenant = useCallback(async (tenantId) => {
    const data = await api.post('/auth/select-tenant', { tenantId });
    setAuth({ token: data.token, user: data.user, tenant: data.tenant });
    return data;
  }, []);

  const logout = useCallback(() => {
    clearAuth();
  }, []);

  const hasAccess = useCallback(
    (feature) => {
      if (!user) return false;
      if (user.isSuperAdmin) return true;
      // The legacy single-tenant auth returned per-feature privileges
      // computed from the user's Role row. The multi-tenant login endpoint
      // doesn't compute per-feature privileges (yet) — the Role / Privilege
      // tables live inside each tenant schema and the login path runs
      // before tenantScopeMiddleware. Until privilege derivation is wired
      // into select-tenant, an authenticated tenant user sees all features
      // their tenant supports. Fine-grained gating returns once the
      // tenant-scoped privilege lookup is rebuilt.
      if (tenant) return true;
      // No tenant = no access (super admin is handled above).
      return false;
    },
    [user, tenant]
  );

  return {
    loggedIn,
    user,
    tenant,
    isSuperAdmin,
    login,
    selectTenant,
    logout,
    hasAccess,
  };
}
