import { PlatformSettings } from '../../models/platformSettings.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { recordAudit } from '../../utils/audit.js';
import { monthOf, nextMonth } from '../../utils/months.js';
import { DEFAULT_CARD_PRICE_MINOR, DEFAULT_SAVINGS_INTEREST_BPS, SAMPLE_BANKS } from '../../config/platformDefaults.js';

const KEY = { key: 'platform' };
const load = () => PlatformSettings.findOne(KEY);

const cardPrice = (saved) => ({
  SSP: saved?.cardPriceMinor?.SSP ?? DEFAULT_CARD_PRICE_MINOR.SSP,
  USD: saved?.cardPriceMinor?.USD ?? DEFAULT_CARD_PRICE_MINOR.USD,
});
const interestRates = (saved) => (saved?.savingsInterest || []).map(({ month, SSP, USD }) => ({ month, SSP, USD }));
/** One rate for a whole month: the latest entry that had started by then. */
function interestIn(saved, month) {
  const entry = interestRates(saved).filter((r) => r.month <= month).at(-1);
  return { SSP: entry?.SSP ?? DEFAULT_SAVINGS_INTEREST_BPS.SSP, USD: entry?.USD ?? DEFAULT_SAVINGS_INTEREST_BPS.USD };
}
const banks = (saved) => (saved?.banks?.length ? saved.banks.map(({ code, name, active }) => ({ code, name, active })) : [...SAMPLE_BANKS]);

export const getCardPriceMinor = async () => cardPrice(await load());

/** Yearly interest per currency for a month ('YYYY-MM'), in hundredths of a percent. */
export const getSavingsInterestBps = async (month) => interestIn(await load(), month);

export const listAvailableBanks = async () => banks(await load()).filter((b) => b.active).map(({ code, name }) => ({ code, name }));

export async function assertBankAvailable(code) {
  const bank = (await listAvailableBanks()).find((b) => b.code === code);
  if (!bank) throw ApiError.badRequest('Money cannot be sent to this bank at the moment. Please choose another bank.', { code: 'BANK_NOT_AVAILABLE' });
  return bank;
}

function serialize(saved, now = new Date()) {
  const thisMonth = monthOf(now);
  return {
    cardPriceMinor: cardPrice(saved),
    savingsInterestBps: interestIn(saved, thisMonth),
    // What it changes to next month: the same as above unless staff have changed it.
    nextMonthSavingsInterestBps: interestIn(saved, nextMonth(thisMonth)),
    banks: banks(saved),
    banksAreSamples: !saved?.banks?.length,
    updatedAt: saved?.updatedAt ?? null,
  };
}

export const getSettings = async () => serialize(await load());

export async function updateSettings(changes, ctx) {
  const saved = (await load()) || (await PlatformSettings.create({ ...KEY, savingsInterest: [] }));
  const before = serialize(saved);
  if (changes.cardPriceMinor) saved.cardPriceMinor = { ...cardPrice(saved), ...changes.cardPriceMinor };
  if (changes.savingsInterestBps) {
    // From next month, so interest customers are already earning this month never changes.
    const month = nextMonth(monthOf(new Date()));
    const next = { month, ...interestIn(saved, month), ...changes.savingsInterestBps };
    saved.savingsInterest = [...interestRates(saved).filter((r) => r.month < month), next];
  }
  if (changes.banks) saved.banks = changes.banks;
  saved.updatedBy = ctx.actor.sub;
  await saved.save();
  await recordAudit({
    actor: ctx.actor,
    action: 'platform_settings.changed',
    entityType: 'PlatformSettings',
    entityId: 'platform',
    correlationId: ctx.correlationId,
    before,
    after: changes,
  });
  return serialize(saved);
}
