import React, { useState, useEffect } from 'react';

// ─── Re-export existing shared components ───
export { COLORS, PIE_COLORS } from './Colors';
export { COLORS as Colors } from './Colors'; // alias for convenience
export { default as Card } from './Card';
export { default as Badge } from './Badge';
export { default as Button } from './Button';
export { default as Icon } from './Icon';
export { default as StatCard } from './StatCard';
export { default as Table } from './Table';
export { default as PageHeader } from './PageHeader';

// ─── Re-export helpers ───
export {
  PAY_FREQUENCIES,
  MONTHS,
  toMonthly,
  freqSuffix,
  freqLabel,
  parseShiftTime,
  parseTimeRange,
  shiftsOverlap,
} from './helpers';

// ─── Re-export constants ───
export {
  SHIFT_TEMPLATES,
  WEEK_DAYS,
  SHIFT_COLORS,
  generateTimeEntries,
} from './constants';

// ─── Imports needed by new components below ───
import { COLORS } from './Colors';
import Card from './Card';
import Button from './Button';
import { PAY_FREQUENCIES, MONTHS, toMonthly, freqLabel, freqSuffix } from './helpers';
import { api } from '../../api/client';

// ─── FORM FIELD COMPONENT ───
export const FormField = ({ label, value, onChange, type = 'text', options, disabled, half }) => (
  <div
    style={{
      marginBottom: 14,
      flex: half ? 1 : undefined,
      minWidth: half ? 0 : undefined,
    }}
  >
    <label
      style={{
        fontSize: 12,
        fontWeight: 600,
        color: COLORS.textSecondary,
        display: 'block',
        marginBottom: 4,
      }}
    >
      {label}
    </label>
    {options ? (
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        style={{
          width: '100%',
          padding: '10px 12px',
          border: `1.5px solid ${COLORS.border}`,
          borderRadius: 8,
          fontSize: 14,
          boxSizing: 'border-box',
          background: disabled ? '#f5f5f5' : '#fff',
        }}
      >
        {options.map((o) => (
          <option
            key={typeof o === 'string' ? o : o.value}
            value={typeof o === 'string' ? o : o.value}
          >
            {typeof o === 'string' ? o : o.label}
          </option>
        ))}
      </select>
    ) : type === 'checkbox' ? (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 0' }}>
        <input
          type="checkbox"
          checked={!!value}
          onChange={(e) => onChange(e.target.checked)}
          style={{ width: 18, height: 18, cursor: 'pointer' }}
        />
        <span style={{ fontSize: 14, color: COLORS.textPrimary }}>{value ? 'Yes' : 'No'}</span>
      </div>
    ) : (
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(type === 'number' ? +e.target.value : e.target.value)}
        disabled={disabled}
        style={{
          width: '100%',
          padding: '10px 12px',
          border: `1.5px solid ${COLORS.border}`,
          borderRadius: 8,
          fontSize: 14,
          boxSizing: 'border-box',
          background: disabled ? '#f5f5f5' : '#fff',
        }}
      />
    )}
  </div>
);

// ─── DELETE CONFIRMATION MODAL ───
export const DeleteConfirm = ({ employee, onConfirm, onCancel }) => (
  <div
    style={{
      position: 'fixed',
      inset: 0,
      background: 'rgba(0,0,0,0.4)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000,
    }}
  >
    <Card style={{ maxWidth: 420, width: '100%', textAlign: 'center' }}>
      <div style={{ fontSize: 48, marginBottom: 12 }}>{'\u26A0'}</div>
      <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>Delete Employee?</div>
      <div style={{ color: COLORS.textSecondary, fontSize: 14, marginBottom: 24 }}>
        Are you sure you want to remove <strong>{employee.name}</strong> ({employee.designation})?
        This action cannot be undone.
      </div>
      <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="danger" onClick={onConfirm}>
          Delete
        </Button>
      </div>
    </Card>
  </div>
);

// ─── EMPLOYEE FORM (Add / Edit) ───
export const EmployeeForm = ({ employee, onSave, onCancel, isNew }) => {
  const [form, setForm] = useState({ ...employee });
  const [roles, setRoles] = useState([]);
  // Departments come from the tenant's niche-driven list (seeded on provision,
  // editable from Settings). Fallback to whatever the employee currently has
  // plus a keep-existing-free-text option so legacy values don't get lost.
  const [departments, setDepartments] = useState([]);

  useEffect(() => {
    api.get('/roles').then(setRoles).catch(() => {});
    api.get('/settings/departments')
      .then((r) => setDepartments(Array.isArray(r?.departments) ? r.departments : []))
      .catch(() => setDepartments([]));
  }, []);

  const set = (key, val) => {
    const updated = { ...form, [key]: val };
    // Auto-sync type/schedule/frequency/trackHours based on employment type
    if (key === 'type') {
      if (val === 'Part Time') {
        updated.schedule = 'Part Time';
        updated.frequency = 'hourly';
        updated.trackHours = true;
      } else {
        updated.schedule = 'Full Time';
        updated.frequency = 'monthly';
        updated.trackHours = false;
      }
    }
    setForm(updated);
  };

  return (
    <Card style={{ border: `2px solid ${COLORS.primary}30`, marginBottom: 20 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 20,
        }}
      >
        <div style={{ fontSize: 18, fontWeight: 700, color: COLORS.primary }}>
          {isNew ? 'Add New Employee' : `Edit \u2014 ${employee.name}`}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={() => onSave(form)}>
            {isNew ? 'Add Employee' : 'Save Changes'}
          </Button>
        </div>
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 0,
          columnGap: 20,
        }}
      >
        <FormField label="Full Name *" value={form.name} onChange={(v) => set('name', v)} />
        <FormField label="Email" value={form.email} onChange={(v) => set('email', v)} />
        <FormField label="Phone" value={form.phone} onChange={(v) => set('phone', v)} />
        <FormField
          label="Department"
          value={form.department}
          onChange={(v) => set('department', v)}
          options={(() => {
            // Build options from tenant's department list + current value if
            // custom. Empty prompt at the top so users know to pick one.
            const opts = [{ value: '', label: '— Select department —' }];
            const seen = new Set();
            for (const d of departments) {
              if (d && !seen.has(d)) { opts.push({ value: d, label: d }); seen.add(d); }
            }
            // Preserve legacy / custom free-text value so editing an existing
            // employee doesn't silently wipe their department.
            if (form.department && !seen.has(form.department)) {
              opts.push({ value: form.department, label: `${form.department} (custom)` });
            }
            return opts;
          })()}
        />
        <FormField
          label="Role / Designation"
          value={form.designation}
          onChange={(v) => set('designation', v)}
        />
        <FormField
          label="System Role"
          value={form.roleId || ''}
          onChange={(v) => set('roleId', v ? Number(v) : null)}
          options={[
            { value: '', label: '-- Select Role --' },
            ...roles.map((r) => ({ value: r.id, label: r.name })),
          ]}
        />
        <FormField
          label="Employment Type"
          value={form.type}
          onChange={(v) => set('type', v)}
          options={['Full Time', 'Part Time']}
        />
        <FormField
          label={`${freqLabel(form.frequency)} Rate ($)`}
          value={form.rate}
          onChange={(v) => set('rate', v)}
          type="number"
        />
        <FormField
          label="Pay Frequency"
          value={form.frequency}
          onChange={(v) => set('frequency', v)}
          options={PAY_FREQUENCIES}
        />
        <FormField
          label="Hire Date"
          value={form.hireDate}
          onChange={(v) => set('hireDate', v)}
          type="date"
        />
        <FormField
          label="Hour Allowance (hrs/month)"
          value={form.hourAllowance}
          onChange={(v) => set('hourAllowance', v)}
          type="number"
        />
      </div>
      <div
        style={{
          display: 'flex',
          gap: 24,
          marginTop: 4,
          paddingTop: 12,
          borderTop: `1px solid ${COLORS.border}`,
        }}
      >
        <FormField label="Active" value={form.active} onChange={(v) => set('active', v)} type="checkbox" />
        <FormField
          label="Track Hours"
          value={form.trackHours}
          onChange={(v) => set('trackHours', v)}
          type="checkbox"
        />
      </div>
    </Card>
  );
};

// ─── MONTHLY DATA GENERATOR ───
export const generateMonthlyData = (employees) => {
  const ftMonthly = employees
    .filter((e) => e.type === 'Full Time')
    .reduce((s, e) => s + toMonthly(e.rate, e.frequency), 0);
  const ptMonthly = employees
    .filter((e) => e.type === 'Part Time')
    .reduce((s, e) => s + toMonthly(e.rate, e.frequency), 0);
  return MONTHS.map((m) => {
    const variance = 1 + (Math.random() * 0.1 - 0.05);
    const fullTime = Math.round(ftMonthly * variance);
    const partTime = Math.round(ptMonthly * variance);
    const total = fullTime + partTime;
    const deductions = Math.round(total * 0.18);
    return {
      month: m,
      fullTime,
      partTime,
      total,
      deductions,
      net: total - deductions,
      budget: 52000,
    };
  });
};

// ─── EMPTY EMPLOYEE TEMPLATE ───
export const EMPTY_EMPLOYEE = {
  name: '',
  rate: 0,
  frequency: 'monthly',
  type: 'Full Time',
  schedule: 'Full Time',
  department: 'Kitchen',
  designation: '',
  email: '',
  phone: '',
  hireDate: new Date().toISOString().slice(0, 10),
  hourAllowance: 167,
  active: true,
  trackHours: false,
  roleId: null,
};
