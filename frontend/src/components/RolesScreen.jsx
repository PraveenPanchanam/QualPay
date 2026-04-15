import React, { useState, useEffect } from 'react';
import { COLORS } from './shared/Colors';
import Card from './shared/Card';
import PageHeader from './shared/PageHeader';
import Button from './shared/Button';
import { api } from '../api/client';

// ─── Feature label map ───
const FEATURE_LABELS = {
  dashboard: 'Dashboard',
  employees: 'Employees',
  shifts: 'Shifts',
  hours: 'Hours (PT)',
  payroll: 'Payroll',
  payimpact: 'Pay Impact',
  whatif: 'What-If',
  leave: 'Leave Mgmt',
  reports: 'Reports',
  inventory: 'Inventory',
  cost_analytics: 'Cost Analytics',
  settings: 'Settings',
  inventory_settings: 'Inventory Settings',
  emp_dashboard: 'My Dashboard',
  emp_shifts: 'My Shifts',
  emp_clock: 'Clock In/Out',
  emp_timesheet: 'My Timesheet',
  emp_paystubs: 'My Pay Stubs',
  emp_leave: 'My Leave',
};

// ─── Privilege groups ───
const PRIVILEGE_GROUPS = [
  {
    name: 'Time Management',
    features: ['dashboard', 'employees', 'shifts', 'hours', 'payroll', 'payimpact', 'whatif', 'leave', 'reports'],
  },
  {
    name: 'Inventory Management',
    features: ['inventory', 'cost_analytics', 'inventory_settings'],
  },
  {
    name: 'Settings',
    features: ['settings'],
  },
  {
    name: 'Employee Self-Service',
    features: ['emp_dashboard', 'emp_shifts', 'emp_clock', 'emp_timesheet', 'emp_paystubs', 'emp_leave'],
  },
];

// Backend returns role.privileges as an array of rows from the Sequelize
// include; the rest of this component works with the {feature: boolean} shape.
// Normalize once on the way in.
const normalizeRole = (role) => ({
  ...role,
  privileges: Array.isArray(role.privileges)
    ? role.privileges.reduce((acc, p) => {
        acc[p.feature] = !!p.allowed;
        return acc;
      }, {})
    : role.privileges || {},
});

// ─── Toggle Switch component (same pattern as WhatIfScreen) ───
const ToggleSwitch = ({ checked, onChange }) => (
  <label
    style={{
      position: 'relative',
      width: 44,
      height: 24,
      cursor: 'pointer',
      flexShrink: 0,
    }}
  >
    <input
      type="checkbox"
      checked={checked}
      onChange={onChange}
      style={{ opacity: 0, width: 0, height: 0 }}
    />
    <div
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        borderRadius: 12,
        background: checked ? COLORS.success : '#ccc',
        transition: 'background 0.2s',
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: 2,
          left: checked ? 22 : 2,
          width: 20,
          height: 20,
          borderRadius: '50%',
          background: '#fff',
          transition: 'left 0.2s',
          boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
        }}
      />
    </div>
  </label>
);

// ─── Create Role Dialog ───
const CreateRoleDialog = ({ onClose, onCreate }) => {
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    setError(null);
    try {
      await onCreate(name.trim());
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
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
      <Card style={{ maxWidth: 420, width: '100%' }}>
        <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 16, color: COLORS.primary }}>
          Create New Role
        </div>
        <form onSubmit={handleSubmit}>
          <label
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: COLORS.textSecondary,
              display: 'block',
              marginBottom: 4,
            }}
          >
            Role Name *
          </label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Shift Supervisor"
            autoFocus
            style={{
              width: '100%',
              padding: '10px 12px',
              border: `1.5px solid ${COLORS.border}`,
              borderRadius: 8,
              fontSize: 14,
              boxSizing: 'border-box',
              marginBottom: 16,
            }}
          />
          {error && (
            <div
              style={{
                padding: '8px 12px',
                marginBottom: 12,
                background: '#FFEBEE',
                border: '1px solid #EF9A9A',
                borderRadius: 8,
                color: COLORS.error,
                fontSize: 13,
              }}
            >
              {error}
            </div>
          )}
          <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={handleSubmit} style={{ opacity: loading ? 0.6 : 1 }}>
              {loading ? 'Creating...' : 'Create Role'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
};

// ─── Role Card ───
const RoleCard = ({ role, onTogglePrivilege, onDelete }) => {
  const privileges = role.privileges || {};

  return (
    <Card style={{ marginBottom: 16 }}>
      {/* Role header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ fontSize: 18, fontWeight: 700, color: COLORS.textPrimary }}>
            {role.name}
          </div>
          {role.isSystem && (
            <span style={{ fontSize: 16, opacity: 0.6 }} title="System role (cannot be deleted)">
              {'\uD83D\uDD12'}
            </span>
          )}
        </div>
        {!role.isSystem && (
          <Button variant="danger" onClick={() => onDelete(role.id)} style={{ padding: '6px 14px', fontSize: 13 }}>
            Delete
          </Button>
        )}
      </div>

      {/* Privilege groups */}
      {PRIVILEGE_GROUPS.map((group) => (
        <div key={group.name} style={{ marginBottom: 16 }}>
          <div
            style={{
              fontSize: 13,
              fontWeight: 700,
              color: COLORS.textSecondary,
              textTransform: 'uppercase',
              letterSpacing: 0.5,
              marginBottom: 10,
              paddingBottom: 6,
              borderBottom: `1px solid ${COLORS.border}`,
            }}
          >
            {group.name}
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
              gap: 8,
            }}
          >
            {group.features.map((feature) => (
              <div
                key={feature}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 12px',
                  borderRadius: 8,
                  background: privileges[feature] ? `${COLORS.success}08` : `${COLORS.border}30`,
                  transition: 'background 0.2s',
                }}
              >
                <span
                  style={{
                    fontSize: 14,
                    fontWeight: 500,
                    color: privileges[feature] ? COLORS.textPrimary : COLORS.textSecondary,
                  }}
                >
                  {FEATURE_LABELS[feature] || feature}
                </span>
                <ToggleSwitch
                  checked={!!privileges[feature]}
                  onChange={() => onTogglePrivilege(role.id, feature, !privileges[feature])}
                />
              </div>
            ))}
          </div>
        </div>
      ))}
    </Card>
  );
};

// ─── Main RolesScreen ───
const RolesScreen = () => {
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showCreate, setShowCreate] = useState(false);

  const fetchRoles = async () => {
    try {
      const data = await api.get('/roles');
      setRoles(data.map(normalizeRole));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRoles();
  }, []);

  const handleTogglePrivilege = async (roleId, feature, newValue) => {
    // Optimistic update
    setRoles((prev) =>
      prev.map((r) =>
        r.id === roleId
          ? { ...r, privileges: { ...r.privileges, [feature]: newValue } }
          : r
      )
    );
    try {
      await api.put(`/roles/${roleId}/privileges`, { privileges: { [feature]: newValue } });
    } catch (err) {
      // Revert on failure
      setRoles((prev) =>
        prev.map((r) =>
          r.id === roleId
            ? { ...r, privileges: { ...r.privileges, [feature]: !newValue } }
            : r
        )
      );
      setError(err.message);
    }
  };

  const handleCreateRole = async (name) => {
    const newRole = await api.post('/roles', { name });
    setRoles((prev) => [...prev, normalizeRole(newRole)]);
  };

  const handleDeleteRole = async (roleId) => {
    if (!window.confirm('Are you sure you want to delete this custom role?')) return;
    try {
      await api.del(`/roles/${roleId}`);
      setRoles((prev) => prev.filter((r) => r.id !== roleId));
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: 60, color: COLORS.textSecondary }}>
        Loading roles...
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Roles & Access Control"
        subtitle="Configure what each role can access"
        actions={
          <Button onClick={() => setShowCreate(true)}>Create Role</Button>
        }
      />

      {error && (
        <div
          style={{
            padding: '12px 16px',
            marginBottom: 16,
            background: '#FFEBEE',
            border: '1px solid #EF9A9A',
            borderRadius: 8,
            color: COLORS.error,
            fontSize: 14,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span>{error}</span>
          <span
            onClick={() => setError(null)}
            style={{ cursor: 'pointer', fontWeight: 700, fontSize: 18 }}
          >
            &times;
          </span>
        </div>
      )}

      {roles.map((role) => (
        <RoleCard
          key={role.id}
          role={role}
          onTogglePrivilege={handleTogglePrivilege}
          onDelete={handleDeleteRole}
        />
      ))}

      {roles.length === 0 && !loading && (
        <Card>
          <div style={{ textAlign: 'center', padding: 40, color: COLORS.textSecondary }}>
            No roles found. Create one to get started.
          </div>
        </Card>
      )}

      {showCreate && (
        <CreateRoleDialog
          onClose={() => setShowCreate(false)}
          onCreate={handleCreateRole}
        />
      )}
    </div>
  );
};

export default RolesScreen;
