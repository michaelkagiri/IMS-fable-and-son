import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { paymentApi } from '../../api/client';
import { useApi } from '../../hooks';
import { formatCurrency, formatDate, formatRelativeTime, truncate } from '../../hooks';
import { Card, CardHeader, Badge, Table, Input, Select, Button, Alert, Spinner, LoadingState, Modal } from '../../components/UI';

const statusOptions = [
  { value: '', label: 'All Statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'completed', label: 'Completed' },
  { value: 'failed', label: 'Failed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'timeout', label: 'Timeout' },
];

export function AdminPayments() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [connecting, setConnecting] = useState(false);

  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (search) params.set('search', search);
  params.set('page', page);
  params.set('limit', '50');

  const { data, error, loading, refetch } = useApi(
    () => paymentApi.list(params.toString()),
    [params.toString()]
  );

  useEffect(() => {
    const newParams = new URLSearchParams();
    if (status) newParams.set('status', status);
    if (search) newParams.set('search', search);
    newParams.set('page', '1');
    setSearchParams(newParams, { replace: true });
    setPage(1);
  }, [status, search, setSearchParams]);

  const handleConnect = async (payment) => {
    setSelectedPayment(payment);
  };

  const handleConfirmConnect = async () => {
    if (!selectedPayment) return;
    setConnecting(true);
    try {
      await paymentApi.connect(selectedPayment._id);
      refetch();
      setSelectedPayment(null);
    } catch (err) {
      alert(err.message || 'Failed to connect user');
    } finally {
      setConnecting(false);
    }
  };

  const columns = [
    { key: 'createdAt', header: 'Date', width: '140px', render: (row) => formatRelativeTime(row.createdAt) },
    { key: 'customerRef', header: 'Ref', width: '100px', render: (row) => <span className="font-mono text-primary">{row.customerRef}</span> },
    { key: 'phoneNumber', header: 'Phone', width: '140px' },
    { key: 'package', header: 'Package', render: (row) => row.package?.name || '—' },
    { key: 'amount', header: 'Amount', width: '100px', render: (row) => formatCurrency(row.amount) },
    { key: 'status', header: 'Status', width: '110px', render: (row) => (
      <Badge variant={
        row.status === 'completed' ? 'success' :
        row.status === 'pending' ? 'warning' :
        row.status === 'failed' ? 'danger' : 'neutral'
      }>{row.status}</Badge>
    )},
    { key: 'mpesaReceiptNumber', header: 'M-Pesa Receipt', width: '140px', render: (row) => row.mpesaReceiptNumber ? <span className="font-mono">{truncate(row.mpesaReceiptNumber, 12)}</span> : '—' },
    { key: 'actions', header: 'Actions', width: '120px', render: (row) => (
      row.status === 'completed' && !row.hotspotUser && (
        <Button variant="primary" size="sm" onClick={() => handleConnect(row)}>
          Connect
        </Button>
      )
    )},
  ];

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-end' }}>
        <div>
          <h1 className="page-title">Payments</h1>
          <p className="page-subtitle">Search and manage customer payments</p>
        </div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', flex: 1, justifyContent: 'flex-end' }}>
          <Input
            placeholder="Search: phone, receipt, ref..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ minWidth: 250 }}
          />
          <Select
            value={status}
            onChange={e => setStatus(e.target.value)}
            options={statusOptions}
            style={{ minWidth: 160 }}
          />
        </div>
      </div>

      {error && <Alert variant="error" style={{ marginBottom: 16 }}>{error}</Alert>}

      <Card>
        {loading ? (
          <LoadingState />
        ) : data?.payments?.length ? (
          <>
            <Table
              columns={columns}
              data={data.payments}
              keyField="_id"
            />
            {data.pagination && data.pagination.pages > 1 && (
              <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
                <Button variant="secondary" size="sm" onClick={() => setPage(p => p - 1)} disabled={page === 1}>
                  Previous
                </Button>
                <span style={{ display: 'flex', alignItems: 'center', padding: '0 16px', color: 'var(--text-muted)' }}>
                  Page {data.pagination.page} of {data.pagination.pages}
                </span>
                <Button variant="secondary" size="sm" onClick={() => setPage(p => p + 1)} disabled={page >= data.pagination.pages}>
                  Next
                </Button>
              </div>
            )}
          </>
        ) : (
          <p className="text-center text-muted py-12">No payments found</p>
        )}
      </Card>

      <Modal
        isOpen={!!selectedPayment}
        onClose={() => setSelectedPayment(null)}
        title="Connect User"
        size="sm"
      >
        <p className="text-muted" style={{ marginBottom: 16 }}>
          This will create a hotspot user on the router for <strong>{selectedPayment?.phoneNumber}</strong>
          (ref: <span className="font-mono text-primary">{selectedPayment?.customerRef}</span>).
        </p>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <Button variant="secondary" onClick={() => setSelectedPayment(null)}>Cancel</Button>
          <Button variant="primary" onClick={handleConfirmConnect} loading={connecting}>
            Connect User
          </Button>
        </div>
      </Modal>
    </div>
  );
}