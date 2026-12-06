export const MAX_PRICE_CENTS = 999_999_999;

/** @param {unknown} value */
export function parsePriceCents(value) {
  if (typeof value !== 'string' || !/^\d{1,7}(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return cents > 0 && cents <= MAX_PRICE_CENTS ? cents : null;
}

/** @param {number} cents */
export function formatPrice(cents) {
  return (cents / 100).toFixed(2);
}
