/**
 * Low-level API helpers for the E2E suite.
 *
 * These bypass the browser entirely and hit the test backend directly
 * (via E2E_BACKEND_URL). They're used:
 *   - By globalSetup to provision the Test Cafe tenant.
 *   - By spec files that need to seed or assert state without going through
 *     the UI (e.g., crossTenantIsolation's beforeAll).
 *
 * Everything returns JSON; on a non-2xx status we throw an Error whose message
 * contains status + body for easy debugging.
 */

export const BACKEND_URL = process.env.E2E_BACKEND_URL || 'http://localhost:53001';

export interface LoginResponse {
  token?: string;
  preAuthToken?: string;
  user: { id: number; email: string; fullName?: string; isSuperAdmin?: boolean };
  tenant?: { id: number; name: string; status?: string };
  tenants?: Array<{ id: number; name: string; status?: string }>;
}

async function request<T>(
  path: string,
  init: RequestInit & { expectJson?: boolean } = {}
): Promise<T> {
  const url = path.startsWith('http') ? path : `${BACKEND_URL}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  let body: any = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  if (!res.ok) {
    const msg = typeof body === 'string' ? body : body?.error || res.statusText;
    throw new Error(`API ${init.method || 'GET'} ${path} failed: ${res.status} ${msg}`);
  }
  return body as T;
}

/**
 * Polls GET /api/health until it returns 200 OK or we time out.
 * globalSetup uses this after `docker compose up` to wait for the backend
 * to finish booting + syncing the DB schema.
 */
export async function waitForHealth(
  opts: { timeoutMs?: number; intervalMs?: number; url?: string } = {}
): Promise<void> {
  const { timeoutMs = 120_000, intervalMs = 1000, url = `${BACKEND_URL}/api/health` } = opts;
  const start = Date.now();
  let lastErr: unknown = null;
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
      lastErr = new Error(`health returned ${res.status}`);
    } catch (err) {
      lastErr = err;
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(
    `Backend never became healthy at ${url} within ${timeoutMs}ms. Last error: ${
      lastErr instanceof Error ? lastErr.message : String(lastErr)
    }`
  );
}

export async function login(email: string, password: string): Promise<LoginResponse> {
  return request<LoginResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function selectTenant(token: string, tenantId: number): Promise<LoginResponse> {
  return request<LoginResponse>('/api/auth/select-tenant', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ tenantId }),
  });
}

/**
 * POST /api/admin/tenants (super admin only).
 * Creates a tenant with an optional initial owner user + membership.
 */
export interface CreateTenantPayload {
  name: string;
  businessType?: string;
  currency?: string;
  timezone?: string;
  ownerEmail?: string;
  ownerPassword?: string;
  ownerFullName?: string;
}

export interface CreateTenantResponse {
  tenant: {
    id: number;
    name: string;
    schemaName: string;
    status: string;
  };
  owner: {
    id: number;
    email: string;
    fullName?: string;
  } | null;
}

export async function adminCreateTenant(
  superAdminToken: string,
  payload: CreateTenantPayload
): Promise<CreateTenantResponse> {
  return request<CreateTenantResponse>('/api/admin/tenants', {
    method: 'POST',
    headers: { Authorization: `Bearer ${superAdminToken}` },
    body: JSON.stringify(payload),
  });
}

export async function adminListTenants(superAdminToken: string) {
  return request<Array<{ id: number; name: string; schemaName: string; status: string }>>(
    '/api/admin/tenants',
    { headers: { Authorization: `Bearer ${superAdminToken}` } }
  );
}

export interface CreateUserPayload {
  email: string;
  password: string;
  fullName: string;
  isSuperAdmin?: boolean;
  tenantIds?: number[];
}

export async function adminCreateUser(
  superAdminToken: string,
  payload: CreateUserPayload
) {
  return request<{ id: number; email: string; fullName: string }>(
    '/api/admin/users',
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${superAdminToken}` },
      body: JSON.stringify(payload),
    }
  );
}

/**
 * Create an employee inside a specific tenant. Requires an auth token that was
 * issued for that tenant (i.e., after select-tenant).
 *
 * The POST /api/employees endpoint requires `name`, `rate`, and `department`
 * (see backend/src/routes/employees.js). We default rate + department so
 * callers only need to pass a name for quick seeding in tests.
 */
export async function createEmployee(
  tenantToken: string,
  employee: {
    name: string;
    rate?: number;
    department?: string;
    type?: string;
    email?: string;
    phone?: string;
    [k: string]: unknown;
  }
) {
  return request<any>('/api/employees', {
    method: 'POST',
    headers: { Authorization: `Bearer ${tenantToken}` },
    body: JSON.stringify({
      rate: 15,
      department: 'Staff',
      type: 'Part Time',
      ...employee,
    }),
  });
}

export async function listEmployees(tenantToken: string) {
  return request<any[]>('/api/employees', {
    headers: { Authorization: `Bearer ${tenantToken}` },
  });
}
