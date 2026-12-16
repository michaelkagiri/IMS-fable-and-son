const API_BASE = import.meta.env.VITE_API_URL || '/api';

class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };

  const token = localStorage.getItem('admin_token');
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new ApiError(data.error || 'Request failed', response.status, data);
  }

  return data;
}

export const api = {
  get: (path) => request(path),
  post: (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) }),
  patch: (path, body) => request(path, { method: 'PATCH', body: JSON.stringify(body) }),
  delete: (path) => request(path, { method: 'DELETE' }),
};

export const authApi = {
  login: (email, password) => api.post('/auth/login', { email, password }),
  me: () => api.get('/auth/me'),
  changePassword: (currentPassword, newPassword) => api.post('/auth/change-password', { currentPassword, newPassword }),
};

export const packageApi = {
  listPublic: (params = {}) => api.get(`/packages/public?${new URLSearchParams(params)}`),
  list: (params = {}) => api.get(`/packages?${new URLSearchParams(params)}`),
  get: (id) => api.get(`/packages/${id}`),
  create: (data) => api.post('/packages', data),
  update: (id, data) => api.patch(`/packages/${id}`, data),
  delete: (id) => api.delete(`/packages/${id}`),
};

export const paymentApi = {
  initiate: (data) => api.post('/payments/initiate', data),
  status: (customerRef) => api.get(`/payments/status/${customerRef}`),
  list: (params = {}) => api.get(`/payments?${new URLSearchParams(params)}`),
  connect: (id) => api.post(`/payments/${id}/connect`),
};

export const userApi = {
  list: (params = {}) => api.get(`/users?${new URLSearchParams(params)}`),
  active: () => api.get('/users/active'),
  get: (id) => api.get(`/users/${id}`),
  disconnect: (id) => api.post(`/users/${id}/disconnect`),
  remove: (id) => api.delete(`/users/${id}`),
  disable: (id) => api.post(`/users/${id}/disable`),
  enable: (id) => api.post(`/users/${id}/enable`),
  voucherLogin: (code) => api.post('/users/voucher-login', { code }),
};

export const voucherApi = {
  generate: (data) => api.post('/vouchers/generate', data),
  list: (params = {}) => api.get(`/vouchers?${new URLSearchParams(params)}`),
  batches: () => api.get('/vouchers/batches'),
  batch: (batch) => api.get(`/vouchers/batch/${batch}`),
  get: (id) => api.get(`/vouchers/${id}`),
  revoke: (id) => api.post(`/vouchers/${id}/revoke`),
  delete: (id) => api.delete(`/vouchers/${id}`),
};

export const adminApi = {
  overview: (params = {}) => api.get(`/admin/overview?${new URLSearchParams(params)}`),
  revenue: (params = {}) => api.get(`/admin/revenue?${new URLSearchParams(params)}`),
  routerLogs: (params = {}) => api.get(`/admin/router-logs?${new URLSearchParams(params)}`),
  health: () => api.get('/admin/health'),
};

export const routerApi = {
  test: () => api.get('/router/test'),
  identity: () => api.get('/router/identity'),
  profiles: () => api.get('/router/profiles'),
  createProfile: (data) => api.post('/router/profiles', data),
  active: () => api.get('/router/active'),
  users: (params = {}) => api.get(`/router/users?${new URLSearchParams(params)}`),
};

export { ApiError };