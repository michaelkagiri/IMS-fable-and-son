import { Link } from 'react-router';
import { api } from '../api.js';
import { Button, Empty, Notice, PageHeader, Spinner } from '../components/ui.jsx';
import { formatKes } from '../lib/format.js';
import { useLoad } from '../lib/hooks.js';

export default function Dashboard() {
  const stats = useLoad(() => api.stats(), [], { interval: 30_000 });
  const router = useLoad(() => api.routerStatus(), [], { interval: 60_000 });
  const s = stats.data;

  const sales = (n) => `${n} ${n === 1 ? 'sale' : 'sales'}`;
  const maxRevenue = Math.max(1, ...(s?.topPackages || []).map((p) => p.revenue));

  return (
    <>
      <PageHeader title="Overview">
        <Button size="sm" onClick={() => { stats.reload(); router.reload(); }}>Refresh</Button>
      </PageHeader>

      {stats.loading && !s && <div className="loading"><Spinner /></div>}
      {stats.error && <Notice>{stats.error.message}</Notice>}

      {s && (
        <>
          <div className="stat-row">
            {[['Today', s.revenue.today], ['Last 7 days', s.revenue.last7Days], ['Last 30 days', s.revenue.last30Days]].map(([label, r]) => (
              <div className="stat" key={label}>
                <span className="stat-note">{label}</span>
                <span className="stat-value">{formatKes(r.total)}</span>
                <span className="stat-note">{sales(r.count)}</span>
              </div>
            ))}
          </div>

          <div className="stat-row section">
            <Link className="stat stat-link" to="/admin/sessions">
              <span className="stat-note">Online now</span>
              <span className="stat-value">{s.activeAccess}</span>
              <span className="stat-note">paid sessions still running</span>
            </Link>
            <Link className="stat stat-link" to="/admin/payments?status=pending">
              <span className="stat-note">Waiting for payment</span>
              <span className="stat-value">{s.pending}</span>
              <span className="stat-note">M-Pesa prompts not answered yet</span>
            </Link>
            <Link className="stat stat-link" to="/admin/payments?status=paid&accessStatus=failed">
              <span className="stat-note">Paid but not connected</span>
              <span className="stat-value" style={s.failedActivations ? { color: 'var(--bad)' } : undefined}>{s.failedActivations}</span>
              <span className="stat-note">{s.failedActivations ? 'retry these from Payments' : 'nothing to fix'}</span>
            </Link>
          </div>

          <section className="section">
            <h2>Best sellers, last 30 days</h2>
            {s.topPackages.length === 0 ? (
              <Empty title="No sales yet">Paid packages will show up here.</Empty>
            ) : (
              <div className="bars">
                {s.topPackages.map((p) => (
                  <div className="bar-row" key={p.name}>
                    <div className="bar-head">
                      <span>{p.name}</span>
                      <span className="muted">{formatKes(p.revenue)} from {sales(p.sales)}</span>
                    </div>
                    <div className="bar-track"><i style={{ width: `${(p.revenue / maxRevenue) * 100}%` }} /></div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <section className="section">
        <h2>Router</h2>
        {router.loading && !router.data && <div className="loading"><Spinner /></div>}
        {router.error && <Notice>{router.error.message}</Notice>}
        {router.data && (
          <dl className="kv">
            <div><dt>Name</dt><dd>{router.data.identity || 'Unknown'}</dd></div>
            <div><dt>RouterOS</dt><dd>{router.data.version || 'Unknown'}</dd></div>
            <div><dt>Uptime</dt><dd>{router.data.uptime || 'Unknown'}</dd></div>
            <div><dt>CPU load</dt><dd>{router.data.cpuLoad != null ? `${router.data.cpuLoad}%` : 'Unknown'}</dd></div>
          </dl>
        )}
      </section>
    </>
  );
}
