# QualPay — Employee Pay Tracking SaaS

## Project Plan & Phased Roadmap

**Version:** 1.0
**Date:** March 30, 2026
**Author:** Praveen Panchanam / QualSharp

---

## 1. Project Overview

QualPay is a multi-tenant SaaS application for employee pay tracking, time management, and payroll reporting. It serves both Admin/HR users and Employees through a React Native mobile app and a React web dashboard.

### Key Decisions

| Decision | Choice |
|---|---|
| Mobile framework | React Native (Expo) |
| Web framework | React + Vite |
| Backend/Database | Supabase (PostgreSQL, Auth, Storage, Realtime) |
| UI design system | Material Design (React Native Paper + MUI for web) |
| Authentication | Email/password + Google/Apple OAuth |
| Architecture | Multi-tenant SaaS |
| Currency | Auto-configured per tenant |
| Target scale | < 50 employees initially, architected for growth |

---

## 2. Tech Stack Details

### Frontend (Mobile)
- **React Native** with Expo managed workflow
- **React Native Paper** (Material Design components)
- **React Navigation** (stack + tab navigation)
- **Zustand** or **Redux Toolkit** (state management)
- **React Query / TanStack Query** (server state & caching)

### Frontend (Web)
- **React 18+** with Vite
- **MUI (Material UI)** for web components
- **React Router v6** for routing
- **Recharts** or **Chart.js** for dashboards
- **TanStack Query** (shared patterns with mobile)

### Backend
- **Supabase** PostgreSQL database with Row Level Security (RLS)
- **Supabase Auth** (email/password, Google, Apple)
- **Supabase Storage** (pay stub PDFs, company logos)
- **Supabase Edge Functions** (Deno) for business logic (payroll calculations, PDF generation)
- **Supabase Realtime** for live clock-in/out status

### Shared
- **TypeScript** across all codebases
- **Monorepo** structure (Turborepo or Nx) with shared types, utils, and validation
- **Zod** for runtime validation
- **date-fns** for date/time handling across time zones

### DevOps & Tooling
- **GitHub** for source control
- **GitHub Actions** for CI/CD
- **EAS Build** (Expo) for mobile builds
- **Vercel** or **Netlify** for web deployment
- **Sentry** for error tracking
- **Expo Notifications** for push notifications

---

## 3. Phased Roadmap

### Phase 1 — MVP Core (Weeks 1–4)
> Goal: Working auth, tenant setup, employee management, basic time tracking

- **Auth & Onboarding**
  - Email/password + Google/Apple sign-up/sign-in
  - Tenant (company) creation on first sign-up
  - Invite-based employee onboarding (admin generates invite code/link)
  - Role assignment: Admin, Employee

- **Tenant Configuration**
  - Company name, logo, currency selection
  - Pay period configuration (weekly, bi-weekly, monthly)
  - Basic company settings

- **Employee Profiles**
  - Employee directory (admin view)
  - Profile: name, email, phone, department, designation
  - Employment type: hourly / salaried
  - Pay rate configuration (hourly rate or monthly salary)

- **Time Tracking (Hourly Employees)**
  - Clock in / clock out with real-time timestamps
  - Manual time entry with start/end times
  - Daily time log view
  - Weekly timesheet summary

- **Database & Infrastructure**
  - Supabase project setup with RLS policies
  - Monorepo scaffolding
  - CI/CD pipeline
  - Basic navigation structure (mobile + web)

### Phase 2 — Payroll Engine (Weeks 5–8)
> Goal: Pay calculations, deductions, overtime, and pay stubs

- **Pay Calculation Engine**
  - Hourly pay: hours × rate
  - Salary pay: annual ÷ periods
  - Configurable pay periods per tenant
  - Pay period date range management

- **Overtime Rules**
  - Configurable OT threshold (e.g., 40 hrs/week)
  - Configurable OT multiplier (1.5x, 2x, custom)
  - Multiple OT tiers support (weekend, holiday, evening)
  - Auto-calculation from time entries

- **Deductions (Employee-Level)**
  - Admin creates deduction types (tax, insurance, 401k, custom)
  - Assign deductions per employee (flat amount or percentage)
  - Pre-tax vs post-tax classification
  - Deduction history tracking

- **Pay Stubs**
  - Auto-generated pay stub per pay period
  - Breakdown: gross pay, each deduction line, net pay
  - PDF generation (via Supabase Edge Function)
  - Employee can view and download past stubs

- **Pay Run Workflow**
  - Admin initiates pay run for a period
  - Review and approve calculated amounts
  - Finalize / lock pay run
  - Pay run history

### Phase 3 — Leave & Approvals (Weeks 9–11)
> Goal: Leave management, timesheet approvals, manager workflows

- **Leave Management**
  - Admin creates custom leave types (PTO, sick, vacation, personal, unpaid, parental, etc.)
  - Accrual rules: per pay period, annual grant, or manual
  - Leave balance tracking per employee
  - Leave request → approval workflow
  - Calendar view of team leave

- **Timesheet Approvals**
  - Employee submits weekly timesheet
  - Manager/Admin reviews and approves
  - Correction requests with notes
  - Approval status tracking

- **Manager Role (optional mid-phase addition)**
  - Managers can approve timesheets and leave for their team
  - Department-level visibility

### Phase 4 — Reports & Analytics (Weeks 12–14)
> Goal: Dashboards, exports, and analytics for admins

- **Admin Dashboard**
  - Payroll summary: total gross, deductions, net per period
  - Employee count and status overview
  - Hours worked trends (charts)
  - Upcoming pay run dates
  - Pending approvals count

- **Reports**
  - Payroll register (all employees for a period)
  - Individual employee pay history
  - Hours worked report (by employee, department, date range)
  - Leave balance report
  - Deductions summary report

- **Exports**
  - CSV / Excel export for all report types
  - PDF pay stubs (individual + batch)
  - Accounting-ready payroll export

- **Employee Dashboard**
  - Current pay period summary
  - Leave balance overview
  - Recent pay stubs
  - Clock-in status

### Phase 5 — Notifications & Polish (Weeks 15–16)
> Goal: Push notifications, UX polish, and production readiness

- **Push Notifications**
  - Pay day notification
  - Timesheet submission reminder
  - Approval needed (for managers/admins)
  - Leave request status updates
  - Invite accepted notification

- **UX Polish**
  - Loading states and skeleton screens
  - Error handling and user-friendly messages
  - Offline support (queue clock-in/out when offline)
  - Dark mode support
  - Accessibility improvements

- **Production Readiness**
  - Security audit (RLS policies review)
  - Performance optimization
  - App Store / Play Store submission prep
  - Landing page for SaaS sign-up
  - Terms of Service and Privacy Policy

---

## 4. Database Schema

### Core Tables

```
tenants
├── id (uuid, PK)
├── name (text)
├── logo_url (text, nullable)
├── currency (text, default 'USD')
├── pay_period_type (enum: weekly, biweekly, monthly)
├── timezone (text)
├── settings (jsonb)
├── created_at (timestamptz)
└── updated_at (timestamptz)

users
├── id (uuid, PK — matches Supabase auth.users.id)
├── tenant_id (uuid, FK → tenants)
├── email (text, unique)
├── full_name (text)
├── phone (text, nullable)
├── avatar_url (text, nullable)
├── role (enum: admin, manager, employee)
├── status (enum: active, inactive, invited)
├── created_at (timestamptz)
└── updated_at (timestamptz)

employees
├── id (uuid, PK)
├── user_id (uuid, FK → users)
├── tenant_id (uuid, FK → tenants)
├── employee_number (text)
├── department (text, nullable)
├── designation (text, nullable)
├── employment_type (enum: hourly, salaried)
├── hourly_rate (numeric, nullable)
├── annual_salary (numeric, nullable)
├── hire_date (date)
├── created_at (timestamptz)
└── updated_at (timestamptz)
```

### Time Tracking

```
time_entries
├── id (uuid, PK)
├── employee_id (uuid, FK → employees)
├── tenant_id (uuid, FK → tenants)
├── clock_in (timestamptz)
├── clock_out (timestamptz, nullable)
├── manual_entry (boolean, default false)
├── break_minutes (integer, default 0)
├── notes (text, nullable)
├── status (enum: active, completed, edited)
├── created_at (timestamptz)
└── updated_at (timestamptz)

timesheets
├── id (uuid, PK)
├── employee_id (uuid, FK → employees)
├── tenant_id (uuid, FK → tenants)
├── period_start (date)
├── period_end (date)
├── total_regular_hours (numeric)
├── total_overtime_hours (numeric)
├── status (enum: draft, submitted, approved, rejected)
├── submitted_at (timestamptz, nullable)
├── approved_by (uuid, FK → users, nullable)
├── approved_at (timestamptz, nullable)
├── notes (text, nullable)
├── created_at (timestamptz)
└── updated_at (timestamptz)
```

### Payroll

```
overtime_rules
├── id (uuid, PK)
├── tenant_id (uuid, FK → tenants)
├── name (text)
├── threshold_hours (numeric)
├── multiplier (numeric)
├── applies_to (enum: weekday, weekend, holiday, all)
├── priority (integer)
├── created_at (timestamptz)
└── updated_at (timestamptz)

deduction_types
├── id (uuid, PK)
├── tenant_id (uuid, FK → tenants)
├── name (text)
├── description (text, nullable)
├── category (enum: tax, insurance, retirement, other)
├── is_pretax (boolean, default false)
├── is_active (boolean, default true)
├── created_at (timestamptz)
└── updated_at (timestamptz)

employee_deductions
├── id (uuid, PK)
├── employee_id (uuid, FK → employees)
├── deduction_type_id (uuid, FK → deduction_types)
├── tenant_id (uuid, FK → tenants)
├── amount_type (enum: fixed, percentage)
├── amount (numeric)
├── effective_from (date)
├── effective_to (date, nullable)
├── is_active (boolean, default true)
├── created_at (timestamptz)
└── updated_at (timestamptz)

pay_runs
├── id (uuid, PK)
├── tenant_id (uuid, FK → tenants)
├── period_start (date)
├── period_end (date)
├── status (enum: draft, processing, review, approved, finalized)
├── total_gross (numeric)
├── total_deductions (numeric)
├── total_net (numeric)
├── processed_by (uuid, FK → users)
├── finalized_at (timestamptz, nullable)
├── created_at (timestamptz)
└── updated_at (timestamptz)

pay_stubs
├── id (uuid, PK)
├── pay_run_id (uuid, FK → pay_runs)
├── employee_id (uuid, FK → employees)
├── tenant_id (uuid, FK → tenants)
├── gross_pay (numeric)
├── total_deductions (numeric)
├── net_pay (numeric)
├── regular_hours (numeric, nullable)
├── overtime_hours (numeric, nullable)
├── regular_pay (numeric)
├── overtime_pay (numeric, nullable)
├── deductions_breakdown (jsonb)
├── pdf_url (text, nullable)
├── created_at (timestamptz)
└── updated_at (timestamptz)
```

### Leave Management

```
leave_types
├── id (uuid, PK)
├── tenant_id (uuid, FK → tenants)
├── name (text)
├── description (text, nullable)
├── is_paid (boolean, default true)
├── accrual_type (enum: per_period, annual_grant, manual, none)
├── accrual_amount (numeric, nullable)
├── max_balance (numeric, nullable)
├── is_active (boolean, default true)
├── created_at (timestamptz)
└── updated_at (timestamptz)

leave_balances
├── id (uuid, PK)
├── employee_id (uuid, FK → employees)
├── leave_type_id (uuid, FK → leave_types)
├── tenant_id (uuid, FK → tenants)
├── balance (numeric)
├── used (numeric, default 0)
├── accrued (numeric, default 0)
├── year (integer)
├── created_at (timestamptz)
└── updated_at (timestamptz)

leave_requests
├── id (uuid, PK)
├── employee_id (uuid, FK → employees)
├── leave_type_id (uuid, FK → leave_types)
├── tenant_id (uuid, FK → tenants)
├── start_date (date)
├── end_date (date)
├── total_days (numeric)
├── reason (text, nullable)
├── status (enum: pending, approved, rejected, cancelled)
├── approved_by (uuid, FK → users, nullable)
├── approved_at (timestamptz, nullable)
├── created_at (timestamptz)
└── updated_at (timestamptz)
```

### Invitations

```
invitations
├── id (uuid, PK)
├── tenant_id (uuid, FK → tenants)
├── email (text)
├── role (enum: admin, manager, employee)
├── invite_code (text, unique)
├── invited_by (uuid, FK → users)
├── accepted_at (timestamptz, nullable)
├── expires_at (timestamptz)
├── created_at (timestamptz)
└── updated_at (timestamptz)
```

---

## 5. Screen Map

### Mobile App (React Native)

**Auth Flow**
1. Welcome / Landing Screen
2. Sign In (email + social)
3. Sign Up (creates tenant)
4. Join via Invite (enter code or deep link)
5. Complete Profile

**Employee Screens**
1. Home Dashboard (current period summary, clock status, leave balance)
2. Clock In/Out (big button + current session timer)
3. Time Log (daily view of entries)
4. Weekly Timesheet (submit for approval)
5. Pay Stubs List (all past pay stubs)
6. Pay Stub Detail (breakdown + PDF download)
7. Leave Balance Overview
8. Request Leave (form with date picker)
9. My Leave Requests (status tracking)
10. Profile / Settings
11. Notifications

**Admin Screens**
1. Admin Dashboard (payroll summary, charts, pending actions)
2. Employee Directory (list + search)
3. Employee Detail / Edit
4. Invite Employee
5. Time Entries Review (by employee or date)
6. Timesheet Approvals
7. Pay Run — Create New
8. Pay Run — Review & Approve
9. Pay Run History
10. Deduction Types Management
11. Employee Deductions Setup
12. Overtime Rules Configuration
13. Leave Types Management
14. Leave Requests Approvals
15. Reports Hub
16. Report: Payroll Register
17. Report: Hours Worked
18. Report: Leave Balances
19. Company Settings (currency, pay period, logo)
20. Notifications Management

### Web Dashboard (React)

Mirrors all admin screens above with expanded layouts, plus:
- Multi-column data tables with sorting/filtering
- Bulk actions (approve multiple timesheets, batch PDF export)
- Full-width charts and analytics
- CSV/Excel export buttons on all data views

---

## 6. Monorepo Structure

```
qualpay/
├── apps/
│   ├── mobile/          # React Native (Expo) app
│   ├── web/             # React (Vite) admin + employee web app
│   └── landing/         # Marketing landing page (optional)
├── packages/
│   ├── shared/          # Shared TypeScript types, constants, enums
│   ├── validation/      # Zod schemas (shared between frontend & edge functions)
│   ├── supabase/        # Supabase client config, hooks, queries
│   └── ui/              # Shared UI components (if any)
├── supabase/
│   ├── migrations/      # SQL migration files
│   ├── functions/       # Edge Functions (payroll calc, PDF gen, notifications)
│   └── seed.sql         # Sample data for development
├── turbo.json
├── package.json
└── README.md
```

---

## 7. Key API / Edge Functions

| Function | Purpose |
|---|---|
| `calculate-pay` | Compute gross, overtime, deductions, net for a pay period |
| `generate-pay-stub-pdf` | Create PDF pay stub from pay stub data |
| `process-pay-run` | Batch calculate all employees for a pay run |
| `send-invite` | Send email invitation with sign-up link |
| `accrue-leave` | Periodic function to accrue leave balances |
| `send-notification` | Push notification dispatcher |
| `export-report` | Generate CSV/Excel exports |

---

## 8. Row Level Security Strategy

All tables include `tenant_id`. RLS policies ensure:
- Users can only access data within their own tenant
- Employees can only read their own records (time entries, pay stubs, leave)
- Admins can read/write all records within their tenant
- Managers can approve timesheets and leave for their department
- Invitations are scoped to the inviting tenant

---

## 9. Phase Milestones & Success Criteria

| Phase | Milestone | Success Criteria |
|---|---|---|
| Phase 1 | MVP Core | Admin can create tenant, invite employees, employees can clock in/out |
| Phase 2 | Payroll Engine | Admin can run payroll, employees see pay stubs with deductions |
| Phase 3 | Leave & Approvals | Full leave request/approval cycle, timesheet approvals working |
| Phase 4 | Reports | Admin can view dashboards, export PDF/CSV reports |
| Phase 5 | Production | App store ready, notifications working, security audited |

---

## 10. Getting Started (Phase 1 Checklist)

1. Initialize monorepo with Turborepo
2. Create Supabase project
3. Set up Expo project (mobile) and Vite project (web)
4. Implement auth flow (Supabase Auth)
5. Create tenant and users tables with RLS
6. Build invite system
7. Build employee profile management
8. Implement clock in/out feature
9. Build time log and timesheet views
10. Set up CI/CD with GitHub Actions

---

*This document will be updated as the project progresses through each phase.*
