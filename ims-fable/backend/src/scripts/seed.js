import { connectDB, disconnectDB } from '../db/mongoose.js';
import { Admin } from '../models/Admin.js';
import { Package } from '../models/Package.js';
import { logger } from '../utils/logger.js';
import { config } from '../config/index.js';

async function seed() {
  await connectDB();

  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'changeme123';
  const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@localhost';

  // Create superadmin
  let admin = await Admin.findOne({ email: adminEmail });
  if (!admin) {
    const passwordHash = await Admin.hashPassword(adminPassword);
    admin = await Admin.create({
      email: adminEmail,
      passwordHash,
      name: 'Super Admin',
      role: 'superadmin',
    });
    logger.info({ email: adminEmail }, 'Super admin created');
  } else {
    logger.info({ email: adminEmail }, 'Super admin already exists');
  }

  // Create default packages
  const defaultPackages = [
    {
      name: '1 Hour',
      description: '1 hour of internet access',
      price: 50,
      currency: 'KES',
      durationMinutes: 60,
      dataLimitMB: 0,
      speedProfile: '2mbps',
      isActive: true,
      sortOrder: 1,
      label: '1 Hour',
      color: '#3b82f6',
    },
    {
      name: '3 Hours',
      description: '3 hours of internet access',
      price: 100,
      currency: 'KES',
      durationMinutes: 180,
      dataLimitMB: 0,
      speedProfile: '5mbps',
      isActive: true,
      sortOrder: 2,
      label: '3 Hours',
      color: '#10b981',
    },
    {
      name: '1 Day',
      description: '24 hours of internet access',
      price: 200,
      currency: 'KES',
      durationMinutes: 1440,
      dataLimitMB: 0,
      speedProfile: '10mbps',
      isActive: true,
      sortOrder: 3,
      label: '1 Day',
      color: '#f59e0b',
    },
    {
      name: '1 Week',
      description: '7 days of internet access',
      price: 1000,
      currency: 'KES',
      durationMinutes: 10080,
      dataLimitMB: 0,
      speedProfile: '20mbps',
      isActive: true,
      sortOrder: 4,
      label: '1 Week',
      color: '#8b5cf6',
    },
    {
      name: '1 Month',
      description: '30 days of internet access',
      price: 3500,
      currency: 'KES',
      durationMinutes: 43200,
      dataLimitMB: 0,
      speedProfile: '30mbps',
      isActive: true,
      sortOrder: 5,
      label: '1 Month',
      color: '#ec4899',
    },
  ];

  for (const pkg of defaultPackages) {
    const existing = await Package.findOne({ name: pkg.name });
    if (!existing) {
      await Package.create(pkg);
      logger.info({ name: pkg.name }, 'Package created');
    } else {
      logger.info({ name: pkg.name }, 'Package already exists');
    }
  }

  logger.info('Seed completed');
  await disconnectDB();
  process.exit(0);
}

seed().catch(async (err) => {
  logger.error({ err }, 'Seed failed');
  await disconnectDB();
  process.exit(1);
});