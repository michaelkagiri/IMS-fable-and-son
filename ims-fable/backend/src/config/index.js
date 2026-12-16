import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().default(3000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  MONGODB_URI: z.string().min(1),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z.string().default('7d'),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),
  MIKROTIK_URL: z.string().url(),
  MIKROTIK_USER: z.string().min(1),
  MIKROTIK_PASSWORD: z.string().min(1),
  MPESA_ENV: z.enum(['sandbox', 'production']).default('sandbox'),
  MPESA_TRANSACTION_TYPE: z.enum(['CustomerPayBillOnline', 'CustomerBuyGoodsOnline']).default('CustomerBuyGoodsOnline'),
  MPESA_SHORTCODE: z.string().min(1),
  MPESA_TILL_NUMBER: z.string().optional(),
  MPESA_CONSUMER_KEY: z.string().min(1),
  MPESA_CONSUMER_SECRET: z.string().min(1),
  MPESA_PASSKEY: z.string().min(1),
  MPESA_CALLBACK_SECRET: z.string().min(24),
  MPESA_CALLBACK_URL: z.string().url(),
  MPESA_TIMEOUT_URL: z.string().url(),
  PUBLIC_BASE_URL: z.string().url(),
  VITE_API_URL: z.string().url(),
  AT_USERNAME: z.string().optional(),
  AT_API_KEY: z.string().optional(),
  AT_SENDER_ID: z.string().optional(),
});

export const config = envSchema.parse(process.env);

export const corsOrigins = config.CORS_ORIGINS.split(',').map(s => s.trim());

export const isProduction = config.NODE_ENV === 'production';
export const isDevelopment = config.NODE_ENV === 'development';