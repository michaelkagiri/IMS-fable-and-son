import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { api } from '../api.js';
import { Button, Notice, Spinner } from '../components/ui.jsx';
import { formatData, formatDuration, formatKes } from '../lib/format.js';
import { useLoad } from '../lib/hooks.js';

const NETWORK_NAME = import.meta.env.VITE_NETWORK_NAME || 'WiFi';
const REF_KEY = 'imsPendingRef';
const PHONE_KEY = 'imsPhone';
const POLL_MS = 3000;
const POLL_LIMIT_MS = 2 * 60_000;

const store = {
  get(area, key) {
    try {
      return window[area].getItem(key);
    } catch {
      return null;
    }
  },
  set(area, key, value) {
    try {
      window[area].setItem(key, value);
    } catch {
      /* storage blocked */
    }
  },
  remove(area, key) {
    try {
      window[area].removeItem(key);
    } catch {
      /* storage blocked */
    }
  },
};

const isHttpUrl = (s) => {
  try {
    return ['http:', 'https:'].includes(new URL(s).protocol);
  } catch {
    return false;
  }
};

// Hidden form that logs the device in on the MikroTik hotspot.
function HotspotLogin({ formRef, loginUrl, username, password, dst }) {
  if (!loginUrl) return null;
  return (
    <form ref={formRef} action={loginUrl} method="post" hidden>
      <input name="username" value={username} readOnly />
      <input name="password" value={password} readOnly />
      <input name="dst" value={dst} readOnly />
      <input name="popup" value="true" readOnly />
    </form>
  );
}

function Steps({ status }) {
  const paid = status?.status === 'paid';
  const items = [
    ['Prompt sent to your phone', 'done'],
    ['Enter your M-Pesa PIN', paid ? 'done' : 'current'],
    ['Turning on your internet', paid ? 'current' : 'todo'],
  ];
  return (
    <ol className="steps" aria-live="polite">
      {items.map(([label, state]) => (
        <li key={label} className={`step is-${state}`}>
          <span className="step-mark">{state === 'done' ? '\u2713' : state === 'current' ? <Spinner small /> : ''}</span>
          {label}
        </li>
      ))}
    </ol>
  );
}

export default function Portal() {
  const [params] = useSearchParams();
  const mac = params.get('mac') || undefined;
  const loginUrl = isHttpUrl(params.get('login')) ? params.get('login') : null;
  const dst = params.get('dst') || '';

  const { data: packages, error: loadError, loading } = useLoad(() => api.packages());
  const [selected, setSelected] = useState('');
  const [phone, setPhone] = useState(() => store.get('localStorage', PHONE_KEY) || '');
  const [voucher, setVoucher] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [voucherError, setVoucherError] = useState('');

  const [ref, setRef] = useState(() => store.get('sessionStorage', REF_KEY));
  const [view, setView] = useState(ref ? 'waiting' : 'choose'); // choose | waiting | done | failed | slow | stuck
  const [status, setStatus] = useState(null);
  const loginForm = useRef(null);

  const plan = packages?.find((p) => p._id === selected);
  const longest = Math.max(1, ...(packages || []).map((p) => p.durationMinutes));
  const barWidth = (p) => Math.max(6, Math.round((Math.log(1 + p.durationMinutes) / Math.log(1 + longest)) * 100));

  const reset = () => {
    store.remove('sessionStorage', REF_KEY);
    setRef(null);
    setStatus(null);
    setError('');
    setView('choose');
  };

  // Poll the payment until it settles
  useEffect(() => {
    if (view !== 'waiting' || !ref) return undefined;
    let stopped = false;
    const started = Date.now();

    const poll = async () => {
      try {
        const s = await api.paymentStatus(ref);
        if (stopped) return;
        setStatus(s);
        if (s.status === 'paid' && s.accessStatus === 'active') {
          store.remove('sessionStorage', REF_KEY);
          setView('done');
        } else if (s.status === 'paid' && s.accessStatus === 'failed') {
          setView('stuck');
        } else if (s.status === 'failed' || s.status === 'cancelled') {
          store.remove('sessionStorage', REF_KEY);
          setView('failed');
        } else if (Date.now() - started > POLL_LIMIT_MS) {
          setView('slow');
        }
      } catch (err) {
        if (!stopped && err.status === 404) reset();
        // network blips are common on captive portals: keep polling
      }
    };

    poll();
    const timer = setInterval(poll, POLL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, ref]);

  // Log in automatically once access is active
  useEffect(() => {
    if (view !== 'done' || !loginUrl) return undefined;
    const t = setTimeout(() => loginForm.current?.submit(), 1200);
    return () => clearTimeout(t);
  }, [view, loginUrl]);

  async function pay(e) {
    e.preventDefault();
    if (!plan) return;
    setError('');
    setSubmitting(true);
    try {
      const res = await api.checkout({ packageId: plan._id, phone, mac });
      store.set('localStorage', PHONE_KEY, phone);
      store.set('sessionStorage', REF_KEY, res.ref);
      setRef(res.ref);
      setStatus(null);
      setView('waiting');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  function connectWithVoucher(e) {
    e.preventDefault();
    setVoucherError('');
    const code = voucher.trim().toUpperCase();
    if (!code) return;
    if (!loginUrl) {
      setVoucherError('Open this page from the WiFi login screen to use a voucher.');
      return;
    }
    // Vouchers use the code as both username and password
    const form = loginForm.current;
    form.elements.username.value = code;
    form.elements.password.value = code;
    form.submit();
  }

  const creds = status?.credentials;

  return (
    <main className="portal">
      <div className="portal-inner">
        <span className="portal-brand">{NETWORK_NAME}</span>

        {view === 'choose' && (
          <>
            <header className="portal-head">
              <h1>Get online</h1>
              <p>Pick how long you need, pay with M-Pesa, and you're connected.</p>
            </header>

            {loading && !packages && <div className="loading"><Spinner /></div>}
            {loadError && <Notice>{loadError.message}</Notice>}
            {packages && !packages.length && <Notice kind="info">No plans are available right now. Please ask the staff for help.</Notice>}

            {packages?.length > 0 && (
              <form className="stack" onSubmit={pay}>
                <fieldset className="plans" disabled={submitting}>
                  <legend className="sr-only">Choose a plan</legend>
                  {packages.map((p) => (
                    <label key={p._id} className={`plan${selected === p._id ? ' is-selected' : ''}`}>
                      <input type="radio" name="plan" value={p._id} checked={selected === p._id} onChange={() => setSelected(p._id)} />
                      <span>
                        <span className="plan-duration">{formatDuration(p.durationMinutes)}</span>
                        <span className="plan-meta">{formatData(p.dataLimitMb)}</span>
                        {p.description && <span className="plan-meta">{p.description}</span>}
                      </span>
                      <span className="plan-price">{formatKes(p.priceKes)}</span>
                      <span className="plan-bar" aria-hidden="true"><i style={{ width: `${barWidth(p)}%` }} /></span>
                    </label>
                  ))}
                </fieldset>

                <label className="field">
                  <span className="field-label">M-Pesa phone number</span>
                  <input type="tel" inputMode="tel" autoComplete="tel" placeholder="0712 345 678" value={phone} onChange={(e) => setPhone(e.target.value)} required />
                  <span className="field-hint">You'll get a prompt on this number to enter your PIN.</span>
                </label>

                <Notice>{error}</Notice>
                <Button type="submit" variant="primary" className="btn-block" loading={submitting} disabled={!plan || !phone.trim()}>
                  {plan ? `Pay ${formatKes(plan.priceKes)} with M-Pesa` : 'Choose a plan'}
                </Button>
              </form>
            )}

            <hr className="divider" />
            <section className="voucher">
              <h2>Have a voucher?</h2>
              <form onSubmit={connectWithVoucher}>
                <input aria-label="Voucher code" placeholder="Voucher code" value={voucher} onChange={(e) => setVoucher(e.target.value)} autoCapitalize="characters" autoComplete="off" />
                <Button type="submit" disabled={!voucher.trim()}>Connect</Button>
              </form>
              <Notice>{voucherError}</Notice>
            </section>
          </>
        )}

        {view === 'waiting' && (
          <>
            <header className="portal-head">
              <h1>Check your phone</h1>
              <p>Enter your M-Pesa PIN to approve the payment. This usually takes under a minute.</p>
            </header>
            <Steps status={status} />
          </>
        )}

        {view === 'slow' && (
          <>
            <header className="portal-head">
              <h1>Still waiting</h1>
              <p>We haven't heard back from M-Pesa yet. If you already paid, check again in a moment.</p>
            </header>
            <div className="stack">
              <Button variant="primary" className="btn-block" onClick={() => setView('waiting')}>Check again</Button>
              <Button className="btn-block" onClick={reset}>Choose a different plan</Button>
            </div>
          </>
        )}

        {view === 'stuck' && (
          <>
            <header className="portal-head">
              <h1>Payment received</h1>
              <p>We couldn't turn on your internet automatically. It may connect within a minute. If it doesn't, show this reference to the staff: <strong>{ref?.slice(0, 8).toUpperCase()}</strong></p>
            </header>
            <Button variant="primary" className="btn-block" onClick={() => setView('waiting')}>Check again</Button>
          </>
        )}

        {view === 'failed' && (
          <>
            <header className="portal-head">
              <h1>Payment not completed</h1>
              <p>{status?.status === 'cancelled' ? 'The payment was cancelled on your phone.' : status?.message || 'The payment did not go through.'} If money left your M-Pesa, show this reference to the staff: <strong>{ref?.slice(0, 8).toUpperCase()}</strong></p>
            </header>
            <Button variant="primary" className="btn-block" onClick={reset}>Try again</Button>
          </>
        )}

        {view === 'done' && (
          <>
            <header className="portal-head">
              <h1>You're paid up</h1>
              <p>{loginUrl ? 'Connecting you now.' : 'Use these details on the WiFi login page.'}</p>
            </header>
            {creds && (
              <dl className="creds">
                <div><dt>Username</dt><dd>{creds.username}</dd></div>
                <div><dt>Password</dt><dd>{creds.password}</dd></div>
              </dl>
            )}
            {status?.expiresAt && <p className="muted">Your access ends {new Date(status.expiresAt).toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Nairobi' })}.</p>}
            {loginUrl && <Button variant="primary" className="btn-block" onClick={() => loginForm.current?.submit()}>Connect now</Button>}
          </>
        )}

        <HotspotLogin formRef={loginForm} loginUrl={loginUrl} username={creds?.username || ''} password={creds?.password || ''} dst={dst} />
      </div>
    </main>
  );
}
