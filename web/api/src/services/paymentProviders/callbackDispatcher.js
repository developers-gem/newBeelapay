import { logger } from '../../config/logger.js';

/**
 * A tiny in-process pub/sub so a mock provider's self-delivered callback
 * (see MockProviderBase) and the real `/webhooks/payments/:provider` HTTP
 * route both funnel into the exact same verification/ingestion function in
 * payment.service.js, without a circular import between that service and
 * the provider adapters it uses. payment.service.js registers its
 * `ingestProviderCallback` here once at module load; providers call
 * `dispatchProviderCallback` to deliver a callback "as if" it had arrived
 * over HTTP (same raw body + signature header contract either way).
 */
let handler = null;

export function registerCallbackHandler(fn) {
  handler = fn;
}

export async function dispatchProviderCallback(provider, rawBody, signatureHeader) {
  if (!handler) {
    logger.error({ provider }, 'No callback handler registered — dropping self-delivered provider callback');
    return;
  }
  try {
    await handler(provider, rawBody, signatureHeader);
  } catch (err) {
    logger.error({ err, provider }, 'Error handling self-delivered provider callback');
  }
}

export default { registerCallbackHandler, dispatchProviderCallback };
