import React, { useEffect, useState } from 'react';
import { useEmployees } from './hooks/useEmployees';
import { useShifts } from './hooks/useShifts';
import { useAuth } from './hooks/useAuth';

// Auth / tenant screens
import LoginScreen from './components/LoginScreen';
import TenantPicker from './components/TenantPicker';
import TenantSwitcher from './components/TenantSwitcher';

// Admin (super admin) screens
import TenantsList from './components/admin/TenantsList';
import UsersList from './components/admin/UsersList';

// All domain screens from components/
import AdminDashboard from './components/AdminDashboard';
import EmployeesScreen from './components/EmployeesScreen';
import ShiftsScreen from './components/ShiftsScreen';
import TimeTrackingScreen from './components/TimeTrackingScreen';
import PayrollScreen from './components/PayrollScreen';
import PayImpactScreen from './components/PayImpactScreen';
import WhatIfScreen from './components/WhatIfScreen';
import LeaveScreen from './components/LeaveScreen';
import ReportsScreen from './components/ReportsScreen';
import SettingsScreen from './components/SettingsScreen';
import InventoryScreen from './components/InventoryScreen';
import EmpDashboard from './components/EmpDashboard';
import EmpShiftsScreen from './components/EmpShiftsScreen';
import EmpClockScreen from './components/EmpClockScreen';
import CostAnalyticsScreen from './components/CostAnalyticsScreen';
import InventorySettingsScreen from './components/InventorySettingsScreen';
import InvoiceHistoryScreen from './components/InvoiceHistoryScreen';

/* ─── Module Config (Admin / Manager) ─── */
const MODULES = {
  time: {
    label: 'Time Management',
    icon: '\u{1F552}',
    superAdminOnly: false,
    features: [
      { id: 'dashboard',  label: 'Dashboard',   icon: '\u{1F4CA}', feature: 'dashboard' },
      { id: 'employees',  label: 'Employees',   icon: '\u{1F465}', feature: 'employees' },
      { id: 'shifts',     label: 'Shifts',      icon: '\u{1F4C5}', feature: 'shifts' },
      { id: 'hours',      label: 'Hours (PT)',   icon: '\u{23F1}\uFE0F', feature: 'hours' },
      { id: 'payroll',    label: 'Payroll',     icon: '\u{1F4B0}', feature: 'payroll' },
      { id: 'payimpact',  label: 'Pay Impact',  icon: '\u{1F4C8}', feature: 'payimpact' },
      { id: 'whatif',     label: 'What-If',     icon: '\u{1F52E}', feature: 'whatif' },
      { id: 'leave',      label: 'Leave Mgmt',  icon: '\u{1F334}', feature: 'leave' },
      { id: 'reports',    label: 'Reports',     icon: '\u{1F4CB}', feature: 'reports' },
    ],
  },
  inventory: {
    label: 'Inventory Mgmt',
    icon: '\u{1F4E6}',
    superAdminOnly: false,
    features: [
      { id: 'inventory',      label: 'Inventory',      icon: '\u{1F4E6}', feature: 'inventory' },
      { id: 'invoice_history', label: 'Invoice History', icon: '\u{1F4CB}', feature: 'inventory' },
      { id: 'cost_analytics', label: 'Cost Analytics',  icon: '\u{1F4CA}', feature: 'cost_analytics' },
      { id: 'inventory_settings', label: 'Settings', icon: '\u2699\uFE0F', feature: 'inventory_settings' },
    ],
  },
  settings: {
    label: 'Settings',
    icon: '\u{2699}\uFE0F',
    superAdminOnly: false,
    features: [
      { id: 'settings', label: 'Settings', icon: '\u{2699}\uFE0F', feature: 'settings' },
    ],
  },
  platform: {
    label: 'Platform Admin',
    icon: '\u{1F310}',
    superAdminOnly: true,
    features: [
      { id: 'admin_tenants', label: 'Tenants', icon: '\u{1F3E2}', feature: '__super_admin__' },
      { id: 'admin_users',   label: 'Users',   icon: '\u{1F464}', feature: '__super_admin__' },
    ],
  },
};

const MODULE_KEYS = Object.keys(MODULES);

/* ─── Employee Nav ─── */
const EMPLOYEE_NAV = [
  { id: 'mydashboard',  label: 'My Dashboard', icon: '\u{1F3E0}', feature: 'emp_dashboard' },
  { id: 'myshifts',     label: 'My Shifts',    icon: '\u{1F4C5}', feature: 'emp_shifts' },
  { id: 'clockinout',   label: 'Clock In/Out', icon: '\u{23F0}',  feature: 'emp_clockinout' },
  { id: 'mytimesheet',  label: 'My Timesheet', icon: '\u{1F4CB}', feature: 'emp_timesheet' },
  { id: 'mypaystubs',   label: 'My Pay Stubs', icon: '\u{1F4B5}', feature: 'emp_paystubs' },
  { id: 'myleave',      label: 'My Leave',     icon: '\u{1F334}', feature: 'emp_leave' },
];

function isModuleEnabled(moduleKey, tenant) {
  if (!tenant?.moduleConfig?.modules) return true;
  return tenant.moduleConfig.modules[moduleKey] !== false;
}

function isFeatureEnabled(featureId, tenant) {
  if (!tenant?.moduleConfig?.features) return true;
  return tenant.moduleConfig.features[featureId] !== false;
}

function isEmployeeRole(user) {
  if (!user) return false;
  if (user.isSuperAdmin) return false;
  // The backend user payload may contain a role string. Treat anything explicitly
  // flagged as an employee as such; otherwise assume admin/manager.
  const r = (user.role || user.roleName || '').toString().toLowerCase();
  return r === 'employee' || r === 'staff';
}

/* ═══════════════════════════════════════════════════════════
   Sidebar
   ═══════════════════════════════════════════════════════════ */
function Sidebar({
  user,
  tenant,
  isSuperAdmin,
  isEmployee,
  activeModule,
  onModuleChange,
  activeNav,
  onNavChange,
  hasAccess,
  onLogout,
}) {
  // Determine which modules the user has access to.
  // Platform module is only visible for super admins.
  const accessibleModules = MODULE_KEYS.filter((key) => {
    const mod = MODULES[key];
    if (mod.superAdminOnly && !isSuperAdmin) return false;
    if (mod.superAdminOnly && isSuperAdmin) return true;
    if (!isModuleEnabled(key, tenant)) return false;
    return mod.features.some((f) => isFeatureEnabled(f.feature, tenant) && hasAccess(f.feature));
  });

  const moduleNavItems = !isEmployee
    ? (MODULES[activeModule]?.features || []).filter((f) => {
        if (MODULES[activeModule]?.superAdminOnly) return isSuperAdmin;
        return isFeatureEnabled(f.feature, tenant) && hasAccess(f.feature);
      })
    : [];

  const employeeNavItems = isEmployee
    ? EMPLOYEE_NAV.filter((f) => isFeatureEnabled(f.feature, tenant) && hasAccess(f.feature))
    : [];

  const displayName = user?.fullName || user?.email || (isSuperAdmin ? 'Super Admin' : 'User');
  const displayRole = isSuperAdmin
    ? 'Super Admin'
    : tenant
    ? tenant.name
    : isEmployee
    ? 'Staff'
    : 'Administrator';

  return (
    <nav className="sidebar">
      <div className="sidebar-brand">
        <h1>QualPay</h1>
        <p>{isSuperAdmin ? 'Platform Console' : isEmployee ? 'Employee Portal' : 'Admin Console'}</p>
      </div>

      {!isEmployee && accessibleModules.length > 1 && (
        <div className="module-switcher">
          {accessibleModules.map((key) => (
            <div
              key={key}
              className={`module-tab ${activeModule === key ? 'active' : ''}`}
              onClick={() => onModuleChange(key)}
              title={MODULES[key].label}
            >
              {MODULES[key].icon}
            </div>
          ))}
        </div>
      )}

      <div className="sidebar-nav">
        {!isEmployee ? (
          moduleNavItems.map((item) => (
            <div
              key={item.id}
              className={`sidebar-nav-item ${activeNav === item.id ? 'active' : ''}`}
              onClick={() => onNavChange(item.id)}
            >
              <span className="icon">{item.icon}</span>
              <span>{item.label}</span>
            </div>
          ))
        ) : (
          <>
            <div className="sidebar-section-label">My Workspace</div>
            {employeeNavItems.map((item) => (
              <div
                key={item.id}
                className={`sidebar-nav-item ${activeNav === item.id ? 'active' : ''}`}
                onClick={() => onNavChange(item.id)}
              >
                <span className="icon">{item.icon}</span>
                <span>{item.label}</span>
              </div>
            ))}
          </>
        )}
      </div>

      <div className="sidebar-footer">
        <div className="sidebar-footer-user">
          <div className="sidebar-footer-avatar">
            {displayName.charAt(0).toUpperCase()}
          </div>
          <div className="sidebar-footer-info">
            <div className="sidebar-footer-name">{displayName}</div>
            <div className="sidebar-footer-role">{displayRole}</div>
          </div>
        </div>
        <button className="sidebar-logout-btn" onClick={onLogout}>
          Sign Out
        </button>
      </div>
    </nav>
  );
}

/* ═══════════════════════════════════════════════════════════
   Placeholder screens not yet migrated
   ═══════════════════════════════════════════════════════════ */
function MyTimesheetScreen({ currentUser }) {
  return (
    <div style={{ padding: 24 }}>
      <h2>My Timesheet</h2>
      <p>Timesheet for {currentUser?.name || 'Employee'} — Coming Soon</p>
    </div>
  );
}

function MyPayStubsScreen({ currentUser }) {
  return (
    <div style={{ padding: 24 }}>
      <h2>My Pay Stubs</h2>
      <p>Pay stubs for {currentUser?.name || 'Employee'} — Coming Soon</p>
    </div>
  );
}

function MyLeaveScreen() {
  return (
    <div style={{ padding: 24 }}>
      <h2>My Leave</h2>
      <p>Leave requests — Coming Soon</p>
    </div>
  );
}

function PlatformHome() {
  return (
    <div style={{ padding: 24 }}>
      <h2 style={{ marginTop: 0 }}>Platform Mode</h2>
      <p>
        You are signed in as super admin with no active tenant. Use the sidebar
        to manage Tenants and Users, or pick a tenant from the header switcher
        to work inside a tenant.
      </p>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   Header strip (tenant switcher + logout)
   ═══════════════════════════════════════════════════════════ */
function TopBar({ user, tenant, isSuperAdmin, onLogout }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '10px 20px',
        background: '#fff',
        borderBottom: '1px solid #E0E0E0',
      }}
    >
      <div style={{ fontSize: 13, color: '#757575' }}>
        {isSuperAdmin && !tenant
          ? 'Platform Mode'
          : tenant
          ? <>Tenant: <strong style={{ color: '#212121' }}>{tenant.name}</strong></>
          : '—'}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <TenantSwitcher />
        <span style={{ fontSize: 13, color: '#212121' }}>
          {user?.fullName || user?.email}
        </span>
        <button
          type="button"
          onClick={onLogout}
          style={{
            background: 'transparent',
            border: '1px solid #E0E0E0',
            color: '#212121',
            padding: '6px 12px',
            borderRadius: 6,
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Logout
        </button>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   Main App Component
   ═══════════════════════════════════════════════════════════ */
export default function App() {
  const auth = useAuth();
  const { loggedIn, user, tenant, isSuperAdmin, logout } = auth;

  const [activeModule, setActiveModule] = useState('time');
  const [activeNav, setActiveNav] = useState('dashboard');

  // When login produced a multi-tenant / super-admin response, we stash the
  // tenant list here so TenantPicker can render. Cleared once a tenant is
  // selected (or super admin clicks "Stay in Platform Mode").
  const [pendingTenants, setPendingTenants] = useState(null);

  const {
    employees,
    addEmployee, updateEmployee, deleteEmployee,
  } = useEmployees();

  const {
    shifts,
    createShift, deleteShift, claimShift, dropShift, approveShift, rejectShift,
  } = useShifts();

  // When the user/tenant identity changes, reset to a sensible default nav.
  useEffect(() => {
    if (!loggedIn) return;
    if (isSuperAdmin && !tenant) {
      setActiveModule('platform');
      setActiveNav('admin_tenants');
      return;
    }
    const employee = isEmployeeRole(user);
    if (employee) {
      const first = EMPLOYEE_NAV.find((f) => auth.hasAccess(f.feature));
      setActiveNav(first ? first.id : 'mydashboard');
    } else {
      const firstModule = MODULE_KEYS.find((key) => {
        const mod = MODULES[key];
        if (mod.superAdminOnly) return false;
        return mod.features.some((f) => auth.hasAccess(f.feature));
      });
      const mod = firstModule || 'time';
      setActiveModule(mod);
      const firstFeature = MODULES[mod].features.find((f) => auth.hasAccess(f.feature));
      setActiveNav(firstFeature ? firstFeature.id : 'dashboard');
    }
    // auth.hasAccess identity changes on user changes; user + tenant are enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedIn, user?.id, tenant?.id, isSuperAdmin]);

  const handleLoginResolved = (data) => {
    if (!data) return;
    if (data.token && data.tenant) {
      // single-tenant → fully logged in, nothing else needed
      setPendingTenants(null);
    } else if (Array.isArray(data.tenants)) {
      // super admin OR multi-tenant user → show picker
      setPendingTenants(data.tenants);
    }
  };

  const handleTenantPicked = () => {
    setPendingTenants(null);
  };

  const handlePlatformMode = () => {
    // super admin opts out of picking a tenant
    setPendingTenants(null);
  };

  const handleLogout = () => {
    logout();
    setPendingTenants(null);
    setActiveModule('time');
    setActiveNav('dashboard');
  };

  const handleModuleChange = (moduleKey) => {
    setActiveModule(moduleKey);
    const mod = MODULES[moduleKey];
    if (!mod) return;
    if (mod.superAdminOnly && isSuperAdmin) {
      setActiveNav(mod.features[0]?.id || 'admin_tenants');
      return;
    }
    const first = mod.features.find((f) => auth.hasAccess(f.feature));
    if (first) setActiveNav(first.id);
  };

  /* ── Render gating ────────────────────────────────────────── */

  // Not logged in → login screen
  if (!loggedIn) {
    return <LoginScreen onLogin={auth.login} onResolved={handleLoginResolved} />;
  }

  // Logged in, no active tenant, and we still need to decide:
  //   - multi-tenant user (preAuth) → MUST pick a tenant
  //   - super admin → can pick OR stay in platform mode
  if (!tenant && pendingTenants) {
    return (
      <TenantPicker
        tenants={pendingTenants}
        onPicked={handleTenantPicked}
        onCancel={isSuperAdmin ? handlePlatformMode : undefined}
      />
    );
  }

  // Super admin in platform mode → show admin UI with Platform module active.
  // Regular users MUST have a tenant to get this far; if somehow they don't,
  // treat it as a corrupt state and fall back to login.
  if (!tenant && !isSuperAdmin) {
    // Trigger a clean logout on next tick; render a minimal placeholder now.
    return (
      <div style={{ padding: 40 }}>
        <p>Your session is missing a tenant. Please sign in again.</p>
        <button onClick={handleLogout}>Sign out</button>
      </div>
    );
  }

  const isEmployee = isEmployeeRole(user);
  const currentUser = user;

  const renderContent = () => {
    switch (activeNav) {
      // Super admin Platform screens
      case 'admin_tenants':
        return <TenantsList />;
      case 'admin_users':
        return <UsersList />;

      // Admin screens
      case 'dashboard':
        return <AdminDashboard employees={employees} shifts={shifts} setActive={setActiveNav} />;
      case 'employees':
        return (
          <EmployeesScreen
            employees={employees}
            onAdd={addEmployee}
            onUpdate={(form) => updateEmployee(form.id, form)}
            onDelete={deleteEmployee}
          />
        );
      case 'shifts':
        return (
          <ShiftsScreen
            shifts={shifts}
            employees={employees}
            onCreateShift={createShift}
            onDeleteShift={deleteShift}
            onClaimShift={claimShift}
            onDropShift={dropShift}
            onApproveShift={approveShift}
            onRejectShift={rejectShift}
          />
        );
      case 'hours':
        return <TimeTrackingScreen employees={employees} />;
      case 'payroll':
        return <PayrollScreen employees={employees} />;
      case 'payimpact':
        return <PayImpactScreen employees={employees} />;
      case 'whatif':
        return <WhatIfScreen employees={employees} />;
      case 'leave':
        return <LeaveScreen />;
      case 'reports':
        return <ReportsScreen />;
      case 'settings':
        return <SettingsScreen />;

      // Inventory screens
      case 'inventory':
        return <InventoryScreen />;
      case 'invoice_history':
        return <InvoiceHistoryScreen />;
      case 'cost_analytics':
        return <CostAnalyticsScreen />;
      case 'inventory_settings':
        return <InventorySettingsScreen />;

      // Employee screens
      case 'mydashboard':
        return <EmpDashboard employees={employees} currentUser={currentUser} shifts={shifts} />;
      case 'myshifts':
        return (
          <EmpShiftsScreen
            currentUser={currentUser}
            shifts={shifts}
            onClaimShift={claimShift}
            onDropShift={dropShift}
          />
        );
      case 'clockinout':
        return <EmpClockScreen />;
      case 'mytimesheet':
        return <MyTimesheetScreen currentUser={currentUser} />;
      case 'mypaystubs':
        return <MyPayStubsScreen currentUser={currentUser} />;
      case 'myleave':
        return <MyLeaveScreen />;

      default:
        if (isSuperAdmin && !tenant) return <PlatformHome />;
        return <AdminDashboard employees={employees} shifts={shifts} setActive={setActiveNav} />;
    }
  };

  return (
    <div className="app-layout">
      <Sidebar
        user={user}
        tenant={tenant}
        isSuperAdmin={isSuperAdmin}
        isEmployee={isEmployee}
        activeModule={activeModule}
        onModuleChange={handleModuleChange}
        activeNav={activeNav}
        onNavChange={setActiveNav}
        hasAccess={auth.hasAccess}
        onLogout={handleLogout}
      />
      <main className="main-content" style={{ display: 'flex', flexDirection: 'column' }}>
        <TopBar
          user={user}
          tenant={tenant}
          isSuperAdmin={isSuperAdmin}
          onLogout={handleLogout}
        />
        <div style={{ flex: 1, overflow: 'auto' }}>
          {renderContent()}
        </div>
      </main>
    </div>
  );
}
