import { useState, useEffect } from 'react';
import { adminApi, routerApi } from '../../api/client';
import { useApi, usePolling } from '../../hooks';
import { formatCurrency, formatRelativeTime } from '../../hooks';
import { Card, CardHeader, Badge, Table, LoadingState, Alert, Spinner, Button } from '../../components/UI';

export function AdminOverview() {
  const [overview, setOverview] = useState(null);
  const [routerStatus, setRouterStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchData = async () => {
    try {
      const [overviewRes, routerRes] = await Promise.all([
        adminApi.overview(),
        routerApi.identity(),
      ]);
      setOverview(overviewRes);
      setRouterStatus(routerRes.success ? routerRes.data : { error: routerRes.error });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, []);

  usePolling(async () => {
    const res = await routerApi.identity();
    setRouterStatus(res.success ? res.data : { error: res.error });
  }, 30000);

  if (loading) return <LoadingState />;

  if (error) return <Alert variant="error">{error}</Alert>;

  const { revenue, users, pendingPayments, topPackages } = overview || {};

  const statCards = [
    { label: 'Today', value: formatCurrency(revenue?.today?.revenue || 0), count: revenue?.today?.count || 0, color: 'var(--primary)' },
    { label: 'Last 7 Days', value: formatCurrency(revenue?.week?.revenue || 0), count: revenue?.week?.count || 0, color: 'var(--success)' },
    { label: 'Last 30 Days', value: formatCurrency(revenue?.month?.revenue || 0), count: revenue?.month?.count || 0, color: 'var(--warning)' },
    { label: 'Active Users', value: users?.active || 0, count: users?.total || 0, color: 'var(--success)' },
  ];

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Dashboard</h1>
        <p className="page-subtitle">System overview and key metrics</p>
      </div>

      <div className="grid grid-4" style={{ marginBottom: 24 }}>
        {statCards.map((stat, i) => (
          <Card key={i}>
            <div style={{ color: stat.color, fontSize: '2rem', fontWeight: 700, marginBottom: 4 }}>
              {stat.value}
            </div>
            <div className="text-muted text-sm">{stat.label}</div>
            {stat.count !== undefined && stat.label !== 'Active Users' && (
              <div className="text-dim text-xs" style={{ marginTop: 4 }}>{stat.count} transactions</div>
            )}
            {stat.count !== undefined && stat.label === 'Active Users' && (
              <div className="text-dim text-xs" style={{ marginTop: 4 }}>{stat.count} total users</div>
            )}
          </Card>
        ))}
      </div>

      <div className="grid grid-2" style={{ marginBottom: 24 }}>
        <Card>
          <CardHeader title="Router Status" />
          {routerStatus?.error ? (
            <Alert variant="error">Disconnected: {routerStatus.error}</Alert>
          ) : routerStatus ? (
            <div style={{ display: 'grid', gap: 8, textAlign: 'center' }}>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--success)' }}>● Online</div>
              <div className="text-sm text-muted">{routerStatus.name || 'Unknown'}</div>
              <div className="text-sm text-muted">v{routerStatus.version || 'Unknown'}</div>
              <div className="text-xs text-dim">{routerStatus.platform || ''}</div>
            </div>
          ) : (
            <Alert variant="warning">Unknown status</Alert>
          )}
        </Card>

        <Card>
          <CardHeader title="Pending Payments" />
          <div style={{ textAlign: 'center', padding: 16 }}>
            <div style={{ fontSize: '3rem', fontWeight: 700, color: pendingPayments > 0 ? 'var(--warning)' : 'var(--success)' }}>
              {pendingPayments || 0}
            </div>
            <div className="text-muted">payments awaiting callback</div>
            {pendingPayments > 0 && (
              <Button variant="primary" size="sm" style={{ marginTop: 12 }} onClick={() => window.location.href = '/admin/payments?status=pending'}>
                View Pending
              </Button>
            )}
          </div>
        </Card>
      </div>

      <div className="grid grid-2">
        <Card>
          <CardHeader title="Top Packages" />
          {topPackages?.length ? (
            <Table
              columns={[
                { key: 'name', header: 'Package', render: (row) => <strong>{row.name}</strong> },
                { key: 'count', header: 'Sales' },
                { key: 'revenue', header: 'Revenue', render: (row) => formatCurrency(row.revenue) },
              ]}
              data={topPackages}
              emptyMessage="No sales yet"
            />
          ) : (
            <p className="text-center text-muted py-8">No sales data</p>
          )}
        </Card>

        <Card>
          <CardHeader title="Quick Actions" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <Button variant="secondary" onClick={() => window.location.href = '/admin/payments?status=pending'} disabled={pendingPayments === 0}>
              {pendingPayments > 0 ? `Review ${pendingPayments} Pending Payments` : 'No Pending Payments'}
            </Button>
            <Button variant="secondary" onClick={() => window.location.href = '/admin/users'}>
              Manage Live Users ({users?.active || 0} active)
            </Button>
            <Button variant="secondary" onClick={() => window.location.href = '/admin/packages'}>
              Manage Packages
            </Button>
            <Button variant="secondary" onClick={() => window.location.href = '/admin/vouchers/generate'}>
              Generate Vouchers
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}