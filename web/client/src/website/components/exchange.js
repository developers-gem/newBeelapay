/** Example figures only, matching the test exchange-rate source and default fees in the API. */
export const EXAMPLE = {
  USD: { to: 'SSP', rate: 1287, fee: 0 },
  SSP: { to: 'USD', rate: 0.0007623, fee: 0 },
};

export function convert(from, text) {
  const { to, rate, fee } = EXAMPLE[from];
  const amount = Number(text.replace(/,/g, ''));
  const valid = text.trim() !== '' && Number.isFinite(amount) && amount > fee;
  return { to, rate, fee, valid, received: valid ? (amount - fee) * rate : 0 };
}
