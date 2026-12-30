import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { connectMongo } from './config/db.js';
import { createApp } from './app.js';
import { User } from './models/user.model.js';
import { ensureFirstSuperAdmin } from './modules/admin/staff.service.js';
import { startScheduler } from './jobs/scheduler.js';

async function main() {
  await connectMongo();

  await User.init(); // the unique phone index must exist before the first account does
  const { created, reason } = await ensureFirstSuperAdmin({ phone: env.SUPER_ADMIN_PHONE, password: env.SUPER_ADMIN_PASSWORD, name: env.SUPER_ADMIN_NAME });
  if (created) logger.info('Created the first super admin from SUPER_ADMIN_PHONE.');
  if (reason === 'phone_taken') logger.warn('No super admin was created: SUPER_ADMIN_PHONE already belongs to another account.');

  if (env.NODE_ENV === 'production' && env.SAMPLE_PROVIDER_CHARGES === 'true') {
    logger.warn('SAMPLE_PROVIDER_CHARGES is on: customers may be charged made-up amounts for bank and mobile-money payouts.');
  }

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(`BeelaPay API listening on port ${env.PORT} [${env.NODE_ENV}]`);
    logger.info(`OpenAPI docs: http://localhost:${env.PORT}/api/docs`);
  });

  const stopScheduler = startScheduler();

  const shutdown = (signal) => {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    const jobsStopped = stopScheduler();
    server.close(async () => {
      await jobsStopped;
      logger.info('HTTP server closed.');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  console.error('Fatal error during startup:', err);
  process.exit(1);
});
