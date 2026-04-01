import React, { useState } from 'react';
import { useEmployees } from './hooks/useEmployees';
import { useShifts } from './hooks/useShifts';
import { useAuth } from './hooks/useAuth';

// All screens from components/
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
    features: [
      { id: 'settings', label: 'Settings', icon: '\u{2699}\uFE0F', feature: 'settings' },
    ],
  },
};

const MODULE_KEYS = Object.keys(MODULES); // ['time', 'inventory', 'settings']

/* ─── Employee Nav ─── */
const EMPLOYEE_NAV = [
  { id: 'mydashboard',  label: 'My Dashboard', icon: '\u{1F3E0}', feature: 'emp_dashboard' },
  { id: 'myshifts',     label: 'My Shifts',    icon: '\u{1F4C5}', feature: 'emp_shifts' },
  { id: 'clockinout',   label: 'Clock In/Out', icon: '\u{23F0}',  feature: 'emp_clockinout' },
  { id: 'mytimesheet',  label: 'My Timesheet', icon: '\u{1F4CB}', feature: 'emp_timesheet' },
  { id: 'mypaystubs',   label: 'My Pay Stubs', icon: '\u{1F4B5}', feature: 'emp_paystubs' },
  { id: 'myleave',      label: 'My Leave',     icon: '\u{1F334}', feature: 'emp_leave' },
];

/* ═══════════════════════════════════════════════════════════
   Login Screen
   ═══════════════════════════════════════════════════════════ */
function LoginScreen({ employees, onLogin }) {
  const [role, setRole] = useState(null);
  const [selectedEmpId, setSelectedEmpId] = useState('');

  const handleLogin = () => {
    if (role === 'admin') {
      onLogin('admin', null);
    } else if (role === 'employee' && selectedEmpId) {
      const emp = employees.find((e) => e.id === parseInt(selectedEmpId, 10));
      onLogin('employee', emp);
    }
  };

  return (
    <div className="login-screen">
      <div className="login-card">
        <h1>QualPay</h1>
        <p className="login-subtitle">Employee Time Recording &amp; Payroll</p>

        <div className="login-role-grid">
          <div
            className={`login-role-card ${role === 'admin' ? 'selected' : ''}`}
            onClick={() => { setRole('admin'); setSelectedEmpId(''); }}
          >
            <div className="role-icon">{'\u{1F6E1}\uFE0F'}</div>
            <div className="role-title">Admin</div>
            <div className="role-desc">Full management access</div>
          </div>
          <div
            className={`login-role-card ${role === 'employee' ? 'selected' : ''}`}
            onClick={() => setRole('employee')}
          >
            <div className="role-icon">{'\u{1F464}'}</div>
            <div className="role-title">Employee</div>
            <div className="role-desc">View shifts &amp; timesheets</div>
          </div>
        </div>

        {role === 'employee' && (
          <div className="login-employee-select">
            <label className="form-label">Select Your Name</label>
            <select
              className="form-select"
              value={selectedEmpId}
              onChange={(e) => setSelectedEmpId(e.target.value)}
            >
              <option value="">-- Choose employee --</option>
              {employees
                .filter((e) => e.active)
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} — {e.department}
                  </option>
                ))}
            </select>
          </div>
        )}

        <button
          className="login-btn"
          disabled={!role || (role === 'employee' && !selectedEmpId)}
          onClick={handleLogin}
        >
          Sign In
        </button>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   Sidebar
   ═══════════════════════════════════════════════════════════ */
function Sidebar({
  role,
  roleName,
  employee,
  activeModule,
  onModuleChange,
  activeNav,
  onNavChange,
  hasAccess,
  onLogout,
}) {
  // Determine which modules the user has access to
  const accessibleModules = MODULE_KEYS.filter((key) => {
    const mod = MODULES[key];
    return mod.features.some((f) => hasAccess(f.feature));
  });

  // Get nav items for the active module, filtered by access
  const moduleNavItems = role !== 'employee'
    ? (MODULES[activeModule]?.features || []).filter((f) => hasAccess(f.feature))
    : [];

  // Employee nav items filtered by access
  const employeeNavItems = role === 'employee'
    ? EMPLOYEE_NAV.filter((f) => hasAccess(f.feature))
    : [];

  const displayName = role === 'admin' ? 'Admin' : employee?.name || 'Employee';
  const displayRole = roleName || (role === 'admin' ? 'Administrator' : 'Staff');

  return (
    <nav className="sidebar">
      <div className="sidebar-brand">
        <h1>QualPay</h1>
        <p>{role === 'admin' ? 'Admin Console' : 'Employee Portal'}</p>
      </div>

      {/* Module switcher (non-employee roles only) */}
      {role !== 'employee' && accessibleModules.length > 1 && (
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
        {role !== 'employee' ? (
          /* Admin / Manager module nav */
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
          /* Employee nav */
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
            {displayName.charAt(0)}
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

/* ═══════════════════════════════════════════════════════════
   Main App Component
   ═══════════════════════════════════════════════════════════ */
export default function App() {
  const [screen, setScreen] = useState('login');
  const [activeModule, setActiveModule] = useState('time');
  const [activeNav, setActiveNav] = useState('dashboard');

  const auth = useAuth();

  const {
    employees, loading: empLoading,
    addEmployee, updateEmployee, deleteEmployee, fetchEmployees,
  } = useEmployees();

  const {
    shifts, loading: shiftLoading,
    createShift, deleteShift, claimShift, dropShift, approveShift, rejectShift, fetchShifts,
  } = useShifts();

  const handleLogin = async (selectedRole, selectedUser) => {
    try {
      const employeeId = selectedUser?.id || null;
      const data = await auth.login(selectedRole, employeeId);

      // Determine default module and nav based on privileges
      if (data.role === 'employee') {
        // Employee: flat nav, find first accessible item
        const firstEmpNav = EMPLOYEE_NAV.find((f) => !!data.privileges[f.feature]);
        setActiveNav(firstEmpNav ? firstEmpNav.id : 'mydashboard');
      } else {
        // Admin/Manager: find first accessible module, then first nav in that module
        const firstModule = MODULE_KEYS.find((key) =>
          MODULES[key].features.some((f) => !!data.privileges[f.feature])
        );
        const mod = firstModule || 'time';
        setActiveModule(mod);
        const firstFeature = MODULES[mod].features.find((f) => !!data.privileges[f.feature]);
        setActiveNav(firstFeature ? firstFeature.id : 'dashboard');
      }

      setScreen('app');
      fetchEmployees();
      fetchShifts();
    } catch (err) {
      console.error('Login error:', err);
      // Login failed — stay on login screen
    }
  };

  const handleLogout = () => {
    auth.logout();
    setScreen('login');
    setActiveModule('time');
    setActiveNav('dashboard');
  };

  const handleModuleChange = (moduleKey) => {
    setActiveModule(moduleKey);
    // Navigate to first accessible feature in the new module
    const firstFeature = MODULES[moduleKey].features.find((f) => auth.hasAccess(f.feature));
    if (firstFeature) {
      setActiveNav(firstFeature.id);
    }
  };

  // Login screen
  if (screen === 'login') {
    return <LoginScreen employees={employees} onLogin={handleLogin} />;
  }

  // Loading state
  if (empLoading || shiftLoading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
        <div>Loading...</div>
      </div>
    );
  }

  const currentUser = auth.employee;

  const renderContent = () => {
    switch (activeNav) {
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
        return <AdminDashboard employees={employees} shifts={shifts} setActive={setActiveNav} />;
    }
  };

  return (
    <div className="app-layout">
      <Sidebar
        role={auth.role}
        roleName={auth.roleName}
        employee={auth.employee}
        activeModule={activeModule}
        onModuleChange={handleModuleChange}
        activeNav={activeNav}
        onNavChange={setActiveNav}
        hasAccess={auth.hasAccess}
        onLogout={handleLogout}
      />
      <main className="main-content">
        {renderContent()}
      </main>
    </div>
  );
}
