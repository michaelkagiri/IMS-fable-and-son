import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button, Card, Badge, Alert, Spinner } from '../../components/UI';
import { formatCurrency, formatDuration, formatDate } from '../../hooks';

export function PortalSuccess() {
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state || {};

  const { username, password, customerRef, voucher } = state;
  const [autoLoginDone, setAutoLoginDone] = useState(false);

  useEffect(() => {
    if (username && password && !autoLoginDone) {
      // Auto-submit to router login
      const routerUrl = import.meta.env.VITE_ROUTER_LOGIN_URL || 'http://10.10.0.1/login';
      const form = document.createElement('form');
      form.method = 'POST';
      form.action = routerUrl;
      form.target = '_self';

      const userInput = document.createElement('input');
      userInput.name = 'username';
      userInput.value = username;
      form.appendChild(userInput);

      const passInput = document.createElement('input');
      passInput.name = 'password';
      passInput.value = password;
      form.appendChild(passInput);

      document.body.appendChild(form);
      form.submit();
      setAutoLoginDone(true);
    }
  }, [username, password, autoLoginDone]);

  if (voucher) {
    return (
      <div style={{ textAlign: 'center' }}>
        <div className="card" style={{ marginBottom: 24, padding: 24 }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>🎉</div>
          <h2 style={{ marginBottom: 8 }}>Connected Successfully!</h2>
          <p className="text-muted" style={{ marginBottom: 16 }}>
            Your voucher has been redeemed and you're now connected.
          </p>
          <div style={{ textAlign: left, display: 'inline-block' }}>
            <div style={{ marginBottom: 8 }}><strong>Package:</strong> {voucher.package?.name}</div>
            <div style={{ marginBottom: 8 }}><strong>Duration:</strong> {formatDuration(voucher.package?.durationMinutes)}</div>
            <div style={{ marginBottom: 8 }}><strong>Speed:</strong> {voucher.package?.speedProfile}</div>
            <div><strong>Expires:</strong> {voucher.expiresAt ? formatDate(voucher.expiresAt) : 'N/A'}</div>
          </div>
        </div>
        <Button block onClick={() => navigate('/')}>Done</Button>
      </div>
    );
  }

  if (username && password) {
    return (
      <div style={{ textAlign: 'center' }}>
        <div className="card" style={{ marginBottom: 24, padding: 24 }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>✅</div>
          <h2 style={{ marginBottom: 8 }}>Payment Successful!</h2>
          <p className="text-muted" style={{ marginBottom: 16 }}>
            Your credentials have been created. Logging you in...
          </p>
          <div style={{ textAlign: left, display: 'inline-block', background: 'var(--bg)', padding: 16, borderRadius: 8, border: '1px solid var(--border)' }}>
            <div style={{ marginBottom: 8 }}><strong>Username:</strong> <span className="font-mono">{username}</span></div>
            <div style={{ marginBottom: 8 }}><strong>Password:</strong> <span className="font-mono">{password}</span></div>
            <div><strong>Reference:</strong> <span className="font-mono text-primary">{customerRef}</span></div>
          </div>
        </div>
        {autoLoginDone ? (
          <p className="text-muted">If you're not redirected, <a href="http://10.10.0.1/login" target="_blank" rel="noopener">click here</a> to login manually.</p>
        ) : (
          <Spinner size={32} style={{ margin: '16px auto' }} />
        )}
      </div>
    );
  }

  if (customerRef) {
    return (
      <div style={{ textAlign: 'center' }}>
        <div className="alert alert-warning" style={{ marginBottom: 24 }}>
          <strong>Payment received</strong> but we couldn't automatically connect you to the router.
        </div>
        <div className="card" style={{ marginBottom: 24, textAlign: left }}>
          <h3 style={{ marginBottom: 12 }}>Your Reference</h3>
          <div className="font-mono text-lg text-primary" style={{ textAlign: 'center', letterSpacing: '0.1em', padding: 12, background: 'var(--bg)', borderRadius: 8, border: '1px solid var(--border)' }}>
            {customerRef}
          </div>
          <p className="text-sm text-muted" style={{ marginTop: 12, textAlign: 'center' }}>
            Show this code to staff for manual connection.
          </p>
        </div>
        <Button block onClick={() => navigate('/')}>Back to Home</Button>
      </div>
    );
  }

  return (
    <div style={{ textAlign: 'center' }}>
      <Alert variant="error">Invalid state. Please start over.</Alert>
      <Button block onClick={() => navigate('/')}>Start Over</Button>
    </div>
  );
}