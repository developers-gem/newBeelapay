/** Calendar months in UTC, written 'YYYY-MM'. As text they also sort and compare in order. */
export const monthOf = (date) => date.toISOString().slice(0, 7);
export const dayOf = (date) => date.toISOString().slice(0, 10);
export const monthStart = (month) => new Date(`${month}-01T00:00:00.000Z`);

function shift(month, by) {
  const start = monthStart(month);
  return monthOf(new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + by, 1)));
}
export const nextMonth = (month) => shift(month, 1);
export const previousMonth = (month) => shift(month, -1);

/** e.g. 'December 2026' */
export const monthName = (month) => monthStart(month).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** The first `dayOfMonth` after `day` ('YYYY-MM-DD'). A month without that day uses its last one. */
export function nextDayOfMonth(day, dayOfMonth) {
  const inMonth = (month) => {
    const start = monthStart(month);
    const lastDay = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
    return `${month}-${String(Math.min(dayOfMonth, lastDay)).padStart(2, '0')}`;
  };
  const month = day.slice(0, 7);
  return inMonth(month) > day ? inMonth(month) : inMonth(nextMonth(month));
}
