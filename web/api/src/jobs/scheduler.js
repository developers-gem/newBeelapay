import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { JobLock } from '../models/jobLock.model.js';
import { runDuePlans } from '../modules/savings/savingsPlan.service.js';
import { payDueInterest } from '../modules/savings/savingsInterest.service.js';

/**
 * Work nobody asks for by pressing a button. Every server checks every few
 * minutes, and a lock lets one at a time do the work. The lock only saves
 * effort: the ledger refuses to post the same month twice whatever happens.
 */
const LOCK_MS = 30 * 60_000;
const holder = crypto.randomUUID();
const name = 'savings';

async function takeLock(now) {
  const lockedUntil = new Date(now.getTime() + LOCK_MS);
  if (await JobLock.findOneAndUpdate({ name, lockedUntil: { $lte: now } }, { $set: { lockedUntil, holder } })) return true;
  if (await JobLock.findOne({ name })) return false; // another server has it
  return JobLock.create({ name, lockedUntil, holder }).then(
    () => true,
    (err) => {
      if (err.code === 11000) return false;
      throw err;
    },
  );
}

export async function runJobs(now = new Date()) {
  if (!(await takeLock(now))) return false;
  try {
    await payDueInterest(now);
    await runDuePlans(now);
  } finally {
    await JobLock.findOneAndUpdate({ name, holder }, { $set: { lockedUntil: new Date(0) } });
  }
  return true;
}

/** Returns a function that stops it, once any run in progress has finished. */
export function startScheduler() {
  if (env.JOBS_ENABLED !== 'true') return async () => {};
  let running = null;
  const tick = () => {
    running ??= runJobs()
      .catch((err) => logger.error({ err }, 'Background jobs failed'))
      .finally(() => {
        running = null;
      });
  };
  tick();
  const timer = setInterval(tick, env.JOBS_INTERVAL_SECONDS * 1000);
  return async () => {
    clearInterval(timer);
    await running;
  };
}
