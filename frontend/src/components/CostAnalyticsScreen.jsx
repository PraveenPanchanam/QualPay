import React, { useState, useEffect } from "react";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { COLORS, PIE_COLORS } from "./shared/Colors";
import Card from "./shared/Card";
import StatCard from "./shared/StatCard";
import Table from "./shared/Table";
import PageHeader from "./shared/PageHeader";
import Badge from "./shared/Badge";
import { api } from "../api/client";

/* ─── helpers ─── */
const fmt = (v) => `$${Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtShort = (v) => `$${Number(v).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;

const emptyState = (
  <div
    style={{
      textAlign: "center",
      padding: "48px 24px",
      color: COLORS.textSecondary,
    }}
  >
    <div style={{ fontSize: 48, marginBottom: 16 }}>{"📦"}</div>
    <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 8, color: COLORS.textPrimary }}>
      No purchase data yet
    </div>
    <div style={{ fontSize: 14 }}>
      Scan your first receipt to get started.
    </div>
  </div>
);

/* ═══════════════════════════════════════════════════════════
   Cost Analytics Screen
   ═══════════════════════════════════════════════════════════ */
const CostAnalyticsScreen = () => {
  // ── State ──
  const [primeCost, setPrimeCost] = useState(null);
  const [items, setItems] = useState([]);
  const [selectedItemId, setSelectedItemId] = useState("");
  const [priceTrends, setPriceTrends] = useState(null);
  const [categorySpend, setCategorySpend] = useState(null);
  const [vendorSpend, setVendorSpend] = useState(null);
  const [loading, setLoading] = useState(true);

  // ── Fetch initial data on mount ──
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [pc, it, cs, vs] = await Promise.all([
          api.get("/analytics/prime-cost").catch(() => null),
          api.get("/items").catch(() => []),
          api.get("/analytics/category-spend?period=monthly").catch(() => null),
          api.get("/analytics/vendor-spend?period=monthly").catch(() => null),
        ]);
        if (cancelled) return;
        setPrimeCost(pc);
        setItems(Array.isArray(it) ? it : []);
        setCategorySpend(cs);
        setVendorSpend(vs);
      } catch (err) {
        console.error("CostAnalytics: initial fetch failed", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // ── Fetch price trends when item changes ──
  useEffect(() => {
    if (!selectedItemId) {
      setPriceTrends(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const data = await api.get(`/analytics/price-trends?itemId=${selectedItemId}`);
        if (!cancelled) setPriceTrends(data);
      } catch (err) {
        console.error("CostAnalytics: price trends fetch failed", err);
        if (!cancelled) setPriceTrends(null);
      }
    })();
    return () => { cancelled = true; };
  }, [selectedItemId]);

  // ── Loading state ──
  if (loading) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 400 }}>
        <div style={{ color: COLORS.textSecondary }}>Loading analytics...</div>
      </div>
    );
  }

  // ── Determine if there is any data at all ──
  const hasAnyData =
    (primeCost && primeCost.totalPurchases > 0) ||
    (Array.isArray(categorySpend) && categorySpend.length > 0) ||
    (Array.isArray(vendorSpend) && vendorSpend.length > 0);

  /* ═══════════════════════════════════════════
     Section 1: Stat Cards
     ═══════════════════════════════════════════ */
  const foodCost = primeCost?.foodCostMonthly ?? 0;
  const laborCost = primeCost?.laborCostMonthly ?? 0;
  const primeCostVal = primeCost?.primeCostMonthly ?? 0;
  const totalPurchases = primeCost?.totalPurchases ?? 0;

  /* ═══════════════════════════════════════════
     Section 2: Price Trends — build chart data
     ═══════════════════════════════════════════ */
  let trendChartData = [];
  let trendVendors = [];
  let priceAlert = null;

  const trendsArray = Array.isArray(priceTrends) ? priceTrends : (priceTrends?.trends || []);
  if (trendsArray.length > 0) {
    // Group by date, each vendor is a series
    const dateMap = {};
    const vendorSet = new Set();
    trendsArray.forEach((t) => {
      const dateKey = t.date?.slice(0, 10) || t.date;
      if (!dateMap[dateKey]) dateMap[dateKey] = { date: dateKey };
      const vendorName = t.vendorName || `Vendor ${t.vendorId}`;
      vendorSet.add(vendorName);
      dateMap[dateKey][vendorName] = t.unitPrice;
    });
    trendVendors = Array.from(vendorSet);
    trendChartData = Object.values(dateMap).sort((a, b) => a.date.localeCompare(b.date));

    // Price alert: is latest price >10% above overall average?
    const allPrices = trendsArray.map((t) => Number(t.unitPrice)).filter(Boolean);
    if (allPrices.length > 1) {
      const avg = allPrices.reduce((s, p) => s + p, 0) / allPrices.length;
      const latest = allPrices[allPrices.length - 1];
      if (latest > avg * 1.1) {
        priceAlert = `Latest price (${fmt(latest)}) is ${((latest / avg - 1) * 100).toFixed(1)}% above average (${fmt(avg)})`;
      }
    }
  }

  /* ═══════════════════════════════════════════
     Section 3: Category Spend — pie + bar data
     ═══════════════════════════════════════════ */
  let catPieData = [];
  let catBarData = [];
  let catNames = [];

  const catSpendArray = Array.isArray(categorySpend) ? categorySpend : [];
  if (catSpendArray.length > 0) {
    // Pie: aggregate total by category
    const catTotals = {};
    catSpendArray.forEach((row) => {
      const cat = row.category || 'other';
      catTotals[cat] = (catTotals[cat] || 0) + Number(row.total || 0);
    });
    catPieData = Object.entries(catTotals).map(([name, value]) => ({ name, value }));
    catNames = Object.keys(catTotals);

    // Bar: group by month, each category is a key
    const monthMap = {};
    catSpendArray.forEach((row) => {
      const key = row.month;
      if (!monthMap[key]) monthMap[key] = { month: key };
      monthMap[key][row.category] = Number(row.total || 0);
    });
    catBarData = Object.values(monthMap).sort((a, b) => a.month.localeCompare(b.month));
  }

  /* ═══════════════════════════════════════════
     Section 4: Vendor Analysis — bar + table
     ═══════════════════════════════════════════ */
  let vendorBarData = [];
  let vendorTableData = [];

  const vendorSpendArray = Array.isArray(vendorSpend) ? vendorSpend : [];
  if (vendorSpendArray.length > 0) {
    // Aggregate by vendor across all months
    const vendorTotals = {};
    vendorSpendArray.forEach((row) => {
      const name = row.vendorName || 'Unknown';
      if (!vendorTotals[name]) vendorTotals[name] = { totalSpend: 0, purchaseCount: 0 };
      vendorTotals[name].totalSpend += Number(row.total || 0);
      vendorTotals[name].purchaseCount += Number(row.purchaseCount || 0);
    });

    vendorBarData = Object.entries(vendorTotals).map(([name, d]) => ({
      name,
      totalSpend: d.totalSpend,
    }));

    vendorTableData = Object.entries(vendorTotals).map(([name, d]) => ({
      name,
      totalSpend: d.totalSpend,
      purchaseCount: d.purchaseCount,
      avgPurchase: d.purchaseCount ? d.totalSpend / d.purchaseCount : 0,
    }));
  }

  /* ═══════════════════════════════════════════
     Render
     ═══════════════════════════════════════════ */
  return (
    <div>
      <PageHeader
        title="Cost Analytics"
        subtitle="Track food costs, price trends, category spend, and vendor analysis"
      />

      {/* ── Section 1: Stat Cards ── */}
      <div
        style={{
          display: "flex",
          gap: 16,
          marginBottom: 24,
          flexWrap: "wrap",
        }}
      >
        <StatCard
          title="Total Food Cost"
          value={fmtShort(foodCost)}
          subtitle="Monthly food spend"
          icon="money"
          color={COLORS.primary}
        />
        <StatCard
          title="Labor Cost"
          value={fmtShort(laborCost)}
          subtitle="Monthly labor spend"
          icon="people"
          color={COLORS.accent}
        />
        <StatCard
          title="Prime Cost"
          value={fmtShort(primeCostVal)}
          subtitle="Food + Labor combined"
          icon="finance"
          color={COLORS.primaryDark}
        />
        <StatCard
          title="Total Purchases"
          value={totalPurchases}
          subtitle="Receipt count"
          icon="trending"
          color={COLORS.success}
        />
      </div>

      {!hasAnyData && emptyState}

      {/* ── Section 2: Price Trends ── */}
      <Card style={{ marginBottom: 24 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <div>
            <div style={{ fontSize: 18, fontWeight: 600, color: COLORS.textPrimary }}>
              Price Trends
            </div>
            <div style={{ fontSize: 13, color: COLORS.textSecondary, marginTop: 2 }}>
              Track how item prices change over time by vendor
            </div>
          </div>
          <select
            value={selectedItemId}
            onChange={(e) => setSelectedItemId(e.target.value)}
            style={{
              padding: "8px 12px",
              borderRadius: 8,
              border: `1px solid ${COLORS.border}`,
              fontSize: 14,
              color: COLORS.textPrimary,
              background: COLORS.surface,
              minWidth: 220,
              cursor: "pointer",
            }}
          >
            <option value="">-- Select an item --</option>
            {items.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </div>

        {priceAlert && (
          <div
            style={{
              background: COLORS.warning + "18",
              border: `1px solid ${COLORS.warning}44`,
              borderRadius: 8,
              padding: "10px 16px",
              marginBottom: 16,
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 13,
              color: COLORS.textPrimary,
            }}
          >
            <span style={{ fontSize: 16 }}>{"⚠️"}</span>
            {priceAlert}
          </div>
        )}

        {selectedItemId && trendChartData.length > 0 ? (
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={trendChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 12 }}
                tickFormatter={(d) => {
                  const parts = d.split("-");
                  return parts.length >= 2 ? `${parts[1]}/${parts[2] || ""}` : d;
                }}
              />
              <YAxis
                tick={{ fontSize: 12 }}
                tickFormatter={(v) => `$${v.toFixed(2)}`}
              />
              <Tooltip formatter={(v) => fmt(v)} />
              <Legend />
              {trendVendors.map((vendor, i) => (
                <Line
                  key={vendor}
                  type="monotone"
                  dataKey={vendor}
                  stroke={PIE_COLORS[i % PIE_COLORS.length]}
                  strokeWidth={2}
                  name={vendor}
                  dot={{ fill: PIE_COLORS[i % PIE_COLORS.length], r: 4 }}
                  connectNulls
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        ) : selectedItemId ? (
          <div style={{ textAlign: "center", padding: 32, color: COLORS.textSecondary }}>
            No price data available for this item.
          </div>
        ) : (
          <div style={{ textAlign: "center", padding: 32, color: COLORS.textSecondary }}>
            Select an item above to view its price history.
          </div>
        )}
      </Card>

      {/* ── Section 3: Category Spend ── */}
      <Card style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 18, fontWeight: 600, color: COLORS.textPrimary, marginBottom: 4 }}>
          Spend by Category
        </div>
        <div style={{ fontSize: 13, color: COLORS.textSecondary, marginBottom: 16 }}>
          Breakdown of spending across inventory categories
        </div>

        {catPieData.length > 0 ? (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
            {/* Pie chart */}
            <div>
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8, color: COLORS.textSecondary }}>
                Total Spend %
              </div>
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={catPieData}
                    cx="50%"
                    cy="50%"
                    outerRadius={100}
                    dataKey="value"
                    nameKey="name"
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                  >
                    {catPieData.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => fmtShort(v)} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>

            {/* Stacked bar chart */}
            <div>
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8, color: COLORS.textSecondary }}>
                Monthly Spend by Category
              </div>
              {catBarData.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={catBarData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                    <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                    <YAxis
                      tick={{ fontSize: 12 }}
                      tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
                    />
                    <Tooltip formatter={(v) => fmtShort(v)} />
                    <Legend />
                    {catNames.map((cat, i) => (
                      <Bar
                        key={cat}
                        dataKey={cat}
                        stackId="catStack"
                        fill={PIE_COLORS[i % PIE_COLORS.length]}
                        name={cat}
                        radius={i === catNames.length - 1 ? [4, 4, 0, 0] : undefined}
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div style={{ textAlign: "center", padding: 32, color: COLORS.textSecondary }}>
                  No monthly breakdown available.
                </div>
              )}
            </div>
          </div>
        ) : (
          <div style={{ textAlign: "center", padding: 32, color: COLORS.textSecondary }}>
            No category spend data available yet.
          </div>
        )}
      </Card>

      {/* ── Section 4: Vendor Analysis ── */}
      <Card style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 18, fontWeight: 600, color: COLORS.textPrimary, marginBottom: 4 }}>
          Vendor Spend Analysis
        </div>
        <div style={{ fontSize: 13, color: COLORS.textSecondary, marginBottom: 16 }}>
          Compare spending across your suppliers
        </div>

        {vendorBarData.length > 0 ? (
          <>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={vendorBarData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis
                  tick={{ fontSize: 12 }}
                  tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
                />
                <Tooltip formatter={(v) => fmtShort(v)} />
                <Bar
                  dataKey="totalSpend"
                  fill={COLORS.primary}
                  name="Total Spend"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>

            <div style={{ marginTop: 24 }}>
              <Table
                columns={[
                  {
                    label: "Vendor",
                    key: "name",
                    render: (r) => (
                      <span style={{ fontWeight: 600 }}>{r.name}</span>
                    ),
                  },
                  {
                    label: "Total Spend",
                    key: "totalSpend",
                    render: (r) => (
                      <span style={{ fontWeight: 600, color: COLORS.primary }}>
                        {fmt(r.totalSpend)}
                      </span>
                    ),
                  },
                  {
                    label: "Purchases",
                    key: "purchaseCount",
                    render: (r) => (
                      <Badge
                        text={`${r.purchaseCount} orders`}
                        color={COLORS.primaryLight}
                      />
                    ),
                  },
                  {
                    label: "Avg Purchase",
                    key: "avgPurchase",
                    render: (r) => fmt(r.avgPurchase),
                  },
                ]}
                data={vendorTableData}
              />
            </div>
          </>
        ) : (
          <div style={{ textAlign: "center", padding: 32, color: COLORS.textSecondary }}>
            No vendor spend data available yet.
          </div>
        )}
      </Card>
    </div>
  );
};

export default CostAnalyticsScreen;
