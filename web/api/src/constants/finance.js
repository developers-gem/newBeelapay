/** Wallet lifecycle (Technical Scope M04): create → activate → (freeze/unfreeze) → close → archive. */
export const WALLET_STATUS = Object.freeze({
  PENDING: 'pending',
  ACTIVE: 'active',
  FROZEN: 'frozen',
  CLOSED: 'closed',
  ARCHIVED: 'archived',
});

/** Who placed a freeze. An admin freeze can only be lifted by an admin; a customer can lift only their own. */
export const WALLET_FROZEN_BY = Object.freeze({ CUSTOMER: 'customer', ADMIN: 'admin' });

export const WALLET_TRANSITIONS = Object.freeze({
  [WALLET_STATUS.PENDING]: [WALLET_STATUS.ACTIVE],
  [WALLET_STATUS.ACTIVE]: [WALLET_STATUS.FROZEN, WALLET_STATUS.CLOSED],
  [WALLET_STATUS.FROZEN]: [WALLET_STATUS.ACTIVE, WALLET_STATUS.CLOSED],
  [WALLET_STATUS.CLOSED]: [WALLET_STATUS.ARCHIVED],
  [WALLET_STATUS.ARCHIVED]: [],
});

/** A wallet's visibility within a family: 'private' (attached account, master has no automatic access to its transactions) or 'shared' (the family wallet, permitted members can transact per their granted permissions). */
export const WALLET_VISIBILITY = Object.freeze({
  PRIVATE: 'private',
  SHARED: 'shared',
});

export const WALLET_OWNER_TYPE = Object.freeze({
  USER: 'user', // an individual's own wallet (master's own private wallet, an attached account's private wallet, or a standalone customer)
  FAMILY: 'family', // the family's shared wallet
  SAVINGS: 'savings', // a child's savings, owned by the adult who opened them (ownerUserId) — see modules/savings
});

export const FAMILY_MEMBER_ROLE = Object.freeze({
  MASTER: 'master',
  ATTACHED: 'attached',
});

export const FAMILY_MEMBER_STATUS = Object.freeze({
  ACTIVE: 'active',
  SUSPENDED: 'suspended', // account restriction — member's transaction permissions on the shared wallet are revoked but membership itself persists
  REMOVED: 'removed',
});

export const FAMILY_INVITATION_STATUS = Object.freeze({
  PENDING: 'pending',
  ACCEPTED: 'accepted',
  DECLINED: 'declined',
  EXPIRED: 'expired',
  REVOKED: 'revoked',
});

export const FAMILY_INVITATION_TTL_HOURS = 72;

/** Granular shared-wallet transaction permissions a master grants an attached member — independent of, and never implying, access to that member's own private wallet. */
export const SHARED_WALLET_PERMISSIONS = Object.freeze({
  VIEW: 'view',
  INITIATE_TRANSACTION: 'initiate_transaction',
  APPROVE_TRANSACTION: 'approve_transaction', // maker-checker for amounts above a configured threshold
});

export const FX_QUOTE_STATUS = Object.freeze({
  ACTIVE: 'active', // issued, not yet locked, may still expire
  LOCKED: 'locked', // locked for execution, still time-boxed
  EXPIRED: 'expired',
  CONSUMED: 'consumed', // used to complete a conversion
  CANCELLED: 'cancelled',
});

export const FX_QUOTE_VALIDITY_SECONDS = 60;
export const FX_LOCKED_QUOTE_VALIDITY_SECONDS = 120;
export const FX_RATE_STALE_AFTER_SECONDS = 300;

/** Illustrative placeholder spread — see 04_Financial_Ledger_Design.md Section 9: "Real fee schedules and real FX spread values... represented as configurable, non-zero placeholders... not as asserted production figures." */
export const FX_DEFAULT_SPREAD_BPS = 100; // 1% spread applied against the mid rate, in BeelaPay's favor

export default {
  WALLET_STATUS,
  WALLET_FROZEN_BY,
  WALLET_TRANSITIONS,
  WALLET_VISIBILITY,
  WALLET_OWNER_TYPE,
  FAMILY_MEMBER_ROLE,
  FAMILY_MEMBER_STATUS,
  FAMILY_INVITATION_STATUS,
  FAMILY_INVITATION_TTL_HOURS,
  SHARED_WALLET_PERMISSIONS,
  FX_QUOTE_STATUS,
  FX_QUOTE_VALIDITY_SECONDS,
  FX_LOCKED_QUOTE_VALIDITY_SECONDS,
  FX_RATE_STALE_AFTER_SECONDS,
  FX_DEFAULT_SPREAD_BPS,
};
