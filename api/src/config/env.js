const path = require('path');
const dotenv = require('dotenv');
const { z } = require('zod');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(8000),

  DATABASE_URL: z.string().optional().default(''),
  DB_SSL: z
    .string()
    .optional()
    .default('true')
    .transform((v) => v.toLowerCase() === 'true'),
  DB_POOL_MIN: z.coerce.number().int().min(0).max(50).default(2),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  DB_CONNECTION_TIMEOUT: z.coerce.number().int().min(1000).default(10000),

  JWT_SECRET: z
    .string()
    .min(16, 'JWT_SECRET must be at least 16 characters')
    .default(
      process.env.NODE_ENV === 'production'
        ? ''
        : 'dev-only-paytm-saathi-jwt-secret-change-in-prod'
    ),
  JWT_EXPIRES_IN: z.string().default('24h'),

  INTERNAL_API_KEY: z
    .string()
    .min(12, 'INTERNAL_API_KEY must be at least 12 characters')
    .default(
      process.env.NODE_ENV === 'production'
        ? ''
        : 'dev-only-internal-api-key'
    ),

  SUPABASE_URL: z.string().optional().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().default(''),
  STORAGE_BUCKET: z.string().default('claim-files'),

  AI_SERVICE_URL: z.string().url().default('http://localhost:8001'),
  AI_SERVICE_TIMEOUT_MS: z.coerce.number().int().min(500).max(60000).default(15000),
  AI_STUB_MODE: z
    .string()
    .optional()
    .default('true')
    .transform((v) => v.toLowerCase() !== 'false'),

  SARVAM_API_KEY: z.string().optional().default(''),
  SARVAM_API_URL: z.string().url().default('https://api.sarvam.ai'),

  WEB_ORIGIN: z.string().default(process.env.FRONTEND_URL || 'http://localhost:5173'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('; ');
  throw new Error(`Invalid environment configuration: ${details}`);
}

const env = parsed.data;

if (env.NODE_ENV === 'production') {
  const missing = [];
  if (!env.DATABASE_URL) missing.push('DATABASE_URL');
  if (!env.JWT_SECRET) missing.push('JWT_SECRET');
  if (!env.INTERNAL_API_KEY) missing.push('INTERNAL_API_KEY');
  if (!env.SUPABASE_URL) missing.push('SUPABASE_URL');
  if (!env.SUPABASE_SERVICE_ROLE_KEY) missing.push('SUPABASE_SERVICE_ROLE_KEY');
  if (missing.length > 0) {
    throw new Error(`Missing required production environment variables: ${missing.join(', ')}`);
  }
}

module.exports = env;
