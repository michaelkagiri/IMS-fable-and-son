import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { paymentApi } from '../../api/client';
import { usePolling } from '../../hooks';
import { Button, Card, Alert, Spinner, Badge } from '../../components/UI';
import { formatCurrency, formatDuration, formatDate } from '../../hooks';

export function PortalPending() {
  const location = useLocation();
  const navigate = useNavigate();
  const { customerRef } = location.state || {};

  const [payment, setPayment] = useState(null);
  const [error, setError] = useState(null);

  usePolling(async () => {
    if (!customerRef) return;
    try {
      const res = await paymentApi.status(customerRef);
      setPayment(res.payment);
      if (res.payment.status === 'completed' && res.payment.hotspotUser) {
        navigate('/success', { state: res.payment, replace: true });
      } else if (['failed', 'cancelled', 'timeout'].includes(res.payment.status)) {
        setError('Payment was not completed');
      }
    } catch {
      // Ignore
    }
  }, 3000, !!customerRef && !payment);

  if (!customerRef) {
    return (
      <div style={{ textAlign: 'center' }}>
        <Alert variant="error">No payment reference found.</Alert>
        <Button block onClick={() => navigate('/')}>Start Over</Button>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ textAlign: 'center' }}>
        <Alert variant="error">{error}</Alert>
        <Button block onClick={() => navigate('/')}>Start Over</Button>
      </div>
    );
  }

  return (
    <div style={{ textAlign: 'center' }}>
      <div className="card" style={{ marginBottom: 24, padding: 24 }}>
        <Spinner size={48} style={{ margin: '0 auto 16px' }} />
        <h2 style={{ marginBottom: 8 }}>Payment Being Processed</h2>
        <p className="text-muted">We're waiting for the payment confirmation from M-Pesa.</p>

        <div style={{ textAlign: left, marginTop: 24, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
          <div style={{ marginBottom: 8 }}><strong>Reference:</strong> <span className="font-mono text-primary">{customerRef}</span></div>
          {payment && (
            <>
              <div style={{ marginBottom: 8 }}><strong>Status:</strong> <Badge variant={payment.status === 'pending' ? 'warning' : payment.status === 'completed' ? 'success' : 'danger'}>{payment.status}</Badge></div>
              <div style={{ marginBottom: 8 }}><strong>Amount:</strong> {formatCurrency(payment.amount)}</div>
              <div style={{ marginBottom: 8 }}><strong>Phone:</strong> {payment.phoneNumber}</div>
              {payment.mpesaReceiptNumber && <div><strong>M-Pesa Receipt:</strong> <span className="font-mono">{payment.mpesaReceiptNumber}</span></div>}
            </>
          )}
        </div>
      </div>

      <p className="text-dim text-sm">
        This page will update automatically. Do not close this window.
      </p>
      <Button variant="ghost" block onClick={() => navigate('/')} style={{ marginTop: 16 }}>
        Cancel & Start Over
      </Button>
    </div>
  );
}