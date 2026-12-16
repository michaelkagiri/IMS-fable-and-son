import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { userApi } from '../../api/client';
import { useApi, usePolling } from '../../hooks';
import { formatDate, formatRelativeTime, formatDuration, truncate } from '../../hooks';
import { Card, CardHeader, Badge, Table, Input, Select, Button, Alert, Spinner, LoadingState, Modal, Tabs } from '../../components/UI';

const statusOptions = [
  { value: '', label: 'All Statuses' },
  { value: 'active', label: 'Active' },
  { value: 'expired', label: 'Expired' },
  { value: 'disabled', label: 'Disabled' },
  { value: 'pending', label: 'Pending' },
];

export function AdminUsers() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [activeTab, setActiveTab] = useState('db');
  const [selectedUser, setSelectedUser] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionType, setActionType] = useState(null);

  const dbParams = new URLSearchParams();
  if (status) dbParams.set('status', status);
  if (search) dbParams.set('search', search);
  dbParams.set('page', page);
  dbParams.set('limit', '50');

  const { data: dbData, error: dbError, loading: dbLoading, refetch: refetchDb } = useApi(
    () => userApi.list(dbParams.toString()),
    [dbParams.toString()]
  );

  const { data: routerData, error: routerError, loading: routerLoading } = useApi(
    () => userApi.active(),
    []
  );

  usePolling(() => {
    if (activeTab === 'router') refetchDb();
  }, 10000, activeTab === 'router');

  useEffect(() => {
    const newParams = new URLSearchParams();
    if (status) newParams.set('status', status);
    if (search) newParams.set('search', search);
    newParams.set('page', '1');
    setSearchParams(newParams, { replace: true });
    setPage(1);
  }, [status, search, setSearchParams]);

  const handleAction = (user, type) => {
    setSelectedUser(user);
    setActionType(type);
  };

  const handleConfirmAction = async () => {
    if (!selectedUser || !actionType) return;
    setActionLoading(true);
    try {
      switch (actionType) {
        case 'disconnect':
          await userApi.disconnect(selectedUser._id);
          break;
        case 'disable':
          await userApi.disable(selectedUser._id);
          break;
        case 'enable':
          await userApi.enable(selectedUser._id);
          break;
        case 'remove':
          await userApi.remove(selectedUser._id);
          break;
      }
      refetchDb();
      setSelectedUser(null);
      setActionType(null);
    } catch (err) {
      alert(err.message || 'Action failed');
    } finally {
      setActionLoading(false);
    }
  };

  const dbColumns = [
    { key: 'username', header: 'Username', width: '140px', render: (row) => <span className="font-mono">{row.username}</span> },
    { key: 'status', header: 'Status', width: '100px', render: (row) => (
      <Badge variant={
        row.status === 'active' ? 'success' :
        row.status === 'expired' ? 'neutral' :
        row.status === 'disabled' ? 'danger' : 'warning'
      }>{row.status}</Badge>
    )},
    { key: 'profile', header: 'Profile', width: '100px' },
    { key: 'source', header: 'Source', width: '100px', render: (row) => (
      <Badge variant={row.source === 'payment' ? 'info' : row.source === 'voucher' ? 'success' : 'neutral'}>{row.source}</Badge>
    )},
    { key: 'phone', header: 'Phone', width: '140px', render: (row) => row.payment?.phoneNumber || row.voucher?.code || '—' },
    { key: 'ref', header: 'Ref', width: '100px', render: (row) => row.payment?.customerRef ? <span className="font-mono text-primary">{truncate(row.payment.customerRef, 8)}</span> : '—' },
    { key: 'activatedAt', header: 'Activated', width: '140px', render: (row) => row.activatedAt ? formatRelativeTime(row.activatedAt) : '—' },
    { key: 'expiresAt', header: 'Expires', width: '140px', render: (row) => row.expiresAt ? formatRelativeTime(row.expiresAt) : '—' },
    { key: 'routerSynced', header: 'Synced', width: '80px', render: (row) => (
      <Badge variant={row.routerSynced ? 'success' : 'warning'}>{row.routerSynced ? 'Yes' : 'No'}</Badge>
    )},
    { key: 'actions', header: 'Actions', width: '160px', render: (row) => {
      if (row.status !== 'active') return null;
      return (
        <div style={{ display: 'flex', gap: 4 }}>
          <Button variant="secondary" size="sm" onClick={() => handleAction(row, 'disconnect')}>Disconnect</Button>
          <Button variant="secondary" size="sm" onClick={() => handleAction(row, 'disable')}>Disable</Button>
          <Button variant="danger" size="sm" onClick={() => handleAction(row, 'remove')}>Remove</Button>
        </div>
      );
    }},
  ];

  const routerColumns = [
    { key: 'user', header: 'Username', width: '140px', render: (row) => <span className="font-mono">{row.user}</span> },
    { key: 'ip', header: 'IP Address', width: '140px', render: (row) => row['ip-address'] || row.ip || '—' },
    { key: 'mac', header: 'MAC', width: '160px', render: (row) => <span className="font-mono">{row['mac-address'] || row.mac || '—'}</span> },
    { key: 'uptime', header: 'Uptime', width: '100px', render: (row) => row.uptime || '—' },
    { key: 'bytes', header: 'Traffic', width: '140px', render: (row) => {
      const inMB = (row['bytes-in'] || row.bytesIn || 0) / 1024 / 1024;
      const outMB = (row['bytes-out'] || row.bytesOut || 0) / 1024 / 1024;
      return `${inMB.toFixed(1)}↓ / ${outMB.toFixed(1)}↑ MB`;
    }},
    { key: 'profile', header: 'Profile', width: '100px', render: (row) => row.profile || '—' },
    { key: 'db', header: 'DB Status', width: '160px', render: (row) => {
      if (!row.db) return <Badge variant="neutral">Not in DB</Badge>;
      return (
        <div>
          <Badge variant={row.db.status === 'active' ? 'success' : row.db.status === 'expired' ? 'neutral' : 'danger'}>{row.db.status}</Badge>
          {row.db.phoneNumber && <span className="text-xs text-muted ml-1">{row.db.phoneNumber}</span>}
        </div>
      );
    }},
  ];

  const tabs = [
    { id: 'db', label: 'Database Users' },
    { id: 'router', label: 'Live Sessions (Router)' },
  ];

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-end' }}>
        <div>
          <h1 className="page-title">Users</h1>
          <p className="page-subtitle">Manage hotspot users and live sessions</p>
        </div>
        {activeTab === 'db' && (
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Input
              placeholder="Search: username, phone, MAC, IP, ref..."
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
        )}
      </div>

      <Tabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />

      {(dbError || routerError) && <Alert variant="error" style={{ marginBottom: 16 }}>{dbError || routerError}</Alert>}

      <Card>
        {activeTab === 'db' ? (
          dbLoading ? (
            <LoadingState />
          ) : dbData?.users?.length ? (
            <>
              <Table
                columns={dbColumns}
                data={dbData.users}
                keyField="_id"
              />
              {dbData.pagination && dbData.pagination.pages > 1 && (
                <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
                  <Button variant="secondary" size="sm" onClick={() => setPage(p => p - 1)} disabled={page === 1}>Previous</Button>
                  <span style={{ display: 'flex', alignItems: 'center', padding: '0 16px', color: 'var(--text-muted)' }}>Page {dbData.pagination.page} of {dbData.pagination.pages}</span>
                  <Button variant="secondary" size="sm" onClick={() => setPage(p => p + 1)} disabled={page >= dbData.pagination.pages}>Next</Button>
                </div>
              )}
            </>
          ) : (
            <p className="text-center text-muted py-12">No users found</p>
          )
        ) : (
          routerLoading ? (
            <LoadingState />
          ) : routerData?.users?.length ? (
            <Table
              columns={routerColumns}
              data={routerData.users}
              keyField="user"
            />
          ) : (
            <p className="text-center text-muted py-12">No active sessions on router</p>
          )
        )}
      </Card>

      <Modal
        isOpen={!!selectedUser}
        onClose={() => { setSelectedUser(null); setActionType(null); }}
        title={`${actionType === 'disconnect' ? 'Disconnect' : actionType === 'disable' ? 'Disable' : actionType === 'enable' ? 'Enable' : 'Remove'} User`}
        size="sm"
      >
        <p className="text-muted" style={{ marginBottom: 16 }}>
          Are you sure you want to <strong>{actionType}</strong> user <strong className="font-mono">{selectedUser?.username}</strong>?
        </p>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <Button variant="secondary" onClick={() => { setSelectedUser(null); setActionType(null); }}>Cancel</Button>
          <Button variant={actionType === 'remove' ? 'danger' : 'primary'} onClick={handleConfirmAction} loading={actionLoading}>
            {actionType === 'remove' ? 'Remove' : actionType === 'disable' ? 'Disable' : actionType === 'enable' ? 'Enable' : 'Disconnect'}
          </Button>
        </div>
      </Modal>
    </div>
  );
}