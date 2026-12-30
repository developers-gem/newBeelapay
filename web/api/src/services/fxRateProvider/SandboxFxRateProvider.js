/**
 * Sandbox FX rate provider — Module M06's "rate source" and "rate provider
 * abstraction." Returns fixed, clearly-labeled illustrative mid-market
 * rates (not asserted as real production figures, consistent with the
 * ledger design doc's Section 9 and the brief's "never represent a mock
 * ledger as real financial settlement"). A live provider (e.g. a bank/
 * market-data API) would implement the exact same `getMidRate(base, quote)`
 * contract so fx.service.js never has to change when that integration
 * lands — only `getFxRateProvider()` below would point at it.
 */
const SANDBOX_MID_RATES = {
  'SSP->USD': '0.00077', // ~1,300 SSP per USD
  'USD->SSP': '1300.00',
  'SSP->KES': '0.0993', // illustrative cross-rate via USD
  'KES->SSP': '10.07',
  'USD->KES': '129.00',
  'KES->USD': '0.00775',
  'USD->GBP': '0.79',
  'GBP->USD': '1.27',
  'USD->EUR': '0.92',
  'EUR->USD': '1.09',
  'USD->AED': '3.67',
  'AED->USD': '0.2725',
  'USD->AUD': '1.52',
  'AUD->USD': '0.66',
  'USD->CAD': '1.36',
  'CAD->USD': '0.735',
  'USD->UGX': '3700.00',
  'UGX->USD': '0.00027',
};

export class SandboxFxRateProvider {
  async getMidRate(baseCurrency, quoteCurrency) {
    if (baseCurrency === quoteCurrency) return '1.00';
    const key = `${baseCurrency}->${quoteCurrency}`;
    const rate = SANDBOX_MID_RATES[key];
    if (!rate) {
      throw Object.assign(new Error(`No sandbox rate configured for ${baseCurrency} -> ${quoteCurrency}`), {
        statusCode: 400,
        code: 'FX_PAIR_NOT_SUPPORTED',
      });
    }
    return rate;
  }

  get sourceName() {
    return 'sandbox';
  }
}

export default SandboxFxRateProvider;
