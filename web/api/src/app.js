import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yamljs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { requestContext } from './middleware/requestContext.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';
import { healthRouter } from './modules/health/health.routes.js';
import { authRouter, meRouter } from './modules/auth/auth.routes.js';
import { profileRouter } from './modules/profile/profile.routes.js';
import { kycRouter, documentsRouter } from './modules/kyc/kyc.routes.js';
import { adminRouter } from './modules/admin/admin.routes.js';
import { cardRouter, cardWebhookRouter } from './modules/cards/card.routes.js';
import { savingsRouter } from './modules/savings/savings.routes.js';
import { walletRouter } from './modules/wallet/wallet.routes.js';
import { familyRouter } from './modules/family/family.routes.js';
import { fxRouter } from './modules/fx/fx.routes.js';
import { paymentRouter } from './modules/payments/payment.routes.js';
import { webhookRouter } from './modules/payments/webhook.routes.js';
import { beneficiaryRouter } from './modules/beneficiaries/beneficiary.routes.js';
import { notificationRouter } from './modules/notifications/notification.routes.js';
import { merchantRouter, customerQrRouter } from './modules/merchants/merchant.routes.js';
import { enquiryRouter } from './modules/enquiries/enquiry.routes.js';
import { ussdRouter } from './modules/ussd/ussd.routes.js';
import { generalApiLimiter } from './middleware/rateLimit.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);
  app.use(helmet());
  app.use(
    cors({
      origin: [env.WEB_APP_ORIGIN],
      credentials: true,
    }),
  );
  // Payment-provider webhooks are mounted BEFORE the global JSON parser, with
  // their own raw-body parser, so HMAC signature verification in
  // payment.service.js#ingestProviderCallback runs over the exact bytes the
  // provider signed — never a re-serialized JSON object. Never behind
  // requireAuth (see webhook.routes.js's header note).
  app.use('/api/v1/webhooks/payments', express.raw({ type: '*/*', limit: '256kb' }), webhookRouter);
  app.use('/api/v1/webhooks/cards', express.raw({ type: '*/*', limit: '64kb' }), cardWebhookRouter);

  app.use(express.json({ limit: '1mb' }));
  app.use(requestContext);
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => req.correlationId,
      customLogLevel: (req, res, err) => {
        if (err || res.statusCode >= 500) return 'error';
        if (res.statusCode >= 400) return 'warn';
        return 'info';
      },
    }),
  );

  // OpenAPI docs — served from the shared contracts package so the spec
  // cannot silently drift between what's documented and what's deployed.
  try {
    const openapiDocument = YAML.load(
      join(__dirname, '../../packages/api-contracts/openapi/openapi.yaml'),
    );
    app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapiDocument));
  } catch (err) {
    logger.warn({ err }, 'Could not load OpenAPI spec for /api/docs');
  }

  app.use('/api/v1/health', healthRouter);
  // General backstop rate limit for everything else (see rateLimit.js's
  // generalApiLimiter header comment) — applied after health (liveness
  // probes must never be throttled) and after the webhook intake (mounted
  // earlier, above, outside the JSON body parser).
  app.use(generalApiLimiter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/me', meRouter);
  app.use('/api/v1/me', profileRouter);
  app.use('/api/v1/kyc', kycRouter);
  app.use('/api/v1/documents', documentsRouter);
  app.use('/api/v1/admin', adminRouter);
  app.use('/api/v1/wallets', walletRouter);
  app.use('/api/v1/cards', cardRouter);
  app.use('/api/v1/savings', savingsRouter);
  app.use('/api/v1/family', familyRouter);
  app.use('/api/v1/fx', fxRouter);
  app.use('/api/v1/payments', paymentRouter);
  app.use('/api/v1/beneficiaries', beneficiaryRouter);
  app.use('/api/v1/me', notificationRouter);
  app.use('/api/v1/merchants', merchantRouter);
  app.use('/api/v1/pay', customerQrRouter);
  app.use('/api/v1/ussd', ussdRouter);
  app.use('/api/v1/enquiries', enquiryRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp;
