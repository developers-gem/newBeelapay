/** The four BeelaPay Cards. Each one spends from a different place — see modules/cards/cardFunding.js. */
export const CARD_TYPE = Object.freeze({
  ANAYA: 'anaya', // a child's savings
  PERSONAL: 'personal', // the customer's own wallet
  ENTREPRENEURS: 'entrepreneurs', // a business's settlement balance
  FAMILY: 'family', // the family's shared wallet
});

export const CARD_PRODUCTS = Object.freeze([
  { type: CARD_TYPE.ANAYA, name: 'Anaya Card', description: "Savings for a child and their future. Card spending stays off until you set an allowance." },
  { type: CARD_TYPE.PERSONAL, name: 'Personal Card', description: 'For everyday spending from your own wallet.' },
  { type: CARD_TYPE.ENTREPRENEURS, name: 'Entrepreneurs Card', description: 'For business costs, paid from your business balance.' },
  { type: CARD_TYPE.FAMILY, name: 'Family Card', description: 'For family members to spend from the shared family wallet, within their limits.' },
]);

export const CARD_STATUS = Object.freeze({
  ISSUED: 'issued', // made, but can't be used until the holder activates it
  ACTIVE: 'active',
  FROZEN: 'frozen',
  CLOSED: 'closed',
});

/** Who froze a card. Only the same level or a higher one can lift the freeze. */
export const CARD_FROZEN_BY = Object.freeze({ HOLDER: 'holder', FAMILY_MASTER: 'family_master', ADMIN: 'admin' });
export const CARD_FREEZE_RANK = Object.freeze({ holder: 1, family_master: 2, admin: 3 });

export const CARD_CLOSE_REASONS = Object.freeze(['lost', 'stolen', 'not_needed']);
