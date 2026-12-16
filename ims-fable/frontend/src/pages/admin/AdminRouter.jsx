import { useState, useEffect } from 'react';
import { routerApi } from '../../api/client';
import { useApi } from '../../hooks';
import { Card, CardHeader, Badge, Table, Button, Modal, Input, Select, Alert, LoadingState, Spinner, Tabs } from '../../components/UI';

export function AdminRouter() {
  const [activeTab, setActiveTab] = useState('status');
  const [profiles, setProfiles] = useState([]);
  const [activeUsers, setActiveUsers] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    'rate-limit': '',
    'shared-users': 1,
    'idle-timeout': '',
    'keepalive-timeout': '',
    'address-pool': '',
    'session-timeout': '',
  });
  const [formErrors, setFormErrors] = useState({});

  const { data: identity, error: identityError, loading: identityLoading } = useApi(
    () => routerApi.identity(),
    []
  );

  const { data: profilesData, error: profilesError, loading: profilesLoading } = useApi(
    () => routerApi.profiles(),
    []
  );

  const { data: activeData, error: activeError, loading: activeLoading } = useApi(
    () => routerApi.active(),
    []
  );

  const { data: usersData, error: usersError, loading: usersLoading } = useApi(
    () => routerApi.users(),
    []
  );

  useEffect(() => {
    if (profilesData?.profiles) setProfiles(profilesData.profiles);
  }, [profilesData]);

  useEffect(() => {
    if (activeData?.users) setActiveUsers(activeData.users);
  }, [activeData]);

  useEffect(() => {
    if (usersData?.users) setAllUsers(usersData.users);
  }, [usersData]);

  const handleCreateProfile = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!formData.name.trim()) errors.name = 'Name is required';
    setFormErrors(errors);
    if (Object.keys(errors).length) return;

    setCreating(true);
    try {
      await routerApi.createProfile(formData);
      setModalOpen(false);
    } catch (err) {
      setFormErrors({ submit: err.message || 'Failed to create profile' });
    } finally {
      setCreating(false);
    }
  };

  const tabsConfig = [
    { id: 'status', label: 'Router Status' },
    { id: 'profiles', label: 'User Profiles' },
    { id: 'active', label: 'Active Sessions' },
    { id: 'users', label: 'All Hotspot Users' },
  ];

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h1 className="page-title">Router Management</h1>
          <p className="page-subtitle">Monitor and configure MikroTik router</p>
        </div>
        <Button variant="secondary" onClick={() => {}} disabled>Refresh</Button>
      </div>

      <Tabs tabs={tabsConfig} activeTab={activeTab} onChange={setActiveTab} />

      {(identityError || profilesError || activeError || usersError) && (
        <Alert variant="error" style={{ marginBottom: 16 }}>
          {identityError || profilesError || activeError || usersError}
        </Alert>
      )}

      {activeTab === 'status' && (
        <Card>
          {identityLoading ? (
            <LoadingState />
          ) : identity?.error ? (
            <Alert variant="error">Router Disconnected: {identity.error}</Alert>
          ) : identity?.data ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
              <Card>
                <CardHeader title="Identity" />
                <div style={{ display: 'grid', gap: 8 }}>
                  <div><strong>Name:</strong> {identity.data.name || '—'}</div>
                  <div><strong>Version:</strong> {identity.data.version || '—'}</div>
                  <div><strong>Platform:</strong> {identity.data.platform || '—'}</div>
                  <div><strong>Architecture:</strong> {identity.data.architecture || '—'}</div>
                  <div><strong>Uptime:</strong> {identity.data.uptime || '—'}</div>
                  <div><strong>Free Memory:</strong> {identity.data['free-memory'] || '—'}</div>
                  <div><strong>Free HDD:</strong> {identity.data['free-hdd-space'] || '—'}</div>
                </div>
              </Card>

              <Card>
                <CardHeader title="Profiles ({profiles.length})" />
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {profiles.slice(0, 10).map(p => (
                    <Badge key={p.name} variant="info">{p.name}</Badge>
                  ))}
                  {profiles.length > 10 && <Badge variant="neutral">+{profiles.length - 10} more</Badge>}
                </div>
              </Card>

              <Card>
                <CardHeader title="Active Sessions ({activeUsers.length})" />
                <div style={{ display: 'grid', gap: 8 }}>
                  {activeUsers.slice(0, 5).map((u, i) => (
                    <div key={i} className="card" style={{ padding: '8px 12px', display: 'flex', justifyContent: 'space-between' }}>
                      <span className="font-mono">{u.user}</span>
                      <span className="text-muted">{u.uptime}</span>
                    </div>
                  ))}
                  {activeUsers.length > 5 && <div className="text-muted text-sm">+{activeUsers.length - 5} more...</div>}
                  {activeUsers.length === 0 && <div className="text-muted">No active sessions</div>}
                </div>
              </Card>
            </div>
          ) : (
            <Alert variant="warning">Unable to fetch router identity</Alert>
          )}
        </Card>
      )}

      {activeTab === 'profiles' && (
        <Card>
          <CardHeader title="User Profiles" action={<Button onClick={() => setModalOpen(true)}>+ Add Profile</Button>} />
          {profilesLoading ? (
            <LoadingState />
          ) : profiles.length ? (
            <Table
              columns={[
                { key: 'name', header: 'Name', width: '140px', render: (row) => <span className="font-mono">{row.name}</span> },
                { key: 'rate-limit', header: 'Rate Limit', width: '160px' },
                { key: 'shared-users', header: 'Shared Users', width: '110px' },
                { key: 'idle-timeout', header: 'Idle Timeout', width: '120px' },
                { key: 'keepalive-timeout', header: 'Keepalive Timeout', width: '140px' },
                { key: 'address-pool', header: 'Address Pool', width: '140px' },
              ]}
              data={profiles}
              keyField="name"
            />
          ) : (
            <p className="text-center text-muted py-12">No profiles found</p>
          )}
        </Card>
      )}

      {activeTab === 'active' && (
        <Card>
          <CardHeader title="Active Sessions" />
          {activeLoading ? (
            <LoadingState />
          ) : activeUsers.length ? (
            <Table
              columns={[
                { key: 'user', header: 'Username', width: '140px', render: (row) => <span className="font-mono">{row.user}</span> },
                { key: 'ip', header: 'IP Address', width: '140px', render: (row) => row['ip-address'] || row.ip || '—' },
                { key: 'mac', header: 'MAC', width: '160px', render: (row) => <span className="font-mono">{row['mac-address'] || row.mac || '—'}</span> },
                { key: 'uptime', header: 'Uptime', width: '100px' },
                { key: 'bytes-in', header: 'Rx', width: '100px', render: (row) => `${((row['bytes-in'] || 0) / 1024 / 1024).toFixed(1)} MB` },
                { key: 'bytes-out', header: 'Tx', width: '100px', render: (row) => `${((row['bytes-out'] || 0) / 1024 / 1024).toFixed(1)} MB` },
                { key: 'profile', header: 'Profile', width: '100px' },
              ]}
              data={activeUsers}
              keyField="user"
            />
          ) : (
            <p className="text-center text-muted py-12">No active sessions</p>
          )}
        </Card>
      )}

      {activeTab === 'users' && (
        <Card>
          <CardHeader title="All Hotspot Users" />
          {usersLoading ? (
            <LoadingState />
          ) : allUsers.length ? (
            <Table
              columns={[
                { key: 'name', header: 'Username', width: '140px', render: (row) => <span className="font-mono">{row.name}</span> },
                { key: 'profile', header: 'Profile', width: '120px' },
                { key: 'limit-uptime', header: 'Limit Uptime', width: '120px' },
                { key: 'shared-users', header: 'Shared', width: '70px' },
                { key: 'mac-address', header: 'MAC', width: '160px', render: (row) => <span className="font-mono">{row['mac-address'] || '—'}</span> },
              ]}
              data={allUsers}
              keyField="name"
            />
          ) : (
            <p className="text-center text-muted py-12">No users found</p>
          )}
        </Card>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => { setModalOpen(false); setFormData({ name: '', 'rate-limit': '', 'shared-users': 1, 'idle-timeout': '', 'keepalive-timeout': '', 'address-pool': '', 'session-timeout': '' }); setFormErrors({}); }}
        title="Create User Profile"
        size="lg"
      >
        <form onSubmit={handleCreateProfile}>
          {formErrors.submit && <Alert variant="error" style={{ marginBottom: 16 }}>{formErrors.submit}</Alert>}

          <Input
            label="Profile Name"
            value={formData.name}
            onChange={e => setFormData({ ...formData, name: e.target.value })}
            error={formErrors.name}
            style={{ marginBottom: 16 }}
          />

          <div className="grid grid-2" style={{ marginBottom: 16 }}>
            <Input
              label="Rate Limit (e.g., 5M/5M)"
              value={formData['rate-limit']}
              onChange={e => setFormData({ ...formData, 'rate-limit': e.target.value })}
            />
            <Input
              label="Shared Users"
              type="number"
              min="1"
              max="10"
              value={formData['shared-users']}
              onChange={e => setFormData({ ...formData, 'shared-users': Number(e.target.value) })}
            />
          </div>

          <div className="grid grid-3" style={{ marginBottom: 16 }}>
            <Input
              label="Idle Timeout"
              value={formData['idle-timeout']}
              onChange={e => setFormData({ ...formData, 'idle-timeout': e.target.value })}
            />
            <Input
              label="Keepalive Timeout"
              value={formData['keepalive-timeout']}
              onChange={e => setFormData({ ...formData, 'keepalive-timeout': e.target.value })}
            />
            <Input
              label="Session Timeout"
              value={formData['session-timeout']}
              onChange={e => setFormData({ ...formData, 'session-timeout': e.target.value })}
            />
          </div>

          <Input
            label="Address Pool"
            value={formData['address-pool']}
            onChange={e => setFormData({ ...formData, 'address-pool': e.target.value })}
            style={{ marginBottom: 16 }}
          />

          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', paddingTop: 8, borderTop: '1px solid var(--border)' }}>
            <Button variant="secondary" type="button" onClick={() => { setModalOpen(false); setFormData({ name: '', 'rate-limit': '', 'shared-users': 1, 'idle-timeout': '', 'keepalive-timeout': '', 'address-pool': '', 'session-timeout': '' }); setFormErrors({}); }}>Cancel</Button>
            <Button type="submit" loading={creating}>Create Profile</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}