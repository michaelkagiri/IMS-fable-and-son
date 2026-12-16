import { describe, it, assert } from 'node:test';
import express from 'express';
import { registerRoutes } from '../src/routes/index.js';

function createApp() {
  const app = express();
  app.use(express.json());
  registerRoutes(app);
  return app;
}

describe('Route registration', () => {
  const app = createApp();
  const router = app._router;

  const expectedRoutes = [
    // Auth
    { method: 'post', path: '/api/auth/login' },
    { method: 'get', path: '/api/auth/me' },
    { method: 'post', path: '/api/auth/change-password' },
    { method: 'post', path: '/api/auth/admins' },

    // Packages
    { method: 'get', path: '/api/packages/public' },
    { method: 'get', path: '/api/packages' },
    { method: 'get', path: '/api/packages/:id' },
    { method: 'post', path: '/api/packages' },
    { method: 'patch', path: '/api/packages/:id' },
    { method: 'delete', path: '/api/packages/:id' },

    // Payments
    { method: 'post', path: '/api/payments/initiate' },
    { method: 'get', path: '/api/payments/status/:customerRef' },
    { method: 'post', path: '/api/payments/callback' },
    { method: 'post', path: '/api/payments/timeout' },
    { method: 'get', path: '/api/payments' },
    { method: 'post', path: '/api/payments/:id/connect' },

    // Users
    { method: 'get', path: '/api/users' },
    { method: 'get', path: '/api/users/active' },
    { method: 'get', path: '/api/users/:id' },
    { method: 'post', path: '/api/users/:id/disconnect' },
    { method: 'delete', path: '/api/users/:id' },
    { method: 'post', path: '/api/users/:id/disable' },
    { method: 'post', path: '/api/users/:id/enable' },
    { method: 'post', path: '/api/users/voucher-login' },

    // Vouchers
    { method: 'post', path: '/api/vouchers/generate' },
    { method: 'get', path: '/api/vouchers' },
    { method: 'get', path: '/api/vouchers/batches' },
    { method: 'get', path: '/api/vouchers/batch/:batch' },
    { method: 'get', path: '/api/vouchers/:id' },
    { method: 'post', path: '/api/vouchers/:id/revoke' },
    { method: 'delete', path: '/api/vouchers/:id' },

    // Admin
    { method: 'get', path: '/api/admin/overview' },
    { method: 'get', path: '/api/admin/revenue' },
    { method: 'get', path: '/api/admin/router-logs' },
    { method: 'get', path: '/api/admin/health' },

    // Router
    { method: 'get', path: '/api/router/test' },
    { method: 'get', path: '/api/router/identity' },
    { method: 'get', path: '/api/router/profiles' },
    { method: 'post', path: '/api/router/profiles' },
    { method: 'get', path: '/api/router/active' },
    { method: 'get', path: '/api/router/users' },
  ];

  for (const { method, path } of expectedRoutes) {
    it(`registers ${method.toUpperCase()} ${path}`, () => {
      const found = router.stack.some(layer =>
        layer.route &&
        layer.route.path === path &&
        layer.route.methods[method]
      );
      assert.ok(found, `Route ${method.toUpperCase()} ${path} not found`);
    });
  }
});