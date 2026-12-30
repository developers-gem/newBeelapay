import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { toMinorUnits, fromMinorUnits } from '@beelapay/financial-core/src/money.js';
import { User } from '../../models/user.model.js';
import { ACCOUNT_STATUS, KYC_STATUS } from '../../constants/status.js';
import { ROLES } from '../../constants/roles.js';
import { WALLET_OWNER_TYPE, WALLET_STATUS } from '../../constants/finance.js';
import { USSD_FLOW, USSD_MAX_RETRIES_PER_STEP } from '../../constants/ussd.js';
import { PAYMENT_TYPE } from '../../constants/payments.js';
import { ApiError } from '../../utils/ApiError.js';
import * as pinService from '../auth/pin.service.js';
import * as cardService from '../cards/card.service.js';
import { CARD_STATUS } from '../../constants/cards.js';
import * as walletService from '../wallet/wallet.service.js';
import * as beneficiaryService from '../beneficiaries/beneficiary.service.js';
import * as paymentService from '../payments/payment.service.js';
import * as qrPaymentService from '../merchants/qrPayment.service.js';
import { sendRegistrationConfirmationSms } from '../../services/sms/smsNotificationService.js';

/**
 * The ten USSD journeys (Module M09 brief functionality items 1-10). Every
 * flow function takes `(session, input)` and returns one of:
 *   { screen }                                  — stay on this step, re-ask
 *   { screen, flow, step, context }              — move to another step
 *   { screen, end: true }                        — terminate successfully
 *   { screen, abort: true }                      — terminate (error/exit)
 *   { screen, incrementRetry: true, ... }         — a retryable bad input
 *   { screen, resetRetry: true, ... }             — a good input at a
 *                                                    retryable step
 * `ussd.service.js#handleUssdRequest` applies the returned patch to the
 * session document; flow functions never touch the database themselves
 * except through the existing business-logic services (never a direct
 * wallet/ledger write — the brief's non-negotiable rule holds exactly as
 * it does for every other channel in this codebase).
 *
 * This MVP's USSD channel transacts in SSP only (the brief's own
 * functional spec treats USSD as the low-bandwidth/low-literacy channel
 * for the local currency; a currency-selection menu would add complexity
 * disproportionate to that goal) — documented in
 * documentation/13_M08_M09_Merchant_USSD_SMS_Implementation.md.
 */
const USSD_CURRENCY = 'SSP';
const PIN_PATTERN = /^\d{4}$/;

function retryOrAbort(session, screenOnRetry, screenOnAbort) {
  if (session.retryCount + 1 >= USSD_MAX_RETRIES_PER_STEP) {
    return { screen: screenOnAbort, abort: true };
  }
  return { screen: screenOnRetry, incrementRetry: true };
}

async function actorForSession(session) {
  const user = await User.findById(session.userId);
  if (!user) throw new Error('Session user not found');
  if (user.status !== ACCOUNT_STATUS.ACTIVE) throw new Error(`Your account is ${user.status}. Please contact support.`);
  return { user, actor: { sub: String(user.id), roles: user.roles } };
}

function minorToDisplay(minor) {
  try {
    return fromMinorUnits(minor, USSD_CURRENCY);
  } catch {
    return minor;
  }
}

// ---------------------------------------------------------------------------
// 0. Welcome (unauthenticated entry point)
// ---------------------------------------------------------------------------

async function handleWelcome(session, input) {
  if (session.step === 'start') {
    const user = await User.findOne({ phone: session.phoneNumber });
    if (user) {
      if (user.status !== ACCOUNT_STATUS.ACTIVE) {
        return { screen: `END Your account is ${user.status}. Please contact support.`, abort: true };
      }
      return { screen: 'CON Welcome back to BeelaPay.\nEnter your 4-digit PIN:', flow: USSD_FLOW.LOGIN, step: 'enter_pin', context: {} };
    }
    return {
      screen: 'CON Welcome to BeelaPay\n1. Register\n2. Help',
      step: 'menu',
    };
  }

  if (session.step === 'menu') {
    if (input === '1') {
      return { screen: 'CON Let\'s create your account.\nEnter your full name:', flow: USSD_FLOW.REGISTER, step: 'enter_name', context: {} };
    }
    if (input === '2') {
      return { screen: 'END For help, call 211-900-1000 or visit any BeelaPay agent.', end: true };
    }
    return retryOrAbort(
      session,
      'CON Invalid option.\n1. Register\n2. Help',
      'END Too many invalid attempts. Please dial *247# again.',
    );
  }

  return { screen: 'END Please dial *247# again.', abort: true };
}

// ---------------------------------------------------------------------------
// 1. Registration
// ---------------------------------------------------------------------------

async function handleRegister(session, input) {
  if (session.step === 'enter_name') {
    if (!input || input.length < 2) {
      return retryOrAbort(session, 'CON Please enter your full name:', 'END Too many invalid attempts. Please dial *247# again.');
    }
    return {
      screen: 'CON Set a 4-digit transaction PIN:',
      step: 'enter_pin',
      context: { ...session.context, legalName: input },
      resetRetry: true,
    };
  }

  if (session.step === 'enter_pin') {
    if (!PIN_PATTERN.test(input)) {
      return retryOrAbort(session, 'CON PIN must be exactly 4 digits. Try again:', 'END Too many invalid attempts. Please dial *247# again.');
    }
    return {
      screen: 'CON Re-enter your 4-digit PIN to confirm:',
      step: 'confirm_pin',
      context: { ...session.context, pendingPin: input },
      resetRetry: true,
    };
  }

  if (session.step === 'confirm_pin') {
    if (input !== session.context.pendingPin) {
      return retryOrAbort(
        session,
        'CON PINs did not match. Set a 4-digit transaction PIN:',
        'END Too many invalid attempts. Please dial *247# again.',
      );
    }

    const existing = await User.findOne({ phone: session.phoneNumber });
    if (existing) {
      return { screen: 'END An account already exists for this number. Dial *247# and select Login.', abort: true };
    }

    // The USSD channel's own phone number is the network-authenticated
    // identifier (you can only dial in from the SIM you hold) — unlike
    // web/mobile registration, there is no separate OOB channel to verify
    // against, so phoneVerified is set true immediately here. This is a
    // deliberate, documented scope decision (see this file's header
    // comment), not an oversight of the OTP step used elsewhere.
    const passwordHash = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10);
    const user = await User.create({
      phone: session.phoneNumber,
      legalName: session.context.legalName,
      email: null,
      residenceCountry: 'SS',
      passwordHash,
      status: ACCOUNT_STATUS.ACTIVE,
      roles: [ROLES.CUSTOMER],
      phoneVerified: true,
      emailVerified: false,
      kycStatus: KYC_STATUS.NOT_SUBMITTED,
      failedLoginAttempts: 0,
      pinFailedAttempts: 0,
    });
    await pinService.createOrUpdatePin(user.id, session.context.pendingPin, {});
    const walletCtx = { actor: { sub: String(user.id) }, correlationId: session.sessionId };
    const wallet = await walletService.createPersonalWallet({ userId: user.id, currency: USSD_CURRENCY, label: 'USSD wallet' }, walletCtx);
    // A USSD-only customer has no other channel through which to activate
    // their own wallet (web/mobile's own registration flow leaves this to
    // a separate customer-driven "activate" call) — activate it here so
    // every other USSD journey (balance, transfer, payment) works
    // immediately after registration, with no dead end.
    await walletService.activateWallet(wallet.id, walletCtx);
    await sendRegistrationConfirmationSms({ userId: user.id, to: user.phone, legalName: user.legalName, correlationId: session.sessionId }).catch(() => {});

    return { screen: 'END Registration successful! Your BeelaPay account is ready. Dial *247# to continue.', end: true, userId: user.id };
  }

  return { screen: 'END Please dial *247# again.', abort: true };
}

// ---------------------------------------------------------------------------
// 2. Login / PIN authentication
// ---------------------------------------------------------------------------

async function handleLogin(session, input) {
  if (session.step === 'enter_pin') {
    const user = await User.findOne({ phone: session.phoneNumber });
    if (!user) return { screen: 'END Account not found. Dial *247# to register.', abort: true };

    try {
      await pinService.verifyPin(user.id, input, { correlationId: session.sessionId });
    } catch (err) {
      if (err instanceof ApiError && err.statusCode === 403) {
        return { screen: `END ${err.message}`, abort: true };
      }
      return retryOrAbort(session, 'CON Incorrect PIN. Enter your 4-digit PIN:', 'END Too many incorrect PIN attempts. Please try again later.');
    }

    return mainMenuScreen({ userId: user.id, resetRetry: true });
  }

  return { screen: 'END Please dial *247# again.', abort: true };
}

function mainMenuScreen({ userId, resetRetry = false } = {}) {
  return {
    screen: 'CON BeelaPay\n1. Balance\n2. History\n3. Beneficiaries\n4. Transfer\n5. Pay merchant\n6. Change PIN\n7. Help\n8. Freeze card\n0. Exit',
    flow: USSD_FLOW.MAIN_MENU,
    step: 'menu',
    context: {},
    ...(userId !== undefined ? { userId } : {}),
    resetRetry,
  };
}

// ---------------------------------------------------------------------------
// Main menu router
// ---------------------------------------------------------------------------

async function handleMainMenu(session, input) {
  if (session.step !== 'menu') return mainMenuScreen({ resetRetry: true });

  const routes = {
    1: { flow: USSD_FLOW.BALANCE, step: 'start' },
    2: { flow: USSD_FLOW.HISTORY, step: 'start' },
    3: { flow: USSD_FLOW.BENEFICIARIES, step: 'menu' },
    4: { flow: USSD_FLOW.TRANSFER, step: 'menu' },
    5: { flow: USSD_FLOW.PAYMENT, step: 'enter_code' },
    6: { flow: USSD_FLOW.PIN_CHANGE, step: 'enter_old_pin' },
    7: { flow: USSD_FLOW.HELP, step: 'start' },
    8: { flow: USSD_FLOW.FREEZE_CARD, step: 'start' },
  };

  if (input === '0') {
    return { screen: 'END Thank you for using BeelaPay.', end: true };
  }
  const route = routes[input];
  if (!route) {
    return retryOrAbort(session, 'CON Invalid option.\n1. Balance\n2. History\n3. Beneficiaries\n4. Transfer\n5. Pay merchant\n6. Change PIN\n7. Help\n8. Freeze card\n0. Exit', 'END Too many invalid attempts. Session ended.');
  }
  return dispatchInitialScreen(session, route.flow, route.step);
}

// ---------------------------------------------------------------------------
// 3. Balance inquiry
// ---------------------------------------------------------------------------

async function handleBalance(session) {
  const { actor } = await actorForSession(session);
  const wallets = await walletService.listWalletsForUser(actor.sub);
  if (!wallets.length) return { screen: 'END You have no wallets yet.', end: true };

  const lines = [];
  for (const wallet of wallets) {
    const balance = await walletService.getBalances(wallet.id, actor);
    lines.push(`${wallet.label || wallet.currency}: ${minorToDisplay(balance.availableMinor)} ${wallet.currency}`);
  }
  return { screen: `END Your balances:\n${lines.join('\n')}`, end: true };
}

// ---------------------------------------------------------------------------
// 4. Transaction history
// ---------------------------------------------------------------------------

async function handleHistory(session) {
  const { actor } = await actorForSession(session);
  const wallets = await walletService.listWalletsForUser(actor.sub);
  const wallet = wallets.find((w) => w.currency === USSD_CURRENCY && w.ownerType === WALLET_OWNER_TYPE.USER) || wallets[0];
  if (!wallet) return { screen: 'END You have no wallets yet.', end: true };

  const history = await walletService.getHistory(wallet.id, actor, { limit: 5 });
  if (!history.entries.length) return { screen: 'END No recent transactions.', end: true };

  const lines = history.entries
    .slice(0, 5)
    .map((e) => `${e.direction === 'debit' ? '-' : '+'}${e.amount} ${e.currency} (${e.transactionType})`);
  return { screen: `END Recent transactions:\n${lines.join('\n')}`, end: true };
}

// ---------------------------------------------------------------------------
// 5. Beneficiary management
// ---------------------------------------------------------------------------

async function handleBeneficiaries(session, input) {
  if (session.step === 'menu') {
    if (input === '1') {
      const { actor } = await actorForSession(session);
      const list = await beneficiaryService.listBeneficiaries(actor.sub);
      if (!list.length) return { screen: 'END You have no saved beneficiaries.', end: true };
      const lines = list.slice(0, 5).map((b, i) => `${i + 1}. ${b.label} (${b.type})`);
      return { screen: `END Your beneficiaries:\n${lines.join('\n')}`, end: true };
    }
    if (input === '2') {
      return { screen: 'CON Enter the beneficiary\'s BeelaPay phone number:', step: 'add_phone', context: {}, resetRetry: true };
    }
    if (input === '0') {
      return mainMenuScreen({ resetRetry: true });
    }
    return retryOrAbort(session, 'CON Invalid option.\n1. List\n2. Add\n0. Back', 'END Too many invalid attempts. Session ended.');
  }

  if (session.step === 'add_phone') {
    if (!/^\+?\d{6,15}$/.test(input)) {
      return retryOrAbort(session, 'CON Invalid phone number. Try again:', 'END Too many invalid attempts. Session ended.');
    }
    return { screen: 'CON Enter a short label for this beneficiary:', step: 'add_label', context: { ...session.context, phone: input }, resetRetry: true };
  }

  if (session.step === 'add_label') {
    const { actor } = await actorForSession(session);
    try {
      await beneficiaryService.createBeneficiary(
        { type: 'internal', label: input || session.context.phone, phone: session.context.phone, currency: USSD_CURRENCY },
        { actor, correlationId: session.sessionId },
      );
    } catch (err) {
      return { screen: `END Could not save beneficiary: ${err.message}`, end: true };
    }
    return { screen: 'END Beneficiary saved.', end: true };
  }

  return mainMenuScreen({ resetRetry: true });
}

// ---------------------------------------------------------------------------
// 6/7/8. Transfer, Payment, Transaction confirmation (PIN re-entry = confirm)
// ---------------------------------------------------------------------------

async function resolveFamilySharedWallet(actor) {
  const wallets = await walletService.listWalletsForUser(actor.sub);
  return wallets.find((w) => w.ownerType === WALLET_OWNER_TYPE.FAMILY && w.currency === USSD_CURRENCY && w.status === WALLET_STATUS.ACTIVE) || null;
}

async function resolveOwnPrivateWallet(actor) {
  const wallets = await walletService.listWalletsForUser(actor.sub);
  return wallets.find((w) => w.ownerType === WALLET_OWNER_TYPE.USER && w.currency === USSD_CURRENCY) || null;
}

async function handleTransfer(session, input) {
  if (session.step === 'menu') {
    if (input === '1') {
      return { screen: 'CON Enter amount in SSP to send to your family wallet:', flow: USSD_FLOW.TRANSFER, step: 'enter_amount', context: { kind: 'wallet_transfer' }, resetRetry: true };
    }
    if (input === '2') {
      return { screen: 'CON Enter the recipient\'s BeelaPay phone number:', flow: USSD_FLOW.TRANSFER, step: 'enter_phone', context: { kind: 'p2p_transfer' }, resetRetry: true };
    }
    if (input === '0') return mainMenuScreen({ resetRetry: true });
    return retryOrAbort(session, 'CON Invalid option.\n1. To my family wallet\n2. To another BeelaPay user\n0. Back', 'END Too many invalid attempts. Session ended.');
  }

  if (session.step === 'enter_phone') {
    const { actor } = await actorForSession(session);
    const recipient = await User.findOne({ phone: input });
    if (!recipient) {
      return retryOrAbort(session, 'CON No BeelaPay account found for that number. Try again:', 'END Too many invalid attempts. Session ended.');
    }
    if (String(recipient.id) === actor.sub) {
      return retryOrAbort(session, 'CON You cannot send money to yourself. Enter a different phone number:', 'END Too many invalid attempts. Session ended.');
    }
    return {
      screen: 'CON Enter amount in SSP to send:',
      step: 'enter_amount',
      context: { ...session.context, recipientUserId: String(recipient.id) },
      resetRetry: true,
    };
  }

  if (session.step === 'enter_amount') {
    let amountMinor;
    try {
      amountMinor = toMinorUnits(input, USSD_CURRENCY).toString();
    } catch {
      return retryOrAbort(session, 'CON Invalid amount. Enter amount in SSP (e.g. 100.50):', 'END Too many invalid attempts. Session ended.');
    }
    return {
      screen: `CON Confirm: send ${input} SSP${await oneTimeFeeNote(session, session.context.kind)}. Enter your PIN to confirm, or 0 to cancel:`,
      step: 'confirm_pin',
      context: { ...session.context, amountMinor },
      resetRetry: true,
    };
  }

  if (session.step === 'confirm_pin') {
    if (input === '0') return { screen: 'END Transfer cancelled.', end: true };
    return executeTransferOrPayment(session, input, { kind: session.context.kind, recipientUserId: session.context.recipientUserId });
  }

  return mainMenuScreen({ resetRetry: true });
}

/** Text added to a confirm screen when the payment will carry the one-time fee. */
async function oneTimeFeeNote(session, kind) {
  if (kind === 'wallet_transfer') return ''; // to the customer's own family wallet
  const { actor } = await actorForSession(session);
  const { amountMinor } = await paymentService.getOneTimeFee(USSD_CURRENCY, actor);
  return amountMinor === '0' ? '' : ` + ${minorToDisplay(amountMinor)} SSP one-time fee`;
}

async function handlePayment(session, input) {
  if (session.step === 'enter_code') {
    let resolved;
    try {
      resolved = await qrPaymentService.resolvePaymentRequestForCustomer({ reference: input.toUpperCase() });
    } catch {
      return retryOrAbort(session, 'CON Payment reference not found. Try again:', 'END Too many invalid attempts. Session ended.');
    }
    if (!resolved.payable) {
      return { screen: `END This payment request is ${resolved.status} and can no longer be paid.`, abort: true };
    }
    if (resolved.amountMinor) {
      return {
        screen: `CON Pay ${resolved.merchantName} ${minorToDisplay(resolved.amountMinor)} SSP${await oneTimeFeeNote(session, 'merchant_payment')}? Enter your PIN to confirm, or 0 to cancel:`,
        step: 'confirm_pin',
        context: { merchantPaymentRequestId: resolved.id, merchantName: resolved.merchantName },
        resetRetry: true,
      };
    }
    return {
      screen: `CON Enter amount in SSP to pay ${resolved.merchantName}:`,
      step: 'enter_amount',
      context: { merchantPaymentRequestId: resolved.id, merchantName: resolved.merchantName },
      resetRetry: true,
    };
  }

  if (session.step === 'enter_amount') {
    let amountMinor;
    try {
      amountMinor = toMinorUnits(input, USSD_CURRENCY).toString();
    } catch {
      return retryOrAbort(session, 'CON Invalid amount. Enter amount in SSP:', 'END Too many invalid attempts. Session ended.');
    }
    return {
      screen: `CON Pay ${session.context.merchantName} ${input} SSP${await oneTimeFeeNote(session, 'merchant_payment')}? Enter your PIN to confirm, or 0 to cancel:`,
      step: 'confirm_pin',
      context: { ...session.context, amountMinor },
      resetRetry: true,
    };
  }

  if (session.step === 'confirm_pin') {
    if (input === '0') return { screen: 'END Payment cancelled.', end: true };
    return executeTransferOrPayment(session, input, { kind: 'merchant_payment', merchantPaymentRequestId: session.context.merchantPaymentRequestId, amountMinor: session.context.amountMinor });
  }

  return mainMenuScreen({ resetRetry: true });
}

/**
 * Shared execution step for both Transfer and Payment journeys (brief item
 * 8, "Transaction confirmation" — the PIN entry IS the confirmation here).
 * `idempotencyKey` is derived from the session id plus this specific
 * pending action, so even if this exact request is somehow re-dispatched
 * (bypassing the session-level replay guard — e.g. a brand-new session
 * created by a confused retry), payment.service.js's own
 * `Payment.idempotencyKey` uniqueness still prevents the money from moving
 * twice (brief: "No duplicate transaction execution").
 */
async function executeTransferOrPayment(session, pin, { kind, recipientUserId, merchantPaymentRequestId, amountMinor }) {
  const { actor } = await actorForSession(session);
  const idempotencyKey = `ussd-${session.sessionId}-${session.id}`;

  try {
    let sourceWallet;
    let type;
    let destinationWalletId = null;

    if (kind === 'wallet_transfer') {
      sourceWallet = await resolveOwnPrivateWallet(actor);
      const familyWallet = await resolveFamilySharedWallet(actor);
      if (!sourceWallet || !familyWallet) throw ApiError.badRequest('You need both a private and a family SSP wallet for this transfer.');
      destinationWalletId = familyWallet.id;
      type = PAYMENT_TYPE.WALLET_TRANSFER;
      amountMinor = session.context.amountMinor;
    } else if (kind === 'p2p_transfer') {
      sourceWallet = await resolveOwnPrivateWallet(actor);
      if (!sourceWallet) throw ApiError.badRequest('You have no SSP wallet.');
      type = PAYMENT_TYPE.P2P_TRANSFER;
      const recipientWallets = await walletService.listWalletsForUser(recipientUserId);
      const recipientWallet = recipientWallets.find((w) => w.currency === USSD_CURRENCY && w.ownerType === WALLET_OWNER_TYPE.USER);
      if (!recipientWallet) throw ApiError.badRequest('The recipient has no SSP wallet.');
      destinationWalletId = recipientWallet.id;
      amountMinor = session.context.amountMinor;
    } else {
      sourceWallet = await resolveOwnPrivateWallet(actor);
      if (!sourceWallet) throw ApiError.badRequest('You have no SSP wallet.');
      type = PAYMENT_TYPE.MERCHANT_PAYMENT;
    }

    const payment = await paymentService.initiatePayment(
      {
        type,
        sourceWalletId: sourceWallet.id,
        destinationWalletId,
        merchantPaymentRequestId,
        amountMinor,
        currency: USSD_CURRENCY,
        memo: 'USSD transaction',
        idempotencyKey,
      },
      { actor, correlationId: session.sessionId },
    );

    const confirmed = await paymentService.confirmPayment(payment.id, { pin }, { actor, correlationId: session.sessionId });

    if (confirmed.status === 'under_review') {
      return { screen: 'END Your transaction is under review. You will be notified once it is decided.', end: true };
    }
    if (confirmed.status !== 'settled') {
      return { screen: `END Transaction could not be completed (${confirmed.status}).`, end: true };
    }
    return { screen: `END Transaction successful. Receipt ${confirmed.receiptNumber}.`, end: true };
  } catch (err) {
    if (err instanceof ApiError && err.statusCode === 401) {
      return retryOrAbort(session, 'CON Incorrect PIN. Try again, or 0 to cancel:', 'END Too many incorrect PIN attempts. Transaction cancelled.');
    }
    return { screen: `END Transaction failed: ${err.message}`, end: true };
  }
}

// ---------------------------------------------------------------------------
// 9. PIN change
// ---------------------------------------------------------------------------

async function handlePinChange(session, input) {
  if (session.step === 'enter_old_pin') {
    const { user } = await actorForSession(session);
    try {
      await pinService.verifyPin(user.id, input, { correlationId: session.sessionId });
    } catch (err) {
      if (err instanceof ApiError && err.statusCode === 403) return { screen: `END ${err.message}`, abort: true };
      return retryOrAbort(session, 'CON Incorrect PIN. Enter your current PIN:', 'END Too many incorrect PIN attempts.');
    }
    return { screen: 'CON Enter your new 4-digit PIN:', step: 'enter_new_pin', context: {}, resetRetry: true };
  }

  if (session.step === 'enter_new_pin') {
    if (!PIN_PATTERN.test(input)) {
      return retryOrAbort(session, 'CON PIN must be exactly 4 digits. Try again:', 'END Too many invalid attempts.');
    }
    return { screen: 'CON Re-enter your new PIN to confirm:', step: 'confirm_new_pin', context: { pendingPin: input }, resetRetry: true };
  }

  if (session.step === 'confirm_new_pin') {
    if (input !== session.context.pendingPin) {
      return retryOrAbort(session, 'CON PINs did not match. Enter your new 4-digit PIN:', 'END Too many invalid attempts.');
    }
    const { user } = await actorForSession(session);
    await pinService.createOrUpdatePin(user.id, input, { correlationId: session.sessionId });
    return { screen: 'END Your PIN has been changed successfully.', end: true };
  }

  return mainMenuScreen({ resetRetry: true });
}

// ---------------------------------------------------------------------------
// 10. Help and support
// ---------------------------------------------------------------------------

async function handleHelp() {
  return { screen: 'END BeelaPay support: call 211-900-1000 (toll-free) or visit any BeelaPay agent. For fraud reports, dial *247*9#.', end: true };
}

// ---------------------------------------------------------------------------
// 11. Freeze a BeelaPay Card (for a customer whose phone app or data is not at hand)
// ---------------------------------------------------------------------------

async function handleFreezeCard(session, input) {
  const { actor } = await actorForSession(session);
  if (session.step === 'start') {
    const cards = (await cardService.listCards(actor)).filter((c) => c.isHolder && c.status === CARD_STATUS.ACTIVE).slice(0, 7);
    if (!cards.length) return { screen: 'END You have no card that can be frozen.', end: true };
    const menu = cards.map((c, i) => `${i + 1}. ${c.productName} ${c.last4}`).join('\n');
    return { screen: `CON Freeze which card?\n${menu}\n0. Cancel`, step: 'choose', context: { cardIds: cards.map((c) => c.id), menu } };
  }

  if (input === '0') return { screen: 'END No card was frozen.', end: true };
  const cardId = /^[1-7]$/.test(input) ? session.context.cardIds[Number(input) - 1] : null;
  if (!cardId) return retryOrAbort(session, `CON Invalid option.\n${session.context.menu}\n0. Cancel`, 'END Too many invalid attempts. No card was frozen.');
  try {
    const card = await cardService.freezeCard(cardId, { actor, correlationId: session.sessionId });
    return { screen: `END Your card ending ${card.last4} is frozen. Unfreeze it in the BeelaPay app.`, end: true };
  } catch (err) {
    return { screen: `END ${err.message}`, end: true };
  }
}

// ---------------------------------------------------------------------------
// Dispatch
// ---------------------------------------------------------------------------

const FLOW_HANDLERS = {
  [USSD_FLOW.WELCOME]: handleWelcome,
  [USSD_FLOW.REGISTER]: handleRegister,
  [USSD_FLOW.LOGIN]: handleLogin,
  [USSD_FLOW.MAIN_MENU]: handleMainMenu,
  [USSD_FLOW.BALANCE]: handleBalance,
  [USSD_FLOW.HISTORY]: handleHistory,
  [USSD_FLOW.BENEFICIARIES]: handleBeneficiaries,
  [USSD_FLOW.TRANSFER]: handleTransfer,
  [USSD_FLOW.PAYMENT]: handlePayment,
  [USSD_FLOW.PIN_CHANGE]: handlePinChange,
  [USSD_FLOW.HELP]: handleHelp,
  [USSD_FLOW.FREEZE_CARD]: handleFreezeCard,
};

/** A route into a flow whose first screen needs no user input yet (balance/history/help) — invoked with an empty string so the handler's first branch runs immediately. */
async function dispatchInitialScreen(session, flow, step) {
  // Mutates the in-memory session object only — ussd.service.js persists
  // whatever this (and the handler it calls) returns; nothing is saved
  // until that happens, so this is safe even though it looks like a write.
  session.flow = flow;
  session.step = step;
  session.context = {};
  const handler = FLOW_HANDLERS[flow];
  const result = await handler(session, '');
  return { ...result, flow: result.flow ?? flow, context: result.context ?? {} };
}

export async function dispatch(session, input) {
  const handler = FLOW_HANDLERS[session.flow];
  if (!handler) return { screen: 'END Please dial *247# again.', abort: true };
  return handler(session, input);
}

export default { dispatch };
