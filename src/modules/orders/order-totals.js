/** Máximo de líneas del carrito web: una unidad por producto. */
export const MAX_CART_ITEMS = 30;

/** @param {number[]} prices @param {number} itbisBasisPoints */
export function calculateTotals(prices, itbisBasisPoints) {
  if (!Number.isInteger(itbisBasisPoints) || itbisBasisPoints < 0 || itbisBasisPoints > 10000) {
    throw new RangeError('ITBIS inválido.');
  }
  if (
    !prices.length ||
    prices.length > MAX_CART_ITEMS ||
    prices.some((price) => !Number.isSafeInteger(price) || price < 1 || price > 999999999)
  ) {
    throw new RangeError('Importes inválidos.');
  }
  const subtotalCents = prices.reduce((sum, price) => sum + price, 0);
  // Redondeo comercial al centavo, una sola vez sobre el subtotal.
  const taxCents = Math.floor((subtotalCents * itbisBasisPoints + 5000) / 10000);
  return { subtotalCents, taxCents, totalCents: subtotalCents + taxCents };
}
