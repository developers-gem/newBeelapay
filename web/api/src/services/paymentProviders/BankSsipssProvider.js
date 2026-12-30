import { MockProviderBase } from './MockProviderBase.js';

/**
 * South Sudan banking/payment rail, via the SSIPSS (South Sudan Interbank
 * Payment and Settlement System) switch — the brief lists "South Sudan
 * banking/payment rails" and "SSIPSS" as two bullets, but SSIPSS *is* the
 * national interbank switch a bank payout in South Sudan would actually
 * route through, so one adapter represents both rather than inventing a
 * second, redundant "generic bank rail" with no real-world counterpart.
 * Mock only — no real SSIPSS credentials/certification exist for this
 * project (brief: "Do not connect to production financial rails without
 * client-approved credentials, certification and regulatory readiness.").
 */
export class BankSsipssProvider extends MockProviderBase {
  constructor() {
    super('bank_ssipss');
  }
}

export default BankSsipssProvider;
