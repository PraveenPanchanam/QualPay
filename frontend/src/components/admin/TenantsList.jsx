import React, { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { COLORS } from '../shared/Colors';
import TenantOnboardingWizard from './TenantOnboardingWizard';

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

const MODULE_DEFS = [
  {
    key: 'time', label: 'Time Management',
    features: [
      { id: 'dashboard', label: 'Dashboard' },
      { id: 'employees', label: 'Employees' },
      { id: 'shifts', label: 'Shifts' },
      { id: 'hours', label: 'Hours (PT)' },
      { id: 'payroll', label: 'Payroll' },
      { id: 'payimpact', label: 'Pay Impact' },
      { id: 'whatif', label: 'What-If' },
      { id: 'leave', label: 'Leave Mgmt' },
      { id: 'reports', label: 'Reports' },
    ],
  },
  {
    key: 'inventory', label: 'Inventory Mgmt',
    features: [
      { id: 'inventory', label: 'Inventory' },
      { id: 'invoice_history', label: 'Invoice History' },
      { id: 'cost_analytics', label: 'Cost Analytics' },
      { id: 'inventory_settings', label: 'Settings' },
    ],
  },
  {
    key: 'settings', label: 'Settings',
    features: [
      { id: 'settings', label: 'Settings' },
    ],
  },
];

const Toggle = ({ checked, onChange }) => (
  <label style={{ position: 'relative', width: 40, height: 22, cursor: 'pointer', flexShrink: 0, display: 'inline-block' }}>
    <input type="checkbox" checked={checked} onChange={onChange} style={{ opacity: 0, width: 0, height: 0 }} />
    <div style={{
      position: 'absolute', inset: 0, borderRadius: 11,
      background: checked ? COLORS.success : '#ccc', transition: 'background 0.2s',
    }}>
      <div style={{
        position: 'absolute', top: 2, left: checked ? 20 : 2,
        width: 18, height: 18, borderRadius: '50%', background: '#fff',
        transition: 'left 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
      }} />
    </div>
  </label>
);

const ModuleConfigModal = ({ tenant, onClose, onSaved }) => {
  const mc = tenant.moduleConfig || {};
  const [modules, setModules] = useState(() => mc.modules || {});
  const [features, setFeatures] = useState(() => mc.features || {});
  const [saving, setSaving] = useState(false);

  const isModOn = (key) => modules[key] !== false;
  const isFeatOn = (id) => features[id] !== false;

  const toggleModule = (key) => setModules((p) => ({ ...p, [key]: !isModOn(key) }));
  const toggleFeature = (id) => setFeatures((p) => ({ ...p, [id]: !isFeatOn(id) }));

  const save = async () => {
    setSaving(true);
    try {
      await api.put(`/admin/tenants/${tenant.id}`, {
        moduleConfig: { modules, features },
      });
      onSaved();
      onClose();
    } catch (err) {
      alert(err.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
    }}>
      <div
        role="dialog"
        aria-label="Module visibility"
        onClick={(e) => e.stopPropagation()}
        style={{
          background: COLORS.surface, borderRadius: 12, padding: 24,
          width: 560, maxWidth: '95vw', maxHeight: '80vh', overflowY: 'auto',
          boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div style={{ fontSize: 18, fontWeight: 700, color: COLORS.primary }}>
            Module Visibility — {tenant.name}
          </div>
          <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: COLORS.textSecondary }}>×</button>
        </div>
        <div style={{ fontSize: 13, color: COLORS.textSecondary, marginBottom: 20 }}>
          Toggle modules and features this tenant can access. Disabled modules are hidden from all users in this tenant.
        </div>
        {MODULE_DEFS.map((mod) => (
          <div key={mod.key} style={{ marginBottom: 20 }}>
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '10px 12px', borderRadius: 8, background: '#F7F9FC',
              marginBottom: 8,
            }}>
              <span style={{ fontSize: 14, fontWeight: 700 }}>{mod.label}</span>
              <Toggle checked={isModOn(mod.key)} onChange={() => toggleModule(mod.key)} />
            </div>
            {isModOn(mod.key) && (
              <div style={{ paddingLeft: 16 }}>
                {mod.features.map((f) => (
                  <div key={f.id} style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '6px 12px', borderRadius: 6,
                    background: isFeatOn(f.id) ? `${COLORS.success}08` : `${COLORS.border}30`,
                    marginBottom: 4,
                  }}>
                    <span style={{ fontSize: 13, color: isFeatOn(f.id) ? COLORS.textPrimary : COLORS.textSecondary }}>
                      {f.label}
                    </span>
                    <Toggle checked={isFeatOn(f.id)} onChange={() => toggleFeature(f.id)} />
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 16 }}>
          <button type="button" onClick={onClose} style={{
            background: 'transparent', border: `1px solid ${COLORS.border}`,
            borderRadius: 8, padding: '10px 16px', fontSize: 13, fontWeight: 600, cursor: 'pointer',
          }}>Cancel</button>
          <button type="button" onClick={save} disabled={saving} style={{
            background: COLORS.primary, color: '#fff', border: 'none',
            borderRadius: 8, padding: '10px 16px', fontSize: 13, fontWeight: 600,
            cursor: saving ? 'wait' : 'pointer', opacity: saving ? 0.6 : 1,
          }}>{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </div>
    </div>
  );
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

  // Wizard owns all create-form state; this screen just tracks the success
  // banner after a successful onboarding returns from the wizard.
  const [createOk, setCreateOk] = useState(null);
  const [showWizard, setShowWizard] = useState(false);
  const [editingTenantId, setEditingTenantId] = useState(null);
  const [configTenant, setConfigTenant] = useState(null);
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

  // (Create flow lives in TenantOnboardingWizard; nothing else needed here.)

  return (
    <div style={{ padding: 24 }}>
      {showWizard && (
        <TenantOnboardingWizard
          mode="onboard"
          onClose={() => setShowWizard(false)}
          onCreated={(res) => {
            setCreateOk(`Onboarded tenant “${res?.tenant?.name || 'new'}”`);
            loadTenants();
          }}
        />
      )}
      {configTenant && (
        <ModuleConfigModal
          tenant={configTenant}
          onClose={() => setConfigTenant(null)}
          onSaved={loadTenants}
        />
      )}
      {editingTenantId && (
        <TenantOnboardingWizard
          mode="edit"
          tenantId={editingTenantId}
          onClose={() => setEditingTenantId(null)}
          onCreated={(res) => {
            setCreateOk(`Saved changes to “${res?.tenant?.name || 'tenant'}”`);
            loadTenants();
          }}
        />
      )}

      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        marginTop: 0, marginBottom: 8,
      }}>
        <h2 style={{ margin: 0 }}>Tenants</h2>
        <button
          type="button"
          onClick={() => setShowWizard(true)}
          style={{
            background: COLORS.primary, color: 'white', border: 'none',
            borderRadius: 8, padding: '10px 16px', fontSize: 14, fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          + Onboard New Tenant
        </button>
      </div>

      {createOk && (
        <div
          style={{
            background: `${COLORS.success}15`,
            border: `1px solid ${COLORS.success}40`,
            color: COLORS.success,
            borderRadius: 8,
            padding: '10px 12px',
            fontSize: 13,
            marginBottom: 12,
          }}
        >
          {createOk}
        </div>
      )}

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
              <th style={thStyle}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td style={tdStyle} colSpan={6}>Loading…</td>
              </tr>
            )}
            {!loading && tenants.length === 0 && (
              <tr>
                <td style={tdStyle} colSpan={6}>No tenants yet.</td>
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
                <td style={tdStyle}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      onClick={() => setEditingTenantId(t.id)}
                      style={{
                        background: 'white',
                        color: COLORS.primary,
                        border: `1px solid ${COLORS.primary}`,
                        borderRadius: 6,
                        padding: '6px 10px',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfigTenant(t)}
                      style={{
                        background: 'white',
                        color: COLORS.accent,
                        border: `1px solid ${COLORS.accent}`,
                        borderRadius: 6,
                        padding: '6px 10px',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      Modules
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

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
