import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { api } from '../api.js';
import { Button, Empty, Notice, PageHeader, Pagination, Spinner, StatusBadge } from '../components/ui.jsx';
import { formatDateTime, formatKes, formatPhone, timeLeft } from '../lib/format.js';
import { useDebounced, useLoad } from '../lib/hooks.js';

export default function Payments() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || '';
  const accessStatus = params.get('accessStatus') || '';
  const q = params.get('q') || '';
  const page = Number(params.get('page')) || 1;

  const [search, setSearch] = useState(q);
  const debounced = useDebounced(search);
  const [actionError, setActionError] = useState('');
  const [retrying, setRetrying] = useState('');

  const update = (changes) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries({ page: undefined, ...changes })) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };

  useEffect(() => {
    if (debounced !== q) update({ q: debounced.trim() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const { data, error, loading, reload } = useLoad(
    () => api.payments({ status, accessStatus, q, page, limit: 25 }),
    [status, accessStatus, q, page],
    { interval: 20_000 },
  );

  async function retry(p) {
    setActionError('');
    setRetrying(p._id);
    try {
      await api.activatePayment(p._id);
      reload();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setRetrying('');
    }
  }

  return (
    <>
      <PageHeader title="Payments">
        <Button size="sm" onClick={reload}>Refresh</Button>
      </PageHeader>

      <div className="toolbar">
        <input className="grow" type="search" aria-label="Search payments" placeholder="Phone, M-Pesa receipt or reference" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Payment status" value={status} onChange={(e) => update({ status: e.target.value })}>
          <option value="">Any payment status</option>
          <option value="paid">Paid</option>
          <option value="pending">Waiting</option>
          <option value="failed">Failed</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <select aria-label="Access status" value={accessStatus} onChange={(e) => update({ accessStatus: e.target.value })}>
          <option value="">Any access status</option>
          <option value="active">Active</option>
          <option value="expired">Ended</option>
          <option value="failed">Not connected</option>
          <option value="none">Not started</option>
        </select>
      </div>

      {loading && !data && <div className="loading"><Spinner /></div>}
      <Notice>{error?.message || actionError}</Notice>

      {data && data.items.length === 0 && <Empty title="No payments found">Try a different search or clear the filters.</Empty>}

      {data?.items.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>When</th><th>Phone</th><th>Package</th><th className="num">Amount</th><th>Payment</th><th>Access</th><th>Receipt</th><th /></tr>
            </thead>
            <tbody>
              {data.items.map((p) => (
                <tr key={p._id}>
                  <td>{formatDateTime(p.createdAt)}<span className="sub">Ref {p.ref.slice(0, 8).toUpperCase()}</span></td>
                  <td>{formatPhone(p.phone)}</td>
                  <td>{p.packageSnapshot?.name}</td>
                  <td className="num">{formatKes(p.amount)}</td>
                  <td>
                    <StatusBadge type="payment" value={p.status} />
                    {p.status !== 'paid' && p.status !== 'pending' && p.resultDesc && <span className="sub">{p.resultDesc}</span>}
                  </td>
                  <td>
                    <StatusBadge type="access" value={p.accessStatus} />
                    {p.accessStatus === 'active' && <span className="sub">{timeLeft(p.expiresAt)}</span>}
                    {p.accessStatus === 'failed' && p.activationError && <span className="sub">{p.activationError}</span>}
                  </td>
                  <td>{p.mpesaReceipt || <span className="muted">None</span>}</td>
                  <td>
                    {p.status === 'paid' && (p.accessStatus === 'failed' || p.accessStatus === 'none') && (
                      <div className="actions">
                        <Button size="sm" variant="primary" loading={retrying === p._id} onClick={() => retry(p)}>Connect user</Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={(n) => update({ page: n > 1 ? String(n) : '' })} />}
    </>
  );
}
