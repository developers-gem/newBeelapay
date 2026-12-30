import mongoose from 'mongoose';
import { USSD_SESSION_STATUS, USSD_FLOW } from '../constants/ussd.js';

/**
 * Server-side USSD session state (Module M09). Unlike the common
 * "stateless, derive the whole menu position from the full accumulated
 * `text` string" USSD pattern, this mock gateway keeps real session state
 * here, keyed by the aggregator's `sessionId` — each inbound request
 * carries only the single newest input segment. This is a deliberate
 * simplification documented in
 * documentation/13_M08_M09_Merchant_USSD_SMS_Implementation.md: it is what
 * makes "session management", "session expiry" and "no duplicate
 * transaction execution" straightforward to implement and test correctly,
 * and most real aggregator contracts support a callback URL that can be
 * treated this way just as well as the stateless-replay convention.
 */
const ussdSessionSchema = new mongoose.Schema(
  {
    sessionId: { type: String, required: true, unique: true },
    phoneNumber: { type: String, required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, // set once PIN-authenticated

    status: { type: String, enum: Object.values(USSD_SESSION_STATUS), default: USSD_SESSION_STATUS.ACTIVE },
    flow: { type: String, enum: Object.values(USSD_FLOW), default: USSD_FLOW.WELCOME },
    step: { type: String, default: 'start' }, // flow-local step name

    // Free-form, flow-local working data (entered name, chosen destination
    // wallet, pending amount, retry counters, etc.) — never the PIN itself
    // in plaintext beyond the single request/response cycle that verifies
    // it (brief: "Secure PIN handling").
    context: { type: mongoose.Schema.Types.Mixed, default: {} },

    retryCount: { type: Number, default: 0 },

    // Replay guard: the (step, rawInput) pair this session last actually
    // acted on, plus the screen it produced — a resend of the identical
    // request (a common low-connectivity USSD behavior, when the network
    // drops the response and the handset/aggregator retries) returns the
    // cached screen rather than re-running the step's side effects (brief:
    // "no duplicate transaction execution").
    lastRequestKey: { type: String, default: null },
    lastResponseScreen: { type: String, default: null },

    expiresAt: { type: Date, required: true },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

export const UssdSession = mongoose.models.UssdSession || mongoose.model('UssdSession', ussdSessionSchema);
export default UssdSession;
