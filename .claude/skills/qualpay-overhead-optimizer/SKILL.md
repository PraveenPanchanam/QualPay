---
name: qualpay-overhead-optimizer
description: Analyze payroll, labor, and inventory spending to identify cost optimization opportunities for QualPay tenants. Use this skill when the user asks about reducing costs, optimizing payroll, analyzing inventory spend, finding overstaffing, comparing vendor prices, identifying waste, running a cost analysis, or any variation of "how can we spend less" or "where are we overspending". Also triggers on "overhead analysis", "prime cost", "labor cost ratio", "food cost percentage", "vendor comparison", or when the user pastes or references payroll/inventory/purchase data and wants insights.
---

# QualPay Overhead Optimizer

Analyze a tenant's payroll and inventory data to surface actionable cost-saving opportunities. Works with both live QualPay API data and user-provided data (CSVs, screenshots, pasted tables).

## When to use

- User asks about reducing costs, optimizing spend, or finding waste
- Analyzing payroll efficiency (overstaffing, overtime, pay rate benchmarks)
- Analyzing inventory spend (vendor price trends, category overspend, purchase frequency)
- Comparing current spend against industry benchmarks
- User provides raw data and wants cost insights

## Data sources

### Option A: Live QualPay API

Requires a running backend and valid auth token. Authenticate first:

```bash
TOKEN=$(curl -s -X POST http://localhost:3001/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"<email>","password":"<password>"}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('token') or d.get('preAuthToken'))")
```

If the user has multiple tenants, they'll need to select one first via `/auth/select-tenant`.

**Available endpoints:**

| Data | Endpoint | What it returns |
|---|---|---|
| Employee list + pay rates | `GET /api/employees` | name, rate, frequency, type, department, active, hours |
| Payroll summary | `GET /api/payroll` | monthly totals, per-employee breakdown |
| Shifts (current week) | `GET /api/shifts` | scheduled hours, assignments, coverage |
| Category spend over time | `GET /api/analytics/category-spend` | `[{month, category, total}]` |
| Vendor spend over time | `GET /api/analytics/vendor-spend` | `[{month, vendorName, total, purchaseCount}]` |
| Price trends for an item | `GET /api/analytics/price-trends?itemId=X` | `[{date, unitPrice, vendorName}]` |
| Prime cost summary | `GET /api/analytics/prime-cost` | `{foodCost, laborCost, totalPurchases}` |
| Purchase history | `GET /api/purchases` | vendor, date, items, totals |
| Item catalog | `GET /api/items` | name, category, unit, last price |

### Option B: User-provided data

Accept data in any format the user provides — CSV, pasted table, screenshot, Excel reference. Parse it into a structured form before analysis. Ask for clarification if columns are ambiguous.

## Analysis framework

Run these analyses based on available data. Not all will apply — use what's relevant.

### 1. Payroll analysis

**Pull:** `/api/employees` + `/api/payroll`

| Metric | How to calculate | Flag if |
|---|---|---|
| Labor cost ratio | Total monthly payroll / revenue (if known) | > 35% for restaurants, > 25% for retail |
| Overtime exposure | Employees with `hourAllowance` > 40 hrs/week | Any — overtime is 1.5x+ cost |
| Part-time vs full-time mix | Count by type, sum monthly cost per type | PT cost/head > 60% of FT cost/head |
| Department concentration | Payroll $ grouped by department | One dept > 50% of total |
| Idle shift coverage | Shifts with status "open" (no assignee) | > 20% of weekly shifts unassigned |
| Pay rate outliers | Compare each employee's `toMonthly(rate, frequency)` against department median | > 1.5x or < 0.6x department median |

**Recommendations to consider:**
- Convert high-hour PT employees to FT (benefits threshold)
- Consolidate overlapping shifts in low-traffic periods
- Cross-train employees across departments to reduce idle coverage
- Flag pay rate outliers for review (not necessarily wrong — tenure, skills)

### 2. Inventory / purchasing analysis

**Pull:** `/api/analytics/category-spend`, `/api/analytics/vendor-spend`, `/api/analytics/price-trends`

| Metric | How to calculate | Flag if |
|---|---|---|
| Month-over-month spend trend | Compare category totals across months | > 15% increase without volume justification |
| Vendor concentration | % of total spend per vendor | Top vendor > 60% of total |
| Price volatility | Stddev of unit prices for high-volume items | Stddev > 20% of mean |
| Category mix shift | Category % of total, current vs 3-month avg | > 10pp shift in any category |
| Purchase frequency | Orders per vendor per month | > 8/month to same vendor (consolidation opportunity) |

**Recommendations to consider:**
- Negotiate volume discounts with high-concentration vendors
- Switch to alternative vendors where price trends show sustained increases
- Consolidate purchase frequency (fewer, larger orders reduce delivery cost)
- Flag items with high price volatility for contract pricing

### 3. Prime cost analysis

**Pull:** `/api/analytics/prime-cost`

Prime cost = food/inventory cost + labor cost. Industry benchmarks:

| Business type | Target prime cost % | Food cost % | Labor cost % |
|---|---|---|---|
| Full-service restaurant | 55-65% | 28-35% | 25-35% |
| Fast casual | 55-60% | 25-30% | 25-30% |
| Cafe / bakery | 50-60% | 25-30% | 25-35% |
| Retail / grocery | 70-80% | 60-70% | 10-15% |

If revenue data isn't available, compare absolute trends (are costs growing faster than they should for the business size?).

## Output format

Present findings as a structured report:

```markdown
# Overhead Analysis — {Tenant Name}
**Date:** {today}
**Period analyzed:** {date range}

## Executive summary
{2-3 sentences: biggest finding, estimated savings potential}

## Payroll findings
{Bullet list of findings with specific numbers}
### Recommendations
{Numbered list, each with estimated impact}

## Inventory findings
{Bullet list of findings with specific numbers}
### Recommendations
{Numbered list, each with estimated impact}

## Prime cost position
{Current vs benchmark, with gap analysis}

## Quick wins (next 30 days)
{3-5 specific, actionable items ranked by impact/effort}
```

Use actual numbers from the data — never say "consider reviewing" without showing the specific metric that triggered the recommendation. Each recommendation should have an estimated dollar impact where possible (even a rough range helps).

## What this skill does NOT do

- It does not make changes to employee pay, vendor contracts, or inventory settings — it only analyzes and recommends
- It does not access revenue data (QualPay doesn't track revenue yet) — prime cost analysis is cost-side only
- It does not guarantee savings — recommendations are directional signals, not mandates
