---
name: qualpay-architecture-recap
description: Load and summarize QualPay's multi-tenant architecture at session start or on demand. Use this skill whenever starting a new session in the QualPay repo, when the user asks "what's the architecture?", "recap the system", "what does this app do?", "catch me up", or any question about how the codebase is structured. Also use when you need to verify an architectural assumption before making changes — the skill checks CLAUDE.md claims against actual code to catch drift.
---

# QualPay Architecture Recap

Quickly orient yourself (or the user) on QualPay's multi-tenant architecture by loading the project's CLAUDE.md and cross-checking key invariants against the code. This prevents stale assumptions and saves the 5-10 minutes of manual exploration that every new session would otherwise require.

## When to use

- At the start of any session in this repo (proactive — don't wait to be asked)
- When the user asks about architecture, structure, or "how does X work"
- Before making changes to middleware, auth, models, or tenant isolation — verify your mental model first
- When onboarding someone new to the codebase

## Workflow

### Step 1: Load context

Read these files (they auto-load, but if context was compressed, re-read):

1. `CLAUDE.md` (repo root) — the architecture map
2. Memory files at `~/.claude/projects/-Users-praveenpanchanam-Documents-AI-Agents-Employee-time-recording-and-finance-tracking-Employee-time-recording-and-Pay/memory/MEMORY.md` — personal cross-session context

### Step 2: Drift check

Verify 5 key invariants against actual code. If any fail, flag them before proceeding — stale docs are worse than no docs.

| Check | Command | Expected |
|---|---|---|
| TENANT_SCOPED_MODELS exists | `grep -n "TENANT_SCOPED_MODELS" backend/src/models/index.js` | Array at ~line 67 |
| SET LOCAL search_path | `grep -n "SET LOCAL search_path" backend/src/middleware/tenantScopeMiddleware.js` | Present in transaction block |
| Admin routes before tenant scope | `grep -n "tenantScopeMiddleware\|/api/admin" backend/src/index.js` | `/api/admin` mounted before `tenantScopeMiddleware` |
| No react-router | `grep -rn "react-router" frontend/src/` | 0 matches |
| useAuth localStorage keys | `grep -n "qualpay_jwt\|qualpay_user\|qualpay_tenant" frontend/src/hooks/useAuth.js` | All three present |

If a check fails, read the relevant file to understand what changed, then update CLAUDE.md in the same response.

### Step 3: Present summary

Give the user a concise recap (under 200 words) covering:

- **What it is**: multi-tenant SaaS for employee time tracking, payroll, and inventory
- **Core invariant**: schema-per-tenant with `SET LOCAL search_path` inside per-request transactions
- **Auth**: JWT with auth/preAuth token types; super-admin platform mode
- **Frontend**: React + Vite, no routing library (state machine in App.jsx), useAuth module-scope store
- **Current branch + recent focus**: read from memory files

Only include what's relevant to the user's question. If they asked about a specific area, zoom in on that area and skip the rest.

### Step 4: Flag anything stale

If the drift check found mismatches, or if memory files reference code that no longer exists, call it out explicitly and offer to update CLAUDE.md or memory.

## Key files reference

| Area | File |
|---|---|
| Architecture map | `CLAUDE.md` |
| Tenant isolation | `backend/src/middleware/tenantScopeMiddleware.js` |
| Model ordering | `backend/src/models/index.js` |
| Auth flow | `backend/src/routes/auth.js` |
| Frontend shell | `frontend/src/App.jsx` |
| Auth store | `frontend/src/hooks/useAuth.js` |
| API client | `frontend/src/api/client.js` |
| Tenant provisioning | `backend/src/tenantSchema.js` + `backend/src/routes/superAdmin.js` |
