export const GROWN_UP = 18;

/**
 * What a fixed monthly amount adds up to by each of a few birthdays, the last
 * one being the 18th. Only the money put in: interest would come on top, but
 * its rate is not set, so no figure here promises any.
 */
export function growth(monthly, ageNow) {
  const amount = Number(String(monthly).replace(/[,\s]/g, ''));
  const years = GROWN_UP - ageNow;
  if (!(amount > 0) || amount > 1e9 || !Number.isInteger(years) || years < 1) return [];
  const count = Math.min(5, years);
  return Array.from({ length: count }, (_, i) => {
    const passed = Math.round((years * (i + 1)) / count);
    return { age: ageNow + passed, total: amount * 12 * passed, height: (passed / years) * 100 };
  });
}
