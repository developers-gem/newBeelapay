export class LedgerError extends Error {
  constructor(message, code) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
  }
}

export class InsufficientFundsError extends LedgerError {
  constructor(message = 'Insufficient available funds') {
    super(message, 'INSUFFICIENT_FUNDS');
  }
}

export class UnbalancedPostingError extends LedgerError {
  constructor(message = 'Posting is not balanced: sum(debits) must equal sum(credits) per currency') {
    super(message, 'UNBALANCED_POSTING');
  }
}

export class IdempotencyConflictError extends LedgerError {
  constructor(message = 'Idempotency key was already used for a different request') {
    super(message, 'IDEMPOTENCY_CONFLICT');
  }
}

export class InvalidLegsError extends LedgerError {
  constructor(message) {
    super(message, 'INVALID_LEGS');
  }
}

export class HoldNotFoundError extends LedgerError {
  constructor(message = 'Hold not found or already resolved') {
    super(message, 'HOLD_NOT_FOUND');
  }
}

export class TransactionNotFoundError extends LedgerError {
  constructor(message = 'Transaction not found') {
    super(message, 'TRANSACTION_NOT_FOUND');
  }
}

/** The original transaction has already been reversed/refunded, wholly or in part, so this compensation would return more money than was moved. */
export class AlreadyCompensatedError extends LedgerError {
  constructor(message = 'This transaction has already been reversed or refunded') {
    super(message, 'ALREADY_COMPENSATED');
  }
}

export default {
  LedgerError,
  InsufficientFundsError,
  UnbalancedPostingError,
  IdempotencyConflictError,
  InvalidLegsError,
  HoldNotFoundError,
  TransactionNotFoundError,
  AlreadyCompensatedError,
};
