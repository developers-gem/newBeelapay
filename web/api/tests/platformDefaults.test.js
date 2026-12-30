// The placeholder values a fresh installation starts with. Other suites switch
// them off, so they are read here as a new installation would have them.
import { describe, it, expect, vi } from 'vitest';

const chargeStore = {};
vi.mock('../src/models/providerConfig.model.js', () => ({
  ProviderConfig: { findOne: async ({ provider }) => (chargeStore[provider] ??= { provider, mode: 'success', delayMs: 300, async save() {} }), create: async (d) => d },
}));
vi.mock('../src/utils/audit.js', () => ({ recordAudit: async () => {} }));
process.env.CARD_PRICE_MINOR_SSP = '708333';
process.env.CARD_PRICE_MINOR_USD = '547';
process.env.SAMPLE_PROVIDER_CHARGES = 'true';
await import('./helpers/testEnv.js');
const { DEFAULT_CARD_PRICE_MINOR, DEFAULT_SAVINGS_INTEREST_BPS } = await import('../src/config/platformDefaults.js');
const payments = await import('../src/modules/payments/payment.service.js');

describe('Placeholder prices', () => {
  it('start at about EUR 5 for a card and 3% interest', () => {
    expect(DEFAULT_CARD_PRICE_MINOR).toEqual({ SSP: '708333', USD: '547' });
    expect(DEFAULT_SAVINGS_INTEREST_BPS).toEqual({ SSP: 300, USD: 300 });
  });

  it('use a sample charge for each provider until staff save a real one, and say which is which', async () => {
    const before = await payments.adminListProviderConfigs();
    expect(before).toHaveLength(3);
    for (const { chargeMinor, chargeIsSample } of before) {
      expect(BigInt(chargeMinor.SSP)).toBeGreaterThan(0n);
      expect(BigInt(chargeMinor.USD)).toBeGreaterThan(0n);
      expect(chargeIsSample).toEqual({ SSP: true, USD: true });
    }
    const ctx = { actor: { sub: 'staff' } };
    // Changing something else must not turn a sample into a saved price.
    expect((await payments.adminSetProviderConfig('bank_ssipss', { mode: 'delayed' }, ctx)).chargeIsSample.SSP).toBe(true);
    // A real charge of nothing is still a real charge.
    expect(await payments.adminSetProviderConfig('bank_ssipss', { mode: 'success', chargeMinor: { SSP: '0' } }, ctx)).toMatchObject({
      chargeMinor: { SSP: '0', USD: '115' },
      chargeIsSample: { SSP: false, USD: true },
    });
  });
});
