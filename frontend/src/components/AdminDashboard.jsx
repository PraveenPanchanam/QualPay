import React, { useMemo } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
} from 'recharts';
import {
  COLORS,
  PIE_COLORS,
  toMonthly,
  generateMonthlyData,
  Card,
  Badge,
  Button,
  StatCard,
  PageHeader,
  Icon,
} from './shared';
import { useAuth } from '../hooks/useAuth';

const AdminDashboard = ({ setActive, employees = [] }) => {
  const { tenant, user } = useAuth();
  const totalPayroll = Math.round(
    employees.reduce((s, e) => s + toMonthly(e.rate, e.frequency), 0)
  );
  const fullTimeCount = employees.filter((e) => e.type === 'Full Time').length;
  const partTimeCount = employees.filter((e) => e.type === 'Part Time').length;

  const deptData = Object.entries(
    employees.reduce((acc, e) => {
      acc[e.department] = (acc[e.department] || 0) + toMonthly(e.rate, e.frequency);
      return acc;
    }, {})
  ).map(([name, value]) => ({ name, value: Math.round(value) }));

  // Memoize monthly data so it does not regenerate on every render
  const monthlyData = useMemo(() => generateMonthlyData(employees), [employees]);

  return (
    <div>
      <PageHeader
        title={`${tenant?.name || 'Dashboard'} Dashboard`}
        subtitle={`Welcome back, ${user?.fullName || ''} \u2014 ${new Date().toLocaleDateString('en-US', {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
          year: 'numeric',
        })}`}
      />

      {/* ─── Stat Cards Row ─── */}
      <div style={{ display: 'flex', gap: 16, marginBottom: 24, flexWrap: 'wrap' }}>
        <StatCard
          title="Monthly Payroll"
          value={`$${totalPayroll.toLocaleString()}`}
          subtitle="Based on current employees"
          icon="money"
          color={COLORS.primary}
          trend={2.3}
        />
        <StatCard
          title="Total Employees"
          value={employees.length}
          subtitle={`${fullTimeCount} full-time, ${partTimeCount} part-time`}
          icon="people"
          color={COLORS.success}
        />
        <StatCard
          title="Avg. Rate"
          value={`$${Math.round(totalPayroll / (employees.length || 1)).toLocaleString()}`}
          subtitle="Per employee"
          icon="trending"
          color={COLORS.accent}
        />
        <StatCard
          title="Pending Approvals"
          value="5"
          subtitle="Timesheets to review"
          icon="timer"
          color={COLORS.warning}
        />
      </div>

      {/* ─── Charts Row: Payroll Trend + Department Pie ─── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '2fr 1fr',
          gap: 16,
          marginBottom: 24,
        }}
      >
        {/* Monthly Payroll Trend */}
        <Card>
          <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>
            Monthly Payroll Trend
          </div>
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={monthlyData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis
                tick={{ fontSize: 12 }}
                tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
              />
              <Tooltip formatter={(v) => `$${v.toLocaleString()}`} />
              <Area
                type="monotone"
                dataKey="total"
                stroke={COLORS.primary}
                fill={COLORS.primary + '20'}
                strokeWidth={2}
              />
              <Area
                type="monotone"
                dataKey="budget"
                stroke={COLORS.warning}
                fill="none"
                strokeWidth={2}
                strokeDasharray="5 5"
              />
            </AreaChart>
          </ResponsiveContainer>
        </Card>

        {/* Cost by Department */}
        <Card>
          <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>
            Cost by Department
          </div>
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie
                data={deptData}
                cx="50%"
                cy="50%"
                outerRadius={90}
                innerRadius={50}
                paddingAngle={3}
                dataKey="value"
                label={({ name, percent }) =>
                  `${name} ${(percent * 100).toFixed(0)}%`
                }
              >
                {deptData.map((_, i) => (
                  <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(v) => `$${v.toLocaleString()}`} />
            </PieChart>
          </ResponsiveContainer>
        </Card>
      </div>

      {/* ─── Bottom Row: Recent Employees + Quick Actions ─── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 16,
        }}
      >
        {/* Recent Employees */}
        <Card>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 16,
            }}
          >
            <div style={{ fontSize: 16, fontWeight: 600 }}>Recent Employees</div>
            <Button
              variant="ghost"
              onClick={() => setActive('employees')}
              style={{ padding: '4px 8px', fontSize: 13 }}
            >
              View all
            </Button>
          </div>

          {employees.slice(0, 5).map((e) => (
            <div
              key={e.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 0',
                borderBottom: `1px solid ${COLORS.border}`,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: '50%',
                    background: COLORS.primary + '15',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 700,
                    color: COLORS.primary,
                    fontSize: 14,
                  }}
                >
                  {e.name[0]}
                </div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{e.name}</div>
                  <div style={{ fontSize: 12, color: COLORS.textSecondary }}>
                    {e.designation}
                  </div>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>
                  ${e.rate.toLocaleString()}
                </div>
                <div style={{ fontSize: 12, color: COLORS.textSecondary }}>
                  {e.frequency}
                </div>
              </div>
            </div>
          ))}
        </Card>

        {/* Quick Actions */}
        <Card>
          <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>
            Quick Actions
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {[
              { label: 'Run Payroll', icon: 'money', color: COLORS.primary, target: 'payroll' },
              { label: 'Invite Employee', icon: 'invite', color: COLORS.success, target: 'employees' },
              { label: 'Review Timesheets', icon: 'timer', color: COLORS.accent, target: 'time-tracking' },
              { label: 'View Pay Impact', icon: 'finance', color: COLORS.partTime, target: 'pay-impact' },
              { label: 'Export Reports', icon: 'download', color: COLORS.textSecondary, target: 'reports' },
            ].map((a) => (
              <div
                key={a.label}
                onClick={() => setActive(a.target)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '12px 16px',
                  borderRadius: 10,
                  border: `1px solid ${COLORS.border}`,
                  cursor: 'pointer',
                  transition: 'background 0.15s',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = '#F5F8FF')}
                onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
              >
                <div style={{ background: a.color + '15', borderRadius: 8, padding: 8 }}>
                  <Icon name={a.icon} size={20} color={a.color} />
                </div>
                <span style={{ fontWeight: 500, fontSize: 14 }}>{a.label}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
};

export default AdminDashboard;
