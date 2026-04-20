import React, { useMemo, useState } from 'react';
import { api } from '../../api/client';
import { COLORS } from '../shared/Colors';
import OperatingHoursEditor from '../shared/OperatingHoursEditor';

/**
 * Multi-step tenant onboarding wizard (super admin only).
 *
 * Steps:
 *   1. Basics: name, niche, currency, timezone
 *   2. Operating hours: per-day schedule (niche defaults pre-seeded)
 *   3. Departments: niche defaults, editable
 *   4. Initial owner: email + name + password, or skip
 *   5. Review & create
 *
 * All steps hold state in this component; nothing is persisted until
 * step 5 fires POST /api/admin/tenants. This means the user can back
 * through steps freely without leaving partial tenants in the DB.
 */

// Keep NICHES in sync with frontend/src/components/admin/TenantsList.jsx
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

const nicheLabel = (v) => (NICHES.find((n) => n.value === v) || {}).label || v || '—';

// Mirror of backend/src/constants/nicheOperatingHours.js for pre-filling
// Steps 2 and 3 without a round-trip. The backend still owns the canonical
// defaults and will use its own copy on POST if we don't send overrides.
const HOURS_DEFAULTS = {
  _generic: {
    mon: { open: '09:00', close: '18:00' }, tue: { open: '09:00', close: '18:00' },
    wed: { open: '09:00', close: '18:00' }, thu: { open: '09:00', close: '18:00' },
    fri: { open: '09:00', close: '18:00' }, sat: { closed: true }, sun: { closed: true },
  },
  restaurant: {
    mon: { open: '11:00', close: '22:00' }, tue: { open: '11:00', close: '22:00' },
    wed: { open: '11:00', close: '22:00' }, thu: { open: '11:00', close: '22:00' },
    fri: { open: '11:00', close: '23:00' }, sat: { open: '11:00', close: '23:00' },
    sun: { open: '11:00', close: '21:00' },
  },
  cafe: {
    mon: { open: '07:00', close: '19:00' }, tue: { open: '07:00', close: '19:00' },
    wed: { open: '07:00', close: '19:00' }, thu: { open: '07:00', close: '19:00' },
    fri: { open: '07:00', close: '19:00' }, sat: { open: '08:00', close: '19:00' },
    sun: { open: '08:00', close: '17:00' },
  },
  retail: {
    mon: { open: '10:00', close: '21:00' }, tue: { open: '10:00', close: '21:00' },
    wed: { open: '10:00', close: '21:00' }, thu: { open: '10:00', close: '21:00' },
    fri: { open: '10:00', close: '21:00' }, sat: { open: '10:00', close: '21:00' },
    sun: { open: '11:00', close: '18:00' },
  },
  hotel: {
    mon: { open: '00:00', close: '23:59' }, tue: { open: '00:00', close: '23:59' },
    wed: { open: '00:00', close: '23:59' }, thu: { open: '00:00', close: '23:59' },
    fri: { open: '00:00', close: '23:59' }, sat: { open: '00:00', close: '23:59' },
    sun: { open: '00:00', close: '23:59' },
  },
};

const DEPT_DEFAULTS = {
  _generic: [],
  restaurant: ['Kitchen / Back-of-House', 'Front-of-House', 'Bar', 'Hosting', 'Bussing & Cleaning', 'Management'],
  cafe: ['Bar / Espresso', 'Front Counter', 'Kitchen / Pastry', 'Cleaning', 'Management'],
  bakery: ['Production / Bake', 'Decorating', 'Front Counter', 'Packaging', 'Management'],
  bar: ['Bartending', 'Servers', 'Security', 'Bar Back', 'Cleaning', 'Management'],
  fast_food: ['Cooks / Grill', 'Cashiers / Counter', 'Drive-Thru', 'Cleaning', 'Management'],
  food_truck: ['Cooks', 'Service Window', 'Prep', 'Cleaning', 'Management'],
  catering: ['Kitchen', 'Event Service', 'Logistics / Delivery', 'Sales', 'Management'],
  grocery: ['Cashiers', 'Stocking / Inventory', 'Produce', 'Deli / Hot Foods', 'Cleaning', 'Management'],
  retail: ['Storefront / Sales Floor', 'Cashiers', 'Stockroom / Inventory', 'Visual Merchandising', 'Receiving', 'Management'],
  pharmacy: ['Pharmacist', 'Pharmacy Tech', 'Front Store / Cashier', 'Inventory', 'Management'],
  clinic: ['Clinical Staff', 'Front Desk / Reception', 'Billing / Insurance', 'Lab', 'Management'],
  salon: ['Stylists / Barbers', 'Reception', 'Shampoo / Assistant', 'Cleaning', 'Management'],
  spa: ['Therapists', 'Reception', 'Cleaning', 'Retail / Products', 'Management'],
  gym: ['Trainers / Coaches', 'Front Desk', 'Cleaning / Maintenance', 'Group Classes', 'Sales', 'Management'],
  hotel: ['Front Desk', 'Housekeeping', 'Maintenance', 'Food & Beverage', 'Concierge', 'Management'],
  professional_services: ['Operations', 'Client Services', 'Sales / Business Dev', 'Admin', 'Management'],
  construction: ['Field Crew', 'Foremen', 'Estimating / Office', 'Equipment / Yard', 'Management'],
  automotive: ['Technicians', 'Service Advisors', 'Parts', 'Detailing', 'Management'],
  cleaning_services: ['Field Crew', 'Dispatch', 'Quality / Inspection', 'Office', 'Management'],
  education: ['Instructors', 'Admin / Reception', 'Curriculum', 'Management'],
  nonprofit: ['Programs', 'Development / Fundraising', 'Admin', 'Volunteers', 'Management'],
  other: [],
};

function defaultHoursFor(niche) {
  return structuredClone(HOURS_DEFAULTS[niche] || HOURS_DEFAULTS._generic);
}
function defaultDepartmentsFor(niche) {
  return [...(DEPT_DEFAULTS[niche] || DEPT_DEFAULTS._generic)];
}
function dayLabel(v) {
  if (!v) return '—';
  if (v.closed) return 'Closed';
  if (v.open === '00:00' && v.close === '23:59') return '24 hours';
  return `${v.open} – ${v.close}`;
}

const STEP_TITLES_ONBOARD = [
  'Basics',
  'Operating Hours',
  'Departments',
  'Initial Owner',
  'Review',
];
const STEP_TITLES_EDIT = [
  'Basics',
  'Operating Hours',
  'Departments',
  'Members',
  'Review',
];

const TenantOnboardingWizard = ({
  onClose,
  onCreated,
  // Edit mode: pass mode='edit' + tenantId. Onboarding is the default.
  mode = 'onboard',
  tenantId = null,
}) => {
  const isEdit = mode === 'edit';
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(isEdit); // show spinner while we GET existing tenant

  const [basics, setBasics] = useState({
    name: '',
    businessType: '',
    currency: 'USD',
    timezone: 'UTC',
  });

  const [operatingHours, setOperatingHours] = useState(defaultHoursFor(''));
  const [departments, setDepartments] = useState(defaultDepartmentsFor(''));
  const [owner, setOwner] = useState({
    provideOwner: false,
    email: '',
    fullName: '',
    password: '',
  });
  const [members, setMembers] = useState([]); // for edit mode
  const [newDept, setNewDept] = useState('');

  // Load existing tenant on mount in edit mode.
  React.useEffect(() => {
    if (!isEdit || !tenantId) return;
    let cancelled = false;
    (async () => {
      try {
        const t = await api.get(`/admin/tenants/${tenantId}`);
        if (cancelled) return;
        setBasics({
          name: t.name || '',
          businessType: t.businessType || '',
          currency: t.currency || 'USD',
          timezone: t.timezone || 'UTC',
        });
        if (t.operatingHours) setOperatingHours(t.operatingHours);
        if (Array.isArray(t.departments)) setDepartments(t.departments);
        setMembers(Array.isArray(t.members) ? t.members : []);
      } catch (err) {
        if (!cancelled) setError(err?.message || 'Failed to load tenant');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [isEdit, tenantId]);

  // In onboarding mode, changing the niche pre-seeds hours and departments
  // from that niche's defaults. In edit mode we do NOT auto-overwrite the
  // user's existing customizations — they can use the Reset buttons if they
  // want the niche defaults back.
  const onNicheChange = (niche) => {
    setBasics((b) => ({ ...b, businessType: niche }));
    if (!isEdit) {
      setOperatingHours(defaultHoursFor(niche));
      setDepartments(defaultDepartmentsFor(niche));
    }
  };

  const validateStep = () => {
    if (step === 0) {
      if (!basics.name.trim()) return 'Tenant name is required';
      if (!basics.businessType) return 'Please pick a niche';
    }
    if (step === 3 && owner.provideOwner) {
      if (!owner.email.trim()) return 'Owner email is required';
      if (!owner.fullName.trim()) return 'Owner full name is required';
      if (!owner.password) return 'Owner password is required';
      if (owner.password.length > 72) return 'Password must be 72 bytes or fewer (bcrypt limit)';
    }
    return null;
  };

  const next = () => {
    const err = validateStep();
    if (err) { setError(err); return; }
    setError(null);
    setStep((s) => Math.min(4, s + 1));
  };
  const prev = () => {
    setError(null);
    setStep((s) => Math.max(0, s - 1));
  };

  const submit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      if (isEdit) {
        // Two PUTs in sequence: basics on the Tenant registry row, then
        // hours+departments inside the tenant's schema. Not atomic across
        // both, but each is atomic on its own — if the second fails the
        // caller sees the error and can retry without corrupting state.
        await api.put(`/admin/tenants/${tenantId}`, {
          name: basics.name.trim(),
          businessType: basics.businessType,
          currency: basics.currency || 'USD',
          timezone: basics.timezone || 'UTC',
        });
        await api.put(`/admin/tenants/${tenantId}/settings`, {
          operatingHours,
          departments: departments.filter((d) => d.trim().length > 0),
        });
        onCreated && onCreated({ tenant: { id: tenantId, name: basics.name } });
        onClose && onClose();
        return;
      }

      const payload = {
        name: basics.name.trim(),
        businessType: basics.businessType,
        currency: basics.currency || 'USD',
        timezone: basics.timezone || 'UTC',
        operatingHours,
        departments: departments.filter((d) => d.trim().length > 0),
      };
      if (owner.provideOwner) {
        payload.ownerEmail = owner.email.trim();
        payload.ownerPassword = owner.password;
        payload.ownerFullName = owner.fullName.trim();
      }
      const res = await api.post('/admin/tenants', payload);
      onCreated && onCreated(res);
      onClose && onClose();
    } catch (err) {
      setError(err?.message || (isEdit ? 'Failed to save tenant' : 'Failed to create tenant'));
    } finally {
      setSubmitting(false);
    }
  };

  const addDepartment = () => {
    const v = newDept.trim();
    if (!v) return;
    if (departments.includes(v)) { setNewDept(''); return; }
    setDepartments([...departments, v]);
    setNewDept('');
  };
  const removeDepartment = (i) => {
    const next = departments.slice();
    next.splice(i, 1);
    setDepartments(next);
  };

  return (
    <div style={backdrop} onClick={onClose}>
      <div
        style={modal}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Tenant onboarding wizard"
      >
        <header style={modalHeader}>
          <h2 style={{ margin: 0, fontSize: 18 }}>
            {isEdit ? `Edit Tenant${basics.name ? `: ${basics.name}` : ''}` : 'Onboard New Tenant'}
          </h2>
          <button type="button" onClick={onClose} style={closeBtn} aria-label="Close">×</button>
        </header>

        <StepTabs step={step} isEdit={isEdit} />

        <section style={{ padding: 20, overflow: 'auto', flex: 1 }}>
          {error && (
            <div role="alert" style={errorBanner}>{error}</div>
          )}
          {loading && (
            <div style={{ color: COLORS.textSecondary, fontSize: 13 }}>Loading tenant…</div>
          )}

          {!loading && step === 0 && (
            <Step1Basics basics={basics} setBasics={setBasics} onNicheChange={onNicheChange} />
          )}

          {!loading && step === 1 && (
            <Step2Hours value={operatingHours} onChange={setOperatingHours} niche={basics.businessType} />
          )}

          {!loading && step === 2 && (
            <Step3Departments
              departments={departments}
              setDepartments={setDepartments}
              newDept={newDept}
              setNewDept={setNewDept}
              addDepartment={addDepartment}
              removeDepartment={removeDepartment}
            />
          )}

          {!loading && step === 3 && !isEdit && (
            <Step4Owner owner={owner} setOwner={setOwner} />
          )}
          {!loading && step === 3 && isEdit && (
            <Step4Members members={members} />
          )}

          {!loading && step === 4 && (
            <Step5Review
              basics={basics}
              operatingHours={operatingHours}
              departments={departments}
              owner={owner}
              members={members}
              isEdit={isEdit}
            />
          )}
        </section>

        <footer style={modalFooter}>
          <button type="button" onClick={onClose} style={ghostBtn} disabled={submitting}>
            Cancel
          </button>
          <div style={{ flex: 1 }} />
          {step > 0 && (
            <button type="button" onClick={prev} style={ghostBtn} disabled={submitting}>
              Back
            </button>
          )}
          {step < 4 && (
            <button type="button" onClick={next} style={primaryBtn}>
              Next
            </button>
          )}
          {step === 4 && (
            <button
              type="button"
              onClick={submit}
              style={primaryBtn}
              disabled={submitting}
            >
              {submitting
                ? (isEdit ? 'Saving…' : 'Creating…')
                : (isEdit ? 'Save Changes' : 'Create Tenant')}
            </button>
          )}
        </footer>
      </div>
    </div>
  );
};

// ─── Sub-components ──────────────────────────────────────────────────

const StepTabs = ({ step, isEdit }) => {
  const titles = isEdit ? STEP_TITLES_EDIT : STEP_TITLES_ONBOARD;
  return (
    <div style={{
      display: 'flex',
      borderBottom: `1px solid ${COLORS.border}`,
      background: '#F7F9FC',
    }}>
      {titles.map((t, i) => (
        <div key={t} style={{
          flex: 1,
          padding: '10px 12px',
          fontSize: 12,
          fontWeight: 600,
          color: i === step ? COLORS.primary : COLORS.textSecondary,
          borderBottom: i === step ? `2px solid ${COLORS.primary}` : '2px solid transparent',
          textAlign: 'center',
        }}>
          {i + 1}. {t}
        </div>
      ))}
    </div>
  );
};

const Step1Basics = ({ basics, setBasics, onNicheChange }) => (
  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
    <div>
      <label style={labelStyle}>Tenant Name *</label>
      <input
        style={inputStyle}
        value={basics.name}
        onChange={(e) => setBasics({ ...basics, name: e.target.value })}
        placeholder="e.g. Acme Cafe"
      />
    </div>
    <div>
      <label style={labelStyle}>Niche *</label>
      <select
        style={inputStyle}
        value={basics.businessType}
        onChange={(e) => onNicheChange(e.target.value)}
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
        value={basics.currency}
        onChange={(e) => setBasics({ ...basics, currency: e.target.value })}
        placeholder="USD"
      />
    </div>
    <div>
      <label style={labelStyle}>Timezone</label>
      <input
        style={inputStyle}
        value={basics.timezone}
        onChange={(e) => setBasics({ ...basics, timezone: e.target.value })}
        placeholder="America/New_York"
      />
    </div>
    <div style={{ gridColumn: '1 / -1', color: COLORS.textSecondary, fontSize: 12 }}>
      Picking a niche pre-fills sensible operating hours and departments on the
      next steps. You can edit anything before creating.
    </div>
  </div>
);

const Step2Hours = ({ value, onChange, niche }) => (
  <div>
    <p style={helpText}>
      Operating hours for the tenant. Pre-filled from the <b>{nicheLabel(niche)}</b>{' '}
      niche defaults — edit freely. Times are 24-hour in the tenant's timezone.
    </p>
    <OperatingHoursEditor value={value} onChange={onChange} />
  </div>
);

const Step3Departments = ({
  departments, setDepartments, newDept, setNewDept,
  addDepartment, removeDepartment,
}) => (
  <div>
    <p style={helpText}>
      Departments seeded for this tenant. Owners can edit this list later too.
    </p>
    <div style={{
      display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12,
    }}>
      {departments.map((d, i) => (
        <div key={i} style={chipStyle}>
          <input
            style={chipInput}
            value={d}
            onChange={(e) => {
              const next = departments.slice();
              next[i] = e.target.value;
              setDepartments(next);
            }}
          />
          <button
            type="button"
            onClick={() => removeDepartment(i)}
            style={chipRemove}
            aria-label={`Remove ${d}`}
          >
            ×
          </button>
        </div>
      ))}
    </div>
    <div style={{ display: 'flex', gap: 8 }}>
      <input
        style={{ ...inputStyle, flex: 1 }}
        placeholder="Add department…"
        value={newDept}
        onChange={(e) => setNewDept(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); addDepartment(); }
        }}
      />
      <button type="button" onClick={addDepartment} style={primaryBtn}>Add</button>
    </div>
  </div>
);

const Step4Owner = ({ owner, setOwner }) => (
  <div>
    <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
      <input
        type="checkbox"
        checked={owner.provideOwner}
        onChange={(e) => setOwner({ ...owner, provideOwner: e.target.checked })}
      />
      <span style={{ fontSize: 14, fontWeight: 600 }}>
        Create an initial owner for this tenant
      </span>
    </label>
    {!owner.provideOwner && (
      <div style={helpText}>
        You can invite an owner later from the Users page — the tenant will exist
        without one for now.
      </div>
    )}
    {owner.provideOwner && (
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div>
          <label style={labelStyle}>Owner Email *</label>
          <input
            style={inputStyle}
            type="email"
            value={owner.email}
            onChange={(e) => setOwner({ ...owner, email: e.target.value })}
          />
        </div>
        <div>
          <label style={labelStyle}>Owner Full Name *</label>
          <input
            style={inputStyle}
            value={owner.fullName}
            onChange={(e) => setOwner({ ...owner, fullName: e.target.value })}
          />
        </div>
        <div style={{ gridColumn: '1 / -1' }}>
          <label style={labelStyle}>Password *</label>
          <input
            style={inputStyle}
            type="password"
            value={owner.password}
            onChange={(e) => setOwner({ ...owner, password: e.target.value })}
            placeholder="Min 1 char, max 72 bytes"
          />
          <div style={{ fontSize: 12, color: COLORS.textSecondary, marginTop: 4 }}>
            The owner can change this after their first login.
          </div>
        </div>
      </div>
    )}
  </div>
);

// Edit-mode members step: read-only list of who currently has access to
// this tenant. Add/remove memberships still happens on the Users admin
// screen; this step just confirms what's there.
const Step4Members = ({ members }) => (
  <div>
    <p style={helpText}>
      Users who currently have a membership for this tenant. Add or remove
      memberships from the <strong>Users</strong> page.
    </p>
    {members.length === 0 ? (
      <div style={{ fontSize: 13, color: COLORS.textSecondary }}>
        No members yet.
      </div>
    ) : (
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
        <thead>
          <tr style={{ background: '#F7F9FC' }}>
            <th style={{ textAlign: 'left', padding: '8px 10px' }}>Email</th>
            <th style={{ textAlign: 'left', padding: '8px 10px' }}>Name</th>
            <th style={{ textAlign: 'left', padding: '8px 10px' }}>Super?</th>
            <th style={{ textAlign: 'left', padding: '8px 10px' }}>Since</th>
          </tr>
        </thead>
        <tbody>
          {members.map((m) => (
            <tr key={m.membershipId} style={{ borderTop: `1px solid ${COLORS.border}` }}>
              <td style={{ padding: '8px 10px' }}>{m.user?.email || '—'}</td>
              <td style={{ padding: '8px 10px' }}>{m.user?.fullName || '—'}</td>
              <td style={{ padding: '8px 10px' }}>{m.user?.isSuperAdmin ? 'Yes' : ''}</td>
              <td style={{ padding: '8px 10px' }}>
                {m.createdAt ? new Date(m.createdAt).toLocaleDateString() : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    )}
  </div>
);

const Step5Review = ({ basics, operatingHours, departments, owner, members, isEdit }) => {
  const dayRows = [
    ['mon', 'Monday'], ['tue', 'Tuesday'], ['wed', 'Wednesday'], ['thu', 'Thursday'],
    ['fri', 'Friday'], ['sat', 'Saturday'], ['sun', 'Sunday'],
  ];
  return (
    <div>
      <h3 style={{ marginTop: 0, fontSize: 14 }}>Review</h3>
      <div style={reviewSection}>
        <div style={reviewLabel}>Basics</div>
        <div style={reviewBody}>
          <strong>{basics.name || '—'}</strong><br />
          Niche: {nicheLabel(basics.businessType)}<br />
          Currency: {basics.currency || '—'} · Timezone: {basics.timezone || '—'}
        </div>
      </div>
      <div style={reviewSection}>
        <div style={reviewLabel}>Operating Hours</div>
        <div style={reviewBody}>
          {dayRows.map(([k, lbl]) => (
            <div key={k} style={{ fontSize: 13 }}>
              <b style={{ display: 'inline-block', width: 90 }}>{lbl}</b>
              {dayLabel(operatingHours[k])}
            </div>
          ))}
        </div>
      </div>
      <div style={reviewSection}>
        <div style={reviewLabel}>Departments ({departments.length})</div>
        <div style={reviewBody}>
          {departments.length === 0 && <em>No departments seeded.</em>}
          {departments.join(', ')}
        </div>
      </div>
      <div style={reviewSection}>
        <div style={reviewLabel}>{isEdit ? `Members (${(members || []).length})` : 'Initial Owner'}</div>
        <div style={reviewBody}>
          {isEdit ? (
            (members || []).length === 0
              ? <em>No members.</em>
              : (members || []).map((m) => m.user?.email || 'unknown').join(', ')
          ) : (
            !owner.provideOwner
              ? <em>None — will be added later.</em>
              : <><strong>{owner.fullName}</strong> ({owner.email})</>
          )}
        </div>
      </div>
    </div>
  );
};

// ─── Styles ──────────────────────────────────────────────────────────

const backdrop = {
  position: 'fixed', inset: 0,
  background: 'rgba(15, 23, 42, 0.55)',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  zIndex: 1000,
  padding: 20,
};
const modal = {
  background: 'white',
  borderRadius: 10,
  maxWidth: 780,
  width: '100%',
  maxHeight: '90vh',
  display: 'flex',
  flexDirection: 'column',
  boxShadow: '0 20px 60px rgba(0,0,0,0.25)',
};
const modalHeader = {
  padding: '14px 20px',
  borderBottom: `1px solid ${COLORS.border}`,
  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
};
const modalFooter = {
  padding: '12px 20px',
  borderTop: `1px solid ${COLORS.border}`,
  display: 'flex', alignItems: 'center', gap: 8,
};
const closeBtn = {
  background: 'transparent', border: 'none', fontSize: 24, cursor: 'pointer',
  color: COLORS.textSecondary, lineHeight: 1,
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
  display: 'block', fontSize: 12, fontWeight: 600,
  color: COLORS.textSecondary, marginBottom: 4,
};
const helpText = {
  color: COLORS.textSecondary, fontSize: 13, marginTop: 0, marginBottom: 12,
};
const primaryBtn = {
  background: COLORS.primary, color: 'white', border: 'none',
  borderRadius: 6, padding: '8px 14px', fontSize: 13, fontWeight: 600,
  cursor: 'pointer',
};
const ghostBtn = {
  background: 'white', color: COLORS.textPrimary,
  border: `1px solid ${COLORS.border}`,
  borderRadius: 6, padding: '8px 14px', fontSize: 13, fontWeight: 600,
  cursor: 'pointer',
};
const errorBanner = {
  background: `${COLORS.error}15`, border: `1px solid ${COLORS.error}40`,
  color: COLORS.error, borderRadius: 8, padding: '10px 12px',
  fontSize: 13, marginBottom: 12,
};
const chipStyle = {
  display: 'inline-flex', alignItems: 'center',
  background: '#F1F5F9', border: `1px solid ${COLORS.border}`,
  borderRadius: 6, padding: '2px 4px 2px 8px', gap: 4, fontSize: 13,
};
const chipInput = {
  border: 'none', background: 'transparent', outline: 'none',
  fontSize: 13, width: 'auto', minWidth: 60,
};
const chipRemove = {
  background: 'transparent', border: 'none', cursor: 'pointer',
  color: COLORS.textSecondary, fontSize: 16, padding: '0 4px',
};
const reviewSection = { marginBottom: 12 };
const reviewLabel = {
  fontSize: 11, fontWeight: 700, color: COLORS.textSecondary,
  textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 4,
};
const reviewBody = {
  background: '#F7F9FC', border: `1px solid ${COLORS.border}`,
  borderRadius: 6, padding: '10px 12px', fontSize: 13, color: COLORS.textPrimary,
};

export default TenantOnboardingWizard;
