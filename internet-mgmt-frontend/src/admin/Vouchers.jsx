import { useState } from 'react';
import { api } from '../api.js';
import { Button, Empty, Field, Notice, PageHeader, Pagination, Spinner } from '../components/ui.jsx';
import { formatDateTime, formatDuration, formatKes } from '../lib/format.js';
import { useLoad } from '../lib/hooks.js';

function download(filename, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
}

export default function Vouchers() {
  const packages = useLoad(() => api.adminPackages());
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const list = useLoad(() => api.vouchers({ page, status, limit: 25 }), [page, status]);

  const [packageId, setPackageId] = useState('');
  const [count, setCount] = useState('10');
  const [prefix, setPrefix] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);
  const [actionError, setActionError] = useState('');

  async function generate(e) {
    e.preventDefault();
    setError('');
    setResult(null);
    setBusy(true);
    try {
      const res = await api.createVouchers({ packageId, count: Number(count), prefix: prefix.toUpperCase() });
      setResult(res);
      setPage(1);
      list.reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function copyCodes() {
    try {
      await navigator.clipboard.writeText(result.created.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Copy was blocked by the browser. Use Download CSV instead.');
    }
  }

  async function revoke(v) {
    if (!window.confirm(`Revoke ${v.code}? It will stop working immediately.`)) return;
    setActionError('');
    try {
      await api.revokeVoucher(v._id);
      list.reload();
    } catch (err) {
      setActionError(err.message);
    }
  }

  const pkgs = packages.data || [];

  return (
    <>
      <PageHeader title="Vouchers" />

      <form className="panel" onSubmit={generate}>
        <h2>Generate vouchers</h2>
        <div className="form-grid">
          <Field label="Package">
            <select value={packageId} onChange={(e) => setPackageId(e.target.value)} required>
              <option value="" disabled>Choose a package</option>
              {pkgs.map((p) => <option key={p._id} value={p._id}>{p.name} ({formatKes(p.priceKes)})</option>)}
            </select>
          </Field>
          <Field label="How many" hint="Up to 200 at a time.">
            <input type="number" min="1" max="200" step="1" value={count} onChange={(e) => setCount(e.target.value)} required inputMode="numeric" />
          </Field>
          <Field label="Code prefix" hint="Optional, up to 4 letters or digits.">
            <input value={prefix} onChange={(e) => setPrefix(e.target.value.toUpperCase())} maxLength={4} pattern="[A-Z0-9]{0,4}" />
          </Field>
        </div>
        <Notice>{error}</Notice>
        <div><Button type="submit" variant="primary" loading={busy} disabled={!packageId}>Generate vouchers</Button></div>

        {result && (
          <div className="stack">
            <Notice kind={result.failed ? 'error' : 'success'}>
              {result.created.length} created{result.failed ? `, ${result.failed} failed${result.errors?.[0] ? `: ${result.errors[0]}` : ''}` : ''}.
            </Notice>
            {result.created.length > 0 && (
              <>
                <ul className="codes">{result.created.map((c) => <li key={c}>{c}</li>)}</ul>
                <div className="row">
                  <Button type="button" size="sm" onClick={copyCodes}>{copied ? 'Copied' : 'Copy codes'}</Button>
                  <Button type="button" size="sm" onClick={() => download(`vouchers-${result.batch}.csv`, `code\n${result.created.join('\n')}\n`)}>Download CSV</Button>
                </div>
              </>
            )}
          </div>
        )}
      </form>

      <section className="section">
        <div className="page-head" style={{ marginBottom: 0 }}>
          <h2>All vouchers</h2>
          <select aria-label="Voucher status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} style={{ width: 'auto' }}>
            <option value="">Any status</option>
            <option value="active">Active</option>
            <option value="revoked">Revoked</option>
          </select>
        </div>

        {list.loading && !list.data && <div className="loading"><Spinner /></div>}
        <Notice>{list.error?.message || actionError}</Notice>
        {list.data && list.data.items.length === 0 && <Empty title="No vouchers yet">Generate a batch above and hand the codes to customers.</Empty>}

        {list.data?.items.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Code</th><th>Package</th><th>Batch</th><th>Created</th><th>Status</th><th /></tr></thead>
              <tbody>
                {list.data.items.map((v) => (
                  <tr key={v._id}>
                    <td><strong>{v.code}</strong></td>
                    <td>{v.package?.name || <span className="muted">Deleted</span>}</td>
                    <td>{v.batch}</td>
                    <td>{formatDateTime(v.createdAt)}</td>
                    <td><span className={`badge ${v.status === 'active' ? 'badge-ok' : 'badge-muted'}`}>{v.status === 'active' ? 'Active' : 'Revoked'}</span></td>
                    <td>
                      <div className="actions">
                        {v.status === 'active' && <Button size="sm" variant="danger" onClick={() => revoke(v)}>Revoke</Button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {list.data && <Pagination page={list.data.page} pages={list.data.pages} total={list.data.total} onPage={setPage} />}
      </section>
    </>
  );
}
