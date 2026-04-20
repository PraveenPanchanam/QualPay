import React, { useEffect, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { api } from '../api/client';
import { COLORS } from './shared/Colors';

/**
 * Header tenant switcher.
 *
 * Visibility:
 *   - super admin  → always shown, with a "Platform mode" option appended
 *   - multi-member → shown only if user has >1 accessible tenants
 *   - single-member → hidden
 *
 * On change:
 *   - "platform" (super admin only) → locally clear tenant, keep token,
 *                                     hard reload so hooks refetch
 *   - <tenantId> → call selectTenant(id), hard reload
 */
const PLATFORM_VALUE = '__platform__';

const TenantSwitcher = () => {
  const { user, tenant, isSuperAdmin, selectTenant } = useAuth();
  const [tenants, setTenants] = useState([]);
  const [loading, setLoading] = useState(false);

  // Super admin → fetch all tenants.
  // Multi-tenant user → use user.memberships / user.tenants from login payload.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!user) return;
      if (isSuperAdmin) {
        setLoading(true);
        try {
          const data = await api.get('/admin/tenants');
          if (!cancelled) setTenants(Array.isArray(data) ? data : []);
        } catch (_) {
          if (!cancelled) setTenants([]);
        } finally {
          if (!cancelled) setLoading(false);
        }
      } else {
        // regular users: prefer memberships, fall back to tenants array
        const membership = Array.isArray(user.memberships) ? user.memberships : null;
        const accessible = membership
          ? membership.map((m) => m.tenant || m)
          : Array.isArray(user.tenants)
          ? user.tenants
          : [];
        setTenants(accessible.filter(Boolean));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, isSuperAdmin]);

  if (!user) return null;
  const showSwitcher = isSuperAdmin || tenants.length > 1;
  if (!showSwitcher) return null;

  const currentValue = tenant ? String(tenant.id) : PLATFORM_VALUE;

  const handleChange = async (e) => {
    const value = e.target.value;
    if (value === currentValue) return;

    if (value === PLATFORM_VALUE) {
      // Back to platform mode: re-issue a tenantId=null token via the
      // select-tenant endpoint (the backend accepts null for super admin).
      // Clearing only localStorage would leave the old tenant-scoped JWT
      // in place; the next /api/* call would still route into that tenant.
      try {
        await selectTenant(null);
        window.location.reload();
      } catch (err) {
        // eslint-disable-next-line no-alert
        alert(err?.message || 'Failed to switch to platform mode');
      }
      return;
    }

    // Tenant IDs are UUIDs (strings) — pass through as-is. A previous
    // Number() coercion produced NaN and silently did nothing.
    try {
      await selectTenant(value);
      window.location.reload();
    } catch (err) {
      // eslint-disable-next-line no-alert
      alert(err?.message || 'Failed to switch tenant');
    }
  };

  return (
    <label
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        fontSize: 13,
        color: COLORS.textSecondary,
      }}
    >
      <span style={{ fontWeight: 600 }}>Tenant:</span>
      <select
        value={currentValue}
        onChange={handleChange}
        disabled={loading}
        style={{
          padding: '6px 10px',
          border: `1px solid ${COLORS.border}`,
          borderRadius: 6,
          fontSize: 13,
          background: '#fff',
          color: COLORS.textPrimary,
          cursor: 'pointer',
          minWidth: 160,
        }}
      >
        {isSuperAdmin && (
          <option value={PLATFORM_VALUE}>Platform mode (super admin)</option>
        )}
        {tenants.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name || `Tenant #${t.id}`}
          </option>
        ))}
      </select>
    </label>
  );
};

export default TenantSwitcher;
