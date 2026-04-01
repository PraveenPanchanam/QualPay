import React, { useState, useEffect, useCallback } from 'react';
import { COLORS } from './shared/Colors';
import Card from './shared/Card';
import PageHeader from './shared/PageHeader';
import StatCard from './shared/StatCard';
import Table from './shared/Table';
import Badge from './shared/Badge';
import Button from './shared/Button';
import { api } from '../api/client';

const SOURCE_LABELS = {
  gdrive: 'Google Drive',
  upload: 'Upload',
  camera: 'Camera',
};

const SOURCE_COLORS = {
  gdrive: '#1565C0',
  upload: '#7B1FA2',
  camera: '#00838F',
};

const STATUS_COLORS = {
  scanned: COLORS.success,
  failed: COLORS.error,
  skipped: COLORS.textSecondary,
};

const STATUS_LABELS = {
  scanned: 'Scanned',
  failed: 'Failed',
  skipped: 'Skipped',
};

export default function InvoiceHistoryScreen() {
  const [invoices, setInvoices] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reprocessingId, setReprocessingId] = useState(null);
  const [selectedInvoice, setSelectedInvoice] = useState(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [vendorSearch, setVendorSearch] = useState('');

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (sourceFilter !== 'all') params.set('source', sourceFilter);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      if (vendorSearch.trim()) params.set('vendorName', vendorSearch.trim());

      const qs = params.toString();
      const [invoiceData, statsData] = await Promise.all([
        api.get(`/invoice-history${qs ? '?' + qs : ''}`),
        api.get('/invoice-history/stats'),
      ]);

      setInvoices(invoiceData);
      setStats(statsData);
    } catch (err) {
      console.error('Failed to fetch invoice history:', err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, sourceFilter, startDate, endDate, vendorSearch]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleReprocess = async (id) => {
    setReprocessingId(id);
    try {
      await api.post(`/invoice-history/${id}/reprocess`);
      await fetchData();
    } catch (err) {
      alert(`Reprocess failed: ${err.message}`);
    } finally {
      setReprocessingId(null);
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const formatDateTime = (dateStr) => {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric',
      hour: 'numeric', minute: '2-digit',
    });
  };

  const formatCurrency = (val) => {
    if (val == null || isNaN(val)) return '-';
    return '$' + Number(val).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const columns = [
    {
      label: 'Status',
      key: 'status',
      render: (row) => (
        <Badge
          text={STATUS_LABELS[row.status] || row.status}
          color={STATUS_COLORS[row.status] || COLORS.textSecondary}
        />
      ),
    },
    {
      label: 'Source',
      key: 'source',
      render: (row) => (
        <Badge
          text={SOURCE_LABELS[row.source] || row.source}
          color={SOURCE_COLORS[row.source] || COLORS.textSecondary}
        />
      ),
    },
    {
      label: 'File Name',
      key: 'fileName',
      render: (row) => (
        <span style={{ fontSize: 13, fontWeight: 500, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'inline-block' }}>
          {row.fileName || '-'}
        </span>
      ),
    },
    {
      label: 'Vendor',
      key: 'vendorName',
      render: (row) => row.vendorName || '-',
    },
    {
      label: 'Invoice Date',
      key: 'invoiceDate',
      render: (row) => formatDate(row.invoiceDate),
    },
    {
      label: 'Total',
      key: 'invoiceTotal',
      render: (row) => (
        <span style={{ fontWeight: 600, color: row.invoiceTotal != null ? COLORS.success : COLORS.textSecondary }}>
          {formatCurrency(row.invoiceTotal)}
        </span>
      ),
    },
    {
      label: 'Items',
      key: 'itemCount',
      render: (row) => row.itemCount != null ? row.itemCount : '-',
    },
    {
      label: 'Invoice #',
      key: 'invoiceNumber',
      render: (row) => row.invoiceNumber || '-',
    },
    {
      label: 'Processed',
      key: 'scannedAt',
      render: (row) => (
        <span style={{ fontSize: 12, color: COLORS.textSecondary }}>
          {formatDateTime(row.scannedAt)}
        </span>
      ),
    },
    {
      label: 'Actions',
      key: 'actions',
      render: (row) => (
        <div style={{ display: 'flex', gap: 6 }}>
          {row.purchaseId && (
            <button
              onClick={(e) => { e.stopPropagation(); setSelectedInvoice(row); }}
              style={{
                padding: '4px 10px', fontSize: 11, borderRadius: 6,
                border: `1px solid ${COLORS.primary}`, background: 'transparent',
                color: COLORS.primary, cursor: 'pointer', fontWeight: 600,
              }}
            >
              View
            </button>
          )}
          {row.status === 'failed' && (
            <button
              onClick={(e) => { e.stopPropagation(); handleReprocess(row.id); }}
              disabled={reprocessingId === row.id}
              style={{
                padding: '4px 10px', fontSize: 11, borderRadius: 6,
                border: 'none', background: COLORS.accent,
                color: '#fff', cursor: reprocessingId === row.id ? 'wait' : 'pointer', fontWeight: 600,
                opacity: reprocessingId === row.id ? 0.6 : 1,
              }}
            >
              {reprocessingId === row.id ? 'Retrying...' : 'Retry'}
            </button>
          )}
        </div>
      ),
    },
  ];

  // Select filter styles
  const selectStyle = {
    padding: '8px 12px',
    border: `1.5px solid ${COLORS.border}`,
    borderRadius: 8,
    fontSize: 13,
    background: '#fff',
    color: COLORS.textPrimary,
    minWidth: 130,
  };

  const inputStyle = {
    ...selectStyle,
    minWidth: 140,
  };

  return (
    <div style={{ padding: 24 }}>
      <PageHeader
        title="Invoice History"
        subtitle="Track all processed invoices, detect duplicates, and retry failures"
        actions={
          <Button onClick={fetchData} variant="secondary">
            Refresh
          </Button>
        }
      />

      {/* Stats Row */}
      {stats && (
        <div style={{ display: 'flex', gap: 16, marginBottom: 24, flexWrap: 'wrap' }}>
          <StatCard
            title="Total Processed"
            value={stats.totalProcessed}
            icon="chart"
            color={COLORS.primary}
            subtitle={`${stats.uniqueVendors} unique vendor${stats.uniqueVendors !== 1 ? 's' : ''}`}
          />
          <StatCard
            title="Successful"
            value={stats.successCount}
            icon="check"
            color={COLORS.success}
          />
          <StatCard
            title="Failed"
            value={stats.failedCount}
            icon="close"
            color={COLORS.error}
            subtitle={stats.failedCount > 0 ? 'Click Retry to reprocess' : ''}
          />
          <StatCard
            title="Total Amount"
            value={formatCurrency(stats.totalAmount)}
            icon="money"
            color={COLORS.accent}
            subtitle={`Across ${stats.successCount} invoice${stats.successCount !== 1 ? 's' : ''}`}
          />
        </div>
      )}

      {/* Filter Bar */}
      <Card style={{ marginBottom: 20, padding: 16 }}>
        <div style={{
          display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap',
        }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label style={{ fontSize: 11, fontWeight: 600, color: COLORS.textSecondary, textTransform: 'uppercase' }}>Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              style={selectStyle}
            >
              <option value="all">All Statuses</option>
              <option value="scanned">Scanned</option>
              <option value="failed">Failed</option>
              <option value="skipped">Skipped</option>
            </select>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label style={{ fontSize: 11, fontWeight: 600, color: COLORS.textSecondary, textTransform: 'uppercase' }}>Source</label>
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              style={selectStyle}
            >
              <option value="all">All Sources</option>
              <option value="gdrive">Google Drive</option>
              <option value="upload">Upload</option>
              <option value="camera">Camera</option>
            </select>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label style={{ fontSize: 11, fontWeight: 600, color: COLORS.textSecondary, textTransform: 'uppercase' }}>From</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              style={inputStyle}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label style={{ fontSize: 11, fontWeight: 600, color: COLORS.textSecondary, textTransform: 'uppercase' }}>To</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              style={inputStyle}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label style={{ fontSize: 11, fontWeight: 600, color: COLORS.textSecondary, textTransform: 'uppercase' }}>Vendor</label>
            <input
              type="text"
              placeholder="Search vendor..."
              value={vendorSearch}
              onChange={(e) => setVendorSearch(e.target.value)}
              style={{ ...inputStyle, minWidth: 160 }}
            />
          </div>

          {(statusFilter !== 'all' || sourceFilter !== 'all' || startDate || endDate || vendorSearch) && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, justifyContent: 'flex-end' }}>
              <label style={{ fontSize: 11, color: 'transparent' }}>.</label>
              <button
                onClick={() => {
                  setStatusFilter('all');
                  setSourceFilter('all');
                  setStartDate('');
                  setEndDate('');
                  setVendorSearch('');
                }}
                style={{
                  padding: '8px 14px', fontSize: 13, borderRadius: 8,
                  border: `1px solid ${COLORS.border}`, background: '#f5f5f5',
                  color: COLORS.textSecondary, cursor: 'pointer', fontWeight: 500,
                }}
              >
                Clear Filters
              </button>
            </div>
          )}
        </div>
      </Card>

      {/* History Table */}
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: COLORS.textSecondary }}>
            Loading invoice history...
          </div>
        ) : invoices.length === 0 ? (
          <div style={{ padding: 40, textAlign: 'center', color: COLORS.textSecondary }}>
            <div style={{ fontSize: 36, marginBottom: 12 }}>{'No invoices found'}</div>
            <p>No processed invoices match your filters. Try adjusting the filters or scan some receipts first.</p>
          </div>
        ) : (
          <>
            <div style={{
              padding: '12px 16px', borderBottom: `1px solid ${COLORS.border}`,
              fontSize: 13, color: COLORS.textSecondary, background: '#FAFAFA',
            }}>
              Showing {invoices.length} invoice{invoices.length !== 1 ? 's' : ''}
            </div>
            <Table
              columns={columns}
              data={invoices}
              onRowClick={(row) => setSelectedInvoice(row)}
            />
          </>
        )}
      </Card>

      {/* Detail Modal */}
      {selectedInvoice && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
          }}
          onClick={() => setSelectedInvoice(null)}
        >
          <Card
            style={{ maxWidth: 540, width: '100%', maxHeight: '80vh', overflowY: 'auto' }}
            onClick={undefined}
          >
            <div onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                <h3 style={{ margin: 0, color: COLORS.textPrimary }}>Invoice Detail</h3>
                <button
                  onClick={() => setSelectedInvoice(null)}
                  style={{
                    background: 'none', border: 'none', fontSize: 22,
                    cursor: 'pointer', color: COLORS.textSecondary, padding: '4px 8px',
                  }}
                >
                  X
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <DetailRow label="Status">
                  <Badge
                    text={STATUS_LABELS[selectedInvoice.status] || selectedInvoice.status}
                    color={STATUS_COLORS[selectedInvoice.status] || COLORS.textSecondary}
                  />
                </DetailRow>
                <DetailRow label="Source">
                  <Badge
                    text={SOURCE_LABELS[selectedInvoice.source] || selectedInvoice.source}
                    color={SOURCE_COLORS[selectedInvoice.source] || COLORS.textSecondary}
                  />
                </DetailRow>
                <DetailRow label="File Name">{selectedInvoice.fileName || '-'}</DetailRow>
                <DetailRow label="Vendor">{selectedInvoice.vendorName || '-'}</DetailRow>
                <DetailRow label="Invoice Date">{formatDate(selectedInvoice.invoiceDate)}</DetailRow>
                <DetailRow label="Total Amount">
                  <span style={{ fontWeight: 700, color: COLORS.success }}>
                    {formatCurrency(selectedInvoice.invoiceTotal)}
                  </span>
                </DetailRow>
                <DetailRow label="Item Count">{selectedInvoice.itemCount != null ? selectedInvoice.itemCount : '-'}</DetailRow>
                <DetailRow label="Invoice #">{selectedInvoice.invoiceNumber || '-'}</DetailRow>
                <DetailRow label="Processed At">{formatDateTime(selectedInvoice.scannedAt)}</DetailRow>
                <DetailRow label="Purchase ID">{selectedInvoice.purchaseId || '-'}</DetailRow>
              </div>

              {selectedInvoice.errorMessage && (
                <div style={{
                  marginTop: 16, padding: 12, background: COLORS.error + '10',
                  borderRadius: 8, border: `1px solid ${COLORS.error}30`,
                }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: COLORS.error, marginBottom: 4 }}>Error Message</div>
                  <div style={{ fontSize: 13, color: COLORS.textPrimary, wordBreak: 'break-word' }}>
                    {selectedInvoice.errorMessage}
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
                {selectedInvoice.status === 'failed' && (
                  <Button
                    variant="accent"
                    onClick={() => { handleReprocess(selectedInvoice.id); setSelectedInvoice(null); }}
                  >
                    Retry Processing
                  </Button>
                )}
                <Button variant="secondary" onClick={() => setSelectedInvoice(null)}>
                  Close
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

function DetailRow({ label, children }) {
  return (
    <div>
      <div style={{ fontSize: 11, fontWeight: 600, color: COLORS.textSecondary, textTransform: 'uppercase', marginBottom: 4 }}>
        {label}
      </div>
      <div style={{ fontSize: 14, color: COLORS.textPrimary }}>
        {children}
      </div>
    </div>
  );
}
