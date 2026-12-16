import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { voucherApi, packageApi } from '../../api/client';
import { useApi } from '../../hooks';
import { formatDate, formatRelativeTime, formatDuration } from '../../hooks';
import { Card, CardHeader, Badge, Table, Button, Modal, Input, Select, Alert, LoadingState, Spinner } from '../../components/UI';

const statusOptions = [
  { value: '', label: 'All Statuses' },
  { value: 'unused', label: 'Unused' },
  { value: 'used', label: 'Used' },
  { value: 'revoked', label: 'Revoked' },
  { value: 'expired', label: 'Expired' },
];

export function AdminVouchers() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [batch, setBatch] = useState(searchParams.get('batch') || '');
  const [modalOpen, setModalOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [formData, setFormData] = useState({
    packageId: '',
    count: 10,
    batch: '',
    expiresInDays: 365,
    notes: '',
  });
  const [formErrors, setFormErrors] = useState({});
  const [packages, setPackages] = useState([]);
  const [batches, setBatches] = useState([]);
  const [selectedBatch, setSelectedBatch] = useState(null);

  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (batch) params.set('batch', batch);
  params.set('page', page);
  params.set('limit', '100');

  const { data, error, loading, refetch } = useApi(
    () => voucherApi.list(params.toString()),
    [params.toString()]
  );

  const { data: pkgData } = useApi(
    () => packageApi.list({ active: true }),
    []
  );

  const { data: batchData } = useApi(
    () => voucherApi.batches(),
    []
  );

  useEffect(() => {
    if (pkgData?.packages) setPackages(pkgData.packages);
  }, [pkgData]);

  useEffect(() => {
    if (batchData?.batches) setBatches(batchData.batches);
  }, [batchData]);

  useEffect(() => {
    const newParams = new URLSearchParams();
    if (status) newParams.set('status', status);
    if (batch) newParams.set('batch', batch);
    newParams.set('page', '1');
    setSearchParams(newParams, { replace: true });
    setPage(1);
  }, [status, batch, setSearchParams]);

  const validateForm = () => {
    const errors = {};
    if (!formData.packageId) errors.packageId = 'Package is required';
    if (formData.count < 1 || formData.count > 1000) errors.count = 'Count must be 1-1000';
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setGenerating(true);
    try {
      await voucherApi.generate(formData);
      refetch();
      setModalOpen(false);
    } catch (err) {
      setFormErrors({ submit: err.message || 'Failed to generate vouchers' });
    } finally {
      setGenerating(false);
    }
  };

  const handleRevoke = async (id) => {
    if (!confirm('Revoke this voucher?')) return;
    try {
      await voucherApi.revoke(id);
      refetch();
    } catch (err) {
      alert(err.message || 'Failed to revoke');
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this voucher permanently?')) return;
    try {
      await voucherApi.delete(id);
      refetch();
    } catch (err) {
      alert(err.message || 'Failed to delete');
    }
  };

  const handleViewBatch = (batchName) => {
    setSelectedBatch(batchName);
  };

  const handleDownloadCSV = async () => {
    if (!selectedBatch) return;
    try {
      const res = await voucherApi.batch(selectedBatch);
      const vouchers = res.vouchers;
      const csv = [
        ['Code', 'Package', 'Status', 'Batch', 'Created', 'Expires', 'Used By', 'Used At'].join(','),
        ...vouchers.map(v => [
          v.code,
          v.package?.name || '',
          v.status,
          v.batch,
          v.createdAt,
          v.expiresAt || '',
          v.usedBy?.username || '',
          v.usedAt || '',
        ].map(f => `"${f}"`).join(','))
      ].join('\n');

      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vouchers-${selectedBatch}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert('Failed to download');
    }
  };

  const copyCodes = async () => {
    if (!selectedBatch) return;
    try {
      const res = await voucherApi.batch(selectedBatch);
      const codes = res.vouchers.map(v => v.code).join('\n');
      await navigator.clipboard.writeText(codes);
      alert(`${res.vouchers.length} codes copied to clipboard`);
    } catch (err) {
      alert('Failed to copy');
    }
  };

  const columns = [
    { key: 'code', header: 'Code', width: '120px', render: (row) => <span className="font-mono">{row.code}</span> },
    { key: 'package', header: 'Package', render: (row) => row.package?.name || '—' },
    { key: 'status', header: 'Status', width: '100px', render: (row) => (
      <Badge variant={
        row.status === 'unused' ? 'info' :
        row.status === 'used' ? 'success' :
        row.status === 'revoked' ? 'danger' : 'neutral'
      }>{row.status}</Badge>
    )},
    { key: 'batch', header: 'Batch', width: '140px', render: (row) => (
      <span className="font-mono text-xs" onClick={() => handleViewBatch(row.batch)} style={{ cursor: 'pointer', textDecoration: 'underline' }}>{row.batch}</span>
    )},
    { key: 'createdAt', header: 'Created', width: '140px', render: (row) => formatRelativeTime(row.createdAt) },
    { key: 'expiresAt', header: 'Expires', width: '140px', render: (row) => row.expiresAt ? formatRelativeTime(row.expiresAt) : '—' },
    { key: 'usedBy', header: 'Used By', width: '140px', render: (row) => row.usedBy?.username ? <span className="font-mono">{row.usedBy.username}</span> : '—' },
    { key: 'actions', header: 'Actions', width: '160px', render: (row) => {
      if (row.status === 'unused') {
        return (
          <div style={{ display: 'flex', gap: 4 }}>
            <Button variant="danger" size="sm" onClick={() => handleRevoke(row._id)}>Revoke</Button>
            <Button variant="danger" size="sm" onClick={() => handleDelete(row._id)}>Delete</Button>
          </div>
        );
      }
      return '—';
    }},
  ];

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h1 className="page-title">Vouchers</h1>
          <p className="page-subtitle">Generate and manage voucher codes</p>
        </div>
        <Button onClick={() => setModalOpen(true)}>+ Generate Vouchers</Button>
      </div>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        <Select
          value={status}
          onChange={e => setStatus(e.target.value)}
          options={statusOptions}
          style={{ minWidth: 160 }}
        />
        <Select
          value={batch}
          onChange={e => setBatch(e.target.value)}
          options={[{ value: '', label: 'All Batches' }, ...batches.map(b => ({ value: b._id, label: `${b._id} (${b.count})` }))]}
          style={{ minWidth: 200 }}
        />
        {selectedBatch && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span className="text-muted">Batch: <strong>{selectedBatch}</strong></span>
            <Button variant="secondary" size="sm" onClick={copyCodes}>Copy Codes</Button>
            <Button variant="secondary" size="sm" onClick={handleDownloadCSV}>Download CSV</Button>
            <Button variant="ghost" size="sm" onClick={() => setSelectedBatch(null)}>Clear</Button>
          </div>
        )}
      </div>

      {error && <Alert variant="error" style={{ marginBottom: 16 }}>{error}</Alert>}

      <Card>
        {loading ? (
          <LoadingState />
        ) : data?.vouchers?.length ? (
          <>
            <Table
              columns={columns}
              data={data.vouchers}
              keyField="_id"
            />
            {data.pagination && data.pagination.pages > 1 && (
              <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
                <Button variant="secondary" size="sm" onClick={() => setPage(p => p - 1)} disabled={page === 1}>Previous</Button>
                <span style={{ display: 'flex', alignItems: 'center', padding: '0 16px', color: 'var(--text-muted)' }}>Page {data.pagination.page} of {data.pagination.pages}</span>
                <Button variant="secondary" size="sm" onClick={() => setPage(p => p + 1)} disabled={page >= data.pagination.pages}>Next</Button>
              </div>
            )}
          </>
        ) : (
          <p className="text-center text-muted py-12">No vouchers found</p>
        )}
      </Card>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Generate Vouchers"
        size="lg"
      >
        <form onSubmit={handleGenerate}>
          {formErrors.submit && <Alert variant="error" style={{ marginBottom: 16 }}>{formErrors.submit}</Alert>}

          <Select
            label="Package"
            value={formData.packageId}
            onChange={e => setFormData({ ...formData, packageId: e.target.value })}
            options={packages.map(p => ({ value: p._id, label: `${p.name} (${formatCurrency(p.price)}, ${formatDuration(p.durationMinutes)})` }))}
            error={formErrors.packageId}
            style={{ marginBottom: 16 }}
          />

          <div className="grid grid-2" style={{ marginBottom: 16 }}>
            <Input
              label="Count"
              type="number"
              min="1"
              max="1000"
              value={formData.count}
              onChange={e => setFormData({ ...formData, count: Number(e.target.value) })}
              error={formErrors.count}
            />
            <Input
              label="Expires In (days)"
              type="number"
              min="1"
              max="3650"
              value={formData.expiresInDays}
              onChange={e => setFormData({ ...formData, expiresInDays: Number(e.target.value) })}
            />
          </div>

          <Input
            label="Batch Name (optional)"
            value={formData.batch}
            onChange={e => setFormData({ ...formData, batch: e.target.value })}
            help="Auto-generated if empty"
            style={{ marginBottom: 16 }}
          />

          <Input
            label="Notes"
            value={formData.notes}
            onChange={e => setFormData({ ...formData, notes: e.target.value })}
            style={{ marginBottom: 16 }}
          />

          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', paddingTop: 8, borderTop: '1px solid var(--border)' }}>
            <Button variant="secondary" type="button" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={generating}>Generate {formData.count} Vouchers</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}