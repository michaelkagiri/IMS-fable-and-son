import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { packageApi } from '../../api/client';
import { useApi, useDebounce, usePolling } from '../../hooks';
import { formatCurrency, formatDuration } from '../../hooks';
import { Button, Input, Card, Badge, Alert, Spinner, LoadingState, ErrorState } from '../../components/UI';

export function PortalHome() {
  const navigate = useNavigate();
  const [selectedPackage, setSelectedPackage] = useState(null);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [paymentId, setPaymentId] = useState(null);
  const [customerRef, setCustomerRef] = useState(null);
  const [step, setStep] = useState('select');
  const [pollingKey, setPollingKey] = useState(0);

  const { data: packages, error, loading, refetch } = useApi(
    () => packageApi.listPublic({ active: true }),
    []
  );

  const debouncedPhone = useDebounce(phoneNumber, 500);

  // Poll payment status
  usePolling(async () => {
    if (!customerRef) return;
    try {
      const res = await paymentApi.status(customerRef);
      if (res.payment.status === 'completed') {
        if (res.payment.hotspotUser) {
          // Auto-login
          await autoLogin(res.payment.hotspotUser.username, res.payment.hotspotUser.password);
        } else if (res.payment.voucher) {
          // Voucher was used
          navigate('/success', { state: { voucher: res.payment.voucher } });
        } else {
          // Show reference for manual connection
          navigate('/pending', { state: { customerRef } });
        }
      } else if (['failed', 'cancelled', 'timeout'].includes(res.payment.status)) {
        setStep('failed');
        setCustomerRef(null);
      }
    } catch {
      // Ignore polling errors
    }
  }, 3000, step === 'paying' && !!customerRef);

  const handlePackageSelect = (pkg) => {
    setSelectedPackage(pkg);
    setStep('phone');
  };

  const handlePhoneSubmit = async (e) => {
    e.preventDefault();
    if (!debouncedPhone || !selectedPackage) return;

    setStep('paying');
    try {
      const res = await packageApi.initiate({
        packageId: selectedPackage._id,
        phoneNumber: debouncedPhone,
      });
      setPaymentId(res.payment.id);
      setCustomerRef(res.payment.customerRef);
    } catch (err) {
      setStep('failed');
    }
  };

  const autoLogin = async (username, password) => {
    try {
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
    } catch {
      navigate('/success', { state: { username, password, customerRef } });
    }
  };

  const handleVoucherLogin = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const code = formData.get('code').toString().toUpperCase().trim();
    if (!code) return;

    try {
      const res = await packageApi.voucherLogin({ code });
      await autoLogin(res.username, res.password);
    } catch (err) {
      alert(err.message || 'Invalid voucher');
    }
  };

  const renderPackages = () => {
    if (loading) return <LoadingState />;
    if (error) return <ErrorState message={error} onRetry={refetch} />;
    if (!packages?.packages?.length) return <p className="text-center text-muted py-8">No packages available</p>;

    return (
      <div className="grid grid-2" style={{ marginBottom: 24 }}>
        {packages.packages.map(pkg => (
          <button
            key={pkg._id}
            onClick={() => handlePackageSelect(pkg)}
            className={`card ${selectedPackage?._id === pkg._id ? 'ring-2' : ''}`}
            style={{
              border: selectedPackage?._id === pkg._id ? '2px solid var(--primary)' : '1px solid var(--border)',
              textAlign: 'left',
              padding: 16,
              cursor: 'pointer',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: '1.125rem' }}>{pkg.name}</div>
                {pkg.label && <Badge variant="info" style={{ marginTop: 4, fontSize: '0.625rem' }}>{pkg.label}</Badge>}
              </div>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--primary)' }}>
                {formatCurrency(pkg.price)}
              </div>
            </div>
            {pkg.description && <p className="text-muted text-sm" style={{ marginBottom: 12 }}>{pkg.description}</p>}
            <div style={{ display: 'flex', gap: 12, fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              <span>⏱ {formatDuration(pkg.durationMinutes)}</span>
              <span>📶 {pkg.speedProfile}</span>
              {pkg.dataLimitMB && <span>💾 {pkg.dataLimitMB} MB</span>}
            </div>
          </button>
        ))}
      </div>
    );
  };

  if (step === 'select') {
    return (
      <div>
        <h2 style={{ marginBottom: 8, textAlign: 'center' }}>Choose a Plan</h2>
        <p className="text-center text-muted" style={{ marginBottom: 24 }}>Select a package to get started</p>
        {renderPackages()}
        <div style={{ marginTop: 24, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
          <h3 style={{ marginBottom: 12, textAlign: 'center' }}>Have a Voucher?</h3>
          <form onSubmit={handleVoucherLogin} style={{ display: 'flex', gap: 8 }}>
            <Input
              name="code"
              placeholder="Enter voucher code"
              style={{ flex: 1 }}
              autoComplete="off"
              inputMode="text"
            />
            <Button type="submit" variant="secondary">Connect</Button>
          </form>
        </div>
      </div>
    );
  }

  if (step === 'phone') {
    return (
      <div>
        <div className="card" style={{ marginBottom: 16, padding: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontWeight: 600 }}>{selectedPackage.name}</div>
              <div className="text-muted text-sm">{formatDuration(selectedPackage.durationMinutes)} • {selectedPackage.speedProfile}</div>
            </div>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--primary)' }}>
              {formatCurrency(selectedPackage.price)}
            </div>
          </div>
        </div>
        <form onSubmit={handlePhoneSubmit}>
          <Input
            label="Phone Number"
            type="tel"
            placeholder="07XXXXXXXX"
            value={phoneNumber}
            onChange={e => setPhoneNumber(e.target.value)}
            required
            autoComplete="tel"
            inputMode="tel"
          />
          <Button type="submit" block size="lg" disabled={!phoneNumber || phoneNumber.length < 10}>
            Pay {formatCurrency(selectedPackage.price)} via M-Pesa
          </Button>
        </form>
        <Button variant="ghost" block onClick={() => setStep('select')} style={{ marginTop: 12 }}>
          ← Back to packages
        </Button>
      </div>
    );
  }

  if (step === 'paying') {
    return (
      <div style={{ textAlign: 'center' }}>
        <div className="card" style={{ marginBottom: 24, padding: 24 }}>
          <Spinner size={48} style={{ margin: '0 auto 16px' }} />
          <h3 style={{ marginBottom: 8 }}>Waiting for Payment</h3>
          <p className="text-muted">Enter your M-Pesa PIN on your phone to complete payment</p>
          <div className="text-sm text-muted" style={{ marginTop: 16 }}>
            Reference: <span className="font-mono text-primary">{customerRef}</span>
          </div>
        </div>
        <p className="text-dim text-sm">
          This page will automatically continue once payment is confirmed.
          <br />
          Do not close or refresh this page.
        </p>
      </div>
    );
  }

  if (step === 'failed') {
    return (
      <div style={{ textAlign: 'center' }}>
        <div className="alert alert-error" style={{ marginBottom: 24 }}>
          Payment failed or was cancelled. Please try again.
        </div>
        <Button block onClick={() => { setStep('select'); setSelectedPackage(null); setPhoneNumber(''); }}>
          Try Another Package
        </Button>
      </div>
    );
  }

  return null;
}