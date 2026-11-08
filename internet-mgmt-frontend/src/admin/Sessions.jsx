import { useState } from 'react';
import { api } from '../api.js';
import { Button, Empty, Notice, PageHeader, Spinner } from '../components/ui.jsx';
import { formatBytes } from '../lib/format.js';
import { useLoad } from '../lib/hooks.js';

export default function Sessions() {
  const { data, error, loading, reload } = useLoad(() => api.sessions(), [], { interval: 15_000 });
  const [busy, setBusy] = useState('');
  const [actionError, setActionError] = useState('');

  async function act(session, remove) {
    const message = remove
      ? `Remove ${session.username}? They are disconnected and the account is deleted, so they cannot log in again.`
      : `Disconnect ${session.username}? They can log back in if they still have time left.`;
    if (!window.confirm(message)) return;
    setActionError('');
    setBusy(session.username);
    try {
      await api.disconnect({ username: session.username, remove });
      reload();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy('');
    }
  }

  return (
    <>
      <PageHeader title="Live users">
        <Button size="sm" onClick={reload}>Refresh</Button>
      </PageHeader>
      <p className="muted" style={{ marginBottom: 16 }}>Devices connected to the hotspot right now. Updates every 15 seconds.</p>

      {loading && !data && <div className="loading"><Spinner /></div>}
      <Notice>{error?.message || actionError}</Notice>

      {data && data.length === 0 && <Empty title="Nobody is online">Connected devices will appear here.</Empty>}

      {data?.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>User</th><th>IP address</th><th>Device (MAC)</th><th>Online for</th><th className="num">Downloaded</th><th className="num">Uploaded</th><th /></tr>
            </thead>
            <tbody>
              {data.map((s) => (
                <tr key={`${s.username}-${s.mac}`}>
                  <td>{s.username}</td>
                  <td>{s.address}</td>
                  <td>{s.mac}</td>
                  <td>{s.uptime}</td>
                  {/* Router counters are from the router's side: "in" is data the user uploaded */}
                  <td className="num">{formatBytes(s.bytesOut)}</td>
                  <td className="num">{formatBytes(s.bytesIn)}</td>
                  <td>
                    <div className="actions">
                      <Button size="sm" loading={busy === s.username} onClick={() => act(s, false)}>Disconnect</Button>
                      <Button size="sm" variant="danger" disabled={busy === s.username} onClick={() => act(s, true)}>Remove</Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
