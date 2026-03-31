import { useState, useEffect, useCallback } from "react";

// ─── ICONS (inline SVG components) ───────────────────────────────────────────
const Icons = {
  Clock: () => <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>,
  Users: () => <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>,
  Home: () => <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>,
  Settings: () => <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>,
  DollarSign: () => <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>,
  Calendar: () => <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>,
  Bell: () => <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>,
  Plus: () => <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>,
  LogOut: () => <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1-2 2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>,
  Mail: () => <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>,
  ChevronRight: () => <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>,
  ArrowLeft: () => <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>,
  Check: () => <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>,
  Play: () => <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>,
  Pause: () => <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>,
  FileText: () => <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>,
  TrendingUp: () => <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>,
  UserPlus: () => <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg>,
  Briefcase: () => <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>,
};

// ─── THEME ────────────────────────────────────────────────────────────────────
const theme = {
  primary: "#1565C0",
  primaryLight: "#1E88E5",
  primaryDark: "#0D47A1",
  accent: "#00BFA5",
  accentLight: "#1DE9B6",
  surface: "#FFFFFF",
  background: "#F5F7FA",
  error: "#D32F2F",
  warning: "#F57C00",
  success: "#2E7D32",
  textPrimary: "#212121",
  textSecondary: "#757575",
  divider: "#E0E0E0",
  cardShadow: "0 2px 8px rgba(0,0,0,0.08)",
  cardShadowHover: "0 4px 16px rgba(0,0,0,0.12)",
};

// ─── SEED DATA ────────────────────────────────────────────────────────────────
const SEED_EMPLOYEES = [
  { id: "1", name: "Ravi Kumar", email: "ravi@qualsharp.com", role: "employee", department: "Engineering", designation: "Senior Developer", type: "salaried", salary: 95000, hourlyRate: null, status: "active", avatar: "RK", hireDate: "2024-03-15" },
  { id: "2", name: "Priya Sharma", email: "priya@qualsharp.com", role: "employee", department: "Design", designation: "UI/UX Designer", type: "hourly", salary: null, hourlyRate: 45, status: "active", avatar: "PS", hireDate: "2024-06-01" },
  { id: "3", name: "Ankit Patel", email: "ankit@qualsharp.com", role: "employee", department: "Engineering", designation: "Full Stack Developer", type: "salaried", salary: 85000, hourlyRate: null, status: "active", avatar: "AP", hireDate: "2024-09-10" },
  { id: "4", name: "Meena Reddy", email: "meena@qualsharp.com", role: "employee", department: "QA", designation: "QA Engineer", type: "hourly", salary: null, hourlyRate: 38, status: "active", avatar: "MR", hireDate: "2025-01-20" },
  { id: "5", name: "Suresh Nair", email: "suresh@qualsharp.com", role: "employee", department: "DevOps", designation: "DevOps Engineer", type: "salaried", salary: 92000, hourlyRate: null, status: "active", avatar: "SN", hireDate: "2024-07-08" },
  { id: "6", name: "Deepa Iyer", email: "deepa@qualsharp.com", role: "employee", department: "Engineering", designation: "Junior Developer", type: "hourly", salary: null, hourlyRate: 32, status: "invited", avatar: "DI", hireDate: "2026-03-25" },
];

const SEED_TIME_ENTRIES = [
  { id: "t1", employeeId: "2", date: "2026-03-30", clockIn: "09:00", clockOut: "17:30", hours: 8.5, status: "completed" },
  { id: "t2", employeeId: "2", date: "2026-03-29", clockIn: "08:45", clockOut: "17:15", hours: 8.5, status: "completed" },
  { id: "t3", employeeId: "2", date: "2026-03-28", clockIn: "09:15", clockOut: "18:00", hours: 8.75, status: "completed" },
  { id: "t4", employeeId: "4", date: "2026-03-30", clockIn: "08:30", clockOut: "16:45", hours: 8.25, status: "completed" },
  { id: "t5", employeeId: "4", date: "2026-03-29", clockIn: "09:00", clockOut: "17:00", hours: 8, status: "completed" },
  { id: "t6", employeeId: "6", date: "2026-03-30", clockIn: "10:00", clockOut: null, hours: null, status: "active" },
];

// ─── SHARED COMPONENTS ───────────────────────────────────────────────────────
const Card = ({ children, style, onClick }) => (
  <div onClick={onClick} style={{ background: theme.surface, borderRadius: 12, boxShadow: theme.cardShadow, padding: 20, cursor: onClick ? "pointer" : "default", transition: "box-shadow 0.2s, transform 0.2s", ...style }} onMouseEnter={e => { if(onClick) { e.currentTarget.style.boxShadow = theme.cardShadowHover; e.currentTarget.style.transform = "translateY(-1px)"; }}} onMouseLeave={e => { e.currentTarget.style.boxShadow = theme.cardShadow; e.currentTarget.style.transform = "none"; }}>
    {children}
  </div>
);

const Button = ({ children, variant = "primary", onClick, style, disabled, size = "md" }) => {
  const base = { border: "none", borderRadius: 8, cursor: disabled ? "not-allowed" : "pointer", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 8, transition: "all 0.2s", opacity: disabled ? 0.5 : 1, fontSize: size === "sm" ? 13 : 14, padding: size === "sm" ? "6px 14px" : "10px 20px" };
  const variants = {
    primary: { ...base, background: theme.primary, color: "#fff" },
    accent: { ...base, background: theme.accent, color: "#fff" },
    outlined: { ...base, background: "transparent", color: theme.primary, border: `2px solid ${theme.primary}` },
    text: { ...base, background: "transparent", color: theme.primary },
    danger: { ...base, background: theme.error, color: "#fff" },
  };
  return <button onClick={onClick} disabled={disabled} style={{ ...variants[variant], ...style }}>{children}</button>;
};

const Input = ({ label, type = "text", value, onChange, placeholder, style }) => (
  <div style={{ marginBottom: 16, ...style }}>
    {label && <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: theme.textSecondary, marginBottom: 6, textTransform: "uppercase", letterSpacing: 0.5 }}>{label}</label>}
    <input type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} style={{ width: "100%", padding: "10px 14px", border: `1.5px solid ${theme.divider}`, borderRadius: 8, fontSize: 15, outline: "none", transition: "border-color 0.2s", boxSizing: "border-box" }} onFocus={e => e.target.style.borderColor = theme.primary} onBlur={e => e.target.style.borderColor = theme.divider} />
  </div>
);

const Select = ({ label, value, onChange, options, style }) => (
  <div style={{ marginBottom: 16, ...style }}>
    {label && <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: theme.textSecondary, marginBottom: 6, textTransform: "uppercase", letterSpacing: 0.5 }}>{label}</label>}
    <select value={value} onChange={e => onChange(e.target.value)} style={{ width: "100%", padding: "10px 14px", border: `1.5px solid ${theme.divider}`, borderRadius: 8, fontSize: 15, outline: "none", background: "#fff", boxSizing: "border-box" }}>
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  </div>
);

const Badge = ({ text, color }) => (
  <span style={{ display: "inline-block", padding: "3px 10px", borderRadius: 20, fontSize: 12, fontWeight: 600, background: color + "18", color }}>{text}</span>
);

const Avatar = ({ initials, size = 40, color = theme.primary }) => (
  <div style={{ width: size, height: size, borderRadius: "50%", background: color + "20", color, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: size * 0.35, flexShrink: 0 }}>
    {initials}
  </div>
);

const StatCard = ({ icon, label, value, color, sub }) => (
  <Card style={{ flex: 1, minWidth: 140 }}>
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <div style={{ width: 44, height: 44, borderRadius: 10, background: color + "15", color, display: "flex", alignItems: "center", justifyContent: "center" }}>{icon}</div>
      <div>
        <div style={{ fontSize: 13, color: theme.textSecondary, fontWeight: 500 }}>{label}</div>
        <div style={{ fontSize: 24, fontWeight: 700, color: theme.textPrimary }}>{value}</div>
        {sub && <div style={{ fontSize: 12, color: theme.textSecondary }}>{sub}</div>}
      </div>
    </div>
  </Card>
);

const TopBar = ({ title, user, onLogout, rightAction }) => (
  <div style={{ background: theme.primary, color: "#fff", padding: "14px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", position: "sticky", top: 0, zIndex: 100 }}>
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <span style={{ fontSize: 20, fontWeight: 800, letterSpacing: -0.5 }}>QualPay</span>
      <span style={{ opacity: 0.7, fontSize: 14 }}>|</span>
      <span style={{ fontSize: 15, fontWeight: 500 }}>{title}</span>
    </div>
    <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
      {rightAction}
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{ width: 32, height: 32, borderRadius: "50%", background: "rgba(255,255,255,0.2)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700 }}>
          {user?.name?.split(" ").map(n => n[0]).join("")}
        </div>
        <span style={{ fontSize: 13, fontWeight: 500 }}>{user?.name}</span>
      </div>
      <button onClick={onLogout} style={{ background: "rgba(255,255,255,0.15)", border: "none", borderRadius: 8, padding: "6px 10px", color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", gap: 4, fontSize: 13 }}>
        <Icons.LogOut /> Sign Out
      </button>
    </div>
  </div>
);

const BottomNav = ({ tabs, active, onSelect }) => (
  <div style={{ position: "fixed", bottom: 0, left: 0, right: 0, background: theme.surface, borderTop: `1px solid ${theme.divider}`, display: "flex", zIndex: 100, boxShadow: "0 -2px 8px rgba(0,0,0,0.06)" }}>
    {tabs.map(tab => (
      <button key={tab.id} onClick={() => onSelect(tab.id)} style={{ flex: 1, padding: "10px 0 8px", border: "none", background: "transparent", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 3, color: active === tab.id ? theme.primary : theme.textSecondary, fontWeight: active === tab.id ? 600 : 400, fontSize: 11, transition: "color 0.2s" }}>
        <div style={{ transform: active === tab.id ? "scale(1.15)" : "scale(1)", transition: "transform 0.2s" }}>{tab.icon}</div>
        {tab.label}
        {active === tab.id && <div style={{ width: 20, height: 3, borderRadius: 2, background: theme.primary, marginTop: 1 }} />}
      </button>
    ))}
  </div>
);

const BackButton = ({ onClick }) => (
  <button onClick={onClick} style={{ background: "rgba(255,255,255,0.15)", border: "none", borderRadius: 8, padding: "6px 10px", color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", gap: 4, fontSize: 13 }}>
    <Icons.ArrowLeft /> Back
  </button>
);

// ─── AUTH SCREENS ─────────────────────────────────────────────────────────────
const LoginScreen = ({ onLogin, onGoSignup, onGoInvite }) => {
  const [email, setEmail] = useState("praveen@qualsharp.com");
  const [password, setPassword] = useState("password123");
  const [loginAs, setLoginAs] = useState("admin");

  return (
    <div style={{ minHeight: "100vh", background: `linear-gradient(135deg, ${theme.primaryDark} 0%, ${theme.primary} 50%, ${theme.accent} 100%)`, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div style={{ width: "100%", maxWidth: 420 }}>
        <div style={{ textAlign: "center", marginBottom: 36 }}>
          <div style={{ fontSize: 40, fontWeight: 800, color: "#fff", letterSpacing: -1 }}>QualPay</div>
          <div style={{ fontSize: 15, color: "rgba(255,255,255,0.8)", marginTop: 6 }}>Employee Pay Tracking System</div>
        </div>
        <Card style={{ padding: 32 }}>
          <h2 style={{ margin: "0 0 24px", fontSize: 22, fontWeight: 700, color: theme.textPrimary }}>Welcome back</h2>
          <Input label="Email" value={email} onChange={setEmail} placeholder="you@company.com" />
          <Input label="Password" type="password" value={password} onChange={setPassword} placeholder="Enter your password" />
          <div style={{ marginBottom: 16 }}>
            <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: theme.textSecondary, marginBottom: 6, textTransform: "uppercase", letterSpacing: 0.5 }}>Demo: Sign in as</label>
            <div style={{ display: "flex", gap: 8 }}>
              {["admin", "employee"].map(role => (
                <button key={role} onClick={() => setLoginAs(role)} style={{ flex: 1, padding: "10px", borderRadius: 8, border: `2px solid ${loginAs === role ? theme.primary : theme.divider}`, background: loginAs === role ? theme.primary + "10" : "#fff", color: loginAs === role ? theme.primary : theme.textSecondary, fontWeight: 600, fontSize: 14, cursor: "pointer", textTransform: "capitalize" }}>{role}</button>
              ))}
            </div>
          </div>
          <Button onClick={() => onLogin(loginAs)} style={{ width: "100%", justifyContent: "center", padding: "12px", fontSize: 16 }}>Sign In</Button>
          <div style={{ display: "flex", gap: 16, marginTop: 20, justifyContent: "center" }}>
            <button onClick={() => window.open("#")} style={{ width: 44, height: 44, borderRadius: "50%", border: `1px solid ${theme.divider}`, background: "#fff", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>G</button>
            <button onClick={() => window.open("#")} style={{ width: 44, height: 44, borderRadius: "50%", border: `1px solid ${theme.divider}`, background: "#000", color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16 }}></button>
          </div>
          <div style={{ textAlign: "center", marginTop: 20, fontSize: 14, color: theme.textSecondary }}>
            <span>Don't have an account? </span>
            <button onClick={onGoSignup} style={{ background: "none", border: "none", color: theme.primary, fontWeight: 600, cursor: "pointer", fontSize: 14 }}>Create Company</button>
          </div>
          <div style={{ textAlign: "center", marginTop: 8, fontSize: 14, color: theme.textSecondary }}>
            <span>Have an invite code? </span>
            <button onClick={onGoInvite} style={{ background: "none", border: "none", color: theme.accent, fontWeight: 600, cursor: "pointer", fontSize: 14 }}>Join a Company</button>
          </div>
        </Card>
      </div>
    </div>
  );
};

const SignupScreen = ({ onBack, onSignup }) => {
  const [company, setCompany] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [payPeriod, setPayPeriod] = useState("biweekly");

  return (
    <div style={{ minHeight: "100vh", background: `linear-gradient(135deg, ${theme.primaryDark} 0%, ${theme.primary} 50%, ${theme.accent} 100%)`, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div style={{ width: "100%", maxWidth: 460 }}>
        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <div style={{ fontSize: 36, fontWeight: 800, color: "#fff" }}>QualPay</div>
          <div style={{ fontSize: 14, color: "rgba(255,255,255,0.8)" }}>Set up your company</div>
        </div>
        <Card style={{ padding: 32 }}>
          <h2 style={{ margin: "0 0 20px", fontSize: 20, fontWeight: 700 }}>Create Your Company</h2>
          <Input label="Company Name" value={company} onChange={setCompany} placeholder="QualSharp Technologies" />
          <Input label="Your Full Name" value={name} onChange={setName} placeholder="Praveen Panchanam" />
          <Input label="Email" value={email} onChange={setEmail} placeholder="praveen@qualsharp.com" />
          <div style={{ display: "flex", gap: 12 }}>
            <Select label="Currency" value={currency} onChange={setCurrency} options={[{value:"USD",label:"USD ($)"},{value:"INR",label:"INR (₹)"},{value:"EUR",label:"EUR (€)"},{value:"GBP",label:"GBP (£)"}]} style={{flex:1}} />
            <Select label="Pay Period" value={payPeriod} onChange={setPayPeriod} options={[{value:"weekly",label:"Weekly"},{value:"biweekly",label:"Bi-weekly"},{value:"monthly",label:"Monthly"}]} style={{flex:1}} />
          </div>
          <Button onClick={onSignup} style={{ width: "100%", justifyContent: "center", padding: "12px", fontSize: 16, marginTop: 8 }} variant="accent">Create Company & Continue</Button>
          <div style={{ textAlign: "center", marginTop: 16 }}>
            <button onClick={onBack} style={{ background: "none", border: "none", color: theme.textSecondary, cursor: "pointer", fontSize: 14 }}>Back to Sign In</button>
          </div>
        </Card>
      </div>
    </div>
  );
};

const InviteJoinScreen = ({ onBack, onJoin }) => {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");

  return (
    <div style={{ minHeight: "100vh", background: `linear-gradient(135deg, ${theme.primaryDark} 0%, ${theme.primary} 50%, ${theme.accent} 100%)`, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div style={{ width: "100%", maxWidth: 420 }}>
        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <div style={{ fontSize: 36, fontWeight: 800, color: "#fff" }}>QualPay</div>
          <div style={{ fontSize: 14, color: "rgba(255,255,255,0.8)" }}>Join your team</div>
        </div>
        <Card style={{ padding: 32 }}>
          <h2 style={{ margin: "0 0 20px", fontSize: 20, fontWeight: 700 }}>Join with Invite Code</h2>
          <Input label="Invite Code" value={code} onChange={setCode} placeholder="Enter your 6-digit code" />
          <Input label="Your Full Name" value={name} onChange={setName} placeholder="Your name" />
          <Input label="Email" value="" onChange={() => {}} placeholder="you@company.com" />
          <Button onClick={onJoin} variant="accent" style={{ width: "100%", justifyContent: "center", padding: "12px", fontSize: 16 }}>Join Company</Button>
          <div style={{ textAlign: "center", marginTop: 16 }}>
            <button onClick={onBack} style={{ background: "none", border: "none", color: theme.textSecondary, cursor: "pointer", fontSize: 14 }}>Back to Sign In</button>
          </div>
        </Card>
      </div>
    </div>
  );
};

// ─── ADMIN SCREENS ────────────────────────────────────────────────────────────
const AdminDashboard = ({ employees, onNavigate }) => {
  const activeCount = employees.filter(e => e.status === "active").length;
  const hourlyEmps = employees.filter(e => e.type === "hourly");
  const salariedEmps = employees.filter(e => e.type === "salaried");
  const totalPayroll = salariedEmps.reduce((s, e) => s + (e.salary / 24), 0) + hourlyEmps.reduce((s, e) => s + (e.hourlyRate * 80), 0);
  const clockedIn = SEED_TIME_ENTRIES.filter(t => t.status === "active").length;

  return (
    <div style={{ padding: 24, paddingBottom: 80 }}>
      <h2 style={{ margin: "0 0 6px", fontSize: 22, fontWeight: 700 }}>Dashboard</h2>
      <p style={{ margin: "0 0 20px", color: theme.textSecondary, fontSize: 14 }}>QualSharp Technologies — March 2026</p>

      <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 24 }}>
        <StatCard icon={<Icons.Users />} label="Total Employees" value={activeCount} color={theme.primary} sub={`${employees.filter(e=>e.status==="invited").length} pending`} />
        <StatCard icon={<Icons.DollarSign />} label="Est. Payroll" value={`$${Math.round(totalPayroll).toLocaleString()}`} color={theme.accent} sub="This period" />
        <StatCard icon={<Icons.Clock />} label="Clocked In" value={clockedIn} color={theme.warning} sub="Right now" />
        <StatCard icon={<Icons.TrendingUp />} label="Hours Logged" value="342" color={theme.success} sub="This week" />
      </div>

      <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 24 }}>
        <Card style={{ flex: 2, minWidth: 300 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Recent Activity</h3>
            <Badge text="Live" color={theme.success} />
          </div>
          {[
            { text: "Priya Sharma clocked out", time: "5:30 PM", color: theme.warning },
            { text: "Deepa Iyer clocked in", time: "10:00 AM", color: theme.success },
            { text: "Meena Reddy submitted timesheet", time: "9:15 AM", color: theme.primary },
            { text: "Ankit Patel requested PTO", time: "Yesterday", color: theme.accent },
          ].map((item, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 0", borderBottom: i < 3 ? `1px solid ${theme.divider}` : "none" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ width: 8, height: 8, borderRadius: "50%", background: item.color }} />
                <span style={{ fontSize: 14 }}>{item.text}</span>
              </div>
              <span style={{ fontSize: 12, color: theme.textSecondary }}>{item.time}</span>
            </div>
          ))}
        </Card>

        <Card style={{ flex: 1, minWidth: 220 }}>
          <h3 style={{ margin: "0 0 16px", fontSize: 16, fontWeight: 700 }}>Quick Actions</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {[
              { icon: <Icons.UserPlus />, label: "Invite Employee", action: () => onNavigate("invite") },
              { icon: <Icons.DollarSign />, label: "Run Payroll", action: () => onNavigate("payroll") },
              { icon: <Icons.FileText />, label: "View Reports", action: () => onNavigate("reports") },
              { icon: <Icons.Settings />, label: "Company Settings", action: () => onNavigate("settings") },
            ].map((item, i) => (
              <button key={i} onClick={item.action} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderRadius: 8, border: `1px solid ${theme.divider}`, background: "#fff", cursor: "pointer", fontSize: 14, fontWeight: 500, color: theme.textPrimary, transition: "all 0.2s" }} onMouseEnter={e => { e.currentTarget.style.background = theme.primary + "08"; e.currentTarget.style.borderColor = theme.primary; }} onMouseLeave={e => { e.currentTarget.style.background = "#fff"; e.currentTarget.style.borderColor = theme.divider; }}>
                <span style={{ color: theme.primary }}>{item.icon}</span>
                {item.label}
                <span style={{ marginLeft: "auto", color: theme.textSecondary }}><Icons.ChevronRight /></span>
              </button>
            ))}
          </div>
        </Card>
      </div>

      <Card>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Payroll Trend (Last 6 Periods)</h3>
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 12, height: 120, padding: "0 10px" }}>
          {[42, 45, 43, 48, 46, 51].map((val, i) => (
            <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
              <span style={{ fontSize: 11, color: theme.textSecondary, fontWeight: 600 }}>${val}k</span>
              <div style={{ width: "100%", height: `${(val / 55) * 100}%`, background: `linear-gradient(180deg, ${theme.primary} 0%, ${theme.primaryLight} 100%)`, borderRadius: "6px 6px 0 0", minHeight: 10, transition: "height 0.5s" }} />
              <span style={{ fontSize: 10, color: theme.textSecondary }}>P{i + 1}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};

const EmployeeDirectory = ({ employees, onSelect, onInvite }) => (
  <div style={{ padding: 24, paddingBottom: 80 }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>Employees</h2>
        <p style={{ margin: "4px 0 0", color: theme.textSecondary, fontSize: 14 }}>{employees.length} total members</p>
      </div>
      <Button onClick={onInvite}><Icons.Plus /> Invite</Button>
    </div>

    <div style={{ display: "flex", gap: 8, marginBottom: 20, flexWrap: "wrap" }}>
      {["All", "Active", "Hourly", "Salaried", "Invited"].map(filter => (
        <button key={filter} style={{ padding: "6px 16px", borderRadius: 20, border: `1px solid ${filter === "All" ? theme.primary : theme.divider}`, background: filter === "All" ? theme.primary + "10" : "#fff", color: filter === "All" ? theme.primary : theme.textSecondary, fontSize: 13, fontWeight: 500, cursor: "pointer" }}>{filter}</button>
      ))}
    </div>

    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {employees.map(emp => (
        <Card key={emp.id} onClick={() => onSelect(emp)} style={{ padding: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <Avatar initials={emp.avatar} color={emp.type === "hourly" ? theme.accent : theme.primary} />
            <div style={{ flex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 15, fontWeight: 600 }}>{emp.name}</span>
                <Badge text={emp.status} color={emp.status === "active" ? theme.success : theme.warning} />
              </div>
              <div style={{ fontSize: 13, color: theme.textSecondary, marginTop: 2 }}>{emp.designation} · {emp.department}</div>
            </div>
            <div style={{ textAlign: "right" }}>
              <Badge text={emp.type} color={emp.type === "hourly" ? theme.accent : theme.primary} />
              <div style={{ fontSize: 14, fontWeight: 600, marginTop: 4 }}>
                {emp.type === "hourly" ? `$${emp.hourlyRate}/hr` : `$${(emp.salary / 1000).toFixed(0)}k/yr`}
              </div>
            </div>
            <span style={{ color: theme.textSecondary }}><Icons.ChevronRight /></span>
          </div>
        </Card>
      ))}
    </div>
  </div>
);

const EmployeeDetail = ({ employee, onBack }) => (
  <div style={{ padding: 24, paddingBottom: 80 }}>
    <div style={{ textAlign: "center", marginBottom: 24 }}>
      <Avatar initials={employee.avatar} size={72} color={employee.type === "hourly" ? theme.accent : theme.primary} />
      <h2 style={{ margin: "12px 0 4px", fontSize: 22, fontWeight: 700 }}>{employee.name}</h2>
      <p style={{ margin: 0, color: theme.textSecondary }}>{employee.designation} · {employee.department}</p>
      <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 10 }}>
        <Badge text={employee.status} color={employee.status === "active" ? theme.success : theme.warning} />
        <Badge text={employee.type} color={employee.type === "hourly" ? theme.accent : theme.primary} />
      </div>
    </div>

    <Card style={{ marginBottom: 16 }}>
      <h3 style={{ margin: "0 0 14px", fontSize: 15, fontWeight: 700, color: theme.textSecondary, textTransform: "uppercase", letterSpacing: 0.5 }}>Employment Details</h3>
      {[
        { label: "Email", value: employee.email },
        { label: "Employee Type", value: employee.type === "hourly" ? "Hourly" : "Salaried" },
        { label: "Pay Rate", value: employee.type === "hourly" ? `$${employee.hourlyRate}/hour` : `$${employee.salary?.toLocaleString()}/year` },
        { label: "Hire Date", value: employee.hireDate },
        { label: "Department", value: employee.department },
      ].map((item, i) => (
        <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: i < 4 ? `1px solid ${theme.divider}` : "none" }}>
          <span style={{ color: theme.textSecondary, fontSize: 14 }}>{item.label}</span>
          <span style={{ fontWeight: 600, fontSize: 14 }}>{item.value}</span>
        </div>
      ))}
    </Card>

    <Card style={{ marginBottom: 16 }}>
      <h3 style={{ margin: "0 0 14px", fontSize: 15, fontWeight: 700, color: theme.textSecondary, textTransform: "uppercase", letterSpacing: 0.5 }}>Deductions</h3>
      {[
        { name: "Federal Tax", type: "percentage", amount: "22%" },
        { name: "State Tax", type: "percentage", amount: "5.5%" },
        { name: "Health Insurance", type: "fixed", amount: "$250/period" },
        { name: "401(k)", type: "percentage", amount: "6%" },
      ].map((d, i) => (
        <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderBottom: i < 3 ? `1px solid ${theme.divider}` : "none" }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 500 }}>{d.name}</div>
            <div style={{ fontSize: 12, color: theme.textSecondary }}>{d.type}</div>
          </div>
          <span style={{ fontWeight: 600, fontSize: 14, color: theme.error }}>{d.amount}</span>
        </div>
      ))}
      <Button variant="outlined" size="sm" style={{ marginTop: 12, width: "100%", justifyContent: "center" }}><Icons.Plus /> Add Deduction</Button>
    </Card>

    <div style={{ display: "flex", gap: 8 }}>
      <Button variant="outlined" style={{ flex: 1, justifyContent: "center" }}>Edit Profile</Button>
      <Button variant="danger" style={{ flex: 1, justifyContent: "center" }}>Deactivate</Button>
    </div>
  </div>
);

const InviteEmployee = ({ onBack, onInvite }) => {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("employee");
  const [type, setType] = useState("hourly");
  const [dept, setDept] = useState("");
  const [sent, setSent] = useState(false);

  return (
    <div style={{ padding: 24, paddingBottom: 80 }}>
      <h2 style={{ margin: "0 0 4px", fontSize: 22, fontWeight: 700 }}>Invite Employee</h2>
      <p style={{ margin: "0 0 24px", color: theme.textSecondary, fontSize: 14 }}>Send an invite link to join QualSharp Technologies</p>

      {sent ? (
        <Card style={{ textAlign: "center", padding: 40 }}>
          <div style={{ width: 64, height: 64, borderRadius: "50%", background: theme.success + "15", color: theme.success, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}>
            <Icons.Check />
          </div>
          <h3 style={{ margin: "0 0 8px", fontSize: 18 }}>Invitation Sent!</h3>
          <p style={{ color: theme.textSecondary, margin: "0 0 20px" }}>An invite has been sent to {email}</p>
          <div style={{ background: theme.primary + "08", borderRadius: 8, padding: 14, marginBottom: 20 }}>
            <div style={{ fontSize: 12, color: theme.textSecondary, marginBottom: 4 }}>Invite Code</div>
            <div style={{ fontSize: 24, fontWeight: 800, letterSpacing: 4, color: theme.primary }}>QP-7X3K</div>
          </div>
          <Button onClick={() => { setSent(false); setEmail(""); }} variant="outlined" style={{ width: "100%", justifyContent: "center" }}>Invite Another</Button>
        </Card>
      ) : (
        <Card>
          <Input label="Employee Email" value={email} onChange={setEmail} placeholder="employee@company.com" />
          <Select label="Role" value={role} onChange={setRole} options={[{value:"employee",label:"Employee"},{value:"manager",label:"Manager"},{value:"admin",label:"Admin"}]} />
          <Select label="Employment Type" value={type} onChange={setType} options={[{value:"hourly",label:"Hourly"},{value:"salaried",label:"Salaried"}]} />
          <Input label="Department" value={dept} onChange={setDept} placeholder="e.g. Engineering" />
          <Button onClick={() => setSent(true)} style={{ width: "100%", justifyContent: "center", padding: "12px", fontSize: 16, marginTop: 8 }}><Icons.Mail /> Send Invitation</Button>
        </Card>
      )}
    </div>
  );
};

// ─── CLOCK IN/OUT SCREEN ──────────────────────────────────────────────────────
const ClockScreen = ({ isAdmin }) => {
  const [isClockedIn, setIsClockedIn] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [clockInTime, setClockInTime] = useState(null);

  useEffect(() => {
    if (!isClockedIn) return;
    const interval = setInterval(() => setElapsed(e => e + 1), 1000);
    return () => clearInterval(interval);
  }, [isClockedIn]);

  const formatTime = (secs) => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const handleClockIn = () => {
    setIsClockedIn(true);
    setClockInTime(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    setElapsed(0);
  };

  const handleClockOut = () => {
    setIsClockedIn(false);
    setClockInTime(null);
  };

  return (
    <div style={{ padding: 24, paddingBottom: 80 }}>
      <h2 style={{ margin: "0 0 20px", fontSize: 22, fontWeight: 700 }}>Time Clock</h2>

      <Card style={{ textAlign: "center", padding: 36, marginBottom: 24, background: isClockedIn ? `linear-gradient(135deg, ${theme.success}08 0%, ${theme.accent}08 100%)` : undefined }}>
        <div style={{ fontSize: 48, fontWeight: 800, fontFamily: "monospace", color: isClockedIn ? theme.success : theme.textSecondary, marginBottom: 8 }}>
          {isClockedIn ? formatTime(elapsed) : "00:00:00"}
        </div>
        <div style={{ fontSize: 14, color: theme.textSecondary, marginBottom: 4 }}>
          {isClockedIn ? `Clocked in at ${clockInTime}` : "Not clocked in"}
        </div>
        {isClockedIn && <Badge text="Working" color={theme.success} />}
        <div style={{ marginTop: 24 }}>
          <button onClick={isClockedIn ? handleClockOut : handleClockIn} style={{ width: 120, height: 120, borderRadius: "50%", border: "none", cursor: "pointer", background: isClockedIn ? `linear-gradient(135deg, ${theme.error}, #ff5252)` : `linear-gradient(135deg, ${theme.success}, ${theme.accentLight})`, color: "#fff", fontSize: 14, fontWeight: 700, boxShadow: `0 8px 24px ${isClockedIn ? theme.error + "40" : theme.success + "40"}`, transition: "all 0.3s", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4 }}>
            {isClockedIn ? <Icons.Pause /> : <Icons.Play />}
            {isClockedIn ? "Clock Out" : "Clock In"}
          </button>
        </div>
      </Card>

      <Card style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Today's Entries</h3>
          <Button variant="text" size="sm"><Icons.Plus /> Manual Entry</Button>
        </div>
        {isClockedIn && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 14px", background: theme.success + "08", borderRadius: 8, border: `1px solid ${theme.success}20`, marginBottom: 8 }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>Current Session</div>
              <div style={{ fontSize: 12, color: theme.textSecondary }}>{clockInTime} — now</div>
            </div>
            <div style={{ fontSize: 16, fontWeight: 700, color: theme.success, fontFamily: "monospace" }}>{formatTime(elapsed)}</div>
          </div>
        )}
        <div style={{ color: theme.textSecondary, fontSize: 14, textAlign: "center", padding: 20 }}>
          {!isClockedIn && "No entries yet today. Clock in to start tracking."}
        </div>
      </Card>

      <Card>
        <h3 style={{ margin: "0 0 14px", fontSize: 16, fontWeight: 700 }}>This Week</h3>
        {["Mon", "Tue", "Wed", "Thu", "Fri"].map((day, i) => {
          const hours = [8.5, 8.0, 8.75, 7.5, 0][i];
          const isFuture = i >= 4;
          return (
            <div key={day} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 0", borderBottom: i < 4 ? `1px solid ${theme.divider}` : "none" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ width: 36, fontSize: 13, fontWeight: 600, color: i === 4 ? theme.primary : theme.textSecondary }}>{day}</span>
                {!isFuture && <div style={{ height: 6, borderRadius: 3, background: hours > 8 ? theme.accent : theme.primary, width: `${(hours / 10) * 120}px`, transition: "width 0.5s" }} />}
              </div>
              <span style={{ fontSize: 14, fontWeight: 600, color: isFuture ? theme.textSecondary : theme.textPrimary }}>
                {isFuture ? "—" : `${hours}h`}
              </span>
            </div>
          );
        })}
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 14, padding: "12px 0 0", borderTop: `2px solid ${theme.divider}` }}>
          <span style={{ fontWeight: 700, fontSize: 15 }}>Total</span>
          <span style={{ fontWeight: 700, fontSize: 15, color: theme.primary }}>32.75 hours</span>
        </div>
      </Card>
    </div>
  );
};

// ─── EMPLOYEE PAY STUBS ──────────────────────────────────────────────────────
const PayStubs = () => {
  const stubs = [
    { period: "Mar 16 – Mar 29, 2026", gross: 3654, deductions: 1024, net: 2630, status: "Paid" },
    { period: "Mar 1 – Mar 15, 2026", gross: 3654, deductions: 1024, net: 2630, status: "Paid" },
    { period: "Feb 16 – Feb 28, 2026", gross: 3654, deductions: 1024, net: 2630, status: "Paid" },
    { period: "Feb 1 – Feb 15, 2026", gross: 3654, deductions: 1024, net: 2630, status: "Paid" },
  ];

  const [selectedStub, setSelectedStub] = useState(null);

  if (selectedStub !== null) {
    const stub = stubs[selectedStub];
    return (
      <div style={{ padding: 24, paddingBottom: 80 }}>
        <button onClick={() => setSelectedStub(null)} style={{ background: "none", border: "none", color: theme.primary, cursor: "pointer", fontSize: 14, fontWeight: 600, display: "flex", alignItems: "center", gap: 4, marginBottom: 16, padding: 0 }}>
          <Icons.ArrowLeft /> Back to Pay Stubs
        </button>
        <Card style={{ marginBottom: 16 }}>
          <div style={{ textAlign: "center", marginBottom: 20, paddingBottom: 16, borderBottom: `1px solid ${theme.divider}` }}>
            <div style={{ fontSize: 20, fontWeight: 800, color: theme.primary }}>QualSharp Technologies</div>
            <div style={{ fontSize: 14, color: theme.textSecondary, marginTop: 4 }}>Pay Stub</div>
            <div style={{ fontSize: 13, color: theme.textSecondary }}>{stub.period}</div>
          </div>

          <div style={{ marginBottom: 16 }}>
            <h4 style={{ margin: "0 0 8px", fontSize: 13, fontWeight: 700, color: theme.textSecondary, textTransform: "uppercase" }}>Earnings</h4>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0" }}>
              <span>Regular Pay (80 hrs)</span>
              <span style={{ fontWeight: 600 }}>$3,200.00</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: `1px solid ${theme.divider}` }}>
              <span>Overtime (6 hrs @ 1.5x)</span>
              <span style={{ fontWeight: 600 }}>$454.00</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", fontWeight: 700 }}>
              <span>Gross Pay</span>
              <span>${stub.gross.toLocaleString()}.00</span>
            </div>
          </div>

          <div style={{ marginBottom: 16 }}>
            <h4 style={{ margin: "0 0 8px", fontSize: 13, fontWeight: 700, color: theme.textSecondary, textTransform: "uppercase" }}>Deductions</h4>
            {[
              { name: "Federal Tax (22%)", amount: "$804.00" },
              { name: "State Tax (5.5%)", amount: "$201.00" },
              { name: "Health Insurance", amount: "$250.00" },
              { name: "401(k) (6%)", amount: "$219.00" },
            ].map((d, i) => (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", color: theme.error }}>
                <span style={{ color: theme.textPrimary }}>{d.name}</span>
                <span style={{ fontWeight: 500 }}>-{d.amount}</span>
              </div>
            ))}
            <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", fontWeight: 700, borderTop: `1px solid ${theme.divider}`, color: theme.error }}>
              <span style={{ color: theme.textPrimary }}>Total Deductions</span>
              <span>-${stub.deductions.toLocaleString()}.00</span>
            </div>
          </div>

          <div style={{ background: theme.primary + "08", borderRadius: 8, padding: 16, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 18, fontWeight: 700 }}>Net Pay</span>
            <span style={{ fontSize: 24, fontWeight: 800, color: theme.primary }}>${stub.net.toLocaleString()}.00</span>
          </div>
        </Card>
        <Button variant="primary" style={{ width: "100%", justifyContent: "center" }}><Icons.FileText /> Download PDF</Button>
      </div>
    );
  }

  return (
    <div style={{ padding: 24, paddingBottom: 80 }}>
      <h2 style={{ margin: "0 0 4px", fontSize: 22, fontWeight: 700 }}>Pay Stubs</h2>
      <p style={{ margin: "0 0 20px", color: theme.textSecondary, fontSize: 14 }}>Your earnings history</p>

      <Card style={{ textAlign: "center", padding: 20, marginBottom: 20, background: `linear-gradient(135deg, ${theme.primary}08 0%, ${theme.accent}08 100%)` }}>
        <div style={{ fontSize: 13, color: theme.textSecondary, marginBottom: 4 }}>Year-to-Date Earnings</div>
        <div style={{ fontSize: 32, fontWeight: 800, color: theme.primary }}>$15,780</div>
        <div style={{ fontSize: 13, color: theme.textSecondary, marginTop: 4 }}>6 pay periods in 2026</div>
      </Card>

      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {stubs.map((stub, i) => (
          <Card key={i} onClick={() => setSelectedStub(i)} style={{ padding: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{stub.period}</div>
                <div style={{ fontSize: 12, color: theme.textSecondary, marginTop: 2 }}>Gross: ${stub.gross.toLocaleString()} · Deductions: ${stub.deductions.toLocaleString()}</div>
              </div>
              <div style={{ textAlign: "right", display: "flex", alignItems: "center", gap: 10 }}>
                <div>
                  <div style={{ fontSize: 18, fontWeight: 700, color: theme.primary }}>${stub.net.toLocaleString()}</div>
                  <Badge text={stub.status} color={theme.success} />
                </div>
                <Icons.ChevronRight />
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
};

// ─── EMPLOYEE DASHBOARD ──────────────────────────────────────────────────────
const EmployeeDashboard = () => (
  <div style={{ padding: 24, paddingBottom: 80 }}>
    <h2 style={{ margin: "0 0 4px", fontSize: 22, fontWeight: 700 }}>Good morning, Priya</h2>
    <p style={{ margin: "0 0 20px", color: theme.textSecondary, fontSize: 14 }}>Monday, March 30, 2026</p>

    <div style={{ display: "flex", gap: 12, marginBottom: 20, flexWrap: "wrap" }}>
      <StatCard icon={<Icons.Clock />} label="Hours This Week" value="32.75" color={theme.primary} sub="of 40 hrs" />
      <StatCard icon={<Icons.DollarSign />} label="Last Pay" value="$2,630" color={theme.accent} sub="Mar 15" />
    </div>

    <Card style={{ marginBottom: 16 }}>
      <h3 style={{ margin: "0 0 12px", fontSize: 16, fontWeight: 700 }}>Leave Balances</h3>
      {[
        { type: "PTO", used: 3, total: 15, color: theme.primary },
        { type: "Sick Leave", used: 1, total: 10, color: theme.warning },
        { type: "Personal", used: 0, total: 3, color: theme.accent },
      ].map((leave, i) => (
        <div key={i} style={{ marginBottom: i < 2 ? 12 : 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 4 }}>
            <span style={{ fontWeight: 500 }}>{leave.type}</span>
            <span style={{ color: theme.textSecondary }}>{leave.total - leave.used} of {leave.total} days remaining</span>
          </div>
          <div style={{ height: 8, borderRadius: 4, background: theme.divider }}>
            <div style={{ height: "100%", borderRadius: 4, background: leave.color, width: `${((leave.total - leave.used) / leave.total) * 100}%`, transition: "width 0.5s" }} />
          </div>
        </div>
      ))}
      <Button variant="text" size="sm" style={{ marginTop: 12 }}><Icons.Calendar /> Request Leave</Button>
    </Card>

    <Card>
      <h3 style={{ margin: "0 0 12px", fontSize: 16, fontWeight: 700 }}>Notifications</h3>
      {[
        { text: "Timesheet for Mar 23-29 approved", time: "Today", icon: <Icons.Check />, color: theme.success },
        { text: "Next pay day: March 31", time: "Tomorrow", icon: <Icons.DollarSign />, color: theme.primary },
        { text: "Please submit timesheet for this week", time: "Reminder", icon: <Icons.Bell />, color: theme.warning },
      ].map((n, i) => (
        <div key={i} style={{ display: "flex", gap: 12, padding: "10px 0", borderBottom: i < 2 ? `1px solid ${theme.divider}` : "none" }}>
          <div style={{ width: 36, height: 36, borderRadius: 8, background: n.color + "15", color: n.color, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{n.icon}</div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 14 }}>{n.text}</div>
            <div style={{ fontSize: 12, color: theme.textSecondary }}>{n.time}</div>
          </div>
        </div>
      ))}
    </Card>
  </div>
);

// ─── COMPANY SETTINGS ────────────────────────────────────────────────────────
const CompanySettings = () => {
  const [name, setName] = useState("QualSharp Technologies");
  const [currency, setCurrency] = useState("USD");
  const [payPeriod, setPayPeriod] = useState("biweekly");
  const [otThreshold, setOtThreshold] = useState("40");
  const [otMultiplier, setOtMultiplier] = useState("1.5");

  return (
    <div style={{ padding: 24, paddingBottom: 80 }}>
      <h2 style={{ margin: "0 0 20px", fontSize: 22, fontWeight: 700 }}>Company Settings</h2>

      <Card style={{ marginBottom: 16 }}>
        <h3 style={{ margin: "0 0 16px", fontSize: 15, fontWeight: 700, color: theme.textSecondary, textTransform: "uppercase", letterSpacing: 0.5 }}>General</h3>
        <Input label="Company Name" value={name} onChange={setName} />
        <div style={{ display: "flex", gap: 12 }}>
          <Select label="Currency" value={currency} onChange={setCurrency} options={[{value:"USD",label:"USD ($)"},{value:"INR",label:"INR (₹)"},{value:"EUR",label:"EUR (€)"}]} style={{flex:1}} />
          <Select label="Pay Period" value={payPeriod} onChange={setPayPeriod} options={[{value:"weekly",label:"Weekly"},{value:"biweekly",label:"Bi-weekly"},{value:"monthly",label:"Monthly"}]} style={{flex:1}} />
        </div>
      </Card>

      <Card style={{ marginBottom: 16 }}>
        <h3 style={{ margin: "0 0 16px", fontSize: 15, fontWeight: 700, color: theme.textSecondary, textTransform: "uppercase", letterSpacing: 0.5 }}>Overtime Rules</h3>
        <div style={{ display: "flex", gap: 12 }}>
          <Input label="OT Threshold (hrs/week)" value={otThreshold} onChange={setOtThreshold} style={{flex:1}} />
          <Input label="OT Multiplier" value={otMultiplier} onChange={setOtMultiplier} style={{flex:1}} />
        </div>
        <Button variant="outlined" size="sm"><Icons.Plus /> Add Overtime Tier</Button>
      </Card>

      <Card style={{ marginBottom: 16 }}>
        <h3 style={{ margin: "0 0 16px", fontSize: 15, fontWeight: 700, color: theme.textSecondary, textTransform: "uppercase", letterSpacing: 0.5 }}>Deduction Types</h3>
        {["Federal Tax", "State Tax", "Health Insurance", "401(k) Contribution"].map((d, i) => (
          <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderBottom: i < 3 ? `1px solid ${theme.divider}` : "none" }}>
            <span style={{ fontSize: 14, fontWeight: 500 }}>{d}</span>
            <Badge text="Active" color={theme.success} />
          </div>
        ))}
        <Button variant="outlined" size="sm" style={{ marginTop: 12 }}><Icons.Plus /> Add Deduction Type</Button>
      </Card>

      <Card style={{ marginBottom: 16 }}>
        <h3 style={{ margin: "0 0 16px", fontSize: 15, fontWeight: 700, color: theme.textSecondary, textTransform: "uppercase", letterSpacing: 0.5 }}>Leave Types</h3>
        {[
          { name: "PTO", accrual: "1.25 days/period", max: "15 days" },
          { name: "Sick Leave", accrual: "Annual grant", max: "10 days" },
          { name: "Personal", accrual: "Annual grant", max: "3 days" },
          { name: "Unpaid Leave", accrual: "None", max: "—" },
        ].map((l, i) => (
          <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderBottom: i < 3 ? `1px solid ${theme.divider}` : "none" }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>{l.name}</div>
              <div style={{ fontSize: 12, color: theme.textSecondary }}>Accrual: {l.accrual} · Max: {l.max}</div>
            </div>
            <Badge text="Active" color={theme.success} />
          </div>
        ))}
        <Button variant="outlined" size="sm" style={{ marginTop: 12 }}><Icons.Plus /> Add Leave Type</Button>
      </Card>

      <Button style={{ width: "100%", justifyContent: "center", padding: "12px", fontSize: 16 }}>Save Changes</Button>
    </div>
  );
};

// ─── MAIN APP ─────────────────────────────────────────────────────────────────
export default function QualPayApp() {
  const [screen, setScreen] = useState("login"); // login, signup, invite-join, admin, employee
  const [role, setRole] = useState(null);
  const [activeTab, setActiveTab] = useState("dashboard");
  const [subScreen, setSubScreen] = useState(null);
  const [selectedEmployee, setSelectedEmployee] = useState(null);

  const user = role === "admin"
    ? { name: "Praveen Panchanam", email: "praveen@qualsharp.com", role: "admin" }
    : { name: "Priya Sharma", email: "priya@qualsharp.com", role: "employee" };

  const handleLogin = (selectedRole) => {
    setRole(selectedRole);
    setScreen(selectedRole);
    setActiveTab("dashboard");
    setSubScreen(null);
  };

  const handleLogout = () => {
    setScreen("login");
    setRole(null);
    setActiveTab("dashboard");
    setSubScreen(null);
    setSelectedEmployee(null);
  };

  // ── AUTH SCREENS ──
  if (screen === "login") return <LoginScreen onLogin={handleLogin} onGoSignup={() => setScreen("signup")} onGoInvite={() => setScreen("invite-join")} />;
  if (screen === "signup") return <SignupScreen onBack={() => setScreen("login")} onSignup={() => handleLogin("admin")} />;
  if (screen === "invite-join") return <InviteJoinScreen onBack={() => setScreen("login")} onJoin={() => handleLogin("employee")} />;

  // ── ADMIN TABS ──
  const adminTabs = [
    { id: "dashboard", label: "Home", icon: <Icons.Home /> },
    { id: "employees", label: "Team", icon: <Icons.Users /> },
    { id: "clock", label: "Clock", icon: <Icons.Clock /> },
    { id: "pay", label: "Payroll", icon: <Icons.DollarSign /> },
    { id: "settings", label: "Settings", icon: <Icons.Settings /> },
  ];

  const employeeTabs = [
    { id: "dashboard", label: "Home", icon: <Icons.Home /> },
    { id: "clock", label: "Clock", icon: <Icons.Clock /> },
    { id: "pay", label: "Pay", icon: <Icons.DollarSign /> },
    { id: "leave", label: "Leave", icon: <Icons.Calendar /> },
  ];

  const handleAdminNav = (target) => {
    if (target === "invite") { setActiveTab("employees"); setSubScreen("invite"); }
    else if (target === "payroll") { setActiveTab("pay"); }
    else if (target === "reports") { setActiveTab("pay"); }
    else if (target === "settings") { setActiveTab("settings"); }
  };

  const renderAdminContent = () => {
    if (subScreen === "invite") return <InviteEmployee onBack={() => setSubScreen(null)} />;
    if (subScreen === "employee-detail" && selectedEmployee) return <EmployeeDetail employee={selectedEmployee} onBack={() => { setSubScreen(null); setSelectedEmployee(null); }} />;

    switch (activeTab) {
      case "dashboard": return <AdminDashboard employees={SEED_EMPLOYEES} onNavigate={handleAdminNav} />;
      case "employees": return <EmployeeDirectory employees={SEED_EMPLOYEES} onSelect={(emp) => { setSelectedEmployee(emp); setSubScreen("employee-detail"); }} onInvite={() => setSubScreen("invite")} />;
      case "clock": return <ClockScreen isAdmin={true} />;
      case "pay": return <PayStubs />;
      case "settings": return <CompanySettings />;
      default: return null;
    }
  };

  const renderEmployeeContent = () => {
    switch (activeTab) {
      case "dashboard": return <EmployeeDashboard />;
      case "clock": return <ClockScreen isAdmin={false} />;
      case "pay": return <PayStubs />;
      case "leave": return (
        <div style={{ padding: 24, paddingBottom: 80 }}>
          <h2 style={{ margin: "0 0 20px", fontSize: 22, fontWeight: 700 }}>Leave</h2>
          <Card style={{ marginBottom: 16 }}>
            <h3 style={{ margin: "0 0 12px", fontSize: 16, fontWeight: 700 }}>Balances</h3>
            {[
              { type: "PTO", remaining: 12, total: 15, color: theme.primary },
              { type: "Sick Leave", remaining: 9, total: 10, color: theme.warning },
              { type: "Personal", remaining: 3, total: 3, color: theme.accent },
            ].map((l, i) => (
              <div key={i} style={{ marginBottom: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 4 }}>
                  <span style={{ fontWeight: 500 }}>{l.type}</span>
                  <span>{l.remaining}/{l.total} days</span>
                </div>
                <div style={{ height: 8, borderRadius: 4, background: theme.divider }}>
                  <div style={{ height: "100%", borderRadius: 4, background: l.color, width: `${(l.remaining / l.total) * 100}%` }} />
                </div>
              </div>
            ))}
          </Card>
          <Button style={{ width: "100%", justifyContent: "center", marginBottom: 16 }}><Icons.Calendar /> Request Leave</Button>
          <Card>
            <h3 style={{ margin: "0 0 12px", fontSize: 16, fontWeight: 700 }}>Recent Requests</h3>
            {[
              { dates: "Mar 10-11", type: "PTO", status: "Approved", color: theme.success },
              { dates: "Feb 5", type: "Sick Leave", status: "Approved", color: theme.success },
            ].map((r, i) => (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderBottom: i < 1 ? `1px solid ${theme.divider}` : "none" }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 500 }}>{r.dates}</div>
                  <div style={{ fontSize: 12, color: theme.textSecondary }}>{r.type}</div>
                </div>
                <Badge text={r.status} color={r.color} />
              </div>
            ))}
          </Card>
        </div>
      );
      default: return null;
    }
  };

  return (
    <div style={{ minHeight: "100vh", background: theme.background, fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' }}>
      <TopBar
        title={role === "admin" ? "Admin Console" : "Employee Portal"}
        user={user}
        onLogout={handleLogout}
        rightAction={subScreen ? <BackButton onClick={() => { setSubScreen(null); setSelectedEmployee(null); }} /> : null}
      />
      {role === "admin" ? renderAdminContent() : renderEmployeeContent()}
      <BottomNav
        tabs={role === "admin" ? adminTabs : employeeTabs}
        active={activeTab}
        onSelect={(tab) => { setActiveTab(tab); setSubScreen(null); setSelectedEmployee(null); }}
      />
    </div>
  );
}
