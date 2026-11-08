// Creates the first admin and some starter packages. Run: npm run seed
import mongoose from 'mongoose';
import { connectDb, disconnectDb } from '../config/db.js';
import { Admin } from '../models/Admin.js';
import { Package } from '../models/Package.js';

const { MONGODB_URI, SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD } = process.env;

if (!MONGODB_URI) throw new Error('MONGODB_URI is required');
if (!SEED_ADMIN_EMAIL || !SEED_ADMIN_PASSWORD || SEED_ADMIN_PASSWORD.length < 12) {
  throw new Error('Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (12+ characters) in your environment');
}

await connectDb(MONGODB_URI);

const email = SEED_ADMIN_EMAIL.toLowerCase();
if (await Admin.exists({ email })) {
  console.log(`Admin ${email} already exists, skipping`);
} else {
  await Admin.create({ email, name: 'Owner', passwordHash: await Admin.hashPassword(SEED_ADMIN_PASSWORD) });
  console.log(`Created admin ${email}`);
}

if ((await Package.countDocuments()) === 0) {
  // mikrotikProfile must match a hotspot user profile on your router (null = MIKROTIK_DEFAULT_PROFILE)
  await Package.insertMany([
    { name: '1 Hour', description: 'Quick browsing', priceKes: 10, durationMinutes: 60, sortOrder: 1 },
    { name: '3 Hours', description: 'Light use', priceKes: 20, durationMinutes: 180, sortOrder: 2 },
    { name: '1 Day', description: 'Full day, unlimited data', priceKes: 50, durationMinutes: 1440, sortOrder: 3 },
    { name: '1 Week', description: '7 days', priceKes: 250, durationMinutes: 10080, sortOrder: 4 },
  ]);
  console.log('Created 4 starter packages');
}

await disconnectDb();
await mongoose.disconnect().catch(() => {});
