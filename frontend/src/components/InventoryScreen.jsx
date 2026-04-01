import React, { useState, useEffect, useRef, useCallback } from 'react';
import { COLORS } from './shared/Colors';
import Card from './shared/Card';
import Badge from './shared/Badge';
import PageHeader from './shared/PageHeader';
import Table from './shared/Table';
import StatCard from './shared/StatCard';
import Button from './shared/Button';
import { FormField } from './shared/index';
import { api } from '../api/client';

/* ═══════════════════════════════════════════════════════════
   Helpers
   ═══════════════════════════════════════════════════════════ */
const fmt$ = (n) => '$' + Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtDate = (d) => d ? new Date(d).toLocaleDateString() : '-';
const nowISO = () => new Date().toISOString().slice(0, 10);

const TABS = [
  { id: 'purchases', label: 'Purchases' },
  { id: 'items', label: 'Item Catalog' },
  { id: 'vendors', label: 'Vendors' },
  { id: 'scan', label: 'Scan Receipt' },
  { id: 'gdrive', label: 'Google Drive' },
];

/* ─── Error Banner ─── */
const ErrorBanner = ({ message, onDismiss }) => {
  if (!message) return null;
  return (
    <div style={{
      background: COLORS.error + '15',
      border: `1px solid ${COLORS.error}40`,
      color: COLORS.error,
      padding: '10px 16px',
      borderRadius: 8,
      marginBottom: 16,
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      fontSize: 14,
    }}>
      <span>{message}</span>
      {onDismiss && (
        <span onClick={onDismiss} style={{ cursor: 'pointer', fontWeight: 700, marginLeft: 12 }}>X</span>
      )}
    </div>
  );
};

/* ─── Tab Bar ─── */
const TabBar = ({ activeTab, onTabChange }) => (
  <div style={{
    display: 'flex',
    gap: 0,
    borderBottom: `2px solid ${COLORS.border}`,
    marginBottom: 24,
  }}>
    {TABS.map((t) => (
      <div
        key={t.id}
        onClick={() => onTabChange(t.id)}
        style={{
          padding: '12px 24px',
          cursor: 'pointer',
          fontWeight: 600,
          fontSize: 14,
          color: activeTab === t.id ? COLORS.primary : COLORS.textSecondary,
          borderBottom: activeTab === t.id ? `3px solid ${COLORS.primary}` : '3px solid transparent',
          marginBottom: -2,
          transition: 'all 0.2s',
        }}
      >
        {t.label}
      </div>
    ))}
  </div>
);

/* ═══════════════════════════════════════════════════════════
   PURCHASES TAB
   ═══════════════════════════════════════════════════════════ */
function PurchasesTab() {
  const [purchases, setPurchases] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expandedId, setExpandedId] = useState(null);
  const [filterVendor, setFilterVendor] = useState('');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [p, v] = await Promise.all([api.get('/purchases'), api.get('/vendors')]);
      setPurchases(Array.isArray(p) ? p : p.purchases || []);
      setVendors(Array.isArray(v) ? v : v.vendors || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  if (loading) return <div style={{ padding: 24 }}>Loading...</div>;

  // Filtering
  let filtered = [...purchases];
  if (filterVendor) {
    filtered = filtered.filter((p) => String(p.vendorId) === filterVendor);
  }
  if (filterDateFrom) {
    filtered = filtered.filter((p) => p.date >= filterDateFrom);
  }
  if (filterDateTo) {
    filtered = filtered.filter((p) => p.date <= filterDateTo);
  }

  // Stats
  const totalCount = filtered.length;
  const now = new Date();
  const thisMonthPurchases = filtered.filter((p) => {
    const d = new Date(p.date);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });
  const thisMonthSpend = thisMonthPurchases.reduce((s, p) => s + Number(p.total || 0), 0);
  const totalSpend = filtered.reduce((s, p) => s + Number(p.total || 0), 0);
  const avgPurchase = totalCount > 0 ? totalSpend / totalCount : 0;

  // Top vendor
  const vendorTotals = {};
  filtered.forEach((p) => {
    const vName = p.vendorName || vendors.find((v) => v.id === p.vendorId)?.name || 'Unknown';
    vendorTotals[vName] = (vendorTotals[vName] || 0) + Number(p.total || 0);
  });
  const topVendor = Object.entries(vendorTotals).sort((a, b) => b[1] - a[1])[0];

  const vendorMap = {};
  vendors.forEach((v) => { vendorMap[v.id] = v.name; });

  const columns = [
    { label: 'Date', key: 'date', render: (r) => fmtDate(r.date) },
    { label: 'Vendor', key: 'vendorName', render: (r) => r.vendorName || vendorMap[r.vendorId] || '-' },
    { label: 'Items', key: 'items', render: (r) => (r.items || r.lineItems || []).length },
    { label: 'Total', key: 'total', render: (r) => fmt$(r.total) },
    { label: 'Payment', key: 'paymentMethod', render: (r) => r.paymentMethod || '-' },
  ];

  const expandedPurchase = expandedId ? filtered.find((p) => p.id === expandedId) : null;

  return (
    <div>
      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {/* Stats row */}
      <div style={{ display: 'flex', gap: 16, marginBottom: 24, flexWrap: 'wrap' }}>
        <StatCard title="Total Purchases" value={totalCount} icon="finance" color={COLORS.primary} />
        <StatCard title="This Month Spend" value={fmt$(thisMonthSpend)} icon="money" color={COLORS.success} />
        <StatCard title="Avg Purchase" value={fmt$(avgPurchase)} icon="chart" color={COLORS.accent} />
        <StatCard title="Top Vendor" value={topVendor ? topVendor[0] : '-'} subtitle={topVendor ? fmt$(topVendor[1]) : ''} icon="people" color={COLORS.partTime} />
      </div>

      {/* Filters */}
      <Card style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', gap: 16, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 180 }}>
            <FormField
              label="Vendor"
              value={filterVendor}
              onChange={setFilterVendor}
              options={[
                { value: '', label: 'All Vendors' },
                ...vendors.map((v) => ({ value: String(v.id), label: v.name })),
              ]}
            />
          </div>
          <div style={{ flex: 1, minWidth: 150 }}>
            <FormField label="From Date" value={filterDateFrom} onChange={setFilterDateFrom} type="date" />
          </div>
          <div style={{ flex: 1, minWidth: 150 }}>
            <FormField label="To Date" value={filterDateTo} onChange={setFilterDateTo} type="date" />
          </div>
          <div style={{ paddingBottom: 14 }}>
            <Button variant="ghost" onClick={() => { setFilterVendor(''); setFilterDateFrom(''); setFilterDateTo(''); }}>
              Clear
            </Button>
          </div>
        </div>
      </Card>

      {/* Table */}
      <Card>
        {filtered.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 40, color: COLORS.textSecondary }}>No purchases found.</div>
        ) : (
          <Table
            columns={columns}
            data={filtered}
            onRowClick={(row) => setExpandedId(expandedId === row.id ? null : row.id)}
          />
        )}
      </Card>

      {/* Expanded detail */}
      {expandedPurchase && (
        <Card style={{ marginTop: 16, border: `2px solid ${COLORS.primary}30` }}>
          <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 12, color: COLORS.primary }}>
            Purchase Detail - {fmtDate(expandedPurchase.date)}
          </div>
          <div style={{ display: 'flex', gap: 24, marginBottom: 16, flexWrap: 'wrap', fontSize: 14 }}>
            <div><strong>Vendor:</strong> {expandedPurchase.vendorName || vendorMap[expandedPurchase.vendorId] || '-'}</div>
            <div><strong>Payment:</strong> {expandedPurchase.paymentMethod || '-'}</div>
            <div><strong>Subtotal:</strong> {fmt$(expandedPurchase.subtotal)}</div>
            <div><strong>Tax:</strong> {fmt$(expandedPurchase.tax)}</div>
            <div><strong>Total:</strong> {fmt$(expandedPurchase.total)}</div>
          </div>
          {(expandedPurchase.items || expandedPurchase.lineItems || []).length > 0 && (
            <Table
              columns={[
                { label: 'Item', render: (r) => {
                  const name = r.rawName || (r.catalogItem && r.catalogItem.name) || r.name || '-';
                  const desc = r.rawDescription || (r.catalogItem && r.catalogItem.description) || '';
                  const brand = r.brand || (r.catalogItem && r.catalogItem.brand) || '';
                  return (
                    <div>
                      <div style={{ fontWeight: 600 }}>{name}</div>
                      {desc && desc !== name && <div style={{ fontSize: 11, color: '#757575' }}>{desc}</div>}
                      {brand && <div style={{ fontSize: 11, color: '#1565C0' }}>{brand}</div>}
                    </div>
                  );
                }},
                { label: 'SKU/UPC', render: (r) => {
                  const sku = r.sku || (r.catalogItem && r.catalogItem.sku) || '';
                  const upc = r.upc || (r.catalogItem && r.catalogItem.upc) || '';
                  return (
                    <div style={{ fontSize: 12 }}>
                      {sku && <div>SKU: {sku}</div>}
                      {upc && <div>UPC: {upc}</div>}
                      {!sku && !upc && '-'}
                    </div>
                  );
                }},
                { label: 'Size', render: (r) => r.size || (r.catalogItem && r.catalogItem.defaultSize) || '-' },
                { label: 'Qty', key: 'quantity' },
                { label: 'Unit', key: 'unit', render: (r) => r.unit || '-' },
                { label: 'Unit Price', key: 'unitPrice', render: (r) => fmt$(r.unitPrice) },
                { label: 'Total', key: 'total', render: (r) => fmt$(r.totalPrice || r.total || (Number(r.quantity) * Number(r.unitPrice))) },
              ]}
              data={expandedPurchase.items || expandedPurchase.lineItems || []}
            />
          )}
        </Card>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   ITEM CATALOG TAB
   ═══════════════════════════════════════════════════════════ */
function ItemCatalogTab() {
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [editingItem, setEditingItem] = useState(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [addForm, setAddForm] = useState({ name: '', category: '', unit: '' });
  const [recategorizing, setRecategorizing] = useState(false);
  const [deduplicating, setDeduplicating] = useState(false);
  const [dedupResult, setDedupResult] = useState(null);
  const [dedupPreview, setDedupPreview] = useState(null);
  const [dedupApproved, setDedupApproved] = useState(new Set());
  const [dedupApplying, setDedupApplying] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [it, cats] = await Promise.all([
        api.get('/items'),
        api.get('/items/categories').catch(() => []),
      ]);
      setItems(Array.isArray(it) ? it : it.items || []);
      setCategories(Array.isArray(cats) ? cats : cats.categories || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleSaveEdit = async () => {
    if (!editingItem) return;
    setError(null);
    try {
      await api.put(`/items/${editingItem.id}`, {
        name: editingItem.name,
        category: editingItem.category,
        unit: editingItem.unit,
        isNew: false,
      });
      setEditingItem(null);
      fetchData();
    } catch (e) {
      setError(e.message);
    }
  };

  const handleAddItem = async () => {
    if (!addForm.name.trim()) return;
    setError(null);
    try {
      await api.post('/items', addForm);
      setShowAddForm(false);
      setAddForm({ name: '', category: '', unit: '' });
      fetchData();
    } catch (e) {
      setError(e.message);
    }
  };

  const handleRecategorize = async () => {
    setRecategorizing(true);
    setError(null);
    try {
      const result = await api.post('/items/recategorize', {});
      fetchData();
      if (result.updated === 0) {
        setError('No new items to recategorize.');
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setRecategorizing(false);
    }
  };

  const handleFindDuplicates = async () => {
    setDeduplicating(true);
    setError(null);
    setDedupResult(null);
    setDedupPreview(null);
    setDedupApproved(new Set());
    try {
      const preview = await api.get('/items/duplicates');
      if (preview.duplicateGroups === 0) {
        setDedupResult({ merged: 0, message: 'No duplicates found.' });
      } else {
        setDedupPreview(preview);
        // Select all by default
        setDedupApproved(new Set(preview.proposals.map(p => p.groupId)));
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setDeduplicating(false);
    }
  };

  const toggleDedupGroup = (groupId) => {
    setDedupApproved(prev => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId); else next.add(groupId);
      return next;
    });
  };

  const handleApplyMerge = async () => {
    if (dedupApproved.size === 0) return;
    setDedupApplying(true);
    setError(null);
    try {
      const result = await api.post('/items/deduplicate', { approvedGroupIds: Array.from(dedupApproved) });
      setDedupResult(result);
      setDedupPreview(null);
      setDedupApproved(new Set());
      fetchData();
    } catch (e) {
      setError(e.message);
    } finally {
      setDedupApplying(false);
    }
  };

  if (loading) return <div style={{ padding: 24 }}>Loading...</div>;

  // Filter items
  let filtered = [...items];
  if (search) {
    const q = search.toLowerCase();
    filtered = filtered.filter((i) =>
      (i.name || '').toLowerCase().includes(q) ||
      (i.category || '').toLowerCase().includes(q)
    );
  }
  if (filterCategory) {
    filtered = filtered.filter((i) => i.category === filterCategory);
  }

  return (
    <div>
      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {/* Search / filter row */}
      <div style={{ display: 'flex', gap: 16, marginBottom: 20, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <div style={{ flex: 2, minWidth: 200 }}>
          <FormField
            label="Search Items"
            value={search}
            onChange={setSearch}
          />
        </div>
        <div style={{ flex: 1, minWidth: 150 }}>
          <FormField
            label="Category"
            value={filterCategory}
            onChange={setFilterCategory}
            options={[
              { value: '', label: 'All Categories' },
              ...categories.map((c) => ({ value: typeof c === 'string' ? c : c.name, label: typeof c === 'string' ? c : c.name })),
            ]}
          />
        </div>
        <div style={{ paddingBottom: 14, display: 'flex', gap: 8 }}>
          <Button onClick={() => setShowAddForm(true)}>+ Add Item</Button>
          <Button
            variant="ghost"
            onClick={handleRecategorize}
            disabled={recategorizing}
            style={{ fontSize: 13, opacity: recategorizing ? 0.6 : 1 }}
          >
            {recategorizing ? 'Categorizing...' : 'Re-categorize All New'}
          </Button>
          <Button
            variant="ghost"
            onClick={handleFindDuplicates}
            disabled={deduplicating}
            style={{ fontSize: 13, opacity: deduplicating ? 0.6 : 1 }}
          >
            {deduplicating ? 'Scanning...' : 'Find Duplicates'}
          </Button>
        </div>
      </div>

      {/* Dedup result banner */}
      {dedupResult && (
        <div style={{
          background: dedupResult.merged > 0 ? COLORS.success + '15' : COLORS.primary + '10',
          border: `1px solid ${dedupResult.merged > 0 ? COLORS.success : COLORS.primary}40`,
          color: dedupResult.merged > 0 ? COLORS.success : COLORS.textPrimary,
          padding: '10px 16px', borderRadius: 8, marginBottom: 16,
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 14,
        }}>
          <span>
            {dedupResult.merged > 0
              ? `Merged ${dedupResult.merged} duplicates. ${dedupResult.totalAfter} unique items remaining.`
              : dedupResult.message || 'No duplicates found.'}
          </span>
          <span onClick={() => setDedupResult(null)} style={{ cursor: 'pointer', fontWeight: 700, marginLeft: 12 }}>X</span>
        </div>
      )}

      {/* Dedup REVIEW panel — shows proposed merges for approval */}
      {dedupPreview && dedupPreview.proposals.length > 0 && (
        <Card style={{ marginBottom: 20, border: `2px solid ${COLORS.warning}40` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: COLORS.warning }}>Review Duplicate Groups</div>
              <div style={{ fontSize: 13, color: COLORS.textSecondary }}>
                Found {dedupPreview.duplicateGroups} groups with {dedupPreview.totalDuplicates} duplicates. Check the ones you want to merge.
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button
                variant="ghost"
                onClick={() => { setDedupPreview(null); setDedupApproved(new Set()); }}
                style={{ fontSize: 13 }}
              >Cancel</Button>
              <Button
                onClick={handleApplyMerge}
                disabled={dedupApplying || dedupApproved.size === 0}
                style={{ fontSize: 13 }}
              >
                {dedupApplying ? 'Merging...' : `Merge ${dedupApproved.size} Selected Groups`}
              </Button>
            </div>
          </div>

          {dedupPreview.proposals.map((p) => (
            <div key={p.groupId} style={{
              border: `1px solid ${dedupApproved.has(p.groupId) ? COLORS.primary + '50' : COLORS.border}`,
              borderRadius: 10, padding: 14, marginBottom: 10,
              background: dedupApproved.has(p.groupId) ? COLORS.primary + '06' : '#fafafa',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                <input
                  type="checkbox"
                  checked={dedupApproved.has(p.groupId)}
                  onChange={() => toggleDedupGroup(p.groupId)}
                  style={{ width: 18, height: 18, cursor: 'pointer' }}
                />
                <Badge text={p.reason} color={COLORS.primary} />
                <span style={{ fontSize: 13, color: COLORS.textSecondary }}>
                  Keep <strong>{p.primary.name}</strong>, merge {p.duplicates.length} duplicate{p.duplicates.length > 1 ? 's' : ''}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 12 }}>
                {/* Primary (keep) */}
                <div style={{ padding: 10, background: COLORS.success + '10', borderRadius: 8, border: `1px solid ${COLORS.success}30` }}>
                  <div style={{ fontWeight: 700, color: COLORS.success, marginBottom: 4 }}>KEEP (Primary)</div>
                  <div style={{ fontWeight: 600 }}>{p.primary.name}</div>
                  {p.primary.description && <div style={{ color: COLORS.textSecondary }}>{p.primary.description}</div>}
                  <div style={{ marginTop: 4, color: COLORS.textSecondary }}>
                    {p.primary.brand && <span>Brand: {p.primary.brand} | </span>}
                    {p.primary.upc && <span>UPC: {p.primary.upc} | </span>}
                    {p.primary.sku && <span>SKU: {p.primary.sku} | </span>}
                    {p.primary.category && <span>Cat: {p.primary.category}</span>}
                  </div>
                </div>

                {/* Duplicates (will be merged) */}
                <div style={{ padding: 10, background: COLORS.error + '08', borderRadius: 8, border: `1px solid ${COLORS.error}20` }}>
                  <div style={{ fontWeight: 700, color: COLORS.error, marginBottom: 4 }}>MERGE INTO PRIMARY ({p.duplicates.length})</div>
                  {p.duplicates.map((d) => (
                    <div key={d.id} style={{ marginBottom: 6, paddingBottom: 6, borderBottom: `1px solid ${COLORS.border}` }}>
                      <div style={{ fontWeight: 600 }}>{d.name} <span style={{ color: COLORS.textSecondary }}>(#{d.id})</span></div>
                      <div style={{ color: COLORS.textSecondary }}>
                        {d.brand && <span>Brand: {d.brand} | </span>}
                        {d.upc && <span>UPC: {d.upc} | </span>}
                        {d.sku && <span>SKU: {d.sku}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </Card>
      )}

      {/* Add Item form */}
      {showAddForm && (
        <Card style={{ marginBottom: 20, border: `2px solid ${COLORS.primary}30` }}>
          <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 12, color: COLORS.primary }}>Add New Item</div>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div style={{ flex: 1, minWidth: 180 }}>
              <FormField label="Name *" value={addForm.name} onChange={(v) => setAddForm({ ...addForm, name: v })} />
            </div>
            <div style={{ flex: 1, minWidth: 150 }}>
              <FormField
                label="Category"
                value={addForm.category}
                onChange={(v) => setAddForm({ ...addForm, category: v })}
                options={[
                  { value: '', label: '-- Select --' },
                  ...categories.map((c) => ({ value: typeof c === 'string' ? c : c.name, label: typeof c === 'string' ? c : c.name })),
                ]}
              />
            </div>
            <div style={{ flex: 1, minWidth: 120 }}>
              <FormField label="Unit" value={addForm.unit} onChange={(v) => setAddForm({ ...addForm, unit: v })} />
            </div>
            <div style={{ display: 'flex', gap: 8, paddingBottom: 14 }}>
              <Button onClick={handleAddItem}>Save</Button>
              <Button variant="ghost" onClick={() => { setShowAddForm(false); setAddForm({ name: '', category: '', unit: '' }); }}>Cancel</Button>
            </div>
          </div>
        </Card>
      )}

      {/* Items grid */}
      {filtered.length === 0 ? (
        <Card><div style={{ textAlign: 'center', padding: 40, color: COLORS.textSecondary }}>No items found.</div></Card>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
          {filtered.map((item) => (
            <Card key={item.id} onClick={editingItem?.id === item.id ? undefined : () => setEditingItem({ ...item })}>
              {editingItem?.id === item.id ? (
                /* Inline edit form */
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: COLORS.primary, marginBottom: 10 }}>Edit Item</div>
                  <FormField label="Name" value={editingItem.name} onChange={(v) => setEditingItem({ ...editingItem, name: v })} />
                  <FormField
                    label="Category"
                    value={editingItem.category || ''}
                    onChange={(v) => setEditingItem({ ...editingItem, category: v })}
                    options={[
                      { value: '', label: '-- Select --' },
                      ...categories.map((c) => ({ value: typeof c === 'string' ? c : c.name, label: typeof c === 'string' ? c : c.name })),
                    ]}
                  />
                  <FormField label="Unit" value={editingItem.unit || ''} onChange={(v) => setEditingItem({ ...editingItem, unit: v })} />
                  <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    <Button onClick={handleSaveEdit} style={{ fontSize: 12, padding: '6px 14px' }}>Save</Button>
                    <Button variant="ghost" onClick={() => setEditingItem(null)} style={{ fontSize: 12, padding: '6px 14px' }}>Cancel</Button>
                  </div>
                </div>
              ) : (
                /* Display mode */
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <div style={{ fontSize: 16, fontWeight: 600, color: COLORS.textPrimary }}>{item.name}</div>
                    {item.isNew && <Badge text="NEW" color={COLORS.accent} />}
                  </div>
                  {item.description && item.description !== item.name && (
                    <div style={{ fontSize: 12, color: COLORS.textSecondary, marginBottom: 4 }}>{item.description}</div>
                  )}
                  {item.brand && (
                    <div style={{ fontSize: 12, color: COLORS.primary, marginBottom: 4 }}>{item.brand}</div>
                  )}
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 4 }}>
                    {item.category && <Badge text={item.category} color={COLORS.primary} />}
                    {item.defaultUnit && <span style={{ fontSize: 12, color: COLORS.textSecondary }}>Unit: {item.defaultUnit}</span>}
                    {item.defaultSize && <span style={{ fontSize: 12, color: COLORS.textSecondary }}>Size: {item.defaultSize}</span>}
                  </div>
                  {(item.upc || item.sku) && (
                    <div style={{ fontSize: 11, color: COLORS.textSecondary }}>
                      {item.sku && <span>SKU: {item.sku} </span>}
                      {item.upc && <span>UPC: {item.upc}</span>}
                    </div>
                  )}
                  {/* Cost info */}
                  {item.lastPurchasePrice && (
                    <div style={{ marginTop: 8, padding: '8px 10px', background: '#F5F5F5', borderRadius: 6 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                        <span style={{ color: COLORS.textSecondary }}>Last Price</span>
                        <span style={{ fontWeight: 700 }}>${Number(item.lastPurchasePrice).toFixed(2)}</span>
                      </div>
                      {item.avgPurchasePrice && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginTop: 2 }}>
                          <span style={{ color: COLORS.textSecondary }}>Avg Price</span>
                          <span>${Number(item.avgPurchasePrice).toFixed(2)}</span>
                        </div>
                      )}
                      {item.minPurchasePrice && item.maxPurchasePrice && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginTop: 2 }}>
                          <span style={{ color: COLORS.textSecondary }}>Range</span>
                          <span>${Number(item.minPurchasePrice).toFixed(2)} - ${Number(item.maxPurchasePrice).toFixed(2)}</span>
                        </div>
                      )}
                      {item.lastPurchaseDate && (
                        <div style={{ fontSize: 11, color: COLORS.textSecondary, marginTop: 4 }}>
                          Last purchased: {item.lastPurchaseDate}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   VENDORS TAB
   ═══════════════════════════════════════════════════════════ */
function VendorsTab() {
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingVendor, setEditingVendor] = useState(null);
  const emptyVendor = { name: '', type: 'regular', contact: '', phone: '', email: '', address: '', notes: '' };
  const [addForm, setAddForm] = useState({ ...emptyVendor });

  const fetchVendors = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const v = await api.get('/vendors');
      setVendors(Array.isArray(v) ? v : v.vendors || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchVendors(); }, [fetchVendors]);

  const handleAddVendor = async () => {
    if (!addForm.name.trim()) return;
    setError(null);
    try {
      await api.post('/vendors', addForm);
      setShowAddForm(false);
      setAddForm({ ...emptyVendor });
      fetchVendors();
    } catch (e) {
      setError(e.message);
    }
  };

  const handleSaveEdit = async () => {
    if (!editingVendor) return;
    setError(null);
    try {
      await api.put(`/vendors/${editingVendor.id}`, editingVendor);
      setEditingVendor(null);
      fetchVendors();
    } catch (e) {
      setError(e.message);
    }
  };

  const handleDeleteVendor = async (id) => {
    if (!window.confirm('Delete this vendor?')) return;
    setError(null);
    try {
      await api.del(`/vendors/${id}`);
      fetchVendors();
    } catch (e) {
      setError(e.message);
    }
  };

  if (loading) return <div style={{ padding: 24 }}>Loading...</div>;

  const VendorForm = ({ form, setForm, onSave, onCancel, title }) => (
    <Card style={{ marginBottom: 20, border: `2px solid ${COLORS.primary}30` }}>
      <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 12, color: COLORS.primary }}>{title}</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 16px' }}>
        <FormField label="Name *" value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
        <FormField
          label="Type"
          value={form.type || 'regular'}
          onChange={(v) => setForm({ ...form, type: v })}
          options={[
            { value: 'regular', label: 'Regular' },
            { value: 'one-off', label: 'One-Off' },
          ]}
        />
        <FormField label="Contact Name" value={form.contact || ''} onChange={(v) => setForm({ ...form, contact: v })} />
        <FormField label="Phone" value={form.phone || ''} onChange={(v) => setForm({ ...form, phone: v })} />
        <FormField label="Email" value={form.email || ''} onChange={(v) => setForm({ ...form, email: v })} />
        <FormField label="Address" value={form.address || ''} onChange={(v) => setForm({ ...form, address: v })} />
      </div>
      <FormField label="Notes" value={form.notes || ''} onChange={(v) => setForm({ ...form, notes: v })} />
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <Button onClick={onSave}>Save</Button>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </Card>
  );

  return (
    <div>
      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 16 }}>
        <Button onClick={() => setShowAddForm(true)}>+ Add Vendor</Button>
      </div>

      {showAddForm && (
        <VendorForm
          form={addForm}
          setForm={setAddForm}
          onSave={handleAddVendor}
          onCancel={() => { setShowAddForm(false); setAddForm({ ...emptyVendor }); }}
          title="Add New Vendor"
        />
      )}

      {editingVendor && (
        <VendorForm
          form={editingVendor}
          setForm={setEditingVendor}
          onSave={handleSaveEdit}
          onCancel={() => setEditingVendor(null)}
          title={`Edit Vendor - ${editingVendor.name}`}
        />
      )}

      {vendors.length === 0 ? (
        <Card><div style={{ textAlign: 'center', padding: 40, color: COLORS.textSecondary }}>No vendors found.</div></Card>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 16 }}>
          {vendors.map((vendor) => (
            <Card key={vendor.id}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: COLORS.textPrimary, marginBottom: 4 }}>
                    {vendor.name}
                  </div>
                  <Badge
                    text={vendor.type === 'one-off' ? 'One-Off' : 'Regular'}
                    color={vendor.type === 'one-off' ? COLORS.accent : COLORS.success}
                  />
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <Button
                    variant="ghost"
                    onClick={() => setEditingVendor({ ...vendor })}
                    style={{ fontSize: 12, padding: '4px 10px' }}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="danger"
                    onClick={() => handleDeleteVendor(vendor.id)}
                    style={{ fontSize: 12, padding: '4px 10px' }}
                  >
                    Delete
                  </Button>
                </div>
              </div>
              <div style={{ fontSize: 13, color: COLORS.textSecondary, lineHeight: 1.6 }}>
                {vendor.contact && <div>Contact: {vendor.contact}</div>}
                {vendor.phone && <div>Phone: {vendor.phone}</div>}
                {vendor.email && <div>Email: {vendor.email}</div>}
                {vendor.address && <div>Address: {vendor.address}</div>}
                {vendor.notes && <div style={{ marginTop: 6, fontStyle: 'italic' }}>Notes: {vendor.notes}</div>}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SCAN RECEIPT TAB
   ═══════════════════════════════════════════════════════════ */
function ScanReceiptTab() {
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [scanResult, setScanResult] = useState(null);
  const [pasteUrl, setPasteUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const cameraRef = useRef(null);
  const uploadRef = useRef(null);

  const handleFileUpload = async (file, source) => {
    if (!file) return;
    setError(null);
    setLoading(true);
    setScanResult(null);
    setSaveSuccess(false);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const response = await fetch('/api/receipts/scan', {
        method: 'POST',
        body: formData,
      });
      if (!response.ok) {
        let msg = `Scan failed (${response.status})`;
        try {
          const body = await response.json();
          if (body.error) msg = body.error;
        } catch (_) {}
        throw new Error(msg);
      }
      const result = await response.json();
      setScanResult({ ...result, receiptSource: source });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handlePasteLink = async () => {
    if (!pasteUrl.trim()) return;
    setError(null);
    setLoading(true);
    setScanResult(null);
    setSaveSuccess(false);
    try {
      const result = await api.post('/receipts/scan', { url: pasteUrl.trim() });
      setScanResult({ ...result, receiptSource: 'url', receiptImageUrl: pasteUrl.trim() });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSavePurchase = async () => {
    if (!scanResult) return;
    setError(null);
    setSaving(true);
    try {
      await api.post('/purchases', {
        vendorId: scanResult.vendorId,
        vendorName: scanResult.vendorName,
        date: scanResult.date || nowISO(),
        items: scanResult.items || [],
        subtotal: scanResult.subtotal,
        tax: scanResult.tax,
        total: scanResult.total,
        paymentMethod: scanResult.paymentMethod,
        receiptImageUrl: scanResult.receiptImageUrl || null,
        receiptSource: scanResult.receiptSource || 'scan',
      });
      setSaveSuccess(true);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {/* Three big action buttons */}
      <div style={{ display: 'flex', gap: 16, marginBottom: 24, flexWrap: 'wrap' }}>
        {/* Take Photo */}
        <Card
          onClick={() => cameraRef.current?.click()}
          style={{
            flex: 1,
            minWidth: 200,
            textAlign: 'center',
            padding: '32px 20px',
            cursor: 'pointer',
            border: `2px dashed ${COLORS.primary}40`,
          }}
        >
          <div style={{ fontSize: 40, marginBottom: 8 }}>📷</div>
          <div style={{ fontSize: 16, fontWeight: 700, color: COLORS.primary }}>Take Photo</div>
          <div style={{ fontSize: 13, color: COLORS.textSecondary, marginTop: 4 }}>Use device camera</div>
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            style={{ display: 'none' }}
            onChange={(e) => handleFileUpload(e.target.files[0], 'camera')}
          />
        </Card>

        {/* Upload File */}
        <Card
          onClick={() => uploadRef.current?.click()}
          style={{
            flex: 1,
            minWidth: 200,
            textAlign: 'center',
            padding: '32px 20px',
            cursor: 'pointer',
            border: `2px dashed ${COLORS.success}40`,
          }}
        >
          <div style={{ fontSize: 40, marginBottom: 8 }}>📁</div>
          <div style={{ fontSize: 16, fontWeight: 700, color: COLORS.success }}>Upload File</div>
          <div style={{ fontSize: 13, color: COLORS.textSecondary, marginTop: 4 }}>Image or PDF</div>
          <input
            ref={uploadRef}
            type="file"
            accept="image/*,.pdf"
            style={{ display: 'none' }}
            onChange={(e) => handleFileUpload(e.target.files[0], 'upload')}
          />
        </Card>

        {/* Paste Link */}
        <Card
          style={{
            flex: 1,
            minWidth: 200,
            textAlign: 'center',
            padding: '32px 20px',
            border: `2px dashed ${COLORS.accent}40`,
          }}
        >
          <div style={{ fontSize: 40, marginBottom: 8 }}>🔗</div>
          <div style={{ fontSize: 16, fontWeight: 700, color: COLORS.accent, marginBottom: 12 }}>Paste Link</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type="text"
              placeholder="https://..."
              value={pasteUrl}
              onChange={(e) => setPasteUrl(e.target.value)}
              style={{
                flex: 1,
                padding: '8px 12px',
                border: `1.5px solid ${COLORS.border}`,
                borderRadius: 8,
                fontSize: 13,
              }}
            />
            <Button onClick={handlePasteLink} style={{ fontSize: 13, padding: '8px 16px' }}>Scan</Button>
          </div>
        </Card>
      </div>

      {/* Loading spinner */}
      {loading && (
        <Card style={{ textAlign: 'center', padding: 40 }}>
          <div style={{ fontSize: 32, marginBottom: 12, animation: 'spin 1s linear infinite' }}>⏳</div>
          <div style={{ fontSize: 16, color: COLORS.textSecondary }}>Scanning receipt...</div>
          <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
        </Card>
      )}

      {/* Scan result preview */}
      {scanResult && !loading && (
        <Card style={{ border: `2px solid ${scanResult.validation?.status === 'failed' ? COLORS.error : scanResult.validation?.status === 'needs_review' ? '#F57C00' : COLORS.success}40` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div style={{ fontSize: 18, fontWeight: 700, color: COLORS.primary }}>
              Scan Results
            </div>
            {scanResult.validation && (
              <div style={{
                display: 'flex', alignItems: 'center', gap: 8,
              }}>
                <div style={{
                  width: 36, height: 36, borderRadius: '50%',
                  background: (scanResult.validation.score >= 80 ? COLORS.success : scanResult.validation.score >= 50 ? '#F57C00' : COLORS.error) + '18',
                  border: `2px solid ${scanResult.validation.score >= 80 ? COLORS.success : scanResult.validation.score >= 50 ? '#F57C00' : COLORS.error}`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 13, fontWeight: 700,
                  color: scanResult.validation.score >= 80 ? COLORS.success : scanResult.validation.score >= 50 ? '#F57C00' : COLORS.error,
                }}>
                  {scanResult.validation.score}
                </div>
                <span style={{
                  fontSize: 12, fontWeight: 600,
                  color: scanResult.validation.score >= 80 ? COLORS.success : scanResult.validation.score >= 50 ? '#F57C00' : COLORS.error,
                }}>
                  {scanResult.validation.status === 'complete' ? 'Complete' :
                   scanResult.validation.status === 'needs_review' ? 'Needs Review' : 'Failed'}
                </span>
              </div>
            )}
          </div>

          {/* Needs review banner */}
          {scanResult.validation?.status === 'needs_review' && (
            <div style={{
              background: '#FFF3E0', border: '1px solid #FFB74D', borderRadius: 8,
              padding: '10px 14px', marginBottom: 16, fontSize: 13, color: '#E65100',
              fontWeight: 500,
            }}>
              Some data may be incomplete. Please review before saving.
            </div>
          )}

          {/* Validation failed banner */}
          {scanResult.validation?.status === 'failed' && (
            <div style={{
              background: COLORS.error + '10', border: `1px solid ${COLORS.error}40`, borderRadius: 8,
              padding: '10px 14px', marginBottom: 16, fontSize: 13, color: COLORS.error,
              fontWeight: 500,
            }}>
              Scan quality is poor. Data may be unreliable. Please review carefully before saving.
            </div>
          )}

          {/* Validation issues */}
          {scanResult.validation?.issues?.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              {scanResult.validation.issues.map((issue, i) => (
                <div key={i} style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  padding: '5px 10px', marginBottom: 3, borderRadius: 6,
                  background: (issue.severity === 'critical' ? COLORS.error : issue.severity === 'important' ? '#F57C00' : '#FFA726') + '10',
                  fontSize: 12,
                }}>
                  <span style={{
                    padding: '1px 5px', borderRadius: 3, fontSize: 10, fontWeight: 700,
                    background: (issue.severity === 'critical' ? COLORS.error : issue.severity === 'important' ? '#F57C00' : '#FFA726') + '20',
                    color: issue.severity === 'critical' ? COLORS.error : issue.severity === 'important' ? '#F57C00' : '#FFA726',
                    textTransform: 'uppercase',
                  }}>
                    {issue.severity}
                  </span>
                  <span style={{ color: COLORS.textPrimary }}>{issue.message}</span>
                </div>
              ))}
            </div>
          )}

          {/* Vendor & date */}
          <div style={{ display: 'flex', gap: 24, marginBottom: 16, flexWrap: 'wrap', fontSize: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <strong>Vendor:</strong>
              <span>{scanResult.vendorName || scanResult.vendor?.name || 'Unknown'}</span>
              {(scanResult.isNewVendor || scanResult.vendor?.isNew) && <Badge text="NEW" color={COLORS.accent} />}
            </div>
            <div><strong>Date:</strong> {fmtDate(scanResult.date)}</div>
            {scanResult.paymentMethod && <div><strong>Payment:</strong> {scanResult.paymentMethod}</div>}
          </div>

          {/* Items table */}
          {(scanResult.items || []).length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <Table
                columns={[
                  { label: 'Item', key: 'name' },
                  { label: 'Qty', key: 'quantity' },
                  { label: 'Unit', key: 'unit', render: (r) => r.unit || '-' },
                  { label: 'Unit Price', key: 'unitPrice', render: (r) => fmt$(r.unitPrice) },
                  { label: 'Total', key: 'total', render: (r) => fmt$(r.total || (r.quantity * r.unitPrice)) },
                  {
                    label: 'Catalog Match',
                    key: 'catalogMatch',
                    render: (r) => r.catalogItemId
                      ? <Badge text="Matched" color={COLORS.success} />
                      : <Badge text="New" color={COLORS.accent} />,
                  },
                ]}
                data={scanResult.items}
              />
            </div>
          )}

          {/* Totals */}
          <div style={{
            display: 'flex',
            gap: 24,
            padding: '12px 0',
            borderTop: `1px solid ${COLORS.border}`,
            fontSize: 14,
            fontWeight: 600,
            flexWrap: 'wrap',
          }}>
            <div>Subtotal: {fmt$(scanResult.subtotal)}</div>
            <div>Tax: {fmt$(scanResult.tax)}</div>
            <div style={{ fontSize: 16, color: COLORS.primary }}>Total: {fmt$(scanResult.total)}</div>
          </div>

          {/* Save button */}
          <div style={{ marginTop: 16, display: 'flex', gap: 12 }}>
            {saveSuccess ? (
              <div style={{ color: COLORS.success, fontWeight: 700, padding: '10px 0', fontSize: 14 }}>
                Purchase saved successfully!
              </div>
            ) : (
              <Button onClick={handleSavePurchase} style={{ fontSize: 14 }}>
                {saving ? 'Saving...' : 'Save Purchase'}
              </Button>
            )}
            <Button variant="ghost" onClick={() => { setScanResult(null); setSaveSuccess(false); setPasteUrl(''); }}>
              Clear
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   GOOGLE DRIVE TAB
   ═══════════════════════════════════════════════════════════ */
function GoogleDriveTab() {
  const [error, setError] = useState(null);
  const [folderUrl, setFolderUrl] = useState('');
  const [folderId, setFolderId] = useState('');
  const [files, setFiles] = useState([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState({}); // { fileId: true/false }
  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState({ current: 0, total: 0, currentFile: '' });
  const [scanResults, setScanResults] = useState([]); // [{ fileName, success, data, error, saved }]
  const [saving, setSaving] = useState({});

  // Extract folder ID from Google Drive URL
  const extractFolderId = (url) => {
    if (!url) return '';
    // https://drive.google.com/drive/folders/FOLDER_ID
    const folderMatch = url.match(/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/([a-zA-Z0-9_-]+)/);
    if (folderMatch) return folderMatch[1];
    // https://drive.google.com/drive/u/0/folders/FOLDER_ID?...
    const folderMatch2 = url.match(/folders\/([a-zA-Z0-9_-]+)/);
    if (folderMatch2) return folderMatch2[1];
    // If the user pasted just an ID
    if (/^[a-zA-Z0-9_-]+$/.test(url.trim())) return url.trim();
    return '';
  };

  const handleFolderUrlChange = (val) => {
    setFolderUrl(val);
    setFolderId(extractFolderId(val));
  };

  const handleLoadFolder = async () => {
    const id = folderId || extractFolderId(folderUrl);
    if (!id) {
      setError('Please enter a valid Google Drive folder URL or ID.');
      return;
    }
    setError(null);
    setLoadingFiles(true);
    setFiles([]);
    setSelectedFiles({});
    setScanResults([]);
    try {
      const res = await api.get(`/gdrive/folder/${id}`);
      setFiles(res.files || []);
      // Auto-select all files
      const sel = {};
      (res.files || []).forEach((f) => { sel[f.id] = true; });
      setSelectedFiles(sel);
      if ((res.files || []).length === 0) {
        setError('No image or PDF files found in this folder.');
      }
    } catch (e) {
      setError(e.message || 'Failed to load folder.');
    } finally {
      setLoadingFiles(false);
    }
  };

  const toggleFileSelection = (fileId) => {
    setSelectedFiles((prev) => ({ ...prev, [fileId]: !prev[fileId] }));
  };

  const toggleSelectAll = () => {
    const allSelected = files.every((f) => selectedFiles[f.id]);
    const newSel = {};
    files.forEach((f) => { newSel[f.id] = !allSelected; });
    setSelectedFiles(newSel);
  };

  const selectedCount = files.filter((f) => selectedFiles[f.id]).length;

  const handleScanSelected = async () => {
    const toScan = files.filter((f) => selectedFiles[f.id]);
    if (toScan.length === 0) {
      setError('Please select at least one file to scan.');
      return;
    }
    setError(null);
    setScanning(true);
    setScanResults([]);

    const results = [];
    for (let i = 0; i < toScan.length; i++) {
      const file = toScan[i];
      setScanProgress({ current: i + 1, total: toScan.length, currentFile: file.name });
      try {
        const data = await api.post('/gdrive/scan-file', { fileId: file.id, fileName: file.name });
        results.push({ fileName: file.name, success: true, data, saved: false });
      } catch (e) {
        results.push({ fileName: file.name, success: false, error: e.message, saved: false });
      }
      // Update results live
      setScanResults([...results]);
    }

    setScanning(false);
    setScanProgress({ current: 0, total: 0, currentFile: '' });
  };

  const handleSavePurchase = async (idx) => {
    const result = scanResults[idx];
    if (!result || !result.success || !result.data) return;
    setSaving((prev) => ({ ...prev, [idx]: true }));
    setError(null);
    try {
      const d = result.data;
      await api.post('/purchases', {
        vendorId: d.vendor?.id,
        vendorName: d.vendor?.name,
        date: d.date || nowISO(),
        items: d.items || [],
        subtotal: d.subtotal,
        tax: d.tax,
        total: d.total,
        paymentMethod: d.paymentMethod,
        receiptImageUrl: d.receiptImageUrl || null,
        receiptSource: 'gdrive',
      });
      setScanResults((prev) => {
        const updated = [...prev];
        updated[idx] = { ...updated[idx], saved: true };
        return updated;
      });
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving((prev) => ({ ...prev, [idx]: false }));
    }
  };

  const handleSaveAll = async () => {
    const successResults = scanResults
      .map((r, i) => ({ ...r, idx: i }))
      .filter((r) => r.success && !r.saved);
    for (const r of successResults) {
      await handleSavePurchase(r.idx);
    }
  };

  const successCount = scanResults.filter((r) => r.success).length;
  const failCount = scanResults.filter((r) => !r.success).length;
  const unsavedCount = scanResults.filter((r) => r.success && !r.saved).length;

  return (
    <div>
      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {/* Folder input */}
      <Card style={{ marginBottom: 24, border: `2px dashed ${COLORS.primary}40` }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
          <span style={{ fontSize: 32 }}>{'📂'}</span>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: COLORS.primary }}>Google Drive Folder</div>
            <div style={{ fontSize: 13, color: COLORS.textSecondary }}>
              Paste a Google Drive folder link to scan receipts in bulk
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
          <div style={{ flex: 1 }}>
            <label style={{ fontSize: 12, fontWeight: 600, color: COLORS.textSecondary, display: 'block', marginBottom: 4 }}>
              Folder URL or ID
            </label>
            <input
              type="text"
              placeholder="https://drive.google.com/drive/folders/... or folder ID"
              value={folderUrl}
              onChange={(e) => handleFolderUrlChange(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleLoadFolder(); }}
              style={{
                width: '100%',
                padding: '10px 12px',
                border: `1.5px solid ${COLORS.border}`,
                borderRadius: 8,
                fontSize: 14,
                boxSizing: 'border-box',
                fontFamily: 'inherit',
              }}
            />
            {folderId && (
              <div style={{ fontSize: 11, color: COLORS.textSecondary, marginTop: 2 }}>
                Folder ID: {folderId}
              </div>
            )}
          </div>
          <Button
            onClick={handleLoadFolder}
            disabled={loadingFiles}
            style={{ whiteSpace: 'nowrap', marginBottom: folderId ? 18 : 0 }}
          >
            {loadingFiles ? 'Loading...' : 'Load Files'}
          </Button>
        </div>
      </Card>

      {/* File list */}
      {files.length > 0 && !scanning && scanResults.length === 0 && (
        <Card style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: COLORS.textPrimary }}>
              Files in Folder ({files.length})
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <Button variant="ghost" onClick={toggleSelectAll} style={{ fontSize: 12, padding: '6px 12px' }}>
                {files.every((f) => selectedFiles[f.id]) ? 'Deselect All' : 'Select All'}
              </Button>
              <Button
                onClick={handleScanSelected}
                disabled={selectedCount === 0}
                style={{ fontSize: 13 }}
              >
                Scan Selected ({selectedCount})
              </Button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
            {files.map((file) => (
              <div
                key={file.id}
                onClick={() => toggleFileSelection(file.id)}
                style={{
                  border: `2px solid ${selectedFiles[file.id] ? COLORS.primary : COLORS.border}`,
                  borderRadius: 10,
                  padding: 12,
                  cursor: 'pointer',
                  background: selectedFiles[file.id] ? COLORS.primary + '08' : '#fff',
                  transition: 'all 0.15s',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                  <input
                    type="checkbox"
                    checked={!!selectedFiles[file.id]}
                    onChange={() => toggleFileSelection(file.id)}
                    onClick={(e) => e.stopPropagation()}
                    style={{ marginTop: 2, accentColor: COLORS.primary }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {file.thumbnailLink && (
                      <img
                        src={file.thumbnailLink}
                        alt={file.name}
                        style={{
                          width: '100%',
                          height: 80,
                          objectFit: 'cover',
                          borderRadius: 6,
                          marginBottom: 8,
                          background: COLORS.border,
                        }}
                      />
                    )}
                    <div style={{
                      fontSize: 13,
                      fontWeight: 600,
                      color: COLORS.textPrimary,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}>
                      {file.name}
                    </div>
                    <div style={{ fontSize: 11, color: COLORS.textSecondary, marginTop: 2 }}>
                      {file.mimeType.split('/').pop().toUpperCase()} {file.createdTime ? '- ' + fmtDate(file.createdTime) : ''}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Scanning progress */}
      {scanning && (
        <Card style={{ textAlign: 'center', padding: 40, marginBottom: 24 }}>
          <div style={{ fontSize: 32, marginBottom: 12 }}>{'🔍'}</div>
          <div style={{ fontSize: 16, fontWeight: 600, color: COLORS.primary, marginBottom: 8 }}>
            Scanning {scanProgress.current} of {scanProgress.total}...
          </div>
          <div style={{ fontSize: 14, color: COLORS.textSecondary, marginBottom: 16 }}>
            {scanProgress.currentFile}
          </div>
          {/* Progress bar */}
          <div style={{
            width: '100%',
            maxWidth: 400,
            height: 8,
            background: COLORS.border,
            borderRadius: 4,
            overflow: 'hidden',
            margin: '0 auto',
          }}>
            <div style={{
              width: `${(scanProgress.current / scanProgress.total) * 100}%`,
              height: '100%',
              background: COLORS.primary,
              borderRadius: 4,
              transition: 'width 0.3s',
            }} />
          </div>

          {/* Live results */}
          {scanResults.length > 0 && (
            <div style={{ marginTop: 20, textAlign: 'left' }}>
              {scanResults.map((r, i) => (
                <div key={i} style={{
                  padding: '6px 12px',
                  fontSize: 13,
                  color: r.success ? '#2E7D32' : COLORS.error,
                  borderBottom: `1px solid ${COLORS.border}`,
                }}>
                  {r.success ? 'OK' : 'FAIL'} - {r.fileName}
                  {r.success && r.data && ` (${fmt$(r.data.total)})`}
                  {!r.success && r.error && ` - ${r.error}`}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Scan results */}
      {!scanning && scanResults.length > 0 && (
        <div>
          {/* Summary bar */}
          <Card style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ display: 'flex', gap: 16, fontSize: 14, fontWeight: 600 }}>
              <span>Total: {scanResults.length}</span>
              <span style={{ color: '#2E7D32' }}>Success: {successCount}</span>
              {failCount > 0 && <span style={{ color: COLORS.error }}>Failed: {failCount}</span>}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {unsavedCount > 0 && (
                <Button onClick={handleSaveAll} style={{ fontSize: 13 }}>
                  Save All ({unsavedCount})
                </Button>
              )}
              <Button
                variant="ghost"
                onClick={() => { setScanResults([]); setFiles([]); setSelectedFiles({}); setFolderUrl(''); setFolderId(''); }}
                style={{ fontSize: 13 }}
              >
                Clear Results
              </Button>
            </div>
          </Card>

          {/* Individual results */}
          {scanResults.map((result, idx) => (
            <Card key={idx} style={{
              marginBottom: 12,
              border: `2px solid ${result.success ? COLORS.success + '40' : COLORS.error + '40'}`,
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.textPrimary, marginBottom: 4 }}>
                    {result.fileName}
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                    {result.success ? (
                      <Badge text="Scanned" color={COLORS.success} />
                    ) : (
                      <Badge text="Failed" color={COLORS.error} />
                    )}
                    {result.saved && (
                      <Badge text="Saved" color={COLORS.primary} />
                    )}
                    {result.success && result.data?.validation && (() => {
                      const v = result.data.validation;
                      const color = v.score >= 80 ? COLORS.success : v.score >= 50 ? '#F57C00' : COLORS.error;
                      const label = v.status === 'complete' ? 'Complete' : v.status === 'needs_review' ? 'Review' : 'Failed';
                      return (
                        <span style={{
                          padding: '2px 8px', borderRadius: 10, fontSize: 11, fontWeight: 700,
                          background: color + '18', color, border: `1px solid ${color}40`,
                        }}>
                          Quality: {v.score} - {label}
                        </span>
                      );
                    })()}
                  </div>
                </div>
                {result.success && !result.saved && (
                  <Button
                    onClick={() => handleSavePurchase(idx)}
                    disabled={saving[idx]}
                    style={{ fontSize: 12, padding: '6px 14px' }}
                  >
                    {saving[idx] ? 'Saving...' : 'Save Purchase'}
                  </Button>
                )}
                {result.saved && (
                  <span style={{ color: '#2E7D32', fontWeight: 600, fontSize: 13 }}>Saved</span>
                )}
              </div>

              {!result.success && result.error && (
                <div style={{ fontSize: 13, color: COLORS.error }}>{result.error}</div>
              )}

              {result.success && result.data && (
                <div>
                  {/* Needs review banner */}
                  {result.data.validation?.status === 'needs_review' && (
                    <div style={{
                      background: '#FFF3E0', border: '1px solid #FFB74D', borderRadius: 8,
                      padding: '8px 12px', marginBottom: 10, fontSize: 12, color: '#E65100',
                      fontWeight: 500,
                    }}>
                      Some data may be incomplete. Please review before saving.
                    </div>
                  )}

                  {/* Validation failed banner */}
                  {result.data.validation?.status === 'failed' && (
                    <div style={{
                      background: COLORS.error + '10', border: `1px solid ${COLORS.error}40`, borderRadius: 8,
                      padding: '8px 12px', marginBottom: 10, fontSize: 12, color: COLORS.error,
                      fontWeight: 500,
                    }}>
                      Scan quality is poor. Data may be unreliable.
                    </div>
                  )}

                  {/* Validation issues */}
                  {result.data.validation?.issues?.length > 0 && (
                    <div style={{ marginBottom: 10 }}>
                      {result.data.validation.issues.map((issue, i) => (
                        <div key={i} style={{
                          display: 'flex', alignItems: 'center', gap: 6,
                          padding: '4px 8px', marginBottom: 2, borderRadius: 4,
                          background: (issue.severity === 'critical' ? COLORS.error : issue.severity === 'important' ? '#F57C00' : '#FFA726') + '10',
                          fontSize: 11,
                        }}>
                          <span style={{
                            padding: '0 4px', borderRadius: 3, fontSize: 9, fontWeight: 700,
                            background: (issue.severity === 'critical' ? COLORS.error : issue.severity === 'important' ? '#F57C00' : '#FFA726') + '20',
                            color: issue.severity === 'critical' ? COLORS.error : issue.severity === 'important' ? '#F57C00' : '#FFA726',
                            textTransform: 'uppercase',
                          }}>
                            {issue.severity}
                          </span>
                          <span style={{ color: COLORS.textPrimary }}>{issue.message}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Vendor & date */}
                  <div style={{ display: 'flex', gap: 20, marginBottom: 12, flexWrap: 'wrap', fontSize: 13 }}>
                    <div>
                      <strong>Vendor:</strong> {result.data.vendor?.name || 'Unknown'}
                      {result.data.vendor?.isNew && <Badge text="NEW" color={COLORS.accent} />}
                    </div>
                    <div><strong>Date:</strong> {fmtDate(result.data.date)}</div>
                    {result.data.paymentMethod && <div><strong>Payment:</strong> {result.data.paymentMethod}</div>}
                  </div>

                  {/* Items */}
                  {(result.data.items || []).length > 0 && (
                    <Table
                      columns={[
                        { label: 'Item', key: 'name' },
                        { label: 'Qty', key: 'quantity' },
                        { label: 'Unit', key: 'unit', render: (r) => r.unit || '-' },
                        { label: 'Price', key: 'unitPrice', render: (r) => fmt$(r.unitPrice) },
                        { label: 'Total', key: 'totalPrice', render: (r) => fmt$(r.totalPrice || (r.quantity * r.unitPrice)) },
                      ]}
                      data={result.data.items}
                    />
                  )}

                  {/* Totals */}
                  <div style={{
                    display: 'flex',
                    gap: 20,
                    padding: '10px 0 0',
                    fontSize: 13,
                    fontWeight: 600,
                    flexWrap: 'wrap',
                  }}>
                    <div>Subtotal: {fmt$(result.data.subtotal)}</div>
                    <div>Tax: {fmt$(result.data.tax)}</div>
                    <div style={{ color: COLORS.primary }}>Total: {fmt$(result.data.total)}</div>
                  </div>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   MAIN INVENTORY SCREEN
   ═══════════════════════════════════════════════════════════ */
export default function InventoryScreen() {
  const [activeTab, setActiveTab] = useState('purchases');

  const renderTab = () => {
    switch (activeTab) {
      case 'purchases': return <PurchasesTab />;
      case 'items':     return <ItemCatalogTab />;
      case 'vendors':   return <VendorsTab />;
      case 'scan':      return <ScanReceiptTab />;
      case 'gdrive':    return <GoogleDriveTab />;
      default:          return <PurchasesTab />;
    }
  };

  return (
    <div style={{ padding: 24 }}>
      <PageHeader
        title="Inventory Management"
        subtitle="Track purchases, manage items and vendors, scan receipts"
      />
      <TabBar activeTab={activeTab} onTabChange={setActiveTab} />
      {renderTab()}
    </div>
  );
}
