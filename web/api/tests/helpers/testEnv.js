/**
 * Shared environment bootstrap for tests. Import this (for its side effect)
 * before importing anything that transitively loads src/config/env.js
 * (which validates process.env eagerly and calls process.exit(1) on a
 * missing required var — so every test file needs these set first).
 */
process.env.JWT_ACCESS_SECRET = 'test-access-secret-0123456789';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-0123456789';
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/unused-in-tests';
// M03-M06 (wallet/family/FX) tests exercise the real Ledger Posting Service
// (packages/financial-core) end-to-end, including its DB triggers, against
// the same dev PostgreSQL instance financial-core's own test suite uses —
// there is no in-memory fake for this (unlike the Mongoose models, which
// tests mock via fakeCollection.js), since the whole point of these tests
// is verifying the real double-entry posting/trigger behavior.
process.env.LEDGER_DATABASE_URL =
  process.env.LEDGER_DATABASE_URL || 'postgresql://beelapay:beelapay_dev_password@localhost:5432/beelapay_ledger';
process.env.DOCUMENT_SIGNING_SECRET =
  process.env.DOCUMENT_SIGNING_SECRET || 'test-document-signing-secret-0123456789';
process.env.PAYMENT_PROVIDER_WEBHOOK_SECRET =
  process.env.PAYMENT_PROVIDER_WEBHOOK_SECRET || 'test-payment-provider-webhook-secret-0123456789';
// Most suites check exact balances unrelated to pricing, so the one-time fee is
// off here; oneTimeFee.test.js turns it on. The flat fees keep a non-zero value
// so the code that handles them stays covered.
process.env.ONE_TIME_FEE_MINOR_SSP ||= '0';
process.env.ONE_TIME_FEE_MINOR_USD ||= '0';
process.env.FX_FEE_MINOR_SSP ||= '5000';
process.env.FX_FEE_MINOR_USD ||= '50';
// Card prices and sample charges likewise; platformSettings.test.js covers them.
process.env.CARD_PRICE_MINOR_SSP ||= '0';
process.env.CARD_PRICE_MINOR_USD ||= '0';
process.env.SAMPLE_PROVIDER_CHARGES ||= 'false';
process.env.LOG_LEVEL = 'silent';
process.env.NODE_ENV = 'test';
