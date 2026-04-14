import React, { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { COLORS } from '../shared/Colors';

/**
 * Super-admin Users admin screen.
 *   GET    /api/admin/users
 *   GET    /api/admin/tenants
 *   POST   /api/admin/users
 *   POST   /api/admin/users/:id/password
 *   POST   /api/admin/users/:id/memberships          body { tenantId }
 *   DELETE /api/admin/users/:id/memberships/:tenantId
 */
const UsersList = () => {
  const [users, setUsers] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);

  const [form, setForm] = useState({
    email: '',
    fullName: '',
    password: '',
    isSuperAdmin: false,
    tenantIds: [],
  });
  const [submitting, setSubmitting] = useState(false);
  const [createError, setCreateError] = useState(null);
  const [createOk, setCreateOk] = useState(null);

  const [rowErrors, setRowErrors] = useState({}); // { userId: errMsg }

  const loadAll = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [u, t] = await Promise.all([
        api.get('/admin/users'),
        api.get('/admin/tenants'),
      ]);
      setUsers(Array.isArray(u) ? u : []);
      setTenants(Array.isArray(t) ? t : []);
    } catch (err) {
      setLoadError(err?.message || 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const hasMembership = (user, tenantId) => {
    const list = Array.isArray(user.memberships) ? user.memberships : [];
    return list.some((m) => (m.tenantId || m.tenant?.id) === tenantId);
  };

  const setRowError = (userId, msg) => {
    setRowErrors((prev) => ({ ...prev, [userId]: msg }));
  };

  const toggleMembership = async (user, tenantId, currentlyMember) => {
    setRowError(user.id, null);
    try {
      if (currentlyMember) {
        await api.del(`/admin/users/${user.id}/memberships/${tenantId}`);
      } else {
        await api.post(`/admin/users/${user.id}/memberships`, { tenantId });
      }
      await loadAll();
    } catch (err) {
      setRowError(user.id, err?.message || 'Failed to update membership');
    }
  };

  const resetPassword = async (user) => {
    setRowError(user.id, null);
    // eslint-disable-next-line no-alert
    const pw = window.prompt(`New password for ${user.email}:`);
    if (!pw) return;
    try {
      await api.post(`/admin/users/${user.id}/password`, { password: pw });
      // eslint-disable-next-line no-alert
      alert('Password updated');
    } catch (err) {
      setRowError(user.id, err?.message || 'Failed to reset password');
    }
  };

  const handleFormChange = (field) => (e) => {
    const val = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((prev) => ({ ...prev, [field]: val }));
  };

  const handleTenantMultiSelect = (e) => {
    // Tenant IDs are UUIDs (strings) — do NOT cast to Number or they become NaN
    // and the backend rejects the membership inserts.
    const selected = Array.from(e.target.selectedOptions).map((o) => o.value);
    setForm((prev) => ({ ...prev, tenantIds: selected }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setCreateError(null);
    setCreateOk(null);
    if (!form.email.trim() || !form.password || !form.fullName.trim()) {
      setCreateError('Email, full name and password are required');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        email: form.email.trim(),
        fullName: form.fullName.trim(),
        password: form.password,
        isSuperAdmin: !!form.isSuperAdmin,
      };
      if (form.tenantIds.length > 0) payload.tenantIds = form.tenantIds;

      const res = await api.post('/admin/users', payload);
      setCreateOk(`Created user “${res?.email || form.email}”`);
      setForm({
        email: '',
        fullName: '',
        password: '',
        isSuperAdmin: false,
        tenantIds: [],
      });
      await loadAll();
    } catch (err) {
      setCreateError(err?.message || 'Failed to create user');
    } finally {
      setSubmitting(false);
    }
  };

  const inputStyle = {
    width: '100%',
    padding: '8px 10px',
    border: `1px solid ${COLORS.border}`,
    borderRadius: 6,
    fontSize: 13,
    boxSizing: 'border-box',
  };
  const labelStyle = {
    display: 'block',
    fontSize: 12,
    fontWeight: 600,
    color: COLORS.textSecondary,
    marginBottom: 4,
  };

  return (
    <div style={{ padding: 24 }}>
      <h2 style={{ marginTop: 0 }}>Users</h2>

      {loadError && (
        <div
          role="alert"
          style={{
            background: `${COLORS.error}15`,
            border: `1px solid ${COLORS.error}40`,
            color: COLORS.error,
            borderRadius: 8,
            padding: '10px 12px',
            fontSize: 13,
            marginBottom: 12,
          }}
        >
          {loadError}
        </div>
      )}

      <div
        style={{
          background: COLORS.surface,
          border: `1px solid ${COLORS.border}`,
          borderRadius: 8,
          overflow: 'auto',
          marginBottom: 24,
        }}
      >
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ background: '#F7F9FC' }}>
              <th style={thStyle}>Email</th>
              <th style={thStyle}>Name</th>
              <th style={thStyle}>Super?</th>
              <th style={thStyle}>Created</th>
              <th style={thStyle}>Memberships</th>
              <th style={thStyle}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td style={tdStyle} colSpan={6}>Loading…</td>
              </tr>
            )}
            {!loading && users.length === 0 && (
              <tr>
                <td style={tdStyle} colSpan={6}>No users.</td>
              </tr>
            )}
            {users.map((u) => (
              <tr key={u.id} style={{ borderTop: `1px solid ${COLORS.border}`, verticalAlign: 'top' }}>
                <td style={tdStyle}>{u.email}</td>
                <td style={tdStyle}>{u.fullName || '—'}</td>
                <td style={tdStyle}>{u.isSuperAdmin ? 'Yes' : 'No'}</td>
                <td style={tdStyle}>
                  {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : '—'}
                </td>
                <td style={tdStyle}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {tenants.map((t) => {
                      const member = hasMembership(u, t.id);
                      return (
                        <label
                          key={t.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            fontSize: 12,
                            color: COLORS.textPrimary,
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={member}
                            onChange={() => toggleMembership(u, t.id, member)}
                          />
                          {t.name || `Tenant #${t.id}`}
                        </label>
                      );
                    })}
                    {rowErrors[u.id] && (
                      <div style={{ color: COLORS.error, fontSize: 12 }}>
                        {rowErrors[u.id]}
                      </div>
                    )}
                  </div>
                </td>
                <td style={tdStyle}>
                  <button
                    type="button"
                    onClick={() => resetPassword(u)}
                    style={{
                      background: COLORS.primary,
                      color: '#fff',
                      border: 'none',
                      borderRadius: 6,
                      padding: '6px 10px',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Reset Password
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 style={{ marginTop: 32 }}>Create User</h3>
      <form
        onSubmit={handleSubmit}
        style={{
          background: COLORS.surface,
          border: `1px solid ${COLORS.border}`,
          borderRadius: 8,
          padding: 16,
          display: 'grid',
          gridTemplateColumns: 'repeat(2, 1fr)',
          gap: 12,
          maxWidth: 720,
        }}
      >
        <div>
          <label style={labelStyle}>Email *</label>
          <input
            style={inputStyle}
            type="email"
            value={form.email}
            onChange={handleFormChange('email')}
            required
          />
        </div>
        <div>
          <label style={labelStyle}>Full Name *</label>
          <input
            style={inputStyle}
            value={form.fullName}
            onChange={handleFormChange('fullName')}
            required
          />
        </div>
        <div>
          <label style={labelStyle}>Password *</label>
          <input
            style={inputStyle}
            type="password"
            value={form.password}
            onChange={handleFormChange('password')}
            required
          />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 22 }}>
          <input
            id="isSuperAdmin"
            type="checkbox"
            checked={form.isSuperAdmin}
            onChange={handleFormChange('isSuperAdmin')}
          />
          <label htmlFor="isSuperAdmin" style={{ fontSize: 13, fontWeight: 600 }}>
            Super Admin
          </label>
        </div>

        <div style={{ gridColumn: '1 / -1' }}>
          <label style={labelStyle}>Tenant Memberships (ctrl/cmd click to multi-select)</label>
          <select
            multiple
            value={form.tenantIds}
            onChange={handleTenantMultiSelect}
            style={{ ...inputStyle, height: 120 }}
          >
            {tenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name || `Tenant #${t.id}`}
              </option>
            ))}
          </select>
        </div>

        {createError && (
          <div
            role="alert"
            style={{
              gridColumn: '1 / -1',
              background: `${COLORS.error}15`,
              border: `1px solid ${COLORS.error}40`,
              color: COLORS.error,
              borderRadius: 8,
              padding: '10px 12px',
              fontSize: 13,
            }}
          >
            {createError}
          </div>
        )}
        {createOk && (
          <div
            style={{
              gridColumn: '1 / -1',
              background: `${COLORS.success}15`,
              border: `1px solid ${COLORS.success}40`,
              color: COLORS.success,
              borderRadius: 8,
              padding: '10px 12px',
              fontSize: 13,
            }}
          >
            {createOk}
          </div>
        )}

        <div style={{ gridColumn: '1 / -1' }}>
          <button
            type="submit"
            disabled={submitting}
            style={{
              background: COLORS.primary,
              color: '#fff',
              border: 'none',
              borderRadius: 8,
              padding: '10px 16px',
              fontSize: 14,
              fontWeight: 600,
              cursor: submitting ? 'wait' : 'pointer',
            }}
          >
            {submitting ? 'Creating…' : 'Create User'}
          </button>
        </div>
      </form>
    </div>
  );
};

const thStyle = {
  textAlign: 'left',
  padding: '10px 12px',
  fontSize: 12,
  fontWeight: 600,
  color: COLORS.textSecondary,
  textTransform: 'uppercase',
  letterSpacing: 0.3,
};
const tdStyle = { padding: '10px 12px', color: COLORS.textPrimary };

export default UsersList;
