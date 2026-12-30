import { Beneficiary } from '../../models/beneficiary.model.js';
import { User } from '../../models/user.model.js';
import { Wallet } from '../../models/wallet.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { recordAudit } from '../../utils/audit.js';
import { assertCurrencyActive } from '../../config/countryConfig.js';
import { BENEFICIARY_TYPE, BENEFICIARY_STATUS } from '../../constants/payments.js';
import { assertBankAvailable } from '../settings/settings.service.js';
import { WALLET_OWNER_TYPE, WALLET_STATUS } from '../../constants/finance.js';

/**
 * Beneficiary management (Module M07). An `internal` beneficiary is
 * resolved to a counterparty *by phone number at payment time* — never a
 * stored wallet id — so it stays correct even if that customer's wallet
 * set changes later. External beneficiaries store the provider-specific
 * account reference needed to route a payout.
 */

export function serializeBeneficiary(beneficiary) {
  return {
    id: beneficiary.id,
    type: beneficiary.type,
    label: beneficiary.label,
    phone: beneficiary.phone,
    accountRef: beneficiary.accountRef,
    bankCode: beneficiary.bankCode,
    bankName: beneficiary.bankName ?? null,
    currency: beneficiary.currency,
    status: beneficiary.status,
    createdAt: beneficiary.createdAt,
  };
}

export async function createBeneficiary({ type, label, phone, accountRef, bankCode, currency }, ctx) {
  assertCurrencyActive(currency);
  let bank = null;

  if (type === BENEFICIARY_TYPE.INTERNAL) {
    if (!phone) throw ApiError.badRequest('phone is required for an internal beneficiary');
    const counterparty = await User.findOne({ phone });
    if (!counterparty) throw ApiError.notFound('No BeelaPay customer is registered with that phone number');
    if (String(counterparty.id) === String(ctx.actor.sub)) {
      throw ApiError.badRequest('You cannot add yourself as a beneficiary');
    }
  } else {
    if (!accountRef) throw ApiError.badRequest('accountRef is required for an external beneficiary');
    if (type === BENEFICIARY_TYPE.BANK_SSIPSS) {
      if (!bankCode) throw ApiError.badRequest('bankCode is required for a bank/SSIPSS beneficiary');
      bank = await assertBankAvailable(bankCode);
    }
  }

  const beneficiary = await Beneficiary.create({
    ownerUserId: ctx.actor.sub,
    type,
    label,
    phone: type === BENEFICIARY_TYPE.INTERNAL ? phone : null,
    accountRef: type === BENEFICIARY_TYPE.INTERNAL ? null : accountRef,
    bankCode: bank?.code ?? null,
    bankName: bank?.name ?? null,
    currency,
    status: BENEFICIARY_STATUS.ACTIVE,
  });

  await recordAudit({
    actor: ctx.actor,
    action: 'beneficiary.created',
    entityType: 'Beneficiary',
    entityId: beneficiary.id,
    correlationId: ctx.correlationId,
    after: serializeBeneficiary(beneficiary),
  });

  return serializeBeneficiary(beneficiary);
}

export async function listBeneficiaries(userId) {
  const beneficiaries = await Beneficiary.find({ ownerUserId: userId, status: BENEFICIARY_STATUS.ACTIVE });
  return beneficiaries.map(serializeBeneficiary);
}

export async function removeBeneficiary(beneficiaryId, ctx) {
  const beneficiary = await Beneficiary.findById(beneficiaryId);
  if (!beneficiary || String(beneficiary.ownerUserId) !== String(ctx.actor.sub)) {
    throw ApiError.notFound('Beneficiary not found');
  }
  beneficiary.status = BENEFICIARY_STATUS.REMOVED;
  await beneficiary.save();
  await recordAudit({
    actor: ctx.actor,
    action: 'beneficiary.removed',
    entityType: 'Beneficiary',
    entityId: beneficiary.id,
    correlationId: ctx.correlationId,
  });
  return serializeBeneficiary(beneficiary);
}

async function loadBeneficiaryOr404(beneficiaryId, ownerUserId) {
  const beneficiary = await Beneficiary.findById(beneficiaryId);
  if (!beneficiary || String(beneficiary.ownerUserId) !== String(ownerUserId) || beneficiary.status !== BENEFICIARY_STATUS.ACTIVE) {
    throw ApiError.notFound('Beneficiary not found');
  }
  return beneficiary;
}

/**
 * Resolves an internal beneficiary to one of the counterparty's *active*
 * wallets in the given currency, by phone lookup at payment time (see
 * module header). Used by payment.service.js for p2p transfers made to a
 * saved beneficiary rather than a directly-supplied destination wallet id.
 */
export async function resolveInternalBeneficiaryWallet(beneficiaryId, { currency, ownerUserId }) {
  const beneficiary = await loadBeneficiaryOr404(beneficiaryId, ownerUserId);
  if (beneficiary.type !== BENEFICIARY_TYPE.INTERNAL) {
    throw ApiError.badRequest('This beneficiary is not an internal BeelaPay beneficiary');
  }
  const counterparty = await User.findOne({ phone: beneficiary.phone });
  if (!counterparty) throw ApiError.notFound('This beneficiary is no longer a registered BeelaPay customer');
  const wallet = await Wallet.findOne({
    ownerUserId: counterparty.id,
    ownerType: WALLET_OWNER_TYPE.USER,
    currency,
    status: WALLET_STATUS.ACTIVE,
  });
  if (!wallet) throw ApiError.badRequest(`This beneficiary does not have an active ${currency} wallet`);
  return wallet;
}

export async function loadExternalBeneficiaryOr404(beneficiaryId, ownerUserId) {
  const beneficiary = await loadBeneficiaryOr404(beneficiaryId, ownerUserId);
  if (beneficiary.type === BENEFICIARY_TYPE.INTERNAL) {
    throw ApiError.badRequest('This beneficiary is an internal BeelaPay beneficiary, not an external payout destination');
  }
  return beneficiary;
}

export default {
  createBeneficiary,
  listBeneficiaries,
  removeBeneficiary,
  resolveInternalBeneficiaryWallet,
  loadExternalBeneficiaryOr404,
  serializeBeneficiary,
};
