import { useState } from 'react';
import { api } from '../api.js';
import { Button, Empty, Field, Modal, Notice, PageHeader, Spinner } from '../components/ui.jsx';
import { formatData, formatDuration, formatKes } from '../lib/format.js';
import { useLoad } from '../lib/hooks.js';

const DURATION_UNITS = { minutes: 1, hours: 60, days: 1440 };
const DATA_UNITS = { MB: 1, GB: 1024 };

function toForm(pkg) {
  if (!pkg) {
    return { name: '', description: '', priceKes: '', durationValue: '1', durationUnit: 'hours', dataValue: '', dataUnit: 'GB', mikrotikProfile: '', sortOrder: '0', active: true };
  }
  const m = pkg.durationMinutes;
  const durationUnit = m % 1440 === 0 ? 'days' : m % 60 === 0 ? 'hours' : 'minutes';
  const dataUnit = pkg.dataLimitMb && pkg.dataLimitMb % 1024 === 0 ? 'GB' : 'MB';
  return {
    name: pkg.name,
    description: pkg.description || '',
    priceKes: String(pkg.priceKes),
    durationValue: String(m / DURATION_UNITS[durationUnit]),
    durationUnit,
    dataValue: pkg.dataLimitMb ? String(pkg.dataLimitMb / DATA_UNITS[dataUnit]) : '',
    dataUnit,
    mikrotikProfile: pkg.mikrotikProfile || '',
    sortOrder: String(pkg.sortOrder ?? 0),
    active: pkg.active,
  };
}

function toPayload(f) {
  return {
    name: f.name.trim(),
    description: f.description.trim() || undefined,
    priceKes: Number(f.priceKes),
    durationMinutes: Math.round(Number(f.durationValue) * DURATION_UNITS[f.durationUnit]),
    dataLimitMb: f.dataValue ? Math.round(Number(f.dataValue) * DATA_UNITS[f.dataUnit]) : null,
    mikrotikProfile: f.mikrotikProfile.trim() || null,
    sortOrder: Number(f.sortOrder) || 0,
    active: f.active,
  };
}

function PackageForm({ pkg, onSaved, onCancel }) {
  const [f, setF] = useState(() => toForm(pkg));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setF((prev) => ({ ...prev, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const payload = toPayload(f);
      if (pkg) await api.updatePackage(pkg._id, payload);
      else await api.createPackage(payload);
      onSaved();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      <Field label="Name"><input value={f.name} onChange={set('name')} required maxLength={80} placeholder="1 Day" /></Field>
      <Field label="Description" hint="Shown under the name on the portal. Optional."><input value={f.description} onChange={set('description')} maxLength={300} /></Field>
      <div className="form-grid">
        <Field label="Price (KES)"><input type="number" min="1" step="1" value={f.priceKes} onChange={set('priceKes')} required inputMode="numeric" /></Field>
        <Field label="Time allowed">
          <div className="input-group">
            <input type="number" min="1" step="any" value={f.durationValue} onChange={set('durationValue')} required />
            <select value={f.durationUnit} onChange={set('durationUnit')} aria-label="Time unit">
              {Object.keys(DURATION_UNITS).map((u) => <option key={u}>{u}</option>)}
            </select>
          </div>
        </Field>
      </div>
      <Field label="Data limit" hint="Leave empty for unlimited data.">
        <div className="input-group">
          <input type="number" min="1" step="any" value={f.dataValue} onChange={set('dataValue')} />
          <select value={f.dataUnit} onChange={set('dataUnit')} aria-label="Data unit">
            {Object.keys(DATA_UNITS).map((u) => <option key={u}>{u}</option>)}
          </select>
        </div>
      </Field>
      <div className="form-grid">
        <Field label="Router speed profile" hint="Must match a hotspot user profile on the router. Empty uses the default.">
          <input value={f.mikrotikProfile} onChange={set('mikrotikProfile')} placeholder="5mbps" />
        </Field>
        <Field label="Sort order" hint="Lower numbers show first."><input type="number" step="1" value={f.sortOrder} onChange={set('sortOrder')} /></Field>
      </div>
      <label className="check"><input type="checkbox" checked={f.active} onChange={set('active')} /> Show on the portal</label>
      <Notice>{error}</Notice>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <Button type="button" onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary" loading={busy}>{pkg ? 'Save changes' : 'Create package'}</Button>
      </div>
    </form>
  );
}

export default function Packages() {
  const { data, error, loading, reload } = useLoad(() => api.adminPackages());
  const [editing, setEditing] = useState(null); // null | 'new' | package
  const [actionError, setActionError] = useState('');

  const saved = () => {
    setEditing(null);
    reload();
  };

  async function toggle(pkg) {
    setActionError('');
    try {
      await api.updatePackage(pkg._id, { active: !pkg.active });
      reload();
    } catch (err) {
      setActionError(err.message);
    }
  }

  async function remove(pkg) {
    if (!window.confirm(`Delete "${pkg.name}"? This cannot be undone.`)) return;
    setActionError('');
    try {
      await api.deletePackage(pkg._id);
      reload();
    } catch (err) {
      setActionError(err.message);
    }
  }

  return (
    <>
      <PageHeader title="Packages">
        <Button variant="primary" onClick={() => setEditing('new')}>New package</Button>
      </PageHeader>

      {loading && !data && <div className="loading"><Spinner /></div>}
      <Notice>{error?.message || actionError}</Notice>

      {data && data.length === 0 && <Empty title="No packages yet">Create your first package so customers have something to buy.</Empty>}

      {data?.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Package</th><th className="num">Price</th><th>Time</th><th>Data</th><th>Speed profile</th><th>Portal</th><th /></tr>
            </thead>
            <tbody>
              {data.map((p) => (
                <tr key={p._id}>
                  <td>{p.name}{p.description && <span className="sub">{p.description}</span>}</td>
                  <td className="num">{formatKes(p.priceKes)}</td>
                  <td>{formatDuration(p.durationMinutes)}</td>
                  <td>{formatData(p.dataLimitMb).replace(' data', '')}</td>
                  <td>{p.mikrotikProfile || <span className="muted">Default</span>}</td>
                  <td><span className={`badge ${p.active ? 'badge-ok' : 'badge-muted'}`}>{p.active ? 'Visible' : 'Hidden'}</span></td>
                  <td>
                    <div className="actions">
                      <Button size="sm" onClick={() => setEditing(p)}>Edit</Button>
                      <Button size="sm" onClick={() => toggle(p)}>{p.active ? 'Hide' : 'Show'}</Button>
                      <Button size="sm" variant="danger" onClick={() => remove(p)}>Delete</Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'New package' : 'Edit package'}>
        {editing !== null && <PackageForm pkg={editing === 'new' ? null : editing} onSaved={saved} onCancel={() => setEditing(null)} />}
      </Modal>
    </>
  );
}
