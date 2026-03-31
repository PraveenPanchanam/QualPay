import { useState, useEffect, useCallback } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line, CartesianGrid, Legend, AreaChart, Area } from "recharts";

// ─── SEED DATA ───
const INITIAL_EMPLOYEES = [
  { id: 1, name: "Thanga Murugesan", rate: 6500, frequency: "monthly", type: "Full Time", schedule: "Full Time", department: "Kitchen", designation: "Head Chef", email: "thanga@qualsharp.com", phone: "+1-555-0101", hireDate: "2023-06-15", hourAllowance: 167, active: true, trackHours: false },
  { id: 2, name: "Pawan Yeravada", rate: 6000, frequency: "monthly", type: "Full Time", schedule: "Full Time", department: "Kitchen", designation: "SouthIndian Chef", email: "pawan@qualsharp.com", phone: "+1-555-0102", hireDate: "2023-08-01", hourAllowance: 167, active: true, trackHours: false },
  { id: 3, name: "Syed", rate: 5000, frequency: "monthly", type: "Full Time", schedule: "Full Time", department: "Kitchen", designation: "Tandoori", email: "syed@qualsharp.com", phone: "+1-555-0103", hireDate: "2023-09-10", hourAllowance: 167, active: true, trackHours: false },
  { id: 4, name: "Indra Surya", rate: 3000, frequency: "monthly", type: "Full Time", schedule: "Full Time", department: "Kitchen", designation: "Sous Chef", email: "indra@qualsharp.com", phone: "+1-555-0104", hireDate: "2024-01-05", hourAllowance: 167, active: true, trackHours: false },
  { id: 5, name: "Manyata Aparajita", rate: 3600, frequency: "monthly", type: "Full Time", schedule: "Full Time", department: "Kitchen", designation: "Food Runner", email: "manyata@qualsharp.com", phone: "+1-555-0105", hireDate: "2024-02-12", hourAllowance: 167, active: true, trackHours: false },
  { id: 6, name: "Khaja Pasha", rate: 3100, frequency: "monthly", type: "Full Time", schedule: "Full Time", department: "Kitchen", designation: "Food Runner", email: "khaja@qualsharp.com", phone: "+1-555-0106", hireDate: "2024-03-20", hourAllowance: 167, active: true, trackHours: false },
  { id: 7, name: "Gerardo", rate: 3600, frequency: "monthly", type: "Full Time", schedule: "Full Time", department: "Kitchen", designation: "Dishwasher", email: "gerardo@qualsharp.com", phone: "+1-555-0107", hireDate: "2024-04-01", hourAllowance: 167, active: true, trackHours: false },
  { id: 8, name: "Sebastian", rate: 3000, frequency: "monthly", type: "Full Time", schedule: "Full Time", department: "Kitchen", designation: "Preparation", email: "sebastian@qualsharp.com", phone: "+1-555-0108", hireDate: "2024-05-15", hourAllowance: 167, active: true, trackHours: false },
  { id: 9, name: "Kristina", rate: 2800, frequency: "monthly", type: "Full Time", schedule: "Full Time", department: "Dining", designation: "Busser", email: "kristina@qualsharp.com", phone: "+1-555-0109", hireDate: "2024-06-01", hourAllowance: 167, active: true, trackHours: false },
  { id: 10, name: "Srikanth", rate: 15, frequency: "hourly", type: "Part Time", schedule: "Part Time", department: "Dining", designation: "Front Desk", email: "srikanth@qualsharp.com", phone: "+1-555-0110", hireDate: "2024-07-10", hourAllowance: 208, active: true, trackHours: true },
  { id: 11, name: "Rakshya", rate: 13, frequency: "hourly", type: "Part Time", schedule: "Part Time", department: "Dining", designation: "Front Desk", email: "rakshya@qualsharp.com", phone: "+1-555-0111", hireDate: "2024-08-01", hourAllowance: 167, active: true, trackHours: true },
  { id: 12, name: "Anupa", rate: 13, frequency: "hourly", type: "Part Time", schedule: "Part Time", department: "Dining", designation: "Front Desk", email: "anupa@qualsharp.com", phone: "+1-555-0112", hireDate: "2024-09-15", hourAllowance: 167, active: true, trackHours: true },
];

const EMPTY_EMPLOYEE = { name: "", rate: 0, frequency: "monthly", type: "Full Time", schedule: "Full Time", department: "Kitchen", designation: "", email: "", phone: "", hireDate: new Date().toISOString().slice(0, 10), hourAllowance: 167, active: true, trackHours: false };

// ─── PAY FREQUENCY HELPERS ───
const PAY_FREQUENCIES = ["hourly", "weekly", "bi-monthly", "monthly"];

const toMonthly = (rate, frequency) => {
  switch (frequency) {
    case "hourly": return rate * 160; // ~40hrs/wk * 4 weeks
    case "weekly": return rate * 4.33;
    case "bi-monthly": return rate * 2;
    case "monthly": default: return rate;
  }
};

const freqSuffix = (frequency) => {
  switch (frequency) {
    case "hourly": return "/hr";
    case "weekly": return "/wk";
    case "bi-monthly": return "/bi-mo";
    case "monthly": default: return "/mo";
  }
};

const freqLabel = (frequency) => {
  switch (frequency) {
    case "hourly": return "Hourly";
    case "weekly": return "Weekly";
    case "bi-monthly": return "Bi-Monthly";
    case "monthly": default: return "Monthly";
  }
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Generate monthly financial impact data
const generateMonthlyData = () => {
  const totalMonthly = INITIAL_EMPLOYEES.reduce((s, e) => s + toMonthly(e.rate, e.frequency), 0);
  return MONTHS.map((m, i) => {
    const variance = 1 + (Math.random() * 0.1 - 0.05);
    const total = Math.round(totalMonthly * variance);
    const deductions = Math.round(total * 0.18);
    return { month: m, total, deductions, net: total - deductions, budget: 52000 };
  });
};

const MONTHLY_DATA = generateMonthlyData();

// Colors (defined early so SHIFT_TEMPLATES can reference them)
const COLORS = { primary: "#1565C0", primaryLight: "#1E88E5", primaryDark: "#0D47A1", accent: "#FF6F00", success: "#2E7D32", warning: "#F57F17", error: "#C62828", bg: "#F5F5F5", surface: "#FFFFFF", textPrimary: "#212121", textSecondary: "#757575", border: "#E0E0E0", partTime: "#7B1FA2", fullTime: "#1565C0" };
const PIE_COLORS = ["#1565C0", "#7B1FA2", "#2E7D32", "#FF6F00", "#C62828", "#00838F"];

// ─── SHIFT SCHEDULE ───
// Tue-Fri: Morning 10:30 AM - 2:30 PM, Evening 4:30 PM - 10:00 PM
// Sat-Sun: Morning 8:30 AM - 11:00 AM, Lunch 10:30 AM - 3:00 PM, Dinner 4:00 PM - 10:00 PM
// Monday: Closed
const SHIFT_TEMPLATES = {
  weekday: [
    { label: "Morning", time: "10:30 AM - 2:30 PM", hours: 4, color: COLORS.warning },
    { label: "Evening", time: "4:30 PM - 10:00 PM", hours: 5.5, color: COLORS.primaryDark },
    { label: "Full Day", time: "10:30 AM - 10:00 PM", hours: 11.5, color: COLORS.accent },
  ],
  weekend: [
    { label: "Morning", time: "8:30 AM - 11:00 AM", hours: 2.5, color: COLORS.warning },
    { label: "Lunch", time: "10:30 AM - 3:00 PM", hours: 4.5, color: COLORS.success },
    { label: "Dinner", time: "4:00 PM - 10:00 PM", hours: 6, color: COLORS.primaryLight },
    { label: "Full Day", time: "8:30 AM - 10:00 PM", hours: 13.5, color: COLORS.accent },
  ],
};

const WEEK_DAYS = [
  { name: "Mon", date: "Mar 30", type: "closed" },
  { name: "Tue", date: "Mar 31", type: "weekday" },
  { name: "Wed", date: "Apr 1", type: "weekday" },
  { name: "Thu", date: "Apr 2", type: "weekday" },
  { name: "Fri", date: "Apr 3", type: "weekday" },
  { name: "Sat", date: "Apr 4", type: "weekend" },
  { name: "Sun", date: "Apr 5", type: "weekend" },
];

const generateWeekShifts = () => {
  const shifts = [];
  let id = 1;
  WEEK_DAYS.forEach((day, di) => {
    if (day.type === "closed") return;
    const templates = SHIFT_TEMPLATES[day.type];
    templates.forEach(tmpl => {
      shifts.push({ id: id++, day: day.name, date: day.date, dayIndex: di, label: tmpl.label, time: tmpl.time, hours: tmpl.hours, color: tmpl.color, assignedTo: null, status: "open" });
    });
  });
  // Pre-assign shifts: Srikanth (id:10) Fri+Sat, Rakshya (id:11) Sat+Sun, Anupa (id:12) Wed+Thu
  const assign = (day, label, empId) => { const s = shifts.find(s => s.day === day && s.label === label); if (s) { s.assignedTo = empId; s.status = "taken"; } };
  assign("Fri", "Morning", 10); assign("Fri", "Evening", 10); assign("Sat", "Dinner", 10);
  assign("Sat", "Morning", 11); assign("Sat", "Lunch", 11); assign("Sun", "Morning", 11);
  assign("Wed", "Evening", 12); assign("Thu", "Morning", 12); assign("Thu", "Evening", 12);
  return shifts;
};

// Generate time entries for demo
const generateTimeEntries = (empId) => {
  const entries = [];
  for (let d = 24; d <= 30; d++) {
    const clockIn = `2026-03-${d}T09:${String(Math.floor(Math.random() * 15)).padStart(2, "0")}:00`;
    const hours = 7.5 + Math.random() * 1.5;
    entries.push({ id: `${empId}-${d}`, date: `2026-03-${d}`, clockIn: clockIn.slice(11, 16), clockOut: `${Math.floor(9 + hours)}:${String(Math.floor(Math.random() * 59)).padStart(2, "0")}`, hours: +hours.toFixed(1), status: d < 28 ? "approved" : "pending" });
  }
  return entries;
};

// ─── ICONS (SVG) ───
const Icon = ({ name, size = 20, color = COLORS.textSecondary }) => {
  const icons = {
    dashboard: <path d="M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z"/>,
    people: <path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/>,
    timer: <path d="M15 1H9v2h6V1zm-4 13h2V8h-2v6zm8.03-6.61l1.42-1.42c-.43-.51-.9-.99-1.41-1.41l-1.42 1.42C16.07 4.74 14.12 4 12 4c-4.97 0-9 4.03-9 9s4.03 9 9 9 9-4.03 9-9c0-2.12-.74-4.07-1.97-5.61zM12 20c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7z"/>,
    money: <path d="M11.8 10.9c-2.27-.59-3-1.2-3-2.15 0-1.09 1.01-1.85 2.7-1.85 1.78 0 2.44.85 2.5 2.1h2.21c-.07-1.72-1.12-3.3-3.21-3.81V3h-3v2.16c-1.94.42-3.5 1.68-3.5 3.61 0 2.31 1.91 3.46 4.7 4.13 2.5.6 3 1.48 3 2.41 0 .69-.49 1.79-2.7 1.79-2.06 0-2.87-.92-2.98-2.1h-2.2c.12 2.19 1.76 3.42 3.68 3.83V21h3v-2.15c1.95-.37 3.5-1.5 3.5-3.55 0-2.84-2.43-3.81-4.7-4.4z"/>,
    chart: <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM9 17H7v-7h2v7zm4 0h-2V7h2v10zm4 0h-2v-4h2v4z"/>,
    settings: <path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.07.62-.07.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"/>,
    invite: <path d="M15 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm-9-2V7H4v3H1v2h3v3h2v-3h3v-2H6zm9 4c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/>,
    clock: <path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z"/>,
    logout: <path d="M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z"/>,
    back: <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/>,
    check: <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/>,
    close: <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>,
    trending: <path d="M16 6l2.29 2.29-4.88 4.88-4-4L2 16.59 3.41 18l6-6 4 4 6.3-6.29L22 12V6z"/>,
    download: <path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/>,
    pay: <path d="M20 4H4c-1.11 0-1.99.89-1.99 2L2 18c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V6c0-1.11-.89-2-2-2zm0 14H4v-6h16v6zm0-10H4V6h16v2z"/>,
    leave: <path d="M17 12h-5v5h5v-5zM16 1v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2h-1V1h-2zm3 18H5V8h14v11z"/>,
    notification: <path d="M12 22c1.1 0 2-.9 2-2h-4c0 1.1.89 2 2 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z"/>,
    finance: <path d="M5 9.2h3V19H5zM10.6 5h2.8v14h-2.8zm5.6 8H19v6h-2.8z"/>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>{icons[name] || icons.dashboard}</svg>;
};

// ─── COMPONENTS ───
const Card = ({ children, style, onClick }) => (
  <div onClick={onClick} style={{ background: COLORS.surface, borderRadius: 12, padding: 20, boxShadow: "0 1px 3px rgba(0,0,0,0.08), 0 1px 2px rgba(0,0,0,0.06)", transition: "box-shadow 0.2s, transform 0.2s", cursor: onClick ? "pointer" : "default", ...style }}
    onMouseEnter={e => { if(onClick) { e.currentTarget.style.boxShadow = "0 4px 12px rgba(0,0,0,0.12)"; e.currentTarget.style.transform = "translateY(-2px)"; }}}
    onMouseLeave={e => { if(onClick) { e.currentTarget.style.boxShadow = "0 1px 3px rgba(0,0,0,0.08)"; e.currentTarget.style.transform = "translateY(0)"; }}}
  >{children}</div>
);

const Badge = ({ text, color }) => (
  <span style={{ background: color + "18", color, padding: "3px 10px", borderRadius: 20, fontSize: 12, fontWeight: 600 }}>{text}</span>
);

const Button = ({ children, variant = "primary", onClick, style, icon }) => {
  const styles = {
    primary: { background: COLORS.primary, color: "#fff", border: "none" },
    secondary: { background: "transparent", color: COLORS.primary, border: `1.5px solid ${COLORS.primary}` },
    accent: { background: COLORS.accent, color: "#fff", border: "none" },
    danger: { background: COLORS.error, color: "#fff", border: "none" },
    ghost: { background: "transparent", color: COLORS.textSecondary, border: "none" },
  };
  return (
    <button onClick={onClick} style={{ ...styles[variant], padding: "10px 20px", borderRadius: 8, fontSize: 14, fontWeight: 600, cursor: "pointer", display: "flex", alignItems: "center", gap: 8, transition: "opacity 0.2s", ...style }}
      onMouseEnter={e => e.target.style.opacity = 0.85} onMouseLeave={e => e.target.style.opacity = 1}>
      {icon && <Icon name={icon} size={18} color={styles[variant].color} />}{children}
    </button>
  );
};

const StatCard = ({ title, value, subtitle, icon, color, trend }) => (
  <Card style={{ flex: 1, minWidth: 200 }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
      <div>
        <div style={{ color: COLORS.textSecondary, fontSize: 13, fontWeight: 500, marginBottom: 6 }}>{title}</div>
        <div style={{ fontSize: 28, fontWeight: 700, color: COLORS.textPrimary }}>{value}</div>
        {subtitle && <div style={{ color: COLORS.textSecondary, fontSize: 12, marginTop: 4 }}>{subtitle}</div>}
        {trend && <div style={{ color: trend > 0 ? COLORS.success : COLORS.error, fontSize: 12, marginTop: 4, fontWeight: 600 }}>{trend > 0 ? "+" : ""}{trend}% vs last month</div>}
      </div>
      <div style={{ background: color + "15", borderRadius: 12, padding: 10 }}><Icon name={icon} size={24} color={color} /></div>
    </div>
  </Card>
);

const Table = ({ columns, data, onRowClick }) => (
  <div style={{ overflowX: "auto" }}>
    <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0, fontSize: 14 }}>
      <thead>
        <tr>{columns.map((c, i) => <th key={i} style={{ padding: "12px 16px", textAlign: "left", color: COLORS.textSecondary, fontWeight: 600, fontSize: 12, textTransform: "uppercase", letterSpacing: 0.5, borderBottom: `2px solid ${COLORS.border}`, background: "#FAFAFA" }}>{c.label}</th>)}</tr>
      </thead>
      <tbody>
        {data.map((row, ri) => (
          <tr key={ri} onClick={() => onRowClick?.(row)} style={{ cursor: onRowClick ? "pointer" : "default", transition: "background 0.15s" }}
            onMouseEnter={e => e.currentTarget.style.background = "#F5F8FF"} onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
            {columns.map((c, ci) => <td key={ci} style={{ padding: "14px 16px", borderBottom: `1px solid ${COLORS.border}` }}>{c.render ? c.render(row) : row[c.key]}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

// ─── SCREENS ───

// Login Screen
const LoginScreen = ({ onLogin, onSignUp }) => {
  const [empLogin, setEmpLogin] = useState(null);
  const ptEmployees = INITIAL_EMPLOYEES.filter(e => e.type === "Part Time");
  return (
    <div style={{ minHeight: "100vh", background: `linear-gradient(135deg, ${COLORS.primaryDark} 0%, ${COLORS.primaryLight} 100%)`, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: COLORS.surface, borderRadius: 16, padding: 40, width: 420, boxShadow: "0 20px 60px rgba(0,0,0,0.3)" }}>
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <div style={{ fontSize: 36, fontWeight: 800, color: COLORS.primary, letterSpacing: -1 }}>QualPay</div>
          <div style={{ color: COLORS.textSecondary, fontSize: 14, marginTop: 4 }}>Employee Pay Tracking System</div>
        </div>
        <div style={{ marginBottom: 16 }}>
          <label style={{ fontSize: 13, fontWeight: 600, color: COLORS.textSecondary, display: "block", marginBottom: 6 }}>Email Address</label>
          <input defaultValue="praveen@qualsharp.com" style={{ width: "100%", padding: "12px 14px", border: `1.5px solid ${COLORS.border}`, borderRadius: 8, fontSize: 14, outline: "none", boxSizing: "border-box" }} />
        </div>
        <div style={{ marginBottom: 24 }}>
          <label style={{ fontSize: 13, fontWeight: 600, color: COLORS.textSecondary, display: "block", marginBottom: 6 }}>Password</label>
          <input type="password" defaultValue="password123" style={{ width: "100%", padding: "12px 14px", border: `1.5px solid ${COLORS.border}`, borderRadius: 8, fontSize: 14, outline: "none", boxSizing: "border-box" }} />
        </div>
        <Button onClick={() => onLogin("admin", null)} style={{ width: "100%", justifyContent: "center", padding: "14px", fontSize: 15 }}>Sign In as Admin</Button>

        <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "20px 0" }}>
          <div style={{ flex: 1, height: 1, background: COLORS.border }} /><span style={{ color: COLORS.textSecondary, fontSize: 13 }}>Employee Login</span><div style={{ flex: 1, height: 1, background: COLORS.border }} />
        </div>

        {!empLogin ? (
          <div>
            <div style={{ fontSize: 12, color: COLORS.textSecondary, marginBottom: 8, textAlign: "center" }}>Select your profile to sign in:</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {ptEmployees.map(emp => (
                <button key={emp.id} onClick={() => setEmpLogin(emp)}
                  style={{ padding: "12px 16px", borderRadius: 8, border: `1.5px solid ${COLORS.border}`, background: "#fff", cursor: "pointer", display: "flex", alignItems: "center", gap: 12, textAlign: "left", transition: "all 0.2s" }}
                  onMouseEnter={e => { e.currentTarget.style.borderColor = COLORS.primary; e.currentTarget.style.background = "#F3F6FC"; }}
                  onMouseLeave={e => { e.currentTarget.style.borderColor = COLORS.border; e.currentTarget.style.background = "#fff"; }}>
                  <div style={{ width: 36, height: 36, borderRadius: "50%", background: COLORS.partTime + "20", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, color: COLORS.partTime, fontSize: 14 }}>{emp.name.charAt(0)}</div>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14, color: COLORS.textPrimary }}>{emp.name}</div>
                    <div style={{ fontSize: 12, color: COLORS.textSecondary }}>{emp.designation} · ${emp.rate}/hr · {emp.department}</div>
                  </div>
                </button>
              ))}
              {INITIAL_EMPLOYEES.filter(e => e.type === "Full Time").slice(0, 2).map(emp => (
                <button key={emp.id} onClick={() => setEmpLogin(emp)}
                  style={{ padding: "12px 16px", borderRadius: 8, border: `1.5px solid ${COLORS.border}`, background: "#fff", cursor: "pointer", display: "flex", alignItems: "center", gap: 12, textAlign: "left", transition: "all 0.2s" }}
                  onMouseEnter={e => { e.currentTarget.style.borderColor = COLORS.primary; e.currentTarget.style.background = "#F3F6FC"; }}
                  onMouseLeave={e => { e.currentTarget.style.borderColor = COLORS.border; e.currentTarget.style.background = "#fff"; }}>
                  <div style={{ width: 36, height: 36, borderRadius: "50%", background: COLORS.fullTime + "20", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, color: COLORS.fullTime, fontSize: 14 }}>{emp.name.charAt(0)}</div>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14, color: COLORS.textPrimary }}>{emp.name}</div>
                    <div style={{ fontSize: 12, color: COLORS.textSecondary }}>{emp.designation} · ${emp.rate.toLocaleString()}/mo · {emp.department}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div>
            <div style={{ background: COLORS.partTime + "10", border: `1.5px solid ${COLORS.partTime}30`, borderRadius: 10, padding: 16, marginBottom: 12, display: "flex", alignItems: "center", gap: 12 }}>
              <div style={{ width: 40, height: 40, borderRadius: "50%", background: COLORS.partTime + "20", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, color: COLORS.partTime, fontSize: 16 }}>{empLogin.name.charAt(0)}</div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 15 }}>{empLogin.name}</div>
                <div style={{ fontSize: 12, color: COLORS.textSecondary }}>{empLogin.designation} · {empLogin.department}</div>
              </div>
            </div>
            <Button onClick={() => onLogin("employee", empLogin)} style={{ width: "100%", justifyContent: "center", padding: "14px", fontSize: 15, background: COLORS.partTime }}>Sign In as {empLogin.name.split(" ")[0]}</Button>
            <button onClick={() => setEmpLogin(null)} style={{ width: "100%", padding: 10, marginTop: 8, border: "none", background: "transparent", cursor: "pointer", fontSize: 13, color: COLORS.textSecondary, fontWeight: 600 }}>← Back to employee list</button>
          </div>
        )}

        <div style={{ textAlign: "center", marginTop: 20, fontSize: 13, color: COLORS.textSecondary }}>
          New company? <span onClick={onSignUp} style={{ color: COLORS.primary, cursor: "pointer", fontWeight: 600 }}>Create Account</span>
        </div>
      </div>
    </div>
  );
};

// Sidebar Navigation
const Sidebar = ({ active, setActive, role, onLogout, currentUser }) => {
  const adminMenu = [
    { id: "dashboard", label: "Dashboard", icon: "dashboard" },
    { id: "employees", label: "Employees", icon: "people" },
    { id: "shifts", label: "Shifts", icon: "leave" },
    { id: "time-tracking", label: "Hours (PT)", icon: "timer" },
    { id: "payroll", label: "Payroll", icon: "money" },
    { id: "pay-impact", label: "Pay Impact", icon: "finance" },
    { id: "leave", label: "Leave Mgmt", icon: "leave" },
    { id: "reports", label: "Reports", icon: "chart" },
    { id: "settings", label: "Settings", icon: "settings" },
  ];
  const empMenu = [
    { id: "emp-dashboard", label: "My Dashboard", icon: "dashboard" },
    { id: "emp-shifts", label: "My Shifts", icon: "leave" },
    { id: "emp-clock", label: "Clock In/Out", icon: "clock" },
    { id: "emp-time", label: "My Timesheet", icon: "timer" },
    { id: "emp-pay", label: "My Pay Stubs", icon: "pay" },
    { id: "emp-leave", label: "My Leave", icon: "leave" },
  ];
  const menu = role === "admin" ? adminMenu : empMenu;

  return (
    <div style={{ width: 240, background: COLORS.primaryDark, minHeight: "100vh", padding: "24px 0", display: "flex", flexDirection: "column" }}>
      <div style={{ padding: "0 20px", marginBottom: 32 }}>
        <div style={{ fontSize: 24, fontWeight: 800, color: "#fff", letterSpacing: -0.5 }}>QualPay</div>
        <div style={{ color: "rgba(255,255,255,0.6)", fontSize: 12, marginTop: 2 }}>{role === "admin" ? "Admin Portal" : currentUser ? currentUser.name : "Employee Portal"}</div>
      </div>
      <div style={{ flex: 1 }}>
        {menu.map(item => (
          <div key={item.id} onClick={() => setActive(item.id)}
            style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 20px", cursor: "pointer", background: active === item.id ? "rgba(255,255,255,0.15)" : "transparent", borderLeft: active === item.id ? "3px solid #fff" : "3px solid transparent", transition: "all 0.2s" }}
            onMouseEnter={e => { if(active !== item.id) e.currentTarget.style.background = "rgba(255,255,255,0.08)"; }}
            onMouseLeave={e => { if(active !== item.id) e.currentTarget.style.background = "transparent"; }}>
            <Icon name={item.icon} size={20} color={active === item.id ? "#fff" : "rgba(255,255,255,0.6)"} />
            <span style={{ color: active === item.id ? "#fff" : "rgba(255,255,255,0.7)", fontSize: 14, fontWeight: active === item.id ? 600 : 400 }}>{item.label}</span>
          </div>
        ))}
      </div>
      <div onClick={onLogout} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 20px", cursor: "pointer", marginTop: "auto" }}
        onMouseEnter={e => e.currentTarget.style.background = "rgba(255,255,255,0.08)"} onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
        <Icon name="logout" size={20} color="rgba(255,255,255,0.6)" />
        <span style={{ color: "rgba(255,255,255,0.7)", fontSize: 14 }}>Sign Out</span>
      </div>
    </div>
  );
};

// Page Header
const PageHeader = ({ title, subtitle, actions }) => (
  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, color: COLORS.textPrimary, margin: 0 }}>{title}</h1>
      {subtitle && <p style={{ color: COLORS.textSecondary, margin: "4px 0 0", fontSize: 14 }}>{subtitle}</p>}
    </div>
    <div style={{ display: "flex", gap: 10 }}>{actions}</div>
  </div>
);

// ─── ADMIN SCREENS ───

const AdminDashboard = ({ setActive, employees = INITIAL_EMPLOYEES }) => {
  const totalPayroll = Math.round(employees.reduce((s, e) => s + toMonthly(e.rate, e.frequency), 0));
  const fullTimeCount = employees.filter(e => e.type === "Full Time").length;
  const partTimeCount = employees.filter(e => e.type === "Part Time").length;
  const deptData = Object.entries(employees.reduce((acc, e) => { acc[e.department] = (acc[e.department] || 0) + toMonthly(e.rate, e.frequency); return acc; }, {})).map(([name, value]) => ({ name, value: Math.round(value) }));

  return (
    <div>
      <PageHeader title="Restaurant Dashboard" subtitle={`Welcome back, Praveen — ${new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}`} />
      <div style={{ display: "flex", gap: 16, marginBottom: 24, flexWrap: "wrap" }}>
        <StatCard title="Monthly Payroll" value={`$${totalPayroll.toLocaleString()}`} subtitle="Based on current employees" icon="money" color={COLORS.primary} trend={2.3} />
        <StatCard title="Total Employees" value={employees.length} subtitle={`${fullTimeCount} full-time, ${partTimeCount} part-time`} icon="people" color={COLORS.success} />
        <StatCard title="Avg. Rate" value={`$${Math.round(totalPayroll / (employees.length || 1)).toLocaleString()}`} subtitle="Per employee" icon="trending" color={COLORS.accent} />
        <StatCard title="Pending Approvals" value="5" subtitle="Timesheets to review" icon="timer" color={COLORS.warning} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 16, marginBottom: 24 }}>
        <Card>
          <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>Monthly Payroll Trend</div>
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={MONTHLY_DATA}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} tickFormatter={v => `$${(v/1000).toFixed(0)}k`} />
              <Tooltip formatter={v => `$${v.toLocaleString()}`} />
              <Area type="monotone" dataKey="total" stroke={COLORS.primary} fill={COLORS.primary + "20"} strokeWidth={2} />
              <Area type="monotone" dataKey="budget" stroke={COLORS.warning} fill="none" strokeWidth={2} strokeDasharray="5 5" />
            </AreaChart>
          </ResponsiveContainer>
        </Card>
        <Card>
          <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>Cost by Department</div>
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie data={deptData} cx="50%" cy="50%" outerRadius={90} innerRadius={50} paddingAngle={3} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                {deptData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
              </Pie>
              <Tooltip formatter={v => `$${v.toLocaleString()}`} />
            </PieChart>
          </ResponsiveContainer>
        </Card>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        <Card>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <div style={{ fontSize: 16, fontWeight: 600 }}>Recent Employees</div>
            <Button variant="ghost" onClick={() => setActive("employees")} style={{ padding: "4px 8px", fontSize: 13 }}>View all</Button>
          </div>
          {employees.slice(0, 5).map(e => (
            <div key={e.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 0", borderBottom: `1px solid ${COLORS.border}` }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div style={{ width: 36, height: 36, borderRadius: "50%", background: COLORS.primary + "15", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, color: COLORS.primary, fontSize: 14 }}>{e.name[0]}</div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{e.name}</div>
                  <div style={{ fontSize: 12, color: COLORS.textSecondary }}>{e.designation}</div>
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>${e.rate.toLocaleString()}</div>
                <div style={{ fontSize: 12, color: COLORS.textSecondary }}>{e.frequency}</div>
              </div>
            </div>
          ))}
        </Card>
        <Card>
          <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>Quick Actions</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {[
              { label: "Run Payroll", icon: "money", color: COLORS.primary, target: "payroll" },
              { label: "Invite Employee", icon: "invite", color: COLORS.success, target: "employees" },
              { label: "Review Timesheets", icon: "timer", color: COLORS.accent, target: "time-tracking" },
              { label: "View Pay Impact", icon: "finance", color: COLORS.partTime, target: "pay-impact" },
              { label: "Export Reports", icon: "download", color: COLORS.textSecondary, target: "reports" },
            ].map(a => (
              <div key={a.label} onClick={() => setActive(a.target)} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 16px", borderRadius: 10, border: `1px solid ${COLORS.border}`, cursor: "pointer", transition: "background 0.15s" }}
                onMouseEnter={e => e.currentTarget.style.background = "#F5F8FF"} onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
                <div style={{ background: a.color + "15", borderRadius: 8, padding: 8 }}><Icon name={a.icon} size={20} color={a.color} /></div>
                <span style={{ fontWeight: 500, fontSize: 14 }}>{a.label}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
};

// ─── FORM FIELD COMPONENT ───
const FormField = ({ label, value, onChange, type = "text", options, disabled, half }) => (
  <div style={{ marginBottom: 14, flex: half ? 1 : undefined, minWidth: half ? 0 : undefined }}>
    <label style={{ fontSize: 12, fontWeight: 600, color: COLORS.textSecondary, display: "block", marginBottom: 4 }}>{label}</label>
    {options ? (
      <select value={value} onChange={e => onChange(e.target.value)} disabled={disabled} style={{ width: "100%", padding: "10px 12px", border: `1.5px solid ${COLORS.border}`, borderRadius: 8, fontSize: 14, boxSizing: "border-box", background: disabled ? "#f5f5f5" : "#fff" }}>
        {options.map(o => <option key={typeof o === "string" ? o : o.value} value={typeof o === "string" ? o : o.value}>{typeof o === "string" ? o : o.label}</option>)}
      </select>
    ) : type === "checkbox" ? (
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 0" }}>
        <input type="checkbox" checked={!!value} onChange={e => onChange(e.target.checked)} style={{ width: 18, height: 18, cursor: "pointer" }} />
        <span style={{ fontSize: 14, color: COLORS.textPrimary }}>{value ? "Yes" : "No"}</span>
      </div>
    ) : (
      <input type={type} value={value} onChange={e => onChange(type === "number" ? +e.target.value : e.target.value)} disabled={disabled} style={{ width: "100%", padding: "10px 12px", border: `1.5px solid ${COLORS.border}`, borderRadius: 8, fontSize: 14, boxSizing: "border-box", background: disabled ? "#f5f5f5" : "#fff" }} />
    )}
  </div>
);

// ─── EMPLOYEE FORM (Add / Edit) ───
const EmployeeForm = ({ employee, onSave, onCancel, isNew }) => {
  const [form, setForm] = useState({ ...employee });
  const set = (key, val) => {
    const updated = { ...form, [key]: val };
    // Auto-sync type/schedule/frequency/trackHours based on employment type
    if (key === "type") {
      if (val === "Part Time") {
        updated.schedule = "Part Time";
        updated.frequency = "hourly";
        updated.trackHours = true;
      } else {
        updated.schedule = "Full Time";
        updated.frequency = "monthly";
        updated.trackHours = false;
      }
    }
    setForm(updated);
  };

  return (
    <Card style={{ border: `2px solid ${COLORS.primary}30`, marginBottom: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <div style={{ fontSize: 18, fontWeight: 700, color: COLORS.primary }}>{isNew ? "Add New Employee" : `Edit — ${employee.name}`}</div>
        <div style={{ display: "flex", gap: 8 }}>
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button onClick={() => onSave(form)}>{isNew ? "Add Employee" : "Save Changes"}</Button>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 0, columnGap: 20 }}>
        <FormField label="Full Name *" value={form.name} onChange={v => set("name", v)} />
        <FormField label="Email" value={form.email} onChange={v => set("email", v)} />
        <FormField label="Phone" value={form.phone} onChange={v => set("phone", v)} />
        <FormField label="Department" value={form.department} onChange={v => set("department", v)} options={["Kitchen", "Dining"]} />
        <FormField label="Role / Designation" value={form.designation} onChange={v => set("designation", v)} />
        <FormField label="Employment Type" value={form.type} onChange={v => set("type", v)} options={["Full Time", "Part Time"]} />
        <FormField label={`${freqLabel(form.frequency)} Rate ($)`} value={form.rate} onChange={v => set("rate", v)} type="number" />
        <FormField label="Pay Frequency" value={form.frequency} onChange={v => set("frequency", v)} options={PAY_FREQUENCIES} />
        <FormField label="Hire Date" value={form.hireDate} onChange={v => set("hireDate", v)} type="date" />
        <FormField label="Hour Allowance (hrs/month)" value={form.hourAllowance} onChange={v => set("hourAllowance", v)} type="number" />
      </div>

      <div style={{ display: "flex", gap: 24, marginTop: 4, paddingTop: 12, borderTop: `1px solid ${COLORS.border}` }}>
        <FormField label="Active" value={form.active} onChange={v => set("active", v)} type="checkbox" />
        <FormField label="Track Hours" value={form.trackHours} onChange={v => set("trackHours", v)} type="checkbox" />
      </div>
    </Card>
  );
};

// ─── DELETE CONFIRMATION MODAL ───
const DeleteConfirm = ({ employee, onConfirm, onCancel }) => (
  <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}>
    <Card style={{ maxWidth: 420, width: "100%", textAlign: "center" }}>
      <div style={{ fontSize: 48, marginBottom: 12 }}>&#9888;</div>
      <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>Delete Employee?</div>
      <div style={{ color: COLORS.textSecondary, fontSize: 14, marginBottom: 24 }}>
        Are you sure you want to remove <strong>{employee.name}</strong> ({employee.designation})? This action cannot be undone.
      </div>
      <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button variant="danger" onClick={onConfirm}>Delete</Button>
      </div>
    </Card>
  </div>
);

const EmployeesScreen = ({ employees, onSelect, onAdd, onUpdate, onDelete }) => {
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const filtered = employees.filter(e => {
    if (filter === "fulltime" && e.type !== "Full Time") return false;
    if (filter === "parttime" && e.type !== "Part Time") return false;
    if (search && !e.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const handleAdd = (form) => { onAdd(form); setShowAdd(false); };
  const handleEditSave = (form) => { onUpdate(form); setEditingId(null); };
  const handleDelete = () => { if (deleteTarget) { onDelete(deleteTarget.id); setDeleteTarget(null); } };

  return (
    <div>
      {deleteTarget && <DeleteConfirm employee={deleteTarget} onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} />}

      <PageHeader title="Employees" subtitle={`${employees.length} team members`} actions={
        <div style={{ display: "flex", gap: 8 }}>
          <Button icon="invite" onClick={() => { setShowAdd(!showAdd); setEditingId(null); }}>{showAdd ? "Cancel" : "Add Employee"}</Button>
        </div>
      } />

      {showAdd && <EmployeeForm employee={{ ...EMPTY_EMPLOYEE }} onSave={handleAdd} onCancel={() => setShowAdd(false)} isNew />}

      {editingId && (() => { const emp = employees.find(e => e.id === editingId); return emp ? <EmployeeForm employee={emp} onSave={handleEditSave} onCancel={() => setEditingId(null)} isNew={false} /> : null; })()}

      <Card>
        <div style={{ display: "flex", gap: 12, marginBottom: 16, alignItems: "center" }}>
          <input placeholder="Search employees..." value={search} onChange={e => setSearch(e.target.value)} style={{ flex: 1, padding: "10px 14px", border: `1.5px solid ${COLORS.border}`, borderRadius: 8, fontSize: 14 }} />
          {["all", "fulltime", "parttime"].map(f => (
            <button key={f} onClick={() => setFilter(f)} style={{ padding: "8px 16px", borderRadius: 20, border: filter === f ? "none" : `1px solid ${COLORS.border}`, background: filter === f ? COLORS.primary : "transparent", color: filter === f ? "#fff" : COLORS.textSecondary, cursor: "pointer", fontSize: 13, fontWeight: 500 }}>
              {f === "all" ? "All" : f === "fulltime" ? "Full Time" : "Part Time"}
            </button>
          ))}
        </div>
        <Table columns={[
          { label: "Employee", key: "name", render: r => (
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div style={{ width: 36, height: 36, borderRadius: "50%", background: (r.department === "Kitchen" ? "#E65100" : "#00695C") + "15", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, color: r.department === "Kitchen" ? "#E65100" : "#00695C", fontSize: 14 }}>{r.name[0]}</div>
              <div><div style={{ fontWeight: 600 }}>{r.name}</div><div style={{ fontSize: 12, color: COLORS.textSecondary }}>{r.email}</div></div>
            </div>
          )},
          { label: "Department", key: "department", render: r => <Badge text={r.department} color={r.department === "Kitchen" ? "#E65100" : "#00695C"} /> },
          { label: "Role", key: "designation" },
          { label: "Type", key: "type", render: r => <Badge text={r.type} color={r.type === "Full Time" ? COLORS.fullTime : COLORS.partTime} /> },
          { label: "Rate", key: "rate", render: r => <span style={{ fontWeight: 600 }}>${r.rate.toLocaleString()}<span style={{ color: COLORS.textSecondary, fontWeight: 400 }}>/{r.frequency === "monthly" ? "mo" : "hr"}</span></span> },
          { label: "Active", key: "active", render: r => <Badge text={r.active ? "Active" : "Inactive"} color={r.active ? COLORS.success : COLORS.error} /> },
          { label: "Track Hrs", key: "trackHours", render: r => <Badge text={r.trackHours ? "Yes" : "No"} color={r.trackHours ? COLORS.accent : COLORS.textSecondary} /> },
          { label: "Actions", render: r => (
            <div style={{ display: "flex", gap: 6 }}>
              <button onClick={(ev) => { ev.stopPropagation(); setEditingId(r.id); setShowAdd(false); }} style={{ padding: "4px 10px", borderRadius: 6, border: `1px solid ${COLORS.primary}`, background: "transparent", color: COLORS.primary, cursor: "pointer", fontSize: 12, fontWeight: 600 }}>Edit</button>
              <button onClick={(ev) => { ev.stopPropagation(); setDeleteTarget(r); }} style={{ padding: "4px 10px", borderRadius: 6, border: `1px solid ${COLORS.error}`, background: "transparent", color: COLORS.error, cursor: "pointer", fontSize: 12, fontWeight: 600 }}>Delete</button>
            </div>
          )},
        ]} data={filtered} onRowClick={onSelect} />
      </Card>
    </div>
  );
};

const EmployeeDetail = ({ employee, onBack, onUpdate, onDelete }) => {
  if (!employee) return null;
  const [editing, setEditing] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const e = employee;
  const monthlyPay = Math.round(toMonthly(e.rate, e.frequency));
  const deductions = [
    { name: "Health Insurance", type: "Fixed", amount: Math.round(monthlyPay * 0.06) },
    { name: "Retirement (401k)", type: "Percentage", amount: Math.round(monthlyPay * 0.04) },
    { name: "Federal Tax", type: "Percentage", amount: Math.round(monthlyPay * 0.08) },
  ];
  const totalDeductions = deductions.reduce((s, d) => s + d.amount, 0);

  if (editing) return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 24 }}>
        <Button variant="ghost" onClick={() => setEditing(false)} icon="back">Cancel Edit</Button>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>Editing: {e.name}</h1>
      </div>
      <EmployeeForm employee={e} onSave={(form) => { onUpdate(form); setEditing(false); }} onCancel={() => setEditing(false)} isNew={false} />
    </div>
  );

  return (
    <div>
      {deleteConfirm && <DeleteConfirm employee={e} onConfirm={() => { onDelete(e.id); }} onCancel={() => setDeleteConfirm(false)} />}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 24 }}>
        <Button variant="ghost" onClick={onBack} icon="back">Back</Button>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>{e.name}</h1>
        <Badge text={e.type} color={e.type === "Full Time" ? COLORS.fullTime : COLORS.partTime} />
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          <Button variant="secondary" onClick={() => setEditing(true)}>Edit Employee</Button>
          <Button variant="danger" onClick={() => setDeleteConfirm(true)}>Delete</Button>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16, marginBottom: 24 }}>
        <Card>
          <div style={{ fontSize: 13, color: COLORS.textSecondary, marginBottom: 4 }}>Base Rate</div>
          <div style={{ fontSize: 28, fontWeight: 700 }}>${e.rate.toLocaleString()}<span style={{ fontSize: 14, color: COLORS.textSecondary }}>{freqSuffix(e.frequency)}</span></div>
        </Card>
        <Card>
          <div style={{ fontSize: 13, color: COLORS.textSecondary, marginBottom: 4 }}>Monthly Gross</div>
          <div style={{ fontSize: 28, fontWeight: 700, color: COLORS.primary }}>${monthlyPay.toLocaleString()}</div>
        </Card>
        <Card>
          <div style={{ fontSize: 13, color: COLORS.textSecondary, marginBottom: 4 }}>Monthly Net</div>
          <div style={{ fontSize: 28, fontWeight: 700, color: COLORS.success }}>${(monthlyPay - totalDeductions).toLocaleString()}</div>
        </Card>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        <Card>
          <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>Profile Information</div>
          {[["Email", e.email], ["Phone", e.phone], ["Department", e.department], ["Role", e.designation], ["Hire Date", e.hireDate], ["Schedule", e.schedule], ["Hour Allowance", `${e.hourAllowance} hrs/month`], ["Active", e.active ? "Yes" : "No"], ["Track Hours", e.trackHours ? "Yes" : "No"]].map(([k, v]) => (
            <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: `1px solid ${COLORS.border}` }}>
              <span style={{ color: COLORS.textSecondary, fontSize: 14 }}>{k}</span>
              <span style={{ fontWeight: 500, fontSize: 14 }}>{v}</span>
            </div>
          ))}
        </Card>
        <Card>
          <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>Deductions</div>
          {deductions.map(d => (
            <div key={d.name} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: `1px solid ${COLORS.border}` }}>
              <div><div style={{ fontWeight: 500, fontSize: 14 }}>{d.name}</div><div style={{ fontSize: 12, color: COLORS.textSecondary }}>{d.type}</div></div>
              <span style={{ fontWeight: 600, color: COLORS.error }}>${d.amount.toLocaleString()}</span>
            </div>
          ))}
          <div style={{ display: "flex", justifyContent: "space-between", padding: "12px 0", fontWeight: 700 }}>
            <span>Total Deductions</span><span style={{ color: COLORS.error }}>${totalDeductions.toLocaleString()}</span>
          </div>
        </Card>
      </div>
    </div>
  );
};

// ─── SHIFTS SCREEN ───
const SHIFT_COLORS = [
  { label: "Gold", value: "#F57F17" },
  { label: "Navy", value: "#0D47A1" },
  { label: "Orange", value: "#FF6F00" },
  { label: "Green", value: "#2E7D32" },
  { label: "Blue", value: "#1E88E5" },
  { label: "Purple", value: "#7B1FA2" },
  { label: "Red", value: "#C62828" },
  { label: "Teal", value: "#00838F" },
];

const ShiftsScreen = ({ employees = INITIAL_EMPLOYEES, shifts = [], onClaimShift, onDropShift, onApproveShift, onRejectShift, onCreateShift, onDeleteShift }) => {
  const [view, setView] = useState("calendar");
  const [filterDay, setFilterDay] = useState("All");
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newShift, setNewShift] = useState({ day: "Tue", label: "", startTime: "10:30 AM", endTime: "2:30 PM", color: "#1E88E5" });
  const ptEmps = employees.filter(e => e.trackHours);
  const empById = {};
  employees.forEach(e => { empById[e.id] = e; });

  const openCount = shifts.filter(s => s.status === "open").length;
  const takenCount = shifts.filter(s => s.status === "taken").length;
  const pendingCount = shifts.filter(s => s.status === "pending_approval").length;
  const totalHoursTaken = shifts.filter(s => s.status === "taken").reduce((s, sh) => s + sh.hours, 0);

  // Helper: parse "10:30 AM" to minutes since midnight
  const parseTime = (t) => {
    const [time, period] = t.split(" ");
    let [h, m] = time.split(":").map(Number);
    if (period === "PM" && h !== 12) h += 12;
    if (period === "AM" && h === 12) h = 0;
    return h * 60 + m;
  };

  const handleSubmitShift = () => {
    if (!newShift.label.trim()) return;
    const dayInfo = WEEK_DAYS.find(d => d.name === newShift.day);
    if (!dayInfo || dayInfo.type === "closed") return;
    const startMin = parseTime(newShift.startTime);
    let endMin = parseTime(newShift.endTime);
    if (endMin <= startMin) endMin += 1440; // handle midnight wrap
    const hours = Math.round(((endMin - startMin) / 60) * 10) / 10;
    if (hours <= 0) return;
    onCreateShift({
      day: dayInfo.name,
      date: dayInfo.date,
      dayIndex: WEEK_DAYS.indexOf(dayInfo),
      label: newShift.label.trim(),
      time: `${newShift.startTime} - ${newShift.endTime}`,
      hours,
      color: newShift.color,
    });
    setNewShift({ day: "Tue", label: "", startTime: "10:30 AM", endTime: "2:30 PM", color: "#1E88E5" });
    setShowCreateForm(false);
  };

  // Hours per employee this week
  const empHours = {};
  ptEmps.forEach(e => { empHours[e.id] = 0; });
  shifts.filter(s => s.assignedTo).forEach(s => { empHours[s.assignedTo] = (empHours[s.assignedTo] || 0) + s.hours; });

  const filteredShifts = filterDay === "All" ? shifts : shifts.filter(s => s.day === filterDay);

  return (
    <div>
      {/* Stats */}
      <div style={{ display: "flex", gap: 16, marginBottom: 20 }}>
        <StatCard title="Open Shifts" value={openCount} subtitle="Available to claim" icon="clock" color={COLORS.success} />
        <StatCard title="Assigned Shifts" value={takenCount} subtitle={`${totalHoursTaken}h total this week`} icon="check" color={COLORS.primary} />
        <StatCard title="Part-Time Staff" value={ptEmps.length} subtitle="Can self-assign shifts" icon="people" color={COLORS.partTime} />
      </div>

      {/* Create Shift */}
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>
        <Button onClick={() => setShowCreateForm(!showCreateForm)} icon="invite">{showCreateForm ? "Cancel" : "+ Create Shift"}</Button>
      </div>
      {showCreateForm && (
        <Card style={{ marginBottom: 16, border: `2px solid ${COLORS.primary}` }}>
          <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 14, display: "flex", alignItems: "center", gap: 8 }}>
            <Icon name="clock" size={20} color={COLORS.primary} />
            New Shift
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr auto", gap: 12, alignItems: "end" }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: COLORS.textSecondary, display: "block", marginBottom: 4 }}>Day</label>
              <select value={newShift.day} onChange={e => setNewShift(p => ({ ...p, day: e.target.value }))} style={{ width: "100%", padding: "8px 10px", border: `1.5px solid ${COLORS.border}`, borderRadius: 8, fontSize: 13 }}>
                {WEEK_DAYS.filter(d => d.type !== "closed").map(d => <option key={d.name} value={d.name}>{d.name} ({d.date})</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: COLORS.textSecondary, display: "block", marginBottom: 4 }}>Shift Name</label>
              <input value={newShift.label} onChange={e => setNewShift(p => ({ ...p, label: e.target.value }))} placeholder="e.g. Late Night, Split" style={{ width: "100%", padding: "8px 10px", border: `1.5px solid ${COLORS.border}`, borderRadius: 8, fontSize: 13, boxSizing: "border-box" }} />
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: COLORS.textSecondary, display: "block", marginBottom: 4 }}>Start Time</label>
              <select value={newShift.startTime} onChange={e => setNewShift(p => ({ ...p, startTime: e.target.value }))} style={{ width: "100%", padding: "8px 10px", border: `1.5px solid ${COLORS.border}`, borderRadius: 8, fontSize: 13 }}>
                {["6:00 AM","6:30 AM","7:00 AM","7:30 AM","8:00 AM","8:30 AM","9:00 AM","9:30 AM","10:00 AM","10:30 AM","11:00 AM","11:30 AM","12:00 PM","12:30 PM","1:00 PM","1:30 PM","2:00 PM","2:30 PM","3:00 PM","3:30 PM","4:00 PM","4:30 PM","5:00 PM","5:30 PM","6:00 PM","6:30 PM","7:00 PM","7:30 PM","8:00 PM"].map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: COLORS.textSecondary, display: "block", marginBottom: 4 }}>End Time</label>
              <select value={newShift.endTime} onChange={e => setNewShift(p => ({ ...p, endTime: e.target.value }))} style={{ width: "100%", padding: "8px 10px", border: `1.5px solid ${COLORS.border}`, borderRadius: 8, fontSize: 13 }}>
                {["9:00 AM","9:30 AM","10:00 AM","10:30 AM","11:00 AM","11:30 AM","12:00 PM","12:30 PM","1:00 PM","1:30 PM","2:00 PM","2:30 PM","3:00 PM","3:30 PM","4:00 PM","4:30 PM","5:00 PM","5:30 PM","6:00 PM","6:30 PM","7:00 PM","7:30 PM","8:00 PM","8:30 PM","9:00 PM","9:30 PM","10:00 PM","10:30 PM","11:00 PM","11:30 PM","12:00 AM"].map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <Button onClick={handleSubmitShift} style={{ whiteSpace: "nowrap" }}>Add Shift</Button>
          </div>
          <div style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 8 }}>
            <label style={{ fontSize: 12, fontWeight: 600, color: COLORS.textSecondary }}>Color:</label>
            {SHIFT_COLORS.map(c => (
              <div key={c.value} onClick={() => setNewShift(p => ({ ...p, color: c.value }))} style={{ width: 22, height: 22, borderRadius: "50%", background: c.value, cursor: "pointer", border: newShift.color === c.value ? "3px solid #333" : "2px solid transparent", boxSizing: "border-box" }} title={c.label} />
            ))}
          </div>
        </Card>
      )}

      {/* Pending Approvals Banner */}
      {pendingCount > 0 && (
        <Card style={{ marginBottom: 16, border: `2px solid ${COLORS.warning}`, background: "#FFF8E1" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
            <Icon name="clock" size={22} color={COLORS.warning} />
            <div style={{ fontWeight: 700, fontSize: 15, color: COLORS.warning }}>Manager Approval Required ({pendingCount})</div>
          </div>
          <div style={{ fontSize: 12, color: COLORS.textSecondary, marginBottom: 12 }}>Mon–Thu shifts need manager approval when a Full Day shift is already assigned on the same day.</div>
          {shifts.filter(s => s.status === "pending_approval").map(s => {
            const emp = empById[s.assignedTo];
            return (
              <div key={s.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px", background: "#fff", borderRadius: 8, marginBottom: 6, border: `1px solid ${COLORS.border}` }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", background: s.color, display: "inline-block" }} />
                  <span style={{ fontWeight: 600 }}>{s.day} {s.date}</span>
                  <span>·</span>
                  <span>{s.label} ({s.time})</span>
                  <span>·</span>
                  <span style={{ fontWeight: 600 }}>{emp ? emp.name : "?"}</span>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <Button style={{ padding: "4px 14px", fontSize: 12, background: COLORS.success, color: "#fff" }} onClick={() => onApproveShift(s.id)}>Approve</Button>
                  <Button variant="ghost" style={{ padding: "4px 14px", fontSize: 12, color: COLORS.error }} onClick={() => onRejectShift(s.id)}>Reject</Button>
                </div>
              </div>
            );
          })}
        </Card>
      )}

      {/* Weekly hours per employee */}
      <Card style={{ marginBottom: 16 }}>
        <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 16 }}>Weekly Hours by Employee</div>
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${ptEmps.length}, 1fr)`, gap: 16 }}>
          {ptEmps.map(e => {
            const hrs = empHours[e.id] || 0;
            const maxHrs = e.hourAllowance ? Math.round(e.hourAllowance / 4.33) : 40;
            return (
              <div key={e.id} style={{ textAlign: "center" }}>
                <div style={{ width: 48, height: 48, borderRadius: "50%", background: COLORS.partTime, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18, fontWeight: 700, margin: "0 auto 8px" }}>{e.name.charAt(0)}</div>
                <div style={{ fontWeight: 600, fontSize: 13 }}>{e.name}</div>
                <div style={{ fontSize: 11, color: COLORS.textSecondary }}>{e.designation} · ${e.rate}{freqSuffix(e.frequency)}</div>
                <div style={{ fontSize: 22, fontWeight: 700, color: COLORS.primary, margin: "4px 0" }}>{hrs}h</div>
                <div style={{ fontSize: 11, color: COLORS.textSecondary, marginBottom: 4 }}>of ~{maxHrs}h weekly target</div>
                <div style={{ height: 6, background: COLORS.border, borderRadius: 3, overflow: "hidden", width: "80%", margin: "0 auto" }}>
                  <div style={{ height: "100%", width: `${Math.min(100, (hrs / maxHrs) * 100)}%`, background: `linear-gradient(90deg, ${COLORS.primary}, ${COLORS.partTime})`, borderRadius: 3 }} />
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* View toggle */}
      <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <Button variant={view === "calendar" ? "primary" : "secondary"} onClick={() => setView("calendar")} icon="leave">Calendar View</Button>
        <Button variant={view === "list" ? "primary" : "secondary"} onClick={() => setView("list")} icon="chart">List View</Button>
      </div>

      {/* Calendar View */}
      {view === "calendar" && (
        <Card>
          <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 12 }}>Weekly Shift Calendar — Mar 30 - Apr 5, 2026</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 2 }}>
            {WEEK_DAYS.map(d => (
              <div key={d.name} style={{ padding: "8px 4px", textAlign: "center", fontSize: 11, fontWeight: 700, color: COLORS.primary, textTransform: "uppercase", background: COLORS.primary + "12", borderRadius: 6 }}>
                <div>{d.name}</div>
                <div style={{ fontSize: 10, fontWeight: 400, opacity: 0.7 }}>{d.date}</div>
              </div>
            ))}
            {WEEK_DAYS.map(d => {
              const dayShifts = shifts.filter(s => s.day === d.name);
              return (
                <div key={"c-" + d.name} style={{ minHeight: 80, background: "#fff", border: `1px solid ${COLORS.border}`, borderRadius: 6, padding: 4, fontSize: 11 }}>
                  {d.type === "closed" ? (
                    <div style={{ color: "#ccc", fontSize: 11, textAlign: "center", paddingTop: 20, fontStyle: "italic" }}>Closed</div>
                  ) : (
                    dayShifts.map(s => {
                      const emp = s.assignedTo ? empById[s.assignedTo] : null;
                      return (
                        <div key={s.id} style={{ padding: "4px 6px", borderRadius: 4, marginBottom: 2, fontSize: 10, borderLeft: `3px solid ${s.color}`, background: s.status === "open" ? "#e8f5e9" : s.status === "pending_approval" ? "#FFF8E1" : "#e8eaf6", cursor: "pointer", position: "relative" }}>
                          <div style={{ fontWeight: 700 }}>{s.label}</div>
                          <div style={{ fontSize: 9, opacity: 0.8 }}>{s.time}</div>
                          {s.status === "pending_approval" ? (
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 1 }}>
                              <span style={{ fontSize: 8, fontWeight: 700, color: COLORS.warning }}>⏳ Pending</span>
                              <span onClick={(e) => { e.stopPropagation(); onDropShift(s.id); }} title="Unassign" style={{ fontSize: 11, color: COLORS.error, cursor: "pointer", fontWeight: 700, lineHeight: 1 }}>×</span>
                            </div>
                          ) : emp ? (
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 1 }}>
                              <span style={{ fontSize: 9, fontWeight: 600 }}>{emp.name.split(" ")[0]}</span>
                              <span onClick={(e) => { e.stopPropagation(); onDropShift(s.id); }} title="Unassign" style={{ fontSize: 11, color: COLORS.error, cursor: "pointer", fontWeight: 700, lineHeight: 1 }}>×</span>
                            </div>
                          ) : <div style={{ fontSize: 9, fontStyle: "italic", marginTop: 1 }}>✓ Open</div>}
                        </div>
                      );
                    })
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* List View */}
      {view === "list" && (
        <Card>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <div style={{ fontWeight: 600, fontSize: 15 }}>Available & Assigned Shifts</div>
            <div style={{ display: "flex", gap: 4 }}>
              {["All", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(d => (
                <Button key={d} variant={filterDay === d ? "primary" : "ghost"} style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => setFilterDay(d)}>{d}</Button>
              ))}
            </div>
          </div>
          <Table
            columns={[
              { label: "Day", key: "day", render: r => <span style={{ fontWeight: 600 }}>{r.day}</span> },
              { label: "Date", key: "date" },
              { label: "Shift", render: r => <span style={{ display: "flex", alignItems: "center", gap: 6 }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: r.color, display: "inline-block" }} />{r.label}</span> },
              { label: "Time", key: "time" },
              { label: "Hours", render: r => <span style={{ fontWeight: 600 }}>{r.hours}h</span> },
              { label: "Status", render: r => <Badge text={r.status === "open" ? "Open" : r.status === "pending_approval" ? "Pending" : "Assigned"} color={r.status === "open" ? COLORS.success : r.status === "pending_approval" ? COLORS.warning : COLORS.primary} /> },
              { label: "Assigned To", render: r => {
                const emp = r.assignedTo ? empById[r.assignedTo] : null;
                return emp ? <span style={{ display: "flex", alignItems: "center", gap: 6 }}><span style={{ width: 22, height: 22, borderRadius: "50%", background: COLORS.partTime, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, fontWeight: 600 }}>{emp.name.charAt(0)}</span>{emp.name}</span> : <span style={{ color: COLORS.textSecondary, fontStyle: "italic" }}>— Unassigned</span>;
              }},
              { label: "Action", render: r => (
                <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                  {r.status === "open" ? (
                    <select style={{ padding: "4px 8px", borderRadius: 6, border: `1px solid ${COLORS.border}`, fontSize: 12, cursor: "pointer" }} onChange={e => { if (e.target.value) onClaimShift(r.id, Number(e.target.value)); e.target.value = ""; }}>
                      <option value="">Assign...</option>
                      {ptEmps.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
                    </select>
                  ) : r.status === "pending_approval" ? (
                    <>
                      <Button style={{ padding: "4px 10px", fontSize: 11, background: COLORS.success, color: "#fff" }} onClick={() => onApproveShift(r.id)}>Approve</Button>
                      <Button variant="ghost" style={{ padding: "4px 10px", fontSize: 11, color: COLORS.error }} onClick={() => onRejectShift(r.id)}>Reject</Button>
                      <Button variant="ghost" style={{ padding: "4px 10px", fontSize: 11 }} onClick={() => onDropShift(r.id)}>Unassign</Button>
                    </>
                  ) : (
                    <Button variant="ghost" style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => onDropShift(r.id)}>Release</Button>
                  )}
                  <button onClick={() => onDeleteShift(r.id)} title="Delete shift" style={{ background: "none", border: "none", cursor: "pointer", color: COLORS.textSecondary, fontSize: 16, padding: "2px 6px", borderRadius: 4, lineHeight: 1 }} onMouseOver={e => e.target.style.color = COLORS.error} onMouseOut={e => e.target.style.color = COLORS.textSecondary}>×</button>
                </div>
              )},
            ]}
            data={filteredShifts}
          />
        </Card>
      )}
    </div>
  );
};

const TimeTrackingScreen = ({ employees = INITIAL_EMPLOYEES }) => {
  const partTimeEmps = employees.filter(e => e.trackHours);
  const [selectedEmp, setSelectedEmp] = useState(partTimeEmps[0]);
  const entries = generateTimeEntries(selectedEmp.id);
  const totalHours = entries.reduce((s, e) => s + e.hours, 0);
  const remainingAllowance = Math.max(0, selectedEmp.hourAllowance - totalHours);
  const utilizationPct = Math.min(100, (totalHours / selectedEmp.hourAllowance) * 100);

  return (
    <div>
      <PageHeader title="Time Tracking" subtitle="Track hours for part-time (hourly) employees only" />

      {/* Info banner */}
      <div style={{ background: "#E3F2FD", border: "1px solid #90CAF9", borderRadius: 10, padding: "14px 20px", marginBottom: 20, display: "flex", alignItems: "center", gap: 12 }}>
        <Icon name="clock" size={22} color={COLORS.primary} />
        <div style={{ fontSize: 14, color: COLORS.primaryDark }}>
          <strong>Part-time employees only.</strong> Full-time salaried staff (Kitchen) are on fixed monthly pay and do not track hours. Only Dining front desk staff (hourly) appear here.
        </div>
      </div>

      {/* Employee selector */}
      <Card style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontWeight: 600, fontSize: 14 }}>Employee:</span>
          <select value={selectedEmp.id} onChange={e => setSelectedEmp(partTimeEmps.find(emp => emp.id === +e.target.value))} style={{ padding: "8px 12px", border: `1.5px solid ${COLORS.border}`, borderRadius: 8, fontSize: 14 }}>
            {partTimeEmps.map(e => <option key={e.id} value={e.id}>{e.name} — {e.designation}</option>)}
          </select>
          <Badge text="Part Time" color={COLORS.partTime} />
          <Badge text="Hourly" color={COLORS.accent} />
          <Badge text={`$${selectedEmp.rate}/hr`} color={COLORS.success} />
        </div>
      </Card>

      {/* Stats row */}
      <div style={{ display: "flex", gap: 16, marginBottom: 20, flexWrap: "wrap" }}>
        <StatCard title="Hours Logged (This Period)" value={`${totalHours.toFixed(1)}h`} subtitle={`of ${selectedEmp.hourAllowance}h allowance`} icon="timer" color={COLORS.primary} />
        <StatCard title="Remaining Allowance" value={`${remainingAllowance.toFixed(1)}h`} subtitle={`${utilizationPct.toFixed(0)}% utilized`} icon="clock" color={remainingAllowance < 20 ? COLORS.warning : COLORS.success} />
        <StatCard title="Estimated Pay (Period)" value={`$${(totalHours * selectedEmp.rate).toLocaleString()}`} subtitle={`${totalHours.toFixed(1)}h x $${selectedEmp.rate}/hr`} icon="money" color={COLORS.accent} />
        <StatCard title="Hourly Rate" value={`$${selectedEmp.rate.toLocaleString()}`} subtitle={selectedEmp.hourAllowance === 208 ? "208h special allowance" : "167h standard allowance"} icon="pay" color={COLORS.partTime} />
      </div>

      {/* Utilization bar */}
      <Card style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
          <span style={{ fontWeight: 600, fontSize: 14 }}>Hour Allowance Utilization — {selectedEmp.name}</span>
          <span style={{ fontWeight: 700, color: utilizationPct > 90 ? COLORS.error : utilizationPct > 70 ? COLORS.warning : COLORS.success }}>{utilizationPct.toFixed(0)}%</span>
        </div>
        <div style={{ background: COLORS.border, borderRadius: 6, height: 14, overflow: "hidden" }}>
          <div style={{ background: utilizationPct > 90 ? COLORS.error : utilizationPct > 70 ? COLORS.warning : COLORS.success, height: "100%", width: `${utilizationPct}%`, borderRadius: 6, transition: "width 0.5s ease" }} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: 12, color: COLORS.textSecondary }}>
          <span>0h</span>
          <span>{selectedEmp.hourAllowance}h</span>
        </div>
      </Card>

      {/* Time entries table */}
      <Card>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <div style={{ fontSize: 16, fontWeight: 600 }}>Time Entries — Week of Mar 24–30</div>
          <div style={{ display: "flex", gap: 8 }}>
            <Button variant="secondary" style={{ padding: "6px 14px", fontSize: 12 }}>Add Manual Entry</Button>
            <Button style={{ padding: "6px 14px", fontSize: 12 }}>Approve All Pending</Button>
          </div>
        </div>
        <Table columns={[
          { label: "Date", key: "date", render: r => <span style={{ fontWeight: 500 }}>{r.date}</span> },
          { label: "Clock In", key: "clockIn", render: r => <span style={{ fontFamily: "monospace", background: "#E8F5E9", padding: "2px 8px", borderRadius: 4, fontSize: 13 }}>{r.clockIn}</span> },
          { label: "Clock Out", key: "clockOut", render: r => <span style={{ fontFamily: "monospace", background: "#FFEBEE", padding: "2px 8px", borderRadius: 4, fontSize: 13 }}>{r.clockOut}</span> },
          { label: "Hours", key: "hours", render: r => <span style={{ fontWeight: 700 }}>{r.hours}h</span> },
          { label: "Pay", render: r => <span style={{ fontWeight: 600, color: COLORS.success }}>${(r.hours * selectedEmp.rate).toFixed(0)}</span> },
          { label: "Status", key: "status", render: r => <Badge text={r.status} color={r.status === "approved" ? COLORS.success : COLORS.warning} /> },
          { label: "Action", render: r => r.status === "pending" ? <div style={{ display: "flex", gap: 6 }}><Button variant="primary" style={{ padding: "4px 12px", fontSize: 12 }}>Approve</Button><Button variant="ghost" style={{ padding: "4px 12px", fontSize: 12 }}>Reject</Button></div> : <span style={{ color: COLORS.textSecondary, fontSize: 13 }}>—</span> },
        ]} data={entries} />
      </Card>

      {/* All part-time summary */}
      <Card style={{ marginTop: 16 }}>
        <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>All Part-Time Staff Summary — March 2026</div>
        <Table columns={[
          { label: "Employee", render: r => (
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ width: 32, height: 32, borderRadius: "50%", background: "#00695C15", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, color: "#00695C", fontSize: 12 }}>{r.name[0]}</div>
              <div><div style={{ fontWeight: 600 }}>{r.name}</div><div style={{ fontSize: 12, color: COLORS.textSecondary }}>{r.designation} — {r.department}</div></div>
            </div>
          )},
          { label: "Rate", render: r => <span style={{ fontWeight: 600 }}>${r.rate}/hr</span> },
          { label: "Allowance", render: r => <span>{r.hourAllowance}h/mo</span> },
          { label: "Est. Hours", render: () => <span>{(100 + Math.floor(Math.random() * 40))}h</span> },
          { label: "Est. Pay", render: r => { const hrs = 100 + Math.floor(Math.random() * 40); return <span style={{ fontWeight: 700, color: COLORS.success }}>${(hrs * r.rate).toLocaleString()}</span>; }},
          { label: "Status", render: () => <Badge text="Active" color={COLORS.success} /> },
        ]} data={partTimeEmps} />
      </Card>
    </div>
  );
};

const PayrollScreen = ({ employees = INITIAL_EMPLOYEES }) => {
  const payRuns = [
    { period: "Mar 1–31, 2026", status: "Draft", gross: 43100, deductions: 7758, net: 35342, employees: 12 },
    { period: "Feb 1–28, 2026", status: "Finalized", gross: 42800, deductions: 7704, net: 35096, employees: 12 },
    { period: "Jan 1–31, 2026", status: "Finalized", gross: 41500, deductions: 7470, net: 34030, employees: 11 },
  ];
  return (
    <div>
      <PageHeader title="Payroll" subtitle="Manage pay runs and process payroll" actions={<Button icon="money">Create Pay Run</Button>} />
      <div style={{ display: "flex", gap: 16, marginBottom: 24, flexWrap: "wrap" }}>
        <StatCard title="Current Period" value="March 2026" subtitle="Monthly pay period" icon="leave" color={COLORS.primary} />
        <StatCard title="Total Gross" value="$43,100" subtitle="9 salaried + 3 hourly" icon="money" color={COLORS.success} />
        <StatCard title="Total Deductions" value="$7,758" subtitle="18% avg deduction rate" icon="trending" color={COLORS.error} />
        <StatCard title="Net Payroll" value="$35,342" subtitle="Ready for disbursement" icon="pay" color={COLORS.accent} />
      </div>
      <Card>
        <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>Pay Run History</div>
        <Table columns={[
          { label: "Period", key: "period", render: r => <span style={{ fontWeight: 600 }}>{r.period}</span> },
          { label: "Status", key: "status", render: r => <Badge text={r.status} color={r.status === "Draft" ? COLORS.warning : COLORS.success} /> },
          { label: "Employees", key: "employees" },
          { label: "Gross", key: "gross", render: r => `$${r.gross.toLocaleString()}` },
          { label: "Deductions", key: "deductions", render: r => <span style={{ color: COLORS.error }}>${r.deductions.toLocaleString()}</span> },
          { label: "Net", key: "net", render: r => <span style={{ fontWeight: 700, color: COLORS.success }}>${r.net.toLocaleString()}</span> },
          { label: "Action", render: r => r.status === "Draft" ? <Button style={{ padding: "6px 14px", fontSize: 13 }}>Process</Button> : <Button variant="secondary" icon="download" style={{ padding: "6px 14px", fontSize: 13 }}>PDF</Button> },
        ]} data={payRuns} />
      </Card>
      <Card style={{ marginTop: 16 }}>
        <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>March 2026 — Employee Breakdown</div>
        <Table columns={[
          { label: "Employee", key: "name", render: r => <div style={{ display: "flex", alignItems: "center", gap: 10 }}><div style={{ width: 30, height: 30, borderRadius: "50%", background: COLORS.primary + "15", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, color: COLORS.primary, fontSize: 12 }}>{r.name[0]}</div><span style={{ fontWeight: 500 }}>{r.name}</span></div> },
          { label: "Type", key: "type", render: r => <Badge text={freqLabel(r.frequency)} color={r.frequency === "monthly" ? COLORS.fullTime : COLORS.partTime} /> },
          { label: "Rate", key: "rate", render: r => <span>${r.rate.toLocaleString()}{freqSuffix(r.frequency)}</span> },
          { label: "Freq", render: r => <Badge text={freqLabel(r.frequency)} color={r.frequency === "monthly" ? COLORS.fullTime : COLORS.partTime} /> },
          { label: "Gross (Mo)", render: r => <span style={{ fontWeight: 600 }}>${Math.round(toMonthly(r.rate, r.frequency)).toLocaleString()}</span> },
          { label: "Deductions", render: r => { const g = toMonthly(r.rate, r.frequency); return <span style={{ color: COLORS.error }}>${Math.round(g * 0.18).toLocaleString()}</span>; }},
          { label: "Net Pay", render: r => { const g = toMonthly(r.rate, r.frequency); return <span style={{ fontWeight: 700, color: COLORS.success }}>${Math.round(g * 0.82).toLocaleString()}</span>; }},
        ]} data={employees} />
      </Card>
    </div>
  );
};

// ─── PAY IMPACT SCREEN ───
const PayImpactScreen = ({ employees = INITIAL_EMPLOYEES }) => {
  const fullTimeEmployees = employees.filter(e => e.type === "Full Time");
  const partTimeEmployees = employees.filter(e => e.type === "Part Time");
  const ftTotal = Math.round(fullTimeEmployees.reduce((s, e) => s + toMonthly(e.rate, e.frequency), 0));
  const ptEstimate = Math.round(partTimeEmployees.reduce((s, e) => s + toMonthly(e.rate, e.frequency), 0));
  const totalMonthly = ftTotal + ptEstimate;
  const totalAnnual = totalMonthly * 12;
  const deductionRate = 0.18;
  const totalDeductions = Math.round(totalMonthly * deductionRate);
  const netPayroll = totalMonthly - totalDeductions;

  const empCostData = employees.map(e => ({
    name: e.name.split(" ")[0],
    gross: Math.round(toMonthly(e.rate, e.frequency)),
    deductions: Math.round(toMonthly(e.rate, e.frequency) * deductionRate),
    net: Math.round(toMonthly(e.rate, e.frequency) * (1 - deductionRate)),
  }));

  const cashFlowData = MONTHS.map((m, i) => {
    const revenue = 85000 + Math.random() * 15000;
    const payroll = MONTHLY_DATA[i].total;
    const otherCosts = 12000 + Math.random() * 3000;
    return { month: m, revenue: Math.round(revenue), payroll: Math.round(payroll), otherCosts: Math.round(otherCosts), profit: Math.round(revenue - payroll - otherCosts) };
  });

  const ratioData = MONTHS.map((m, i) => ({
    month: m,
    payrollToRevenue: +((MONTHLY_DATA[i].total / cashFlowData[i].revenue) * 100).toFixed(1),
    target: 50,
  }));

  return (
    <div>
      <PageHeader title="Monthly Pay Impact on Finances" subtitle="Understand how payroll affects your company's financial health" />

      <div style={{ display: "flex", gap: 16, marginBottom: 24, flexWrap: "wrap" }}>
        <StatCard title="Monthly Payroll" value={`$${totalMonthly.toLocaleString()}`} subtitle={`Fixed: $${ftTotal.toLocaleString()} + Variable: ~$${ptEstimate.toLocaleString()}`} icon="money" color={COLORS.primary} />
        <StatCard title="Annual Payroll Cost" value={`$${totalAnnual.toLocaleString()}`} subtitle="Projected at current rates" icon="finance" color={COLORS.primaryDark} />
        <StatCard title="Monthly Deductions" value={`$${totalDeductions.toLocaleString()}`} subtitle={`${(deductionRate * 100).toFixed(0)}% average rate`} icon="trending" color={COLORS.error} />
        <StatCard title="Net Disbursement" value={`$${netPayroll.toLocaleString()}`} subtitle="Actual cash outflow" icon="pay" color={COLORS.success} />
      </div>

      {/* Cash Flow Impact */}
      <div style={{ display: "grid", gridTemplateColumns: "3fr 2fr", gap: 16, marginBottom: 24 }}>
        <Card>
          <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 4 }}>Revenue vs Payroll vs Profit</div>
          <div style={{ fontSize: 12, color: COLORS.textSecondary, marginBottom: 16 }}>Monthly cash flow breakdown showing payroll impact</div>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={cashFlowData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} tickFormatter={v => `$${(v / 1000).toFixed(0)}k`} />
              <Tooltip formatter={v => `$${v.toLocaleString()}`} />
              <Legend />
              <Bar dataKey="revenue" fill="#2E7D32" name="Revenue" radius={[4, 4, 0, 0]} />
              <Bar dataKey="payroll" fill="#1565C0" name="Payroll" radius={[4, 4, 0, 0]} />
              <Bar dataKey="profit" fill="#FF6F00" name="Profit" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>

        <Card>
          <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 4 }}>Payroll-to-Revenue Ratio</div>
          <div style={{ fontSize: 12, color: COLORS.textSecondary, marginBottom: 16 }}>Target: below 50% of revenue</div>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={ratioData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} domain={[30, 70]} tickFormatter={v => `${v}%`} />
              <Tooltip formatter={v => `${v}%`} />
              <Legend />
              <Line type="monotone" dataKey="payrollToRevenue" stroke={COLORS.primary} strokeWidth={2.5} name="Actual %" dot={{ fill: COLORS.primary, r: 4 }} />
              <Line type="monotone" dataKey="target" stroke={COLORS.error} strokeWidth={2} strokeDasharray="5 5" name="Target %" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </Card>
      </div>

      {/* Per-employee cost breakdown */}
      <Card style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 4 }}>Per-Employee Monthly Cost Breakdown</div>
        <div style={{ fontSize: 12, color: COLORS.textSecondary, marginBottom: 16 }}>Gross pay vs deductions for each team member</div>
        <ResponsiveContainer width="100%" height={320}>
          <BarChart data={empCostData} layout="vertical">
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis type="number" tick={{ fontSize: 12 }} tickFormatter={v => `$${(v / 1000).toFixed(1)}k`} />
            <YAxis type="category" dataKey="name" tick={{ fontSize: 12 }} width={90} />
            <Tooltip formatter={v => `$${v.toLocaleString()}`} />
            <Legend />
            <Bar dataKey="net" stackId="a" fill={COLORS.success} name="Net Pay" />
            <Bar dataKey="deductions" stackId="a" fill={COLORS.error + "88"} name="Deductions" radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Card>

      {/* Detailed financial impact table */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 24 }}>
        <Card>
          <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>Full-Time Payroll Impact</div>
          <div style={{ background: COLORS.primary + "08", borderRadius: 8, padding: 16, marginBottom: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
              <span style={{ fontWeight: 600 }}>Monthly Fixed Cost</span>
              <span style={{ fontWeight: 700, fontSize: 18 }}>${ftTotal.toLocaleString()}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
              <span style={{ color: COLORS.textSecondary }}>Annual Projection</span>
              <span style={{ fontWeight: 600 }}>${(ftTotal * 12).toLocaleString()}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ color: COLORS.textSecondary }}>% of Total Payroll</span>
              <span style={{ fontWeight: 600 }}>{((ftTotal / totalMonthly) * 100).toFixed(1)}%</span>
            </div>
          </div>
          {fullTimeEmployees.map(e => (
            <div key={e.id} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: `1px solid ${COLORS.border}` }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div style={{ width: 28, height: 28, borderRadius: "50%", background: COLORS.fullTime + "15", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, color: COLORS.fullTime, fontSize: 11 }}>{e.name[0]}</div>
                <span style={{ fontSize: 14 }}>{e.name}</span>
              </div>
              <span style={{ fontWeight: 600 }}>${e.rate.toLocaleString()}</span>
            </div>
          ))}
        </Card>
        <Card>
          <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>Part-Time Variable Cost</div>
          <div style={{ background: COLORS.partTime + "08", borderRadius: 8, padding: 16, marginBottom: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
              <span style={{ fontWeight: 600 }}>Estimated Monthly Cost</span>
              <span style={{ fontWeight: 700, fontSize: 18 }}>~${ptEstimate.toLocaleString()}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
              <span style={{ color: COLORS.textSecondary }}>Based on ~120 hrs/month avg</span>
              <span style={{ fontWeight: 600 }}>variable</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ color: COLORS.textSecondary }}>% of Total Payroll</span>
              <span style={{ fontWeight: 600 }}>{((ptEstimate / totalMonthly) * 100).toFixed(1)}%</span>
            </div>
          </div>
          {partTimeEmployees.map(e => (
            <div key={e.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: `1px solid ${COLORS.border}` }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div style={{ width: 28, height: 28, borderRadius: "50%", background: COLORS.partTime + "15", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, color: COLORS.partTime, fontSize: 11 }}>{e.name[0]}</div>
                <div><div style={{ fontSize: 14 }}>{e.name}</div><div style={{ fontSize: 11, color: COLORS.textSecondary }}>{e.hourAllowance}h allowance</div></div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontWeight: 600 }}>${e.rate.toLocaleString()}/hr</div>
                <div style={{ fontSize: 11, color: COLORS.textSecondary }}>~${Math.round(toMonthly(e.rate, e.frequency)).toLocaleString()}/mo</div>
              </div>
            </div>
          ))}
        </Card>
      </div>

      {/* Monthly trend table */}
      <Card>
        <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>12-Month Financial Impact Summary</div>
        <Table columns={[
          { label: "Month", key: "month", render: r => <span style={{ fontWeight: 600 }}>{r.month} 2026</span> },
          { label: "Revenue", render: r => `$${cashFlowData[MONTHS.indexOf(r.month)]?.revenue.toLocaleString() || "—"}` },
          { label: "Full-Time", key: "fullTime", render: r => `$${r.fullTime.toLocaleString()}` },
          { label: "Part-Time", key: "partTime", render: r => `$${r.partTime.toLocaleString()}` },
          { label: "Total Payroll", key: "total", render: r => <span style={{ fontWeight: 600 }}>${r.total.toLocaleString()}</span> },
          { label: "Deductions", key: "deductions", render: r => <span style={{ color: COLORS.error }}>${r.deductions.toLocaleString()}</span> },
          { label: "Net Payroll", key: "net", render: r => <span style={{ fontWeight: 600, color: COLORS.success }}>${r.net.toLocaleString()}</span> },
          { label: "Payroll %", render: r => { const rev = cashFlowData[MONTHS.indexOf(r.month)]?.revenue || 1; const pct = ((r.total / rev) * 100).toFixed(1); return <Badge text={`${pct}%`} color={pct > 50 ? COLORS.error : COLORS.success} />; }},
        ]} data={MONTHLY_DATA} />
      </Card>
    </div>
  );
};

const LeaveScreen = () => (
  <div>
    <PageHeader title="Leave Management" subtitle="Configure leave types and manage requests" actions={<Button>Add Leave Type</Button>} />
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 24 }}>
      <Card>
        <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>Leave Types</div>
        {[
          { name: "Paid Time Off", accrual: "1.25 days/month", balance: "15 days/year", color: COLORS.primary },
          { name: "Sick Leave", accrual: "0.5 days/month", balance: "6 days/year", color: COLORS.error },
          { name: "Vacation", accrual: "Annual grant", balance: "10 days/year", color: COLORS.success },
          { name: "Personal", accrual: "Annual grant", balance: "3 days/year", color: COLORS.accent },
          { name: "Unpaid Leave", accrual: "N/A", balance: "As needed", color: COLORS.textSecondary },
        ].map(lt => (
          <div key={lt.name} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 0", borderBottom: `1px solid ${COLORS.border}` }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ width: 10, height: 10, borderRadius: "50%", background: lt.color }} />
              <div><div style={{ fontWeight: 600, fontSize: 14 }}>{lt.name}</div><div style={{ fontSize: 12, color: COLORS.textSecondary }}>{lt.accrual}</div></div>
            </div>
            <Badge text={lt.balance} color={lt.color} />
          </div>
        ))}
      </Card>
      <Card>
        <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>Pending Requests</div>
        {[
          { emp: "Carlos", type: "Vacation", dates: "Apr 7-11", days: 5, status: "pending" },
          { emp: "Kristina", type: "PTO", dates: "Apr 3", days: 1, status: "pending" },
          { emp: "Syed", type: "Sick", dates: "Mar 28", days: 1, status: "approved" },
        ].map((r, i) => (
          <div key={i} style={{ padding: "12px 0", borderBottom: `1px solid ${COLORS.border}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
              <span style={{ fontWeight: 600 }}>{r.emp}</span>
              <Badge text={r.status} color={r.status === "pending" ? COLORS.warning : COLORS.success} />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: COLORS.textSecondary }}>
              <span>{r.type} — {r.dates}</span><span>{r.days} day(s)</span>
            </div>
            {r.status === "pending" && <div style={{ display: "flex", gap: 8, marginTop: 8 }}><Button style={{ padding: "4px 14px", fontSize: 12 }}>Approve</Button><Button variant="ghost" style={{ padding: "4px 14px", fontSize: 12 }}>Reject</Button></div>}
          </div>
        ))}
      </Card>
    </div>
  </div>
);

const ReportsScreen = () => (
  <div>
    <PageHeader title="Reports & Exports" subtitle="Generate payroll reports and financial exports" />
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16, marginBottom: 24 }}>
      {[
        { title: "Payroll Register", desc: "Full payroll breakdown by period", icon: "money" },
        { title: "Hours Report", desc: "Employee hours by date range", icon: "timer" },
        { title: "Leave Balances", desc: "Current leave balances for all employees", icon: "leave" },
        { title: "Deductions Summary", desc: "All deductions by type and employee", icon: "trending" },
        { title: "Pay Stubs (Batch)", desc: "Generate PDF stubs for all employees", icon: "download" },
        { title: "Financial Impact", desc: "Payroll impact on company finances", icon: "finance" },
      ].map(r => (
        <Card key={r.title} onClick={() => {}} style={{ cursor: "pointer" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
            <div style={{ background: COLORS.primary + "15", borderRadius: 10, padding: 10 }}><Icon name={r.icon} size={22} color={COLORS.primary} /></div>
            <div style={{ fontWeight: 600, fontSize: 15 }}>{r.title}</div>
          </div>
          <div style={{ fontSize: 13, color: COLORS.textSecondary, marginBottom: 14 }}>{r.desc}</div>
          <div style={{ display: "flex", gap: 8 }}>
            <Button variant="secondary" style={{ padding: "6px 14px", fontSize: 12 }} icon="download">CSV</Button>
            <Button variant="secondary" style={{ padding: "6px 14px", fontSize: 12 }} icon="download">PDF</Button>
          </div>
        </Card>
      ))}
    </div>
  </div>
);

const SettingsScreen = () => (
  <div>
    <PageHeader title="Company Settings" subtitle="Configure QualPay for your organization" />
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
      <Card>
        <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>Company Profile</div>
        {[["Restaurant Name", "QualSharp Restaurant"], ["Currency", "USD ($)"], ["Timezone", "America/New_York"], ["Pay Period", "Monthly"], ["Business Type", "Restaurant / Food Service"]].map(([k, v]) => (
          <div key={k} style={{ marginBottom: 14 }}>
            <label style={{ fontSize: 12, fontWeight: 600, color: COLORS.textSecondary, display: "block", marginBottom: 4 }}>{k}</label>
            <input defaultValue={v} style={{ width: "100%", padding: "10px 12px", border: `1.5px solid ${COLORS.border}`, borderRadius: 8, fontSize: 14, boxSizing: "border-box" }} />
          </div>
        ))}
        <Button style={{ marginTop: 8 }}>Save Changes</Button>
      </Card>
      <Card>
        <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>Overtime Rules</div>
        {[
          { name: "Standard OT", threshold: "40 hrs/week", multiplier: "1.5x" },
          { name: "Weekend OT", threshold: "Any weekend hours", multiplier: "1.75x" },
          { name: "Holiday OT", threshold: "Any holiday hours", multiplier: "2.0x" },
        ].map(r => (
          <div key={r.name} style={{ display: "flex", justifyContent: "space-between", padding: "12px 0", borderBottom: `1px solid ${COLORS.border}` }}>
            <div><div style={{ fontWeight: 600, fontSize: 14 }}>{r.name}</div><div style={{ fontSize: 12, color: COLORS.textSecondary }}>{r.threshold}</div></div>
            <Badge text={r.multiplier} color={COLORS.accent} />
          </div>
        ))}
        <Button variant="secondary" style={{ marginTop: 12 }}>Add OT Rule</Button>
      </Card>
    </div>
  </div>
);

// ─── EMPLOYEE PORTAL SCREENS ───
const EmpDashboard = ({ employees = INITIAL_EMPLOYEES, currentUser, shifts = [] }) => {
  const emp = currentUser || employees[0];
  const monthlyGross = Math.round(toMonthly(emp.rate, emp.frequency));
  const deductions = Math.round(monthlyGross * 0.18);
  const net = monthlyGross - deductions;
  const myShifts = shifts.filter(s => s.assignedTo === emp.id && (s.status === "taken" || s.status === "pending_approval"));
  const myHoursThisWeek = myShifts.reduce((sum, s) => sum + s.hours, 0);
  const estWeeklyPay = emp.frequency === "hourly" ? Math.round(myHoursThisWeek * emp.rate) : Math.round(monthlyGross / 4.33);
  return (
    <div>
      <PageHeader title="My Dashboard" subtitle={`Welcome, ${emp.name}`} />
      <div style={{ display: "flex", gap: 16, marginBottom: 24, flexWrap: "wrap" }}>
        <StatCard title={emp.frequency === "hourly" ? "Rate" : "Monthly Gross"} value={emp.frequency === "hourly" ? `$${emp.rate}/hr` : `$${monthlyGross.toLocaleString()}`} icon="money" color={COLORS.primary} />
        <StatCard title="Shifts This Week" value={myShifts.length} subtitle={`${myHoursThisWeek.toFixed(1)} hours total`} icon="leave" color={COLORS.accent} />
        <StatCard title={emp.frequency === "hourly" ? "Est. Weekly Pay" : "Net Pay"} value={emp.frequency === "hourly" ? `$${estWeeklyPay.toLocaleString()}` : `$${net.toLocaleString()}`} icon="pay" color={COLORS.success} />
        <StatCard title="PTO Balance" value="8.5 days" subtitle="Used 6.5 of 15" icon="leave" color={COLORS.warning} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        <Card>
          <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>Recent Pay Stubs</div>
          {["March 2026", "February 2026", "January 2026"].map((m, i) => (
            <div key={m} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 0", borderBottom: `1px solid ${COLORS.border}` }}>
              <div><div style={{ fontWeight: 600 }}>{m}</div><div style={{ fontSize: 12, color: COLORS.textSecondary }}>Paid on {["Mar 31", "Feb 28", "Jan 31"][i]}</div></div>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span style={{ fontWeight: 700, color: COLORS.success }}>${(net - i * 50).toLocaleString()}</span>
                <Button variant="secondary" icon="download" style={{ padding: "4px 10px", fontSize: 12 }}>PDF</Button>
              </div>
            </div>
          ))}
        </Card>
        <Card>
          <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>My Pay Trend</div>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={MONTHS.slice(0, 6).map((m, i) => ({ month: m, net: net - Math.floor(Math.random() * 200 - 100) }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} tickFormatter={v => `$${(v/1000).toFixed(1)}k`} />
              <Tooltip formatter={v => `$${v.toLocaleString()}`} />
              <Line type="monotone" dataKey="net" stroke={COLORS.success} strokeWidth={2.5} dot={{ fill: COLORS.success, r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </Card>
      </div>
    </div>
  );
};

const EmpClockScreen = () => {
  const [clockedIn, setClockedIn] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => { if (clockedIn) { const t = setInterval(() => setElapsed(e => e + 1), 1000); return () => clearInterval(t); } }, [clockedIn]);
  const fmt = s => `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  return (
    <div>
      <PageHeader title="Clock In / Out" subtitle="Track your work hours in real time" />
      <div style={{ display: "flex", justifyContent: "center", marginBottom: 32 }}>
        <Card style={{ textAlign: "center", padding: 40, maxWidth: 400, width: "100%" }}>
          <div style={{ fontSize: 48, fontWeight: 700, fontFamily: "monospace", color: clockedIn ? COLORS.success : COLORS.textSecondary, marginBottom: 8 }}>{fmt(elapsed)}</div>
          <div style={{ color: COLORS.textSecondary, marginBottom: 24, fontSize: 14 }}>{clockedIn ? "You are currently clocked in" : "You are not clocked in"}</div>
          <button onClick={() => { setClockedIn(!clockedIn); if (clockedIn) setElapsed(0); }}
            style={{ width: 140, height: 140, borderRadius: "50%", border: "none", background: clockedIn ? COLORS.error : COLORS.success, color: "#fff", fontSize: 18, fontWeight: 700, cursor: "pointer", boxShadow: `0 8px 25px ${clockedIn ? COLORS.error : COLORS.success}40`, transition: "all 0.3s" }}
            onMouseEnter={e => e.target.style.transform = "scale(1.05)"} onMouseLeave={e => e.target.style.transform = "scale(1)"}>
            {clockedIn ? "CLOCK OUT" : "CLOCK IN"}
          </button>
          <div style={{ marginTop: 24, color: COLORS.textSecondary, fontSize: 13 }}>Today: {new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</div>
        </Card>
      </div>
      <Card>
        <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>Today's Log</div>
        <Table columns={[
          { label: "Clock In", render: () => <span style={{ fontFamily: "monospace" }}>09:02</span> },
          { label: "Clock Out", render: () => <span style={{ fontFamily: "monospace" }}>{clockedIn ? "—" : "17:15"}</span> },
          { label: "Break", render: () => "30 min" },
          { label: "Hours", render: () => <span style={{ fontWeight: 600 }}>{clockedIn ? "In progress" : "7.7h"}</span> },
          { label: "Status", render: () => <Badge text={clockedIn ? "Active" : "Completed"} color={clockedIn ? COLORS.success : COLORS.primary} /> },
        ]} data={[{}]} />
      </Card>
    </div>
  );
};

const EmpTimesheet = () => {
  const entries = generateTimeEntries(1);
  const totalHours = entries.reduce((s, e) => s + e.hours, 0);
  return (
    <div>
      <PageHeader title="My Timesheet" subtitle="Week of March 24–30, 2026" actions={<Button>Submit for Approval</Button>} />
      <div style={{ display: "flex", gap: 16, marginBottom: 20 }}>
        <StatCard title="Total Hours" value={`${totalHours.toFixed(1)}h`} icon="timer" color={COLORS.primary} />
        <StatCard title="Regular Hours" value={`${Math.min(totalHours, 40).toFixed(1)}h`} icon="clock" color={COLORS.success} />
        <StatCard title="Overtime" value={`${Math.max(0, totalHours - 40).toFixed(1)}h`} icon="trending" color={COLORS.accent} />
      </div>
      <Card>
        <Table columns={[
          { label: "Date", key: "date", render: r => <span style={{ fontWeight: 500 }}>{r.date}</span> },
          { label: "Clock In", key: "clockIn", render: r => <span style={{ fontFamily: "monospace" }}>{r.clockIn}</span> },
          { label: "Clock Out", key: "clockOut", render: r => <span style={{ fontFamily: "monospace" }}>{r.clockOut}</span> },
          { label: "Hours", key: "hours", render: r => <span style={{ fontWeight: 600 }}>{r.hours}h</span> },
          { label: "Status", key: "status", render: r => <Badge text={r.status} color={r.status === "approved" ? COLORS.success : COLORS.warning} /> },
        ]} data={entries} />
      </Card>
    </div>
  );
};

const EmpPayStubs = ({ employees = INITIAL_EMPLOYEES, currentUser }) => {
  const emp = currentUser || employees[0];
  const monthlyGross = Math.round(toMonthly(emp.rate, emp.frequency));
  const stubs = MONTHS.slice(0, 3).reverse().map((m, i) => ({ month: `${m} 2026`, gross: monthlyGross, deductions: Math.round(monthlyGross * 0.18), net: Math.round(monthlyGross * 0.82) }));
  return (
    <div>
      <PageHeader title="My Pay Stubs" subtitle="View and download your pay history" />
      {stubs.map((s, i) => (
        <Card key={i} style={{ marginBottom: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 16 }}>{s.month}</div>
              <div style={{ display: "flex", gap: 20, marginTop: 6, fontSize: 14 }}>
                <span>Gross: <strong>${s.gross.toLocaleString()}</strong></span>
                <span style={{ color: COLORS.error }}>Deductions: <strong>${s.deductions.toLocaleString()}</strong></span>
                <span style={{ color: COLORS.success }}>Net: <strong>${s.net.toLocaleString()}</strong></span>
              </div>
            </div>
            <Button variant="secondary" icon="download">Download PDF</Button>
          </div>
        </Card>
      ))}
    </div>
  );
};

const EmpShiftsScreen = ({ currentUser, shifts = [], onClaimShift, onDropShift }) => {
  const emp = currentUser;
  if (!emp) return <div>Please log in</div>;
  const myShifts = shifts.filter(s => s.assignedTo === emp.id);
  const openShifts = shifts.filter(s => s.status === "open");
  const totalHours = myShifts.filter(s => s.status === "taken").reduce((sum, s) => sum + s.hours, 0);
  const estPay = emp.frequency === "hourly" ? Math.round(totalHours * emp.rate) : null;

  return (
    <div>
      <PageHeader title="My Shifts" subtitle={`${emp.name} — Shift Self-Assignment`} />
      <div style={{ display: "flex", gap: 16, marginBottom: 24, flexWrap: "wrap" }}>
        <StatCard title="Assigned Shifts" value={myShifts.filter(s => s.status === "taken").length} icon="leave" color={COLORS.primary} />
        <StatCard title="Pending Approval" value={myShifts.filter(s => s.status === "pending_approval").length} icon="timer" color={COLORS.warning} />
        <StatCard title="Hours This Week" value={`${totalHours.toFixed(1)}h`} icon="clock" color={COLORS.success} />
        {estPay !== null && <StatCard title="Est. Pay (Week)" value={`$${estPay}`} subtitle={`${totalHours.toFixed(1)}h × $${emp.rate}/hr`} icon="money" color={COLORS.accent} />}
      </div>

      <Card style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16, display: "flex", alignItems: "center", gap: 8 }}>
          <Icon name="check" size={20} color={COLORS.primary} /> My Assigned Shifts
        </div>
        {myShifts.length === 0 ? (
          <div style={{ padding: 20, textAlign: "center", color: COLORS.textSecondary }}>No shifts assigned yet. Pick up open shifts below!</div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 12 }}>
            {myShifts.map(s => (
              <div key={s.id} style={{ border: `1.5px solid ${s.status === "pending_approval" ? COLORS.warning : COLORS.primary}30`, borderRadius: 10, padding: 14, borderLeft: `4px solid ${s.color}`, background: s.status === "pending_approval" ? "#FFF8E1" : "#F3F6FC" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <span style={{ fontWeight: 700, fontSize: 15 }}>{s.day}, {s.date}</span>
                  <Badge text={s.status === "pending_approval" ? "Pending" : "Confirmed"} color={s.status === "pending_approval" ? COLORS.warning : COLORS.success} />
                </div>
                <div style={{ fontWeight: 600, color: COLORS.textPrimary }}>{s.label}</div>
                <div style={{ fontSize: 13, color: COLORS.textSecondary, marginTop: 2 }}>{s.time}</div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8 }}>
                  <span style={{ fontSize: 13, fontWeight: 600 }}>{s.hours}h {estPay !== null ? `· $${Math.round(s.hours * emp.rate)}` : ""}</span>
                  <button onClick={() => onDropShift(s.id)} style={{ padding: "4px 10px", borderRadius: 6, border: `1px solid ${COLORS.error}30`, background: COLORS.error + "10", color: COLORS.error, fontSize: 12, fontWeight: 600, cursor: "pointer" }}>Release</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16, display: "flex", alignItems: "center", gap: 8 }}>
          <Icon name="invite" size={20} color={COLORS.success} /> Available Shifts — Pick Up
        </div>
        {openShifts.length === 0 ? (
          <div style={{ padding: 20, textAlign: "center", color: COLORS.textSecondary }}>All shifts have been assigned for this week.</div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 12 }}>
            {openShifts.map(s => (
              <div key={s.id} style={{ border: `1.5px solid ${COLORS.success}30`, borderRadius: 10, padding: 14, borderLeft: `4px solid ${s.color}`, background: "#e8f5e9" }}>
                <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>{s.day}, {s.date}</div>
                <div style={{ fontWeight: 600, color: COLORS.textPrimary }}>{s.label}</div>
                <div style={{ fontSize: 13, color: COLORS.textSecondary, marginTop: 2 }}>{s.time}</div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8 }}>
                  <span style={{ fontSize: 13, fontWeight: 600 }}>{s.hours}h {emp.frequency === "hourly" ? `· $${Math.round(s.hours * emp.rate)}` : ""}</span>
                  <button onClick={() => onClaimShift(s.id, emp.id)} style={{ padding: "6px 14px", borderRadius: 6, border: "none", background: COLORS.success, color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer", transition: "opacity 0.2s" }}
                    onMouseEnter={e => e.target.style.opacity = 0.85} onMouseLeave={e => e.target.style.opacity = 1}>Assign to Me</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

const EmpLeave = () => (
  <div>
    <PageHeader title="My Leave" subtitle="View balances and request time off" actions={<Button>Request Leave</Button>} />
    <div style={{ display: "flex", gap: 16, marginBottom: 24, flexWrap: "wrap" }}>
      {[
        { type: "PTO", used: 6.5, total: 15, color: COLORS.primary },
        { type: "Sick", used: 2, total: 6, color: COLORS.error },
        { type: "Vacation", used: 3, total: 10, color: COLORS.success },
        { type: "Personal", used: 1, total: 3, color: COLORS.accent },
      ].map(l => (
        <Card key={l.type} style={{ flex: 1, minWidth: 180 }}>
          <div style={{ fontSize: 13, color: COLORS.textSecondary, marginBottom: 4 }}>{l.type}</div>
          <div style={{ fontSize: 24, fontWeight: 700, color: l.color }}>{l.total - l.used} <span style={{ fontSize: 14, fontWeight: 400, color: COLORS.textSecondary }}>days left</span></div>
          <div style={{ background: COLORS.border, borderRadius: 4, height: 6, marginTop: 8 }}>
            <div style={{ background: l.color, borderRadius: 4, height: 6, width: `${(l.used / l.total) * 100}%` }} />
          </div>
          <div style={{ fontSize: 12, color: COLORS.textSecondary, marginTop: 4 }}>{l.used} used of {l.total}</div>
        </Card>
      ))}
    </div>
  </div>
);

// ─── MAIN APP ───
export default function QualPayApp() {
  const [screen, setScreen] = useState("login");
  const [role, setRole] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const [activeNav, setActiveNav] = useState("dashboard");
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [employees, setEmployees] = useState(INITIAL_EMPLOYEES);
  const [nextId, setNextId] = useState(13);
  const [shifts, setShifts] = useState(generateWeekShifts());

  const handleLogin = (r, empObj) => { setRole(r); setCurrentUser(empObj); setScreen("app"); setActiveNav(r === "admin" ? "dashboard" : "emp-dashboard"); };
  const handleLogout = () => { setScreen("login"); setRole(null); setCurrentUser(null); setActiveNav("dashboard"); };

  // Shift handlers - instant self-assign (no approval needed)
  const handleClaimShift = (shiftId, empId) => {
    setShifts(prev => {
      const shift = prev.find(s => s.id === shiftId);
      if (!shift) return prev;
      // Mon-Thu: if Full Day shift is already assigned on same day, require manager approval
      const needsApproval = ["Mon", "Tue", "Wed", "Thu"].includes(shift.day)
        && shift.label !== "Full Day"
        && prev.some(s => s.day === shift.day && s.label === "Full Day" && s.status === "taken");
      const newStatus = needsApproval ? "pending_approval" : "taken";
      return prev.map(s => s.id === shiftId ? { ...s, assignedTo: empId, status: newStatus } : s);
    });
  };
  const handleApproveShift = (shiftId) => {
    setShifts(prev => prev.map(s => s.id === shiftId && s.status === "pending_approval" ? { ...s, status: "taken" } : s));
  };
  const handleRejectShift = (shiftId) => {
    setShifts(prev => prev.map(s => s.id === shiftId && s.status === "pending_approval" ? { ...s, assignedTo: null, status: "open" } : s));
  };
  const handleDropShift = (shiftId) => {
    setShifts(prev => prev.map(s => s.id === shiftId ? { ...s, assignedTo: null, status: "open" } : s));
  };
  const handleCreateShift = (newShift) => {
    setShifts(prev => {
      const maxId = prev.reduce((m, s) => Math.max(m, s.id), 0);
      return [...prev, { ...newShift, id: maxId + 1, assignedTo: null, status: "open" }];
    });
  };
  const handleDeleteShift = (shiftId) => {
    setShifts(prev => prev.filter(s => s.id !== shiftId));
  };

  // CRUD operations
  const handleAddEmployee = (form) => {
    setEmployees(prev => [...prev, { ...form, id: nextId }]);
    setNextId(n => n + 1);
  };
  const handleUpdateEmployee = (form) => {
    setEmployees(prev => prev.map(e => e.id === form.id ? { ...form } : e));
    if (selectedEmployee && selectedEmployee.id === form.id) setSelectedEmployee({ ...form });
  };
  const handleDeleteEmployee = (id) => {
    setEmployees(prev => prev.filter(e => e.id !== id));
    if (selectedEmployee && selectedEmployee.id === id) setSelectedEmployee(null);
  };

  if (screen === "login") return <LoginScreen onLogin={handleLogin} onSignUp={() => {}} />;

  const renderContent = () => {
    if (selectedEmployee) {
      const freshEmp = employees.find(e => e.id === selectedEmployee.id);
      if (!freshEmp) return <AdminDashboard setActive={setActiveNav} employees={employees} />;
      return <EmployeeDetail employee={freshEmp} onBack={() => setSelectedEmployee(null)} onUpdate={handleUpdateEmployee} onDelete={handleDeleteEmployee} />;
    }
    switch (activeNav) {
      case "dashboard": return <AdminDashboard setActive={setActiveNav} employees={employees} />;
      case "employees": return <EmployeesScreen employees={employees} onSelect={setSelectedEmployee} onAdd={handleAddEmployee} onUpdate={handleUpdateEmployee} onDelete={handleDeleteEmployee} />;
      case "shifts": return <ShiftsScreen employees={employees} shifts={shifts} onClaimShift={handleClaimShift} onDropShift={handleDropShift} onApproveShift={handleApproveShift} onRejectShift={handleRejectShift} onCreateShift={handleCreateShift} onDeleteShift={handleDeleteShift} />;
      case "time-tracking": return <TimeTrackingScreen employees={employees} />;
      case "payroll": return <PayrollScreen employees={employees} />;
      case "pay-impact": return <PayImpactScreen employees={employees} />;
      case "leave": return <LeaveScreen />;
      case "reports": return <ReportsScreen />;
      case "settings": return <SettingsScreen />;
      case "emp-dashboard": return <EmpDashboard employees={employees} currentUser={currentUser} shifts={shifts} />;
      case "emp-shifts": return <EmpShiftsScreen currentUser={currentUser} shifts={shifts} onClaimShift={handleClaimShift} onDropShift={handleDropShift} />;
      case "emp-clock": return <EmpClockScreen />;
      case "emp-time": return <EmpTimesheet />;
      case "emp-pay": return <EmpPayStubs employees={employees} currentUser={currentUser} />;
      case "emp-leave": return <EmpLeave />;
      default: return <AdminDashboard setActive={setActiveNav} employees={employees} />;
    }
  };

  return (
    <div style={{ display: "flex", fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif", background: COLORS.bg, minHeight: "100vh" }}>
      <Sidebar active={activeNav} setActive={(id) => { setActiveNav(id); setSelectedEmployee(null); }} role={role} onLogout={handleLogout} currentUser={currentUser} />
      <div style={{ flex: 1, padding: 28, overflowY: "auto", maxHeight: "100vh" }}>
        {renderContent()}
      </div>
    </div>
  );
}
