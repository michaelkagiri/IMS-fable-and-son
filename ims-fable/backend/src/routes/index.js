import authRoutes from './auth.js';
import packageRoutes from './packages.js';
import paymentRoutes from './payments.js';
import userRoutes from './users.js';
import voucherRoutes from './vouchers.js';
import adminRoutes from './admin.js';
import routerRoutes from './router.js';

export function registerRoutes(app) {
  app.use('/api/auth', authRoutes);
  app.use('/api/packages', packageRoutes);
  app.use('/api/payments', paymentRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/vouchers', voucherRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/router', routerRoutes);
}