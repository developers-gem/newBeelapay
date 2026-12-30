import crypto from 'node:crypto';
import { UssdSession } from '../../models/ussdSession.model.js';
import {
  USSD_RESPONSE_PREFIX,
  USSD_SESSION_STATUS,
  USSD_SESSION_IDLE_TTL_SECONDS,
  USSD_FLOW,
} from '../../constants/ussd.js';
import { dispatch } from './ussdFlows.js';

/**
 * USSD session engine (Module M09, *247#). This is the architecture layer
 * the brief asks to "design": a single HTTP entry point
 * (`POST /api/v1/ussd/session`, see ussd.routes.js) that a real telco/
 * aggregator's USSD gateway would call on every key-press, modeled on the
 * standard Sub-Saharan "CON "/"END " response-prefix convention (see
 * constants/ussd.js's header comment). Everything below this point —
 * session expiry, retry handling, replay protection, PIN handling — is
 * gateway-agnostic and would be unchanged by swapping the mock gateway for
 * a real one.
 */

function screenFor(prefix, text) {
  return `${prefix} ${text}`;
}

function endScreen(text) {
  return screenFor(USSD_RESPONSE_PREFIX.END, text);
}

function conScreen(text) {
  return screenFor(USSD_RESPONSE_PREFIX.CON, text);
}

function requestKeyFor(session, input) {
  return `${session.flow}:${session.step}:${input}`;
}

function refreshExpiry(session) {
  session.expiresAt = new Date(Date.now() + USSD_SESSION_IDLE_TTL_SECONDS * 1000);
}

async function getOrCreateSession({ sessionId, phoneNumber }) {
  let session = await UssdSession.findOne({ sessionId });
  if (!session) {
    session = await UssdSession.create({
      sessionId,
      phoneNumber,
      userId: null,
      status: USSD_SESSION_STATUS.ACTIVE,
      flow: USSD_FLOW.WELCOME,
      step: 'start',
      context: {},
      retryCount: 0,
      lastRequestKey: null,
      lastResponseScreen: null,
      expiresAt: new Date(Date.now() + USSD_SESSION_IDLE_TTL_SECONDS * 1000),
      completedAt: null,
    });
    return { session, isNew: true };
  }
  return { session, isNew: false };
}

/**
 * The one entry point every USSD request goes through (brief: "Session
 * management", "Session expiry", "Input validation", "Retry handling",
 * "Transaction timeout handling", "No duplicate transaction execution").
 * `input` is only the newest keystroke segment (see ussdSession.model.js's
 * header comment on why this mock gateway is stateful rather than
 * stateless-replay).
 */
export async function handleUssdRequest({ sessionId, phoneNumber, input }) {
  if (!sessionId || !phoneNumber) {
    return { screen: endScreen('Invalid request. Please dial *247# again.'), sessionStatus: 'error' };
  }
  const normalizedInput = (input ?? '').toString().trim();

  const { session, isNew } = await getOrCreateSession({ sessionId, phoneNumber });

  // A session in any terminal state never accepts further input — a late/
  // retried request against it always gets a fresh "dial again" message,
  // never a replay of stale menu state.
  if (!isNew && session.status !== USSD_SESSION_STATUS.ACTIVE) {
    return { screen: endScreen('Your session has ended. Please dial *247# again.'), sessionStatus: session.status };
  }

  // Session/transaction expiry (brief: "Session expiry", "Transaction
  // timeout handling" — both enforced by the same expiresAt mechanism; see
  // constants/ussd.js's header comment on USSD_CONFIRMATION_TIMEOUT_SECONDS).
  if (!isNew && new Date(session.expiresAt) < new Date()) {
    session.status = USSD_SESSION_STATUS.EXPIRED;
    session.completedAt = new Date();
    await session.save();
    return { screen: endScreen('Your session timed out. Please dial *247# again.'), sessionStatus: USSD_SESSION_STATUS.EXPIRED };
  }

  // No-duplicate-transaction-execution guard: an identical (flow, step,
  // input) triple to the one we just handled is treated as a network/
  // handset retry of the same request (common under low connectivity) and
  // returns the exact same screen again, without re-running the step's
  // side effects a second time.
  const requestKey = requestKeyFor(session, normalizedInput);
  if (!isNew && session.lastRequestKey === requestKey && session.lastResponseScreen) {
    return { screen: session.lastResponseScreen, sessionStatus: session.status, replay: true };
  }

  let outcome;
  try {
    outcome = await dispatch(session, normalizedInput);
  } catch (err) {
    outcome = { screen: endScreen(err.message || 'Something went wrong. Please try again later.'), end: true };
  }

  session.flow = outcome.flow ?? session.flow;
  session.step = outcome.step ?? session.step;
  session.context = outcome.context ?? session.context;
  if (outcome.userId !== undefined) session.userId = outcome.userId;
  session.retryCount = outcome.resetRetry ? 0 : (outcome.incrementRetry ? session.retryCount + 1 : session.retryCount);

  if (outcome.end) {
    session.status = USSD_SESSION_STATUS.COMPLETED;
    session.completedAt = new Date();
  } else if (outcome.abort) {
    session.status = USSD_SESSION_STATUS.ABORTED;
    session.completedAt = new Date();
  } else {
    refreshExpiry(session);
  }

  session.lastRequestKey = requestKey;
  session.lastResponseScreen = outcome.screen;
  await session.save();

  return { screen: outcome.screen, sessionStatus: session.status };
}

export { conScreen, endScreen };

export function newCorrelationId() {
  return crypto.randomUUID();
}

export default { handleUssdRequest, conScreen, endScreen, newCorrelationId };
