import 'dotenv/config';
import { z } from 'zod';

/**
 * Validate process.env once at boot. Fail fast and loud rather than letting
 * a missing/malformed env var surface later as a confusing runtime error.
 */
const minorUnits = z.string().regex(/^(0|[1-9]\d*)$/, 'must be a whole number of minor units');

const blankIsUnset = (schema) => z.preprocess((v) => (v === '' ? undefined : v), schema.optional());

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  APP_VERSION: z.string().default('0.0.0'),

  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  LEDGER_DATABASE_URL: z.string().min(1, 'LEDGER_DATABASE_URL is required'),

  JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be set and non-trivial'),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET must be set and non-trivial'),
  JWT_REFRESH_TTL: z.string().default('30d'),

  // The website and web app, which share one address.
  WEB_APP_ORIGIN: z.string().default('http://localhost:5173'),

  // How many proxies (nginx, Caddy, a load balancer) stand in front of the API. Without
  // it every visitor seems to share the proxy's address, and its rate limits.
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  // Demo servers only: shows a new customer their sign-up code on screen, because no
  // real SMS is sent yet. Never applies to existing accounts or password resets.
  SHOW_SIGNUP_CODES: z.enum(['true', 'false']).default('false'),

  // The first super admin, created at start-up if there is none yet (modules/admin/staff.service.js).
  SUPER_ADMIN_PHONE: blankIsUnset(z.string().regex(/^\+?[0-9]{8,20}$/, 'must be a phone number, digits only')),
  SUPER_ADMIN_PASSWORD: blankIsUnset(z.string().min(10).max(128)),
  SUPER_ADMIN_NAME: z.string().trim().min(2).max(120).default('Super Admin'),

  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),

  // Identity/KYC module (M01/M02)
  OTP_TTL_SECONDS: z.coerce.number().int().positive().default(300),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  OTP_RESEND_COOLDOWN_SECONDS: z.coerce.number().int().positive().default(30),
  LOGIN_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  LOGIN_LOCKOUT_MINUTES: z.coerce.number().int().positive().default(15),
  PIN_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  PIN_LOCKOUT_MINUTES: z.coerce.number().int().positive().default(15),
  DOCUMENT_STORAGE_ROOT: z.string().default('./storage/private-documents'),
  DOCUMENT_SIGNING_SECRET: z.string().min(16, 'DOCUMENT_SIGNING_SECRET must be set and non-trivial'),
  DOCUMENT_MAX_SIZE_BYTES: z.coerce.number().int().positive().default(8 * 1024 * 1024),

  // Payment Orchestration module (M07) — HMAC secret used to sign and
  // verify mock payment-provider webhook callbacks (bank/SSIPSS, MoMo,
  // mGurush). A real integration would use a per-provider secret issued by
  // that provider; one shared sandbox secret is sufficient here since every
  // "provider" in this phase is a mock we control ourselves.
  PAYMENT_PROVIDER_WEBHOOK_SECRET: z.string().min(16, 'PAYMENT_PROVIDER_WEBHOOK_SECRET must be set and non-trivial'),
  // Signs and verifies messages from the card issuer (a mock for now). Falls
  // back to the payment-provider secret outside production.
  CARD_ISSUER_WEBHOOK_SECRET: z.string().min(16).optional(),
  // How long a payment may sit in PROCESSING/PENDING awaiting a provider
  // callback before it is eligible for manual exception recovery.
  PAYMENT_STALE_PENDING_MINUTES: z.coerce.number().int().positive().default(30),

  // Customer pricing, in minor units per wallet currency — see config/fees.js.
  ONE_TIME_FEE_MINOR_SSP: minorUnits.default('212500'), // SSP 2,125.00, about EUR 1.50 at the sandbox rate
  ONE_TIME_FEE_MINOR_USD: minorUnits.default('164'), // USD 1.64, about EUR 1.50 at the sandbox rate
  // Starting values staff can change under System configuration — see config/platformDefaults.js.
  CARD_PRICE_MINOR_SSP: minorUnits.default('708333'), // SSP 7,083.33, about EUR 5 at the sandbox rate
  CARD_PRICE_MINOR_USD: minorUnits.default('547'), // USD 5.47, about EUR 5 at the sandbox rate
  SAVINGS_INTEREST_BPS: z.coerce.number().int().min(0).max(2000).default(300), // 3.00% a year: a placeholder
  // Made-up provider charges, used until staff save the real ones. Turn off before real customers pay.
  SAMPLE_PROVIDER_CHARGES: z.enum(['true', 'false']).default('true'),
  // Automatic saving and interest. One server does the work at a time, so this can stay on everywhere.
  JOBS_ENABLED: z.enum(['true', 'false']).default('true'),
  JOBS_INTERVAL_SECONDS: z.coerce.number().int().min(10).max(3600).default(300),
  FX_FEE_MINOR_SSP: minorUnits.default('0'),
  FX_FEE_MINOR_USD: minorUnits.default('0'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

if (parsed.data.NODE_ENV === 'production' && !parsed.data.CARD_ISSUER_WEBHOOK_SECRET) {
  console.error('Invalid environment configuration: CARD_ISSUER_WEBHOOK_SECRET is required in production');
  process.exit(1);
}

export const env = { ...parsed.data, CARD_ISSUER_WEBHOOK_SECRET: parsed.data.CARD_ISSUER_WEBHOOK_SECRET || parsed.data.PAYMENT_PROVIDER_WEBHOOK_SECRET };
export default env;
