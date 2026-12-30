/**
 * USSD channel (Module M09), service code *247#. The mock USSD gateway
 * (services/ussdGateway — a stand-in for a real telco/aggregator callback,
 * e.g. Africa's Talking-style) speaks the same two-state response
 * convention real Sub-Saharan USSD aggregators use: a response body
 * prefixed `CON ` means "show this screen, session continues, expecting
 * more input"; `END ` means "show this screen, then terminate the
 * session". See documentation/14_M08_M09_Provider_Configuration_Requirements.md
 * for what a real telco/aggregator integration would need to replace this.
 */
export const USSD_SERVICE_CODE = '*247#';

export const USSD_RESPONSE_PREFIX = Object.freeze({
  CONTINUE: 'CON',
  END: 'END',
});

/**
 * A session is "alive" only while in one of these states; ACTIVE is the
 * only state a new input is ever accepted against. EXPIRED/TIMED_OUT/
 * COMPLETED/ABORTED are all terminal — a request against a session in any
 * of these states always gets a fresh "dial again" message, never a replay
 * of stale menu state (brief: "session expiry", "transaction timeout
 * handling").
 */
export const USSD_SESSION_STATUS = Object.freeze({
  ACTIVE: 'active',
  COMPLETED: 'completed', // reached an END screen normally
  EXPIRED: 'expired', // no input received for USSD_SESSION_IDLE_TTL_SECONDS
  TIMED_OUT: 'timed_out', // a pending confirmation (PIN entry) was not completed within USSD_CONFIRMATION_TIMEOUT_SECONDS
  ABORTED: 'aborted', // explicit "0. Exit" or an unrecoverable input error
});

/** General inter-input idle timeout — typical real-world USSD aggregators enforce ~60-180s; this mock uses a slightly longer window to be forgiving of low-connectivity retries (brief: "low-connectivity support"). */
export const USSD_SESSION_IDLE_TTL_SECONDS = 120;

/** A shorter, dedicated timeout for a pending money-moving confirmation (PIN entry) specifically — the brief calls this out as its own requirement ("transaction timeout handling") distinct from general session expiry, even though both are enforced by the same expiresAt mechanism. */
export const USSD_CONFIRMATION_TIMEOUT_SECONDS = 60;

/** How many consecutive invalid inputs at one menu are tolerated before the session aborts (brief: "retry handling" — a user gets a chance to correct a mistake, but not unboundedly). */
export const USSD_MAX_RETRIES_PER_STEP = 3;

/** Every USSD journey (brief functionality items 1-10) as an explicit flow name, plus the step names within it. Kept as plain strings (not a nested enum) since steps are flow-local and read far more often in log/debug context than compared against each other. */
export const USSD_FLOW = Object.freeze({
  WELCOME: 'welcome', // unauthenticated entry menu — routes to REGISTER or LOGIN
  REGISTER: 'register', // 1. Registration
  LOGIN: 'login', // 2. Login / PIN authentication
  MAIN_MENU: 'main_menu', // authenticated home menu
  BALANCE: 'balance', // 3. Balance inquiry
  HISTORY: 'history', // 4. Transaction history
  BENEFICIARIES: 'beneficiaries', // 5. Beneficiary management
  TRANSFER: 'transfer', // 6. Wallet-to-wallet transfer
  PAYMENT: 'payment', // 7. Payment (to a merchant short code)
  PIN_CHANGE: 'pin_change', // 9. PIN change
  HELP: 'help', // 10. Help and support
  FREEZE_CARD: 'freeze_card', // 11. Freeze a lost BeelaPay Card
});

export default {
  USSD_SERVICE_CODE,
  USSD_RESPONSE_PREFIX,
  USSD_SESSION_STATUS,
  USSD_SESSION_IDLE_TTL_SECONDS,
  USSD_CONFIRMATION_TIMEOUT_SECONDS,
  USSD_MAX_RETRIES_PER_STEP,
  USSD_FLOW,
};
