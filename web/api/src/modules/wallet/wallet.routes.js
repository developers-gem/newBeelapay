import { Router } from 'express';
import {
  createWalletRequestSchema,
  freezeWalletRequestSchema,
  transferRequestSchema,
  walletHistoryQuerySchema,
  depositRequestSchema,
} from '@beelapay/api-contracts/schemas';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import * as walletService from './wallet.service.js';
import * as depositService from '../payments/deposit.service.js';

// Mounted at /api/v1/wallets in app.js — all routes require authentication.
export const walletRouter = Router();
walletRouter.use(requireAuth);

walletRouter.post('/', validate(createWalletRequestSchema), async (req, res, next) => {
  try {
    const wallet = await walletService.createPersonalWallet(
      { userId: req.user.sub, currency: req.body.currency, label: req.body.label },
      { actor: req.user, correlationId: req.correlationId },
    );
    res.status(201).json(wallet);
  } catch (err) {
    next(err);
  }
});

walletRouter.get('/', async (req, res, next) => {
  try {
    const wallets = await walletService.listWalletsForUser(req.user.sub);
    res.status(200).json({ wallets });
  } catch (err) {
    next(err);
  }
});

walletRouter.get('/:id', async (req, res, next) => {
  try {
    const wallet = await walletService.getWallet(req.params.id, req.user);
    res.status(200).json(wallet);
  } catch (err) {
    next(err);
  }
});

walletRouter.post('/:id/activate', async (req, res, next) => {
  try {
    const wallet = await walletService.activateWallet(req.params.id, { actor: req.user, correlationId: req.correlationId });
    res.status(200).json(wallet);
  } catch (err) {
    next(err);
  }
});

walletRouter.post('/:id/freeze', validate(freezeWalletRequestSchema), async (req, res, next) => {
  try {
    const wallet = await walletService.freezeWallet(
      req.params.id,
      { reason: req.body.reason },
      { actor: req.user, correlationId: req.correlationId },
    );
    res.status(200).json(wallet);
  } catch (err) {
    next(err);
  }
});

walletRouter.post('/:id/unfreeze', async (req, res, next) => {
  try {
    const wallet = await walletService.unfreezeWallet(req.params.id, { actor: req.user, correlationId: req.correlationId });
    res.status(200).json(wallet);
  } catch (err) {
    next(err);
  }
});

walletRouter.get('/:id/balance', async (req, res, next) => {
  try {
    const balances = await walletService.getBalances(req.params.id, req.user);
    res.status(200).json(balances);
  } catch (err) {
    next(err);
  }
});

walletRouter.get('/:id/transactions', validate(walletHistoryQuerySchema, 'query'), async (req, res, next) => {
  try {
    const history = await walletService.getHistory(req.params.id, req.user, req.query);
    res.status(200).json(history);
  } catch (err) {
    next(err);
  }
});

walletRouter.post('/:id/transfers', validate(transferRequestSchema), async (req, res, next) => {
  try {
    const result = await walletService.transferBetweenWallets(
      {
        sourceWalletId: req.params.id,
        destinationWalletId: req.body.destinationWalletId,
        amountMinor: req.body.amountMinor,
        memo: req.body.memo,
        pin: req.body.pin,
        idempotencyKey: req.headers['idempotency-key'],
      },
      { actor: req.user, correlationId: req.correlationId },
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

// Mobile brief item 11: "Add/fund money workflow" — a wallet cash-in via a
// bank/mobile-money rail. See deposit.service.js's header comment for why
// this is a synchronous sandbox confirm rather than reusing the
// asynchronous external-payout (cash-out) machinery.
walletRouter.post('/:id/deposits', validate(depositRequestSchema), async (req, res, next) => {
  try {
    const result = await depositService.initiateDeposit(
      {
        walletId: req.params.id,
        amountMinor: req.body.amountMinor,
        rail: req.body.rail,
        idempotencyKey: req.headers['idempotency-key'],
      },
      { actor: req.user, correlationId: req.correlationId },
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

export default walletRouter;
