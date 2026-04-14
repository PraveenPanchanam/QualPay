import React, { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { COLORS } from '../shared/Colors';

// Defined business niches. Single source of truth so the create form and the
// inline-edit table column show the same options. The value goes into the DB
// as Tenant.business_type; the label is for display only.
//
// Adding a new niche: append { value, label } here. No backend change needed —
// businessType is a free TEXT column server-side; the constrained list lives
// only in the UI so future niches can be added without a migration.
const NICHES = [
  { value: 'restaurant', label: 'Restaurant' },
  { value: 'cafe', label: 'Café' },
  { value: 'bakery', label: 'Bakery' },
  { value: 'bar', label: 'Bar / Pub' },
  { value: 'fast_food', label: 'Fast Food' },
  { value: 'food_truck', label: 'Food Truck' },
  { value: 'catering', label: 'Catering' },
  { value: 'grocery', label: 'Grocery / Convenience' },
  { value: 'retail', label: 'Retail' },
  { value: 'pharmacy', label: 'Pharmacy' },
  { value: 'clinic', label: 'Clinic / Healthcare' },
  { value: 'salon', label: 'Salon / Barber' },
  { value: 'spa', label: 'Spa / Wellness' },
  { value: 'gym', label: 'Gym / Fitness' },
  { value: 'hotel', label: 'Hotel / Hospitality' },
  { value: 'professional_services', label: 'Professional Services' },
  { value: 'construction', label: 'Construction / Trades' },
  { value: 'automotive', label: 'Automotive' },
  { value: 'cleaning_services', label: 'Cleaning Services' },
  { value: 'education', label: 'Education / Tutoring' },
  { value: 'nonprofit', label: 'Nonprofit' },
  { value: 'other', label: 'Other' },
];

const nicheLabel = (value) => {
  const match = NICHES.find((n) => n.value === value);
  return match ? match.label : value || '—';
};

/**
 * Super-admin Tenants admin screen.
 *   GET  /api/admin/tenants            → list
 *   POST /api/admin/tenants            → create (optionally with owner)
 *   PUT  /api/admin/tenants/:id        → edit (name, niche, currency, tz, status)
 */
const TenantsList = () => {
  const [tenants, setTenants] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);

  const [form, setForm] = useState({
    name: '',
    businessType: '',
    currency: '',
    timezone: '',
    ownerEmail: '',
    ownerPassword: '',
    ownerFullName: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [createError, setCreateError] = useState(null);
  const [createOk, setCreateOk] = useState(null);
  // { tenantId: errorMessage } — surfaced inline next to the row that failed
  const [rowErrors, setRowErrors] = useState({});

  const loadTenants = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await api.get('/admin/tenants');
      setTenants(Array.isArray(data) ? data : []);
    } catch (err) {
      setLoadError(err?.message || 'Failed to load tenants');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTenants();
  }, []);

  // PATCH a single field on a tenant. Used by the inline niche dropdown.
  const updateTenantField = async (tenant, field, value) => {
    setRowErrors((prev) => ({ ...prev, [tenant.id]: null }));
    // Optimistic update so the dropdown reflects the change immediately.
    setTenants((prev) =>
      prev.map((t) => (t.id === tenant.id ? { ...t, [field]: value } : t))
    );
    try {
      await api.put(`/admin/tenants/${tenant.id}`, { [field]: value });
      // Authoritative refetch in case PATCH triggered any side effects.
      await loadTenants();
    } catch (err) {
      setRowErrors((prev) => ({
        ...prev,
        [tenant.id]: err?.message || 'Failed to update tenant',
      }));
      // Roll back the optimistic update by re-fetching.
      await loadTenants();
    }
  };

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setCreateError(null);
    setCreateOk(null);
    if (!form.name.trim()) {
      setCreateError('Name is required');
      return;
    }
    setSubmitting(true);
    try {
      const payload = { name: form.name.trim() };
      if (form.businessType.trim()) payload.businessType = form.businessType.trim();
      if (form.currency.trim()) payload.currency = form.currency.trim();
      if (form.timezone.trim()) payload.timezone = form.timezone.trim();
      if (form.ownerEmail.trim()) payload.ownerEmail = form.ownerEmail.trim();
      if (form.ownerPassword) payload.ownerPassword = form.ownerPassword;
      if (form.ownerFullName.trim()) payload.ownerFullName = form.ownerFullName.trim();

      const res = await api.post('/admin/tenants', payload);
      setCreateOk(`Created tenant “${res?.tenant?.name || form.name}”`);
      setForm({
        name: '',
        businessType: '',
        currency: '',
        timezone: '',
        ownerEmail: '',
        ownerPassword: '',
        ownerFullName: '',
      });
      await loadTenants();
    } catch (err) {
      setCreateError(err?.message || 'Failed to create tenant');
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
      <h2 style={{ marginTop: 0 }}>Tenants</h2>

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
          overflow: 'hidden',
          marginBottom: 24,
        }}
      >
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ background: '#F7F9FC' }}>
              <th style={thStyle}>Name</th>
              <th style={thStyle}>Niche</th>
              <th style={thStyle}>Schema</th>
              <th style={thStyle}>Status</th>
              <th style={thStyle}>Created</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td style={tdStyle} colSpan={5}>Loading…</td>
              </tr>
            )}
            {!loading && tenants.length === 0 && (
              <tr>
                <td style={tdStyle} colSpan={5}>No tenants yet.</td>
              </tr>
            )}
            {tenants.map((t) => (
              <tr key={t.id} style={{ borderTop: `1px solid ${COLORS.border}`, verticalAlign: 'top' }}>
                <td style={tdStyle}>{t.name}</td>
                <td style={tdStyle}>
                  {/* Inline niche editor — change persists immediately via PUT */}
                  <select
                    value={t.businessType || ''}
                    onChange={(e) => updateTenantField(t, 'businessType', e.target.value)}
                    style={{
                      padding: '6px 8px',
                      border: `1px solid ${COLORS.border}`,
                      borderRadius: 6,
                      fontSize: 13,
                      background: '#fff',
                      minWidth: 180,
                    }}
                  >
                    <option value="">— Choose niche —</option>
                    {NICHES.map((n) => (
                      <option key={n.value} value={n.value}>{n.label}</option>
                    ))}
                  </select>
                  {rowErrors[t.id] && (
                    <div style={{ color: COLORS.error, fontSize: 12, marginTop: 4 }}>
                      {rowErrors[t.id]}
                    </div>
                  )}
                </td>
                <td style={tdStyle}><code>{t.schemaName}</code></td>
                <td style={tdStyle}>
                  {/* Inline status editor — same pattern */}
                  <select
                    value={t.status || 'active'}
                    onChange={(e) => updateTenantField(t, 'status', e.target.value)}
                    style={{
                      padding: '6px 8px',
                      border: `1px solid ${COLORS.border}`,
                      borderRadius: 6,
                      fontSize: 13,
                      background: '#fff',
                    }}
                  >
                    <option value="active">active</option>
                    <option value="suspended">suspended</option>
                  </select>
                </td>
                <td style={tdStyle}>
                  {t.createdAt ? new Date(t.createdAt).toLocaleDateString() : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 style={{ marginTop: 32 }}>Create Tenant</h3>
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
          <label style={labelStyle}>Name *</label>
          <input style={inputStyle} value={form.name} onChange={handleChange('name')} required />
        </div>
        <div>
          <label style={labelStyle}>Niche</label>
          <select
            style={inputStyle}
            value={form.businessType}
            onChange={handleChange('businessType')}
          >
            <option value="">— Choose niche —</option>
            {NICHES.map((n) => (
              <option key={n.value} value={n.value}>{n.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label style={labelStyle}>Currency</label>
          <input
            style={inputStyle}
            value={form.currency}
            onChange={handleChange('currency')}
            placeholder="USD"
          />
        </div>
        <div>
          <label style={labelStyle}>Timezone</label>
          <input
            style={inputStyle}
            value={form.timezone}
            onChange={handleChange('timezone')}
            placeholder="America/New_York"
          />
        </div>

        <div style={{ gridColumn: '1 / -1', marginTop: 8, color: COLORS.textSecondary, fontSize: 12, fontWeight: 600 }}>
          Optional initial owner
        </div>
        <div>
          <label style={labelStyle}>Owner Email</label>
          <input
            style={inputStyle}
            type="email"
            value={form.ownerEmail}
            onChange={handleChange('ownerEmail')}
          />
        </div>
        <div>
          <label style={labelStyle}>Owner Full Name</label>
          <input
            style={inputStyle}
            value={form.ownerFullName}
            onChange={handleChange('ownerFullName')}
          />
        </div>
        <div>
          <label style={labelStyle}>Owner Password</label>
          <input
            style={inputStyle}
            type="password"
            value={form.ownerPassword}
            onChange={handleChange('ownerPassword')}
          />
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
            {submitting ? 'Creating…' : 'Create Tenant'}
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

export default TenantsList;
