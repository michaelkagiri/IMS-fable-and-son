const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const TOKEN_KEY = 'imsAdminToken';

export const auth = {
  get() {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set(token) {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {
      /* storage blocked */
    }
  },
  clear() {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* storage blocked */
    }
  },
};

export class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function request(path, { method = 'GET', body, admin = false } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (admin && auth.get()) headers.Authorization = `Bearer ${auth.get()}`;

  let res;
  try {
    res = await fetch(`${BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0);
  }

  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);

  if (!res.ok) {
    if (admin && res.status === 401 && path !== '/api/admin/login') {
      auth.clear();
      window.dispatchEvent(new Event('ims:logout'));
    }
    const first = data?.details?.[0];
    const message = first?.message && data.error === 'Validation failed' ? `${data.error}: ${first.field} ${first.message}` : data?.error;
    throw new ApiError(message || `Request failed (${res.status})`, res.status, data?.details);
  }
  return data;
}

const qs = (obj = {}) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(obj)) if (v !== undefined && v !== null && v !== '') p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : '';
};

const a = (path, opts = {}) => request(path, { ...opts, admin: true });

export const api = {
  // public
  packages: () => request('/api/packages'),
  checkout: (body) => request('/api/checkout', { method: 'POST', body }),
  paymentStatus: (ref) => request(`/api/payments/${ref}/status`),

  // admin
  login: (body) => request('/api/admin/login', { method: 'POST', body }),
  me: () => a('/api/admin/me'),
  stats: () => a('/api/admin/stats'),
  routerStatus: () => a('/api/admin/router/status'),
  adminPackages: () => a('/api/admin/packages'),
  createPackage: (body) => a('/api/admin/packages', { method: 'POST', body }),
  updatePackage: (id, body) => a(`/api/admin/packages/${id}`, { method: 'PATCH', body }),
  deletePackage: (id) => a(`/api/admin/packages/${id}`, { method: 'DELETE' }),
  payments: (query) => a(`/api/admin/payments${qs(query)}`),
  activatePayment: (id) => a(`/api/admin/payments/${id}/activate`, { method: 'POST' }),
  sessions: () => a('/api/admin/sessions'),
  disconnect: (body) => a('/api/admin/sessions/disconnect', { method: 'POST', body }),
  vouchers: (query) => a(`/api/admin/vouchers${qs(query)}`),
  createVouchers: (body) => a('/api/admin/vouchers', { method: 'POST', body }),
  revokeVoucher: (id) => a(`/api/admin/vouchers/${id}`, { method: 'DELETE' }),
};
